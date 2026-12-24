const RELEASES_API = "https://api.github.com/repos/Nyawkz/nexora-web/releases/latest";
const APP_SCRIPT_URL = document.currentScript?.src || new URL("../app.js", location.href).href;
const button = document.querySelector("#download-button");
const subtitle = document.querySelector("#download-subtitle");
const statusLine = document.querySelector("#download-status");

async function resolveLatestBuild() {
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store"
    });
    if (response.status === 404) throw new Error("Первая публичная версия ещё не опубликована.");
    if (!response.ok) throw new Error("Не удалось получить информацию о сборке.");
    const release = await response.json();
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const installer = assets.find(item => /^Nexora-Setup\.exe$/i.test(item.name))
      || assets.find(item => /NEXORA.*Setup\.exe$/i.test(item.name));
    if (!installer?.browser_download_url) {
      throw new Error("В последнем релизе нет установщика NEXORA.");
    }

    button.href = installer.browser_download_url;
    button.dataset.ready = "true";
    subtitle.textContent = `Windows · x64 · ${release.tag_name || "Последняя версия"}`;
    statusLine.classList.add("is-ready");
    statusLine.innerHTML = '<span class="status-dot"></span>Последний установщик доступен для скачивания';
  } catch (error) {
    button.href = "https://github.com/Nyawkz/nexora-web/releases";
    button.dataset.ready = "false";
    subtitle.textContent = "Windows · x64 · Проверить релизы";
    statusLine.classList.add("is-error");
    statusLine.textContent = error.message || "Загрузка временно недоступна.";
  }
}

button.addEventListener("click", event => {
  if (button.dataset.ready !== "true") {
    event.preventDefault();
    window.location.href = "https://github.com/Nyawkz/nexora-web/releases";
  }
});

resolveLatestBuild();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(new URL("./sw.js", APP_SCRIPT_URL), { scope: new URL("./", APP_SCRIPT_URL).pathname }).catch(() => {});
  });
}