import { onAuthStateChanged, GithubAuthProvider, linkWithPopup } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { auth } from "./firebase-client.js";

const button = document.querySelector("#github-connect");
const status = document.querySelector("#github-status");
let activeUser = null;

const t = value => window.NexoraI18n?.t(value) ?? value;

function setStatus(message, kind = "") {
  status.textContent = t(message);
  status.className = "integration-status" + (kind ? " " + kind : "");
}

function identity(user) {
  return user?.providerData?.find(provider => provider.providerId === "github.com") || null;
}

function renderGitHub(user) {
  const linked = identity(user);
  if (linked) {
    button.textContent = t("GitHub подключён");
    button.disabled = true;
    setStatus("Аккаунт GitHub привязан: " + (linked.displayName || linked.uid), "connected");
  } else if (user) {
    button.textContent = t("Подключить GitHub");
    button.disabled = false;
    setStatus("GitHub пока не привязан к этому аккаунту.");
  } else {
    button.textContent = t("Сначала войди в NEXORA");
    button.disabled = true;
    setStatus("Войди в NEXORA, затем привяжи GitHub.", "warning");
  }
}

button.addEventListener("click", async () => {
  if (!activeUser) return;
  button.disabled = true;
  setStatus("Переходим к безопасной авторизации GitHub…");
  try {
    const provider = new GithubAuthProvider();
    provider.addScope("read:user");
    provider.addScope("user:email");
    const result = await linkWithPopup(activeUser, provider);
    activeUser = result.user;
    renderGitHub(activeUser);
    setStatus("GitHub успешно привязан к аккаунту NEXORA.", "connected");
  } catch (error) {
    console.error("NEXORA GitHub linking failed:", error);
    const messages = {
      "auth/provider-not-enabled": "GitHub OAuth не включён в Firebase Console.",
      "auth/operation-not-allowed": "GitHub OAuth не включён в Firebase Console.",
      "auth/credential-already-in-use": "Этот GitHub уже привязан к другому аккаунту NEXORA.",
      "auth/provider-already-linked": "Этот GitHub уже привязан к аккаунту.",
      "auth/unauthorized-domain": "Добавь nyawkz.github.io в Firebase → Authentication → Settings → Authorized domains.",
      "auth/invalid-oauth-client-id": "Проверь Client ID GitHub OAuth в Firebase.",
      "auth/network-request-failed": "Не удалось связаться с Firebase. Проверь сеть или VPN."
    };
    setStatus(messages[error.code] || ("Ошибка GitHub (" + (error.code || "unknown") + "): " + (error.message || "Не удалось подключить GitHub.")), "error");
    button.disabled = Boolean(identity(activeUser));
  }
});

onAuthStateChanged(auth, user => {
  activeUser = user;
  renderGitHub(user);
});
