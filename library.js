import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { collection, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { auth, db } from "./firebase-client.js";

const state = document.querySelector("#library-state");
const grid = document.querySelector("#library-grid");
const count = document.querySelector("#library-count");
const sync = document.querySelector("#library-sync");
const API_URL = "https://br-mute-wave-bhishee2-nexoraapi.compute.c-10.eu-central-1.aws.neon.tech";
let stopListening = null;
let purchased = [];
let installed = [];
let activeUser = null;
const t = value => window.NexoraI18n?.t(value) ?? value;
const storageKey = () => activeUser ? "nexoraInstalledGames:" + activeUser.uid : "";

function showState(title, copy, symbol = "◈") {
  state.hidden = false;
  state.replaceChildren();
  const mark = document.createElement("div"); mark.className = "state-symbol"; mark.textContent = symbol;
  const h = document.createElement("h2"); h.textContent = t(title);
  const p = document.createElement("p"); p.textContent = t(copy);
  state.append(mark, h, p);
  grid.replaceChildren();
  count.textContent = "0";
}
function safeUrl(value) {
  try { const url = new URL(value); return url.protocol === "https:" ? url.href : ""; }
  catch { return ""; }
}
function compareVersions(left, right) {
  const parse = value => String(value || "0").split(/[+-]/)[0].split(".").map(part => Number.parseInt(part, 10) || 0);
  const a = parse(left), b = parse(right);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] || 0) > (b[i] || 0)) return 1;
    if ((a[i] || 0) < (b[i] || 0)) return -1;
  }
  return 0;
}
function loadInstalled() {
  try { installed = JSON.parse(localStorage.getItem(storageKey()) || "[]"); }
  catch { installed = []; }
  if (!Array.isArray(installed)) installed = [];
}
function saveInstalled() {
  localStorage.setItem(storageKey(), JSON.stringify(installed));
}
async function requestLatest(repository) {
  const githubToken = sessionStorage.getItem("nexoraGithubOAuthToken");
  if (!githubToken || !activeUser) return null;
  const response = await fetch(API_URL + "/github/game?repository=" + encodeURIComponent(repository), {
    headers: {
      Authorization: "Bearer " + await activeUser.getIdToken(),
      "X-GitHub-Token": githubToken
    },
    cache: "no-store",
    credentials: "omit"
  });
  if (!response.ok) return null;
  return response.json();
}
function render() {
  const entries = [
    ...purchased.map(item => ({ ...item.data(), id: item.id, source: "purchase" })),
    ...installed.map(item => ({ ...item, source: "installed" }))
  ];
  state.hidden = entries.length > 0;
  grid.replaceChildren();
  count.textContent = String(entries.length);
  sync.textContent = t("Синхронизировано");
  if (!entries.length) {
    showState("Пока здесь пусто", "Добавленные через GitHub игры появятся здесь. Открой раздел разработчика, чтобы импортировать первый проект.", "＋");
    return;
  }
  for (const game of entries) {
    const card = document.createElement("article");
    card.className = "library-game-card";
    const cover = document.createElement("div");
    cover.className = "library-game-cover";
    const coverUrl = safeUrl(game.coverUrl);
    if (coverUrl) {
      const img = document.createElement("img"); img.src = coverUrl; img.alt = ""; img.loading = "lazy"; cover.append(img);
    } else {
      const fallback = document.createElement("span"); fallback.textContent = "N"; cover.append(fallback);
    }
    const body = document.createElement("div"); body.className = "library-game-body";
    const title = document.createElement("h2"); title.textContent = typeof game.title === "string" ? game.title : "Без названия";
    const dev = document.createElement("p"); dev.className = "library-game-developer"; dev.textContent = game.sourceRepository || game.developer || "NEXORA";
    const meta = document.createElement("div"); meta.className = "library-game-meta";
    meta.textContent = game.installedVersion ? "Установлена версия " + game.installedVersion : (game.version ? "Версия " + game.version : "В коллекции NEXORA");
    body.append(title, dev, meta);
    const launch = safeUrl(game.launchUrl);
    if (launch) {
      const a = document.createElement("a"); a.className = "library-game-action"; a.href = launch;
      a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Играть ↗"; body.append(a);
    }
    if (game.source === "installed" && game.sourceRepository) {
      const update = document.createElement("button");
      update.className = "library-game-action";
      update.type = "button";
      update.textContent = "Проверяем обновления…";
      update.disabled = true;
      body.append(update);
      checkForUpdate(game, update, meta);
    }
    card.append(cover, body);
    grid.append(card);
  }
}
async function checkForUpdate(game, button, meta) {
  const token = sessionStorage.getItem("nexoraGithubOAuthToken");
  if (!token) {
    button.disabled = false;
    button.textContent = "Подключить GitHub для обновлений";
    button.addEventListener("click", () => { window.location.href = "../developers/"; }, { once: true });
    return;
  }
  try {
    const latest = await requestLatest(game.sourceRepository);
    if (!latest?.metadata?.version) throw new Error("metadata unavailable");
    const remoteVersion = latest.metadata.version;
    if (compareVersions(remoteVersion, game.installedVersion) > 0) {
      meta.textContent = "Доступна версия " + remoteVersion;
      button.disabled = false;
      button.textContent = "Обновить";
      button.addEventListener("click", () => {
        button.disabled = true;
        button.textContent = "Обновляем…";
        const index = installed.findIndex(item => item.sourceRepository === game.sourceRepository);
        if (index < 0) return;
        const fresh = latest.metadata;
        installed[index] = {
          ...installed[index],
          title: fresh.name || game.title,
          version: remoteVersion,
          installedVersion: remoteVersion,
          latestVersion: remoteVersion,
          launchUrl: fresh.launchUrl || game.launchUrl,
          description: fresh.description || "",
          genre: fresh.genre || ""
        };
        saveInstalled();
        render();
      }, { once: true });
    } else {
      button.textContent = "Актуальная версия";
      button.disabled = true;
      meta.textContent = "Установлена последняя версия " + (game.installedVersion || remoteVersion);
    }
  } catch (error) {
    console.warn("NEXORA update check failed:", game.sourceRepository, error);
    button.textContent = "Не удалось проверить";
    button.disabled = false;
    button.addEventListener("click", () => checkForUpdate(game, button, meta), { once: true });
  }
}
function refreshLocalGames() {
  loadInstalled();
  render();
}
window.addEventListener("nexora-installed-games-changed", refreshLocalGames);
window.addEventListener("storage", event => {
  if (event.key === storageKey()) refreshLocalGames();
});
onAuthStateChanged(auth, user => {
  if (stopListening) { stopListening(); stopListening = null; }
  activeUser = user;
  purchased = [];
  installed = [];
  if (!user) {
    sync.textContent = t("Не выполнен вход");
    showState("Войди в аккаунт NEXORA", "Твоя библиотека привязана к аккаунту и синхронизируется между устройствами.", "◎");
    const a = document.createElement("a"); a.className = "state-action"; a.href = "../account/"; a.textContent = t("Перейти к аккаунту"); state.append(a);
    return;
  }
  loadInstalled();
  sync.textContent = t("Подключаем библиотеку…");
  showState("Загружаем библиотеку", "Получаем список игр твоего аккаунта.");
  const gamesQuery = query(collection(db, "users", user.uid, "library"), orderBy("acquiredAt", "desc"));
  stopListening = onSnapshot(gamesQuery, snapshot => {
    purchased = snapshot.docs;
    render();
  }, error => {
    console.error("NEXORA purchased library sync failed:", error);
    sync.textContent = t("Ошибка синхронизации");
    render();
  });
  render();
});
