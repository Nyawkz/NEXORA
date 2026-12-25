import { onAuthStateChanged, GithubAuthProvider, linkWithPopup } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-functions.js";
import { auth, functions } from "./firebase-client.js";

const button = document.querySelector("#github-connect");
const status = document.querySelector("#github-status");
const appInstallButton = document.querySelector("#github-app-install");
const appStatus = document.querySelector("#github-app-status");
const repositorySelect = document.querySelector("#github-repository");
const saveButton = document.querySelector("#github-game-save");
const nameInput = document.querySelector("#github-game-name");
const descriptionInput = document.querySelector("#github-game-description");
const genreInput = document.querySelector("#github-game-genre");
const versionInput = document.querySelector("#github-game-version");
let activeUser = null;
let repositoriesLoaded = false;

const t = value => window.NexoraI18n?.t(value) ?? value;
const createInstallUrl = httpsCallable(functions, "createGitHubAppInstallUrl");
const listRepositories = httpsCallable(functions, "listGitHubAppRepositories");
const saveMetadata = httpsCallable(functions, "saveGitHubGameMetadata");

function setStatus(message, kind = "") {
  status.textContent = t(message);
  status.className = "integration-status" + (kind ? " " + kind : "");
}
function setAppStatus(message, kind = "", url = "") {
  appStatus.replaceChildren();
  appStatus.className = "integration-status" + (kind ? " " + kind : "");
  appStatus.append(document.createTextNode(t(message)));
  if (url) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = t("Открыть коммит");
    link.className = "github-commit-link";
    appStatus.append(link);
  }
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
  appInstallButton.disabled = !user;
  saveButton.disabled = !user || !repositorySelect.value;
}
function callableError(error) {
  const code = error?.code || "";
  if (code.includes("unauthenticated")) return "Сначала войди в NEXORA.";
  if (code.includes("failed-precondition")) return "Сначала подключи GitHub App.";
  if (code.includes("permission-denied")) return "У NEXORA нет доступа к выбранному репозиторию. Проверь разрешения GitHub App.";
  if (code.includes("unavailable") || code.includes("not-found")) return "Сервер GitHub App пока не развёрнут или недоступен.";
  return error?.message || "Не удалось выполнить запрос к GitHub.";
}
async function loadRepositories() {
  if (!activeUser) return;
  setAppStatus("Проверяем доступные репозитории…");
  try {
    const response = await listRepositories({});
    const repositories = response.data.repositories || [];
    repositorySelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = repositories.length ? t("Выбери репозиторий") : t("Нет доступных репозиториев");
    repositorySelect.append(placeholder);
    for (const repository of repositories) {
      const option = document.createElement("option");
      option.value = repository.fullName;
      option.textContent = repository.fullName + (repository.private ? " · private" : "");
      repositorySelect.append(option);
    }
    repositorySelect.disabled = repositories.length === 0;
    repositoriesLoaded = true;
    setAppStatus(repositories.length
      ? "GitHub App подключён. Доступно репозиториев: " + repositories.length
      : "GitHub App подключён, но доступных репозиториев нет.", repositories.length ? "connected" : "warning");
    saveButton.disabled = !repositorySelect.value;
  } catch (error) {
    repositorySelect.replaceChildren();
    const option = document.createElement("option");
    option.value = "";
    option.textContent = t("Сначала подключи GitHub App");
    repositorySelect.append(option);
    repositorySelect.disabled = true;
    repositoriesLoaded = false;
    const message = callableError(error);
    setAppStatus(message, message.includes("пока не развёрнут") ? "warning" : "warning");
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

appInstallButton.addEventListener("click", async () => {
  if (!activeUser) return;
  appInstallButton.disabled = true;
  setAppStatus("Готовим безопасное подключение GitHub App…");
  try {
    const response = await createInstallUrl({});
    if (!response.data?.url) throw new Error("Сервер не вернул ссылку установки.");
    window.location.assign(response.data.url);
  } catch (error) {
    setAppStatus(callableError(error), "error");
    appInstallButton.disabled = false;
  }
});

repositorySelect.addEventListener("change", () => {
  saveButton.disabled = !activeUser || !repositorySelect.value;
});

saveButton.addEventListener("click", async () => {
  if (!activeUser || !repositorySelect.value) return;
  saveButton.disabled = true;
  saveButton.textContent = t("Сохраняем…");
  setAppStatus("Проверяем репозиторий и сохраняем метаданные…");
  try {
    const response = await saveMetadata({
      repository: repositorySelect.value,
      name: nameInput.value,
      description: descriptionInput.value,
      genre: genreInput.value,
      version: versionInput.value
    });
    setAppStatus("Метаданные сохранены. Коммит создан.", "connected", response.data.commitUrl);
  } catch (error) {
    setAppStatus(callableError(error), "error");
  } finally {
    saveButton.textContent = t("Сохранить в GitHub");
    saveButton.disabled = !repositorySelect.value;
  }
});

onAuthStateChanged(auth, user => {
  activeUser = user;
  renderGitHub(user);
  if (user) {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("github_app");
    if (result) {
      params.delete("github_app");
      history.replaceState({}, "", window.location.pathname + (params.toString() ? "?" + params : "") + window.location.hash);
      if (result === "connected") setAppStatus("GitHub App успешно установлен. Загружаем репозитории…", "connected");
      else setAppStatus("Не удалось завершить установку GitHub App. Попробуй ещё раз.", "error");
    }
    loadRepositories();
  } else {
    repositorySelect.disabled = true;
    setAppStatus("Войди в NEXORA, чтобы подключить GitHub App.", "warning");
  }
});
