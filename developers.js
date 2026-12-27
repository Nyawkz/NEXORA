import { onAuthStateChanged, GithubAuthProvider, linkWithPopup, reauthenticateWithPopup, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { auth, db } from "./firebase-client.js";

const connectButton = document.querySelector("#github-connect");
const status = document.querySelector("#github-status");
const repositorySelect = document.querySelector("#github-repository");
const saveButton = document.querySelector("#github-game-save");
const addButton = document.querySelector("#github-game-add");
const nameInput = document.querySelector("#github-game-name");
const descriptionInput = document.querySelector("#github-game-description");
const genreInput = document.querySelector("#github-game-genre");
const versionInput = document.querySelector("#github-game-version");
const launchInput = document.querySelector("#github-game-launch-url");
const buildFileInput = document.querySelector("#github-build-file");
const buildFileInfo = document.querySelector("#github-build-file-info");
const buildUploadButton = document.querySelector("#github-build-upload");
const buildStatus = document.querySelector("#github-build-status");
const MAX_BUILD_BYTES = 250 * 1024 * 1024;
const API_URL = "https://br-mute-wave-bhishee2-nexoraapi.compute.c-10.eu-central-1.aws.neon.tech";
const DESKTOP_BRIDGE = "http://127.0.0.1:43821";
const desktopParams = new URLSearchParams(window.location.search);
const desktopGithubConnect = desktopParams.get("desktopGithubConnect") === "1";
let desktopHandoffReady = !desktopParams.has("desktop_login");

async function syncDesktopSessionToWindows(user, githubAccessToken) {
  const refreshToken = user.stsTokenManager?.refreshToken || user._delegate?.stsTokenManager?.refreshToken;
  if (!refreshToken) throw new Error("Не удалось получить Firebase refresh token для Windows-приложения.");
  let sessionId = sessionStorage.getItem("nexoraDesktopSessionId");
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    sessionStorage.setItem("nexoraDesktopSessionId", sessionId);
  }
  const challengeResponse = await fetch(DESKTOP_BRIDGE + "/challenge", {
    method: "GET", mode: "cors", cache: "no-store", credentials: "omit"
  });
  if (!challengeResponse.ok) throw new Error("NEXORA для Windows не запущена или недоступна.");
  const challengeData = await challengeResponse.json();
  if (!challengeData.challenge) throw new Error("Не удалось открыть защищённый канал к Windows-приложению.");
  const response = await fetch(DESKTOP_BRIDGE + "/auth", {
    method: "POST", mode: "cors", cache: "no-store", credentials: "omit",
    headers: { "Content-Type": "application/json", "X-Nexora-Challenge": challengeData.challenge },
    body: JSON.stringify({ refreshToken, sessionId, githubToken: githubAccessToken })
  });
  if (!response.ok) throw new Error("Windows-приложение отклонило передачу авторизации (" + response.status + ").");
}

async function consumeDesktopLoginHandoff() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("desktop_login");
  if (!code) return;
  try {
    setStatus("Подключаем аккаунт NEXORA к Windows-приложению…");
    const response = await fetch("https://europe-west1-nexora-15a7f.cloudfunctions.net/exchangeDesktopLoginHandoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { code } }),
      cache: "no-store", credentials: "omit"
    });
    const payload = await response.json().catch(() => ({}));
    const customToken = payload.result?.customToken || payload.data?.customToken;
    if (!response.ok || !customToken)
      throw new Error(payload.error?.message || "Одноразовая ссылка входа истекла. Повтори подключение из приложения.");
    await signInWithCustomToken(auth, customToken);
    desktopHandoffReady = true;
    params.delete("desktop_login");
    window.history.replaceState({}, document.title,
      window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash);
  } catch (error) {
    desktopHandoffReady = false;
    setStatus("Не удалось синхронизировать аккаунт: " + (error.message || ""), "error");
  }
}
void consumeDesktopLoginHandoff();
let activeUser = null;
let repositories = [];

const t = value => window.NexoraI18n?.t(value) ?? value;
const githubToken = () => sessionStorage.getItem("nexoraGithubOAuthToken") || "";

function setStatus(message, kind = "", link = "") {
  status.replaceChildren(document.createTextNode(t(message)));
  status.className = "integration-status" + (kind ? " " + kind : "");
  if (link) {
    const a = document.createElement("a");
    a.href = link; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.className = "github-commit-link"; a.textContent = t("Открыть коммит");
    status.append(a);
  }
}
function setBuildStatus(message, kind = "", links = []) {
  buildStatus.replaceChildren(document.createTextNode(t(message)));
  buildStatus.className = "integration-status" + (kind ? " " + kind : "");
  for (const item of links) {
    const a = document.createElement("a");
    a.href = item.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.className = "github-commit-link"; a.textContent = t(item.label);
    buildStatus.append(a);
  }
}
function providerLinked(user) {
  return Boolean(user?.providerData?.some(item => item.providerId === "github.com"));
}
async function apiRequest(path, { method = "GET", body, file } = {}) {
  if (!activeUser) throw new Error("Сначала войди в NEXORA.");
  const token = githubToken();
  if (!token) throw new Error("GitHub не подключён в этой сессии. Нажми «Подключить GitHub».");
  const headers = {
    Authorization: "Bearer " + await activeUser.getIdToken(),
    "X-GitHub-Token": token
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (file) headers["Content-Type"] = "application/octet-stream";
  const response = await fetch(API_URL + path, {
    method, headers, body: file || (body === undefined ? undefined : JSON.stringify(body)),
    cache: "no-store", credentials: "omit"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Запрос к NEXORA API завершился ошибкой (" + response.status + ").");
  return data;
}
function renderControls() {
  const hasRepo = Boolean(activeUser && repositorySelect.value);
  saveButton.disabled = !hasRepo;
  addButton.disabled = !hasRepo;
  updateBuildControls();
}
function updateBuildControls() {
  const file = buildFileInput.files?.[0];
  const ready = Boolean(activeUser && githubToken() && repositorySelect.value && file && nameInput.value.trim() && versionInput.value.trim());
  buildUploadButton.disabled = !ready;
  buildFileInfo.textContent = file ? file.name + " · " + (file.size / 1024 / 1024).toFixed(1) + " МБ" : "Файл не выбран";
}
async function loadRepositories() {
  try {
    setStatus("Загружаем репозитории GitHub…");
    const data = await apiRequest("/github/repositories");
    repositories = data.repositories || [];
    repositorySelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = repositories.length ? t("Выбери репозиторий") : t("Репозитории не найдены");
    repositorySelect.append(placeholder);
    for (const repo of repositories) {
      const option = document.createElement("option");
      option.value = repo.fullName;
      option.textContent = repo.fullName + (repo.private ? " · private" : "");
      repositorySelect.append(option);
    }
    repositorySelect.disabled = repositories.length === 0;
    setStatus("GitHub подключён: " + data.account + ". Репозиториев: " + repositories.length + ".", "connected");
    renderControls();
  } catch (error) {
    repositorySelect.disabled = true;
    setStatus(error.message, "warning");
    renderControls();
  }
}
async function connectGitHub() {
  if (!activeUser) return;
  connectButton.disabled = true;
  setStatus("Открываем безопасную авторизацию GitHub…");
  try {
    const provider = new GithubAuthProvider();
    provider.addScope("repo");
    provider.addScope("read:user");
    provider.addScope("user:email");
    const result = providerLinked(activeUser)
      ? await reauthenticateWithPopup(activeUser, provider)
      : await linkWithPopup(activeUser, provider);
    activeUser = result.user;
    const credential = GithubAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) throw new Error("GitHub не вернул OAuth-токен. Проверь настройки GitHub provider в Firebase.");
    sessionStorage.setItem("nexoraGithubOAuthToken", credential.accessToken);
    window.dispatchEvent(new Event("nexora-github-token-updated"));
    if (desktopGithubConnect) {
      setStatus("Передаём авторизацию в NEXORA для Windows…");
      await syncDesktopSessionToWindows(activeUser, credential.accessToken);
      setStatus("GitHub подключён. Возвращайся в приложение NEXORA для Windows.", "connected");
      window.setTimeout(() => window.close(), 900);
      return;
    }
    await loadRepositories();
  } catch (error) {
    console.error("NEXORA GitHub OAuth failed:", error);
    const message = error.code === "auth/operation-not-allowed"
      ? "GitHub provider не включён в Firebase Authentication."
      : error.code === "auth/unauthorized-domain"
        ? "Добавь nyawkz.github.io в Authorized domains Firebase."
        : error.code === "auth/popup-closed-by-user"
          ? "Окно авторизации закрыто."
          : error.code === "auth/provider-already-linked"
            ? "GitHub уже привязан. Повтори подключение, чтобы выдать разрешение repo."
            : error.message || "Не удалось подключить GitHub.";
    setStatus(message, "error");
  } finally {
    connectButton.disabled = false;
  }
}
connectButton.addEventListener("click", connectGitHub);
if (desktopGithubConnect) {
  const waitForUser = () => {
    if (desktopHandoffReady && activeUser) {
      connectGitHub();
      return;
    }
    window.setTimeout(waitForUser, 250);
  };
  waitForUser();
}
repositorySelect.addEventListener("change", renderControls);
for (const input of [nameInput, versionInput, launchInput]) input.addEventListener("input", renderControls);
buildFileInput.addEventListener("change", updateBuildControls);

saveButton.addEventListener("click", async () => {
  if (!activeUser || !repositorySelect.value) return;
  saveButton.disabled = true;
  saveButton.textContent = t("Сохраняем…");
  try {
    const result = await apiRequest("/github/game-metadata", {
      method: "POST",
      body: {
        repository: repositorySelect.value,
        name: nameInput.value.trim(),
        description: descriptionInput.value.trim(),
        genre: genreInput.value.trim(),
        version: versionInput.value.trim(),
        launchUrl: launchInput.value.trim()
      }
    });
    setStatus("Metadata сохранена в " + result.path + ".", "connected", result.commitUrl);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    saveButton.textContent = t("Сохранить Metadata");
    renderControls();
  }
});

addButton.addEventListener("click", async () => {
  if (!activeUser || !repositorySelect.value) return;
  addButton.disabled = true;
  addButton.textContent = t("Импортируем…");
  try {
    const data = await apiRequest("/github/game?repository=" + encodeURIComponent(repositorySelect.value));
    const game = data.metadata;
    if (!game.launchUrl) throw new Error("В Metadata не указана launchUrl. Добавь HTTPS-ссылку на веб-сборку игры.");
    const id = "github-" + btoa(data.repository).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
    const storageKey = "nexoraInstalledGames:" + activeUser.uid;
    const savedGames = JSON.parse(localStorage.getItem(storageKey) || "[]");
    const existingIndex = savedGames.findIndex(item => item.sourceRepository === data.repository);
    const installedGame = {
      id,
      title: game.name || data.repository.split("/").pop(),
      developer: data.repository.split("/")[0],
      version: game.version || "1.0.0",
      installedVersion: game.version || "1.0.0",
      latestVersion: game.version || "1.0.0",
      launchUrl: game.launchUrl,
      sourceRepository: data.repository,
      description: game.description || "",
      genre: game.genre || "",
      importedAt: new Date().toISOString()
    };
    if (existingIndex >= 0) savedGames[existingIndex] = installedGame;
    else savedGames.push(installedGame);
    localStorage.setItem(storageKey, JSON.stringify(savedGames));
    window.dispatchEvent(new CustomEvent("nexora-installed-games-changed"));
    setStatus("Игра добавлена в твою библиотеку NEXORA.", "connected");
    addButton.textContent = t("Добавлено в NEXORA");
  } catch (error) {
    setStatus(error.message, "error");
    addButton.textContent = t("Добавить в NEXORA");
    renderControls();
  }
});

buildUploadButton.addEventListener("click", async () => {
  const file = buildFileInput.files?.[0];
  if (!activeUser || !repositorySelect.value || !file) return;
  if (file.size <= 0 || file.size > MAX_BUILD_BYTES) return setBuildStatus("Файл пустой или превышает лимит 250 МБ.", "error");
  if (!/\.(zip|7z|exe|msi|apk|dmg|tar\.gz)$/i.test(file.name)) return setBuildStatus("Формат файла не поддерживается.", "error");
  const params = new URLSearchParams({
    repository: repositorySelect.value, name: nameInput.value.trim(),
    version: versionInput.value.trim(), filename: file.name
  });
  buildUploadButton.disabled = true;
  buildUploadButton.textContent = t("Загружаем…");
  setBuildStatus("Публикуем сборку…");
  try {
    const data = await apiRequest("/github/game-build?" + params.toString(), { method: "POST", file });
    setBuildStatus("Сборка " + data.version + " опубликована. Manifest обновлён.", "connected", [
      { url: data.downloadUrl, label: "Скачать сборку" },
      { url: data.commitUrl, label: "Открыть коммит" }
    ]);
    buildFileInput.value = "";
  } catch (error) {
    setBuildStatus(error.message, "error");
  } finally {
    buildUploadButton.textContent = t("Загрузить и опубликовать");
    updateBuildControls();
  }
});

repositorySelect.disabled = true;
onAuthStateChanged(auth, async user => {
  activeUser = user;
  connectButton.disabled = !user;
  if (!user) {
    sessionStorage.removeItem("nexoraGithubOAuthToken");
    setStatus("Сначала войди в аккаунт NEXORA.", "warning");
    repositorySelect.disabled = true;
    renderControls();
    return;
  }
  if (githubToken()) await loadRepositories();
  else setStatus(providerLinked(user)
    ? "Нажми «Подключить GitHub», чтобы выдать доступ к репозиториям."
    : "Подключи GitHub, чтобы выбрать репозитории.", "warning");
  renderControls();
});
