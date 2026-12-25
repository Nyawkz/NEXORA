import { onAuthStateChanged, GithubAuthProvider, linkWithPopup } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { auth } from "./firebase-client.js";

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
const buildFileInput = document.querySelector("#github-build-file");
const buildFileInfo = document.querySelector("#github-build-file-info");
const buildUploadButton = document.querySelector("#github-build-upload");
const buildStatus = document.querySelector("#github-build-status");
const MAX_BUILD_BYTES = 250 * 1024 * 1024;
let activeUser = null;
let repositoriesLoaded = false;

const t = value => window.NexoraI18n?.t(value) ?? value;
const API_URL = "https://br-mute-wave-bhishee2-nexoraapi.compute.c-10.eu-central-1.aws.neon.tech";
async function apiRequest(path, { method = "GET", body } = {}) {
  if (!activeUser) throw Object.assign(new Error("Сначала войди в NEXORA."), { code: "unauthenticated" });
  const headers = { Authorization: "Bearer " + await activeUser.getIdToken() };
  const connection = localStorage.getItem("nexoraGithubAppConnection");
  if (connection) headers["X-Nexora-Connection"] = connection;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(API_URL + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store", credentials: "omit"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = response.status === 401 ? "unauthenticated"
      : response.status === 412 ? "failed-precondition"
      : response.status === 403 ? "permission-denied"
      : response.status === 404 ? "not-found" : "internal";
    throw Object.assign(new Error(data.error || "Не удалось выполнить запрос к NEXORA API."), { code });
  }
  return { data };
}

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
  updateBuildControls();
}
function updateBuildControls() {
  const file = buildFileInput.files?.[0];
  const ready = Boolean(activeUser && repositorySelect.value && file && nameInput.value.trim() && versionInput.value.trim());
  buildUploadButton.disabled = !ready;
  if (file) buildFileInfo.textContent = file.name + " · " + (file.size / 1024 / 1024).toFixed(1) + " МБ";
  else buildFileInfo.textContent = "Файл не выбран";
}
function setBuildStatus(message, kind = "", links = []) {
  buildStatus.replaceChildren(document.createTextNode(t(message)));
  buildStatus.className = "integration-status" + (kind ? " " + kind : "");
  for (const item of links) {
    const link = document.createElement("a");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "github-commit-link";
    link.textContent = t(item.label);
    buildStatus.append(link);
  }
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
    const response = await apiRequest("/github/repositories");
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
      ? "GitHub App подключён."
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
    const response = await apiRequest("/github/install-url", { method: "POST", body: {} });
    if (!response.data?.url) throw new Error("Сервер не вернул ссылку установки.");
    window.location.assign(response.data.url);
  } catch (error) {
    setAppStatus(callableError(error), "error");
    appInstallButton.disabled = false;
  }
});

repositorySelect.addEventListener("change", () => {
  saveButton.disabled = !activeUser || !repositorySelect.value;
  updateBuildControls();
});
for (const input of [nameInput, versionInput]) input.addEventListener("input", updateBuildControls);
buildFileInput.addEventListener("change", updateBuildControls);

buildUploadButton.addEventListener("click", async () => {
  const file = buildFileInput.files?.[0];
  if (!activeUser || !repositorySelect.value || !file) return;
  if (file.size <= 0 || file.size > MAX_BUILD_BYTES) {
    setBuildStatus("Файл пустой или превышает лимит 250 МБ.", "error");
    return;
  }
  if (!/\\.(zip|7z|exe|msi|apk|dmg|tar\\.gz)$/i.test(file.name)) {
    setBuildStatus("Формат не поддерживается. Используй ZIP, 7Z, EXE, MSI, APK, DMG или TAR.GZ.", "error");
    return;
  }
  const params = new URLSearchParams({
    repository: repositorySelect.value,
    name: nameInput.value.trim(),
    version: versionInput.value.trim(),
    filename: file.name
  });
  buildUploadButton.disabled = true;
  buildUploadButton.textContent = t("Загружаем…");
  setBuildStatus("Загружаем сборку в защищённое хранилище NEXORA. Не закрывай страницу…");
  try {
    const headers = {
      Authorization: "Bearer " + await activeUser.getIdToken(),
      "Content-Type": "application/octet-stream"
    };
    const connection = localStorage.getItem("nexoraGithubAppConnection");
    if (connection) headers["X-Nexora-Connection"] = connection;
    const response = await fetch(API_URL + "/github/game-build?" + params.toString(), {
      method: "POST", headers, body: file, cache: "no-store", credentials: "omit"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = response.status === 401 ? "unauthenticated" : response.status === 412 ? "failed-precondition" : response.status === 403 ? "permission-denied" : "internal";
      throw Object.assign(new Error(data.error || "Не удалось опубликовать сборку."), { code });
    }
    setBuildStatus("Сборка " + data.version + " опубликована. Ссылка сохранена в " + data.manifestPath + ".", "connected", [
      { url: data.downloadUrl, label: "Скачать сборку" },
      { url: data.commitUrl, label: "Открыть коммит" }
    ]);
    buildFileInput.value = "";
    updateBuildControls();
  } catch (error) {
    setBuildStatus(callableError(error), "error");
  } finally {
    buildUploadButton.textContent = t("Загрузить и опубликовать");
    updateBuildControls();
  }
});

saveButton.addEventListener("click", async () => {
  if (!activeUser || !repositorySelect.value) return;
  saveButton.disabled = true;
  saveButton.textContent = t("Сохраняем…");
  setAppStatus("Проверяем репозиторий и сохраняем метаданные…");
  try {
    const response = await apiRequest("/github/game-metadata", { method: "POST", body: {
      repository: repositorySelect.value,
      name: nameInput.value,
      description: descriptionInput.value,
      genre: genreInput.value,
      version: versionInput.value
    } });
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
    const params = new URLSearchParams(window.location.hash.slice(1));
    const result = params.get("github_app");
    const connection = params.get("connection");
    if (connection) localStorage.setItem("nexoraGithubAppConnection", connection);
    if (result) {
      history.replaceState({}, "", window.location.pathname + window.location.search);
      if (result === "connected") setAppStatus("GitHub App успешно установлен. Загружаем репозитории…", "connected");
      else setAppStatus("Не удалось завершить установку GitHub App. Попробуй ещё раз.", "error");
    }
    loadRepositories();
  } else {
    repositorySelect.disabled = true;
    setAppStatus("Войди в NEXORA, чтобы подключить GitHub App.", "warning");
  }
});
