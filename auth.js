import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth, setPersistence, browserLocalPersistence, onAuthStateChanged, onIdTokenChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail, signOut,
  EmailAuthProvider, linkWithCredential, updatePassword
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

const firebaseConfig = {
  "apiKey": "AIzaSyCoe3EkTUE6dEqNnLVxiNLYPS_P-h28cl8",
  "authDomain": "nexora-15a7f.firebaseapp.com",
  "projectId": "nexora-15a7f",
  "appId": "1:125049170947:web:93de0d54bf665227fc3236",
  "messagingSenderId": "125049170947",
  "storageBucket": "nexora-15a7f.firebasestorage.app"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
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
const logout = document.querySelector("#logout-button");
let isRegister = false;
let busy = false;
let currentAuthUser = null;
let previousUid = null;
let lastPushedRefreshToken = "";
let lastPushedSessionId = "";
let desktopBlocked = false;
const DESKTOP_BRIDGE = "http://127.0.0.1:43821";
const desktopStatus = document.querySelector("#desktop-sync-status");

await setPersistence(auth, browserLocalPersistence);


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
  const sessionId = browserSessionId();
  // Firebase JS SDK keeps its refresh token in the current user's token manager.
  // It is sent only to the loopback bridge on this same Windows computer.
  const refreshToken = user.stsTokenManager?.refreshToken
    || user._delegate?.stsTokenManager?.refreshToken;
  if (!refreshToken) {
    setDesktopStatus("Не удалось получить токен синхронизации. Обнови страницу.", "error");
    return;
  }
  if (!force && refreshToken === lastPushedRefreshToken && sessionId === lastPushedSessionId) return;

  try {
    setDesktopStatus("Подключаем приложение NEXORA для Windows…");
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
      body: JSON.stringify({ refreshToken, sessionId })
    });
    if (response.status === 409) {
      desktopBlocked = true;
      setDesktopStatus("Синхронизация отключена в приложении. Выйди из аккаунта на сайте и войди снова.", "error");
      return;
    }
    if (!response.ok) throw new Error("Приложение отклонило передачу сессии.");
    lastPushedRefreshToken = refreshToken;
    lastPushedSessionId = sessionId;
    setDesktopStatus("Аккаунт автоматически синхронизирован с NEXORA для Windows.", "success");
  } catch {
    setDesktopStatus("Открой NEXORA на этом компьютере — аккаунт подключится автоматически.");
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

function say(text, kind = "") {
  message.textContent = text;
  message.className = "account-message" + (kind ? " " + kind : "");
}
function setBusy(value) {
  busy = value;
  submit.disabled = value;
  google.disabled = value;
  switchMode.disabled = value;
  reset.disabled = value;
  submit.textContent = value ? "Подожди…" : (isRegister ? "Создать аккаунт" : "Войти в NEXORA");
}
function firebaseError(error) {
  const codes = {
    "auth/email-already-in-use":"Аккаунт с такой почтой уже существует.",
    "auth/invalid-email":"Проверь адрес электронной почты.",
    "auth/weak-password":"Пароль должен содержать минимум 6 символов.",
    "auth/invalid-credential":"Неверная почта или пароль.",
    "auth/user-disabled":"Этот аккаунт отключён.",
    "auth/too-many-requests":"Слишком много попыток. Попробуй позже.",
    "auth/popup-closed-by-user":"Окно входа было закрыто.",
    "auth/popup-blocked":"Браузер заблокировал окно входа.",
    "auth/network-request-failed":"Проблема с сетью. Проверь подключение."
  };
  return codes[error.code] || "Не удалось выполнить действие. " + (error.message || "");
}
function renderMode() {
  title.textContent = isRegister ? "Создать аккаунт" : "С возвращением";
  description.textContent = isRegister ? "Создай единый аккаунт для сайта и приложения NEXORA." : "Войди, чтобы продолжить работу с NEXORA.";
  submit.textContent = isRegister ? "Создать аккаунт" : "Войти в NEXORA";
  password.autocomplete = isRegister ? "new-password" : "current-password";
  switchCopy.textContent = isRegister ? "Уже есть аккаунт?" : "Нет аккаунта?";
  switchMode.textContent = isRegister ? "Войти" : "Создать аккаунт";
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
    await signInWithPopup(auth, provider);
  } catch (error) {
    say(firebaseError(error), "error");
  } finally {
    setBusy(false);
  }
});
reset.addEventListener("click", async () => {
  const address = email.value.trim();
  if (!address) return say("Сначала введи адрес электронной почты.", "error");
  try {
    await sendPasswordResetEmail(auth, address);
    say("Ссылка для сброса пароля отправлена на почту.", "success");
  } catch (error) {
    say(firebaseError(error), "error");
  }
});
logout.addEventListener("click", async () => {
  try { await signOut(auth); say("Ты вышел из аккаунта."); }
  catch (error) { say(firebaseError(error), "error"); }
});
onAuthStateChanged(auth, user => {
  currentAuthUser = user;
  if (user) {
    previousUid = user.uid;
    desktopBlocked = false;
    formPanel.hidden = true;
    userPanel.classList.add("is-visible");
    document.querySelector("#user-email").textContent = user.email || "Аккаунт NEXORA";
    document.querySelector("#user-avatar").textContent = (user.email || "N").slice(0,1).toUpperCase();
    syncDesktopSession(user, true);
  } else {
    const wasSignedIn = previousUid !== null;
    previousUid = null;
    formPanel.hidden = false;
    userPanel.classList.remove("is-visible");
    renderMode();
    if (wasSignedIn) signOutDesktopSession();
  }
});

onIdTokenChanged(auth, user => {
  if (user) syncDesktopSession(user, true);
});

window.setInterval(() => {
  if (currentAuthUser && !desktopBlocked)
    syncDesktopSession(currentAuthUser, false);
}, 7000);

const setWindowsPassword = document.querySelector("#set-windows-password");
setWindowsPassword.addEventListener("click", async () => {
  const user = auth.currentUser;
  const passwordInput = document.querySelector("#windows-password");
  const passwordMessage = document.querySelector("#password-message");
  const value = passwordInput.value;
  passwordMessage.className = "account-message";
  if (!user || !user.email) {
    passwordMessage.textContent = "Сначала войди в аккаунт.";
    return;
  }
  if (value.length < 6) {
    passwordMessage.textContent = "Пароль должен содержать минимум 6 символов.";
    passwordMessage.classList.add("error");
    return;
  }
  setWindowsPassword.disabled = true;
  try {
    const hasPassword = user.providerData.some(provider => provider.providerId === "password");
    if (hasPassword) {
      await updatePassword(user, value);
    } else {
      const credential = EmailAuthProvider.credential(user.email, value);
      await linkWithCredential(user, credential);
    }
    passwordInput.value = "";
    passwordMessage.textContent = "Готово! Теперь можно входить в Windows с этой почтой и паролем.";
    passwordMessage.classList.add("success");
  } catch (error) {
    passwordMessage.textContent = firebaseError(error);
    passwordMessage.classList.add("error");
  } finally {
    setWindowsPassword.disabled = false;
  }
});
