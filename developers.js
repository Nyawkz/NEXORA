import { onAuthStateChanged, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-functions.js";
import { auth } from "./firebase-client.js";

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
const cloudFunctions = getFunctions(auth.app, "europe-west1");
const callFunction = (name, data = {}) => httpsCallable(cloudFunctions, name)(data);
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
  if (code.includes("internal")) return "Внутренняя ошибка Cloud Functions. Проверь публикацию функций NEXORA и настройки секретов GitHub App.";
  return error?.message || "Не удалось выполнить запрос к GitHub.";
}
async function loadRepositories() {
  if (!activeUser) return false;
  setAppStatus("Проверяем доступные репозитории…");
  try {
    const response = await callFunction("listGitHubAppRepositories");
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
    return true;
  } catch (error) {
    repositorySelect.replaceChildren();
    const option = document.createElement("option");
    option.value = "";
    option.textContent = t("Сначала подключи GitHub App");
    repositorySelect.append(option);
    repositorySelect.disabled = true;
    repositoriesLoaded = false;
    const message = callableError(error);
    setAppStatus(message, "warning");
    return false;
  }
}

async function startGitHubAppInstall() {
  if (!activeUser) return;
  appInstallButton.disabled = true;
  setAppStatus("Готовим безопасное подключение GitHub App…");
  try {
    const response = await callFunction("createGitHubAppInstallUrl");
    if (!response.data?.url) throw new Error("Сервер не вернул ссылку установки.");
    window.location.assign(response.data.url);
  } catch (error) {
    setAppStatus(callableError(error), "error");
    appInstallButton.disabled = false;
  }
}

appInstallButton.addEventListener("click", startGitHubAppInstall);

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
  if (!/\.(zip|7z|exe|msi|apk|dmg|tar\.gz)$/i.test(file.name)) {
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
    const response = await callFunction("saveGitHubGameMetadata", {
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

let desktopHandoffError = "";
const pageParams = new URLSearchParams(window.location.search);
const autoConnectGitHubApp = pageParams.get("connect") === "github-app";

if (pageParams.has("desktop_login")) {
  const code = pageParams.get("desktop_login") || "";
  try {
    setAppStatus("Подключаем сайт к аккаунту NEXORA из приложения…");
    const response = await callFunction("exchangeDesktopLoginHandoff", { code });
    if (!response.data?.customToken) throw new Error("Сервер не вернул токен входа.");
    await signInWithCustomToken(auth, response.data.customToken);
    pageParams.delete("desktop_login");
    const nextUrl = pageParams.toString()
      ? window.location.pathname + "?" + pageParams.toString()
      : window.location.pathname;
    history.replaceState({}, "", nextUrl);
  } catch (error) {
    desktopHandoffError = callableError(error);
    setAppStatus(desktopHandoffError, "error");
  }
}

onAuthStateChanged(auth, async user => {
  activeUser = user;
  renderGitHub(user);
  if (user) {
    const connected = await loadRepositories();
    if (autoConnectGitHubApp) {
      pageParams.delete("connect");
      const nextUrl = pageParams.toString()
        ? window.location.pathname + "?" + pageParams.toString()
        : window.location.pathname;
      history.replaceState({}, "", nextUrl);
      if (!connected) await startGitHubAppInstall();
    }
  } else {
    repositorySelect.disabled = true;
    if (!desktopHandoffError)
      setAppStatus("Войди в NEXORA, чтобы подключить GitHub App.", "warning");
  }
});
