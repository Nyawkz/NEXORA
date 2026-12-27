import {
  onAuthStateChanged, onIdTokenChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, GithubAuthProvider, signInWithPopup, signInWithRedirect, linkWithPopup, linkWithRedirect, reauthenticateWithPopup, reauthenticateWithRedirect, getRedirectResult, sendPasswordResetEmail, signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { auth } from "./firebase-client.js";
const t = value => window.NexoraI18n?.t(value) ?? value;
const formPanel = document.querySelector("#auth-form-panel");
const userPanel = document.querySelector("#user-panel");
const form = document.querySelector("#email-form");
const title = document.querySelector("#form-title");
const description = document.querySelector("#form-description");
const submit = document.querySelector("#email-submit");
const email = document.querySelector("#email");
const password = document.querySelector("#password");
const message = document.querySelector("#auth-message");
const switchMode = document.querySelector("#switch-mode");
const switchCopy = document.querySelector("#switch-copy");
const reset = document.querySelector("#reset-password");
const google = document.querySelector("#google-button");
const github = document.querySelector("#github-button");
const logout = document.querySelector("#logout-button");
const accountGithub = document.querySelector("#account-github-link");
const accountGithubStatus = document.querySelector("#account-github-status");
let isRegister = false;
let busy = false;
let currentAuthUser = null;
let previousUid = null;
let lastPushedRefreshToken = "";
let lastPushedSessionId = "";
const desktopEmbedded = new URLSearchParams(window.location.search).get("desktop_embedded") === "1";
const desktopConnectRequested = new URLSearchParams(window.location.search).get("connect") === "github";
const githubRedirectPendingKey = "nexoraGithubRedirectPending";
let githubRedirectResult = null;
let githubRedirectError = null;
let githubRedirectHandled = false;
let githubRedirectStarted = false;
const githubRedirectResultPromise = getRedirectResult(auth)
  .then(result => { githubRedirectResult = result; })
  .catch(error => { githubRedirectError = error; });
let desktopBlocked = false;
const DESKTOP_BRIDGE = "http://127.0.0.1:43821";
const desktopStatus = document.querySelector("#desktop-sync-status");


function setDesktopStatus(text, kind = "") {
  if (!desktopStatus) return;
  desktopStatus.textContent = text;
  desktopStatus.className = "account-message" + (kind ? " " + kind : "");
}
function browserSessionId() {
  let id = sessionStorage.getItem("nexoraDesktopSessionId");
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem("nexoraDesktopSessionId", id);
  }
  return id;
}
async function desktopChallenge() {
  const response = await fetch(`${DESKTOP_BRIDGE}/challenge`, {
    method: "GET", mode: "cors", cache: "no-store", credentials: "omit"
  });
  if (!response.ok) throw new Error("NEXORA для Windows пока недоступна.");
  const data = await response.json();
  if (!data.challenge) throw new Error("Не удалось создать защищённый канал.");
  return data.challenge;
}

async function syncDesktopSession(user, force = false) {
  if (!user || desktopBlocked) return;
  const expectedUid = new URLSearchParams(window.location.search).get("desktop_uid");
  if (expectedUid && user.uid !== expectedUid) {
    setDesktopStatus(t("В браузере открыт другой аккаунт NEXORA. Войди в тот же аккаунт, что и в Windows-приложении."), "error");
    return;
  }
  const sessionId = browserSessionId();
  // Firebase JS SDK keeps its refresh token in the current user's token manager.
  // It is sent only to the loopback bridge on this same Windows computer.
  const refreshToken = user.stsTokenManager?.refreshToken
    || user._delegate?.stsTokenManager?.refreshToken;
  const githubToken = sessionStorage.getItem("nexoraGithubOAuthToken") || "";
  if (!refreshToken) {
    setDesktopStatus(t("Не удалось получить токен синхронизации. Обнови страницу."), "error");
    return;
  }
  if (!force && refreshToken === lastPushedRefreshToken && sessionId === lastPushedSessionId) return;

  try {
    setDesktopStatus(t("Подключаем приложение NEXORA для Windows…"));
    const challenge = await desktopChallenge();
    const response = await fetch(`${DESKTOP_BRIDGE}/auth`, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      credentials: "omit",
      headers: {
        "Content-Type": "application/json",
        "X-Nexora-Challenge": challenge
      },
      body: JSON.stringify({ refreshToken, sessionId, githubToken })
    });
    if (response.status === 409) {
      desktopBlocked = true;
      setDesktopStatus(t("Синхронизация отключена в приложении. Выйди из аккаунта на сайте и войди снова."), "error");
      return;
    }
    if (!response.ok) throw new Error("Приложение отклонило передачу сессии.");
    lastPushedRefreshToken = refreshToken;
    lastPushedSessionId = sessionId;
    setDesktopStatus(t("Аккаунт автоматически синхронизирован с NEXORA для Windows."), "success");
    window.dispatchEvent(new CustomEvent("nexora-desktop-session-synced", {
      detail: { githubConnected: Boolean(githubToken) }
    }));
  } catch {
    setDesktopStatus(t("Открой NEXORA на этом компьютере — аккаунт подключится автоматически."));
  }
}
async function signOutDesktopSession() {
  desktopBlocked = false;
  lastPushedRefreshToken = "";
  lastPushedSessionId = "";
  sessionStorage.removeItem("nexoraDesktopSessionId");
  try {
    const challenge = await desktopChallenge();
    await fetch(`${DESKTOP_BRIDGE}/logout`, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      credentials: "omit",
      headers: { "X-Nexora-Challenge": challenge }
    });
  } catch { /* The desktop app may be closed. */ }
}

function githubIdentity(user) { return user?.providerData?.find(item => item.providerId === "github.com") || null; }

async function processDesktopGithubRedirect() {
  if (githubRedirectHandled) return true;
  await githubRedirectResultPromise;
  githubRedirectHandled = true;

  const hadPendingRedirect = sessionStorage.getItem(githubRedirectPendingKey) === "1";
  if (githubRedirectError) {
    sessionStorage.removeItem(githubRedirectPendingKey);
    if (accountGithubStatus) accountGithubStatus.textContent = firebaseError(githubRedirectError);
    if (hadPendingRedirect) clearGitHubConnectIntent();
    // A failed redirect is a completed attempt. Never automatically start it again.
    return hadPendingRedirect;
  }

  if (githubRedirectResult) {
    const credential = GithubAuthProvider.credentialFromResult(githubRedirectResult);
    const token = credential?.accessToken;
    if (token) {
      currentAuthUser = githubRedirectResult.user;
      sessionStorage.setItem("nexoraGithubOAuthToken", token);
      sessionStorage.removeItem(githubRedirectPendingKey);
      renderAccountGithub(currentAuthUser);
      if (accountGithubStatus) accountGithubStatus.textContent = t("GitHub OAuth получен. Передаём подключение в NEXORA для Windows…");
      await syncDesktopSession(currentAuthUser, true);
      const url = new URL(window.location.href);
      url.searchParams.delete("connect");
      history.replaceState({}, "", url.pathname + url.search + url.hash);
      if (accountGithubStatus) accountGithubStatus.textContent = t("GitHub подключён к NEXORA. Можно закрыть это окно.");
      return true;
    }
  }

  if (hadPendingRedirect) {
    sessionStorage.removeItem(githubRedirectPendingKey);
    if (accountGithubStatus) accountGithubStatus.textContent = t("GitHub не вернул результат авторизации. Автоповтор отключён — нажми кнопку подключения вручную.");
    clearGitHubConnectIntent();
    return true;
  }
  return false;
}

async function startDesktopGithubAuthorization(user) {
  if (!desktopEmbedded || !desktopConnectRequested || !user || githubRedirectStarted) return;
  await githubRedirectResultPromise;
  // processDesktopGithubRedirect returns true for both success and a completed
  // failed attempt. This prevents a redirect-to-site-to-GitHub infinite loop.
  if (await processDesktopGithubRedirect()) {
    if (accountGithub) accountGithub.hidden = false;
    return;
  }
  if (githubRedirectError || sessionStorage.getItem(githubRedirectPendingKey) === "1") return;

  const expectedUid = new URLSearchParams(window.location.search).get("desktop_uid");
  if (expectedUid && user.uid !== expectedUid) {
    if (accountGithubStatus) accountGithubStatus.textContent = t("Войди в тот же аккаунт NEXORA, что используется в Windows-приложении.");
    return;
  }

  githubRedirectStarted = true;
  sessionStorage.setItem(githubRedirectPendingKey, "1");
  if (accountGithubStatus) accountGithubStatus.textContent = t("Сейчас откроется авторизация GitHub внутри NEXORA…");
  const provider = new GithubAuthProvider();
  provider.addScope("read:user");
  provider.addScope("user:email");
  provider.addScope("repo");

  try {
    if (githubIdentity(user)) await reauthenticateWithRedirect(user, provider);
    else await linkWithRedirect(user, provider);
  } catch (error) {
    githubRedirectStarted = false;
    sessionStorage.removeItem(githubRedirectPendingKey);
    if (accountGithubStatus) accountGithubStatus.textContent = firebaseError(error);
  }
}
function renderAccountGithub(user) {
  if (!accountGithub) return;
  const linked = githubIdentity(user);
  accountGithub.hidden = !user;
  accountGithub.disabled = !user;
  accountGithub.textContent = linked ? t("Обновить разрешение GitHub") : t("Привязать GitHub");
  if (accountGithubStatus) accountGithubStatus.textContent = linked
    ? t("GitHub привязан к этому аккаунту NEXORA.")
    : t("Привяжи GitHub к текущему аккаунту — отдельный аккаунт не создаётся.");
}
accountGithub?.addEventListener("click", async () => {
  if (!currentAuthUser || busy) return;
  const expectedUid = new URLSearchParams(window.location.search).get("desktop_uid");
  if (expectedUid && currentAuthUser.uid !== expectedUid) {
    if (accountGithubStatus) accountGithubStatus.textContent = t("Сейчас открыт другой аккаунт. Выйди из него и войди в тот же аккаунт NEXORA, что используется в Windows-приложении.");
    return;
  }
  try {
    accountGithub.disabled = true;
    if (accountGithubStatus) accountGithubStatus.textContent = t("Переходим к безопасной авторизации GitHub…");
    const provider = new GithubAuthProvider();
    provider.addScope("read:user");
    provider.addScope("user:email");
    provider.addScope("repo");
    const alreadyLinked = Boolean(githubIdentity(currentAuthUser));
    if (desktopEmbedded) {
      // In the desktop WebView use a top-level redirect, never a JS popup.
      // The pending marker is consumed exactly once on return.
      sessionStorage.setItem(githubRedirectPendingKey, "1");
      if (alreadyLinked) await reauthenticateWithRedirect(currentAuthUser, provider);
      else await linkWithRedirect(currentAuthUser, provider);
      return;
    }
    const result = alreadyLinked
      ? await reauthenticateWithPopup(currentAuthUser, provider)
      : await linkWithPopup(currentAuthUser, provider);
    const credential = GithubAuthProvider.credentialFromResult(result);
    const githubToken = credential?.accessToken;
    if (!githubToken) throw new Error("GitHub не вернул OAuth access token.");
    currentAuthUser = result.user;
    sessionStorage.setItem("nexoraGithubOAuthToken", githubToken);
    window.dispatchEvent(new Event("nexora-github-token-updated"));
    renderAccountGithub(currentAuthUser);
    if (accountGithubStatus) accountGithubStatus.textContent = t("GitHub OAuth успешно подключён. Возвращайся в NEXORA для Windows.");
    // Send the Firebase session and GitHub OAuth token directly to the loopback bridge.
    await syncDesktopSession(currentAuthUser, true);
  } catch (error) {
    console.error("NEXORA account GitHub linking failed:", error);
    if (accountGithubStatus) accountGithubStatus.textContent = firebaseError(error);
    accountGithub.disabled = false;
  }
});
function clearGitHubConnectIntent() {
  sessionStorage.removeItem("nexora-github-link-started");
  const url = new URL(window.location.href);
  url.searchParams.delete("connect");
  history.replaceState({}, "", url.pathname + url.search + url.hash);
}
// GitHub linking is user-initiated with linkWithPopup; redirect linking is intentionally disabled.
function say(text, kind = "") {
  message.textContent = text;
  message.className = "account-message" + (kind ? " " + kind : "");
}
function setBusy(value) {
  busy = value;
  submit.disabled = value;
  google.disabled = value;
  if (github) github.disabled = value;
  switchMode.disabled = value;
  reset.disabled = value;
  submit.textContent = value ? t("Подожди…") : (isRegister ? t("Создать аккаунт") : t("Войти в NEXORA"));
}
function firebaseError(error) {
  const codes = {
    "auth/email-already-in-use":t("Аккаунт с такой почтой уже существует."),
    "auth/invalid-email":t("Проверь адрес электронной почты."),
    "auth/weak-password":t("Пароль должен содержать минимум 6 символов."),
    "auth/invalid-credential":t("Неверная почта или пароль."),
    "auth/user-disabled":t("Этот аккаунт отключён."),
    "auth/too-many-requests":t("Слишком много попыток. Попробуй позже."),
    "auth/popup-closed-by-user":t("Окно входа было закрыто."),
    "auth/popup-blocked":t("Браузер заблокировал окно входа."),
    "auth/operation-not-allowed":t("Вход через GitHub ещё не включён в настройках NEXORA."),
    "auth/account-exists-with-different-credential":t("Аккаунт с этой почтой уже использует другой способ входа. Сначала войди привычным способом, затем привяжи GitHub в разделе разработчика."),
    "auth/network-request-failed":t("Проблема с сетью. Проверь подключение."),
    "auth/unauthorized-domain":t("Домен NEXORA не добавлен в Authorized domains Firebase."),
    "auth/invalid-oauth-client-id":t("Firebase получил неверный GitHub OAuth Client ID."),
    "auth/credential-already-in-use":t("Этот GitHub уже привязан к другому аккаунту NEXORA."),
    "auth/provider-already-linked":t("GitHub уже привязан к этому аккаунту.")
  };
  return codes[error.code] || t("Не удалось выполнить действие. ") + (error.message || "");
}
function renderMode() {
  title.textContent = isRegister ? t("Создать аккаунт") : t("С возвращением");
  description.textContent = isRegister ? t("Создай единый аккаунт для сайта и приложения NEXORA.") : t("Войди, чтобы продолжить работу с NEXORA.");
  submit.textContent = isRegister ? t("Создать аккаунт") : t("Войти в NEXORA");
  password.autocomplete = isRegister ? "new-password" : "current-password";
  switchCopy.textContent = isRegister ? t("Уже есть аккаунт?") : t("Нет аккаунта?");
  switchMode.textContent = isRegister ? t("Войти") : t("Создать аккаунт");
  reset.hidden = isRegister;
}
switchMode.addEventListener("click", () => {
  isRegister = !isRegister;
  say("");
  renderMode();
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  say("");
  try {
    const address = email.value.trim();
    if (isRegister) await createUserWithEmailAndPassword(auth, address, password.value);
    else await signInWithEmailAndPassword(auth, address, password.value);
    password.value = "";
  } catch (error) {
    say(firebaseError(error), "error");
  } finally {
    setBusy(false);
  }
});
google.addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  say("");
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    if (desktopEmbedded) await signInWithRedirect(auth, provider);
    else await signInWithPopup(auth, provider);
  } catch (error) {
    say(firebaseError(error), "error");
  } finally {
    setBusy(false);
  }
});
github?.addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  say("");
  try {
    const provider = new GithubAuthProvider();
    provider.addScope("read:user");
    provider.addScope("user:email");
    if (desktopEmbedded) await signInWithRedirect(auth, provider);
    else await signInWithPopup(auth, provider);
  } catch (error) {
    say(firebaseError(error), "error");
  } finally {
    setBusy(false);
  }
});
reset.addEventListener("click", async () => {
  const address = email.value.trim();
  if (!address) return say(t("Сначала введи адрес электронной почты."), "error");
  try {
    await sendPasswordResetEmail(auth, address);
    say(t("Ссылка для сброса пароля отправлена на почту."), "success");
  } catch (error) {
    say(firebaseError(error), "error");
  }
});
logout.addEventListener("click", async () => {
  try { await signOut(auth); say(t("Ты вышел из аккаунта.")); }
  catch (error) { say(firebaseError(error), "error"); }
});
onAuthStateChanged(auth, user => {
  currentAuthUser = user;
  if (user) {
    previousUid = user.uid;
    desktopBlocked = false;
    formPanel.hidden = true;
    userPanel.classList.add("is-visible");
    renderAccountGithub(user);
    if (desktopEmbedded && desktopConnectRequested) {
      if (accountGithub) accountGithub.hidden = true;
      void startDesktopGithubAuthorization(user);
    } else if (new URLSearchParams(window.location.search).get("connect") === "github") {
      if (accountGithubStatus) accountGithubStatus.textContent = t("Нажми «Привязать GitHub», чтобы открыть безопасное окно подключения.");
      clearGitHubConnectIntent();
    }
    document.querySelector("#user-email").textContent = user.email || t("Аккаунт NEXORA");
    document.querySelector("#user-avatar").textContent = (user.email || "N").slice(0,1).toUpperCase();
    syncDesktopSession(user, true);
  } else {
    const wasSignedIn = previousUid !== null;
    previousUid = null;
    formPanel.hidden = false;
    userPanel.classList.remove("is-visible");
    renderAccountGithub(null);
    renderMode();
    if (wasSignedIn) signOutDesktopSession();
  }
});

onIdTokenChanged(auth, user => {
  if (user) syncDesktopSession(user, true);
});

window.addEventListener("nexora-github-token-updated", () => {
  if (currentAuthUser) syncDesktopSession(currentAuthUser, true);
});

window.setInterval(() => {
  if (currentAuthUser && !desktopBlocked)
    syncDesktopSession(currentAuthUser, false);
}, 7000);

