import { access, readFile } from "node:fs/promises";

const required = [
  "index.html", "about/index.html", "download/index.html",
  "styles.css", "app.js", "manifest.json", "sw.js", ".nojekyll",
  "assets/nexora-mark.svg", "package-lock.json"
];
for (const file of required) await access(file);

const root = await readFile("index.html", "utf8");
const about = await readFile("about/index.html", "utf8");
const download = await readFile("download/index.html", "utf8");
const app = await readFile("app.js", "utf8");
for (const marker of ['href="./about/"', 'href="./download/"', 'rel="manifest"', 'aria-label="Основная навигация"']) {
  if (!root.includes(marker)) throw new Error(`Missing root navigation element: ${marker}`);
}
for (const marker of ['id="screens"', 'href="../download/"', 'rel="manifest"']) {
  if (!about.includes(marker)) throw new Error(`Missing about page element: ${marker}`);
}
if (about.includes('class="download-section"') || about.includes('id="download-button"')) throw new Error("Download content must live only on /download.");
for (const marker of ['id="download-button"', 'id="download-status"', 'rel="manifest"']) {
  if (!download.includes(marker)) throw new Error(`Missing download page element: ${marker}`);
}
if (!app.includes('navigator.serviceWorker.register(new URL("./sw.js", APP_SCRIPT_URL)')) {
  throw new Error("Service worker registration must resolve from the shared root app.js.");
}
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
if (manifest.start_url !== "./" || manifest.scope !== "./") throw new Error("PWA paths must be relative for GitHub Pages.");
console.log("NEXORA website validation passed.");

const account = await readFile("account/index.html", "utf8");
const authSource = await readFile("auth.js", "utf8");
for (const marker of ['href="../account/"', 'id="email-form"', 'id="google-button"', 'type="module"']) {
  if (!account.includes(marker)) throw new Error(`Missing account page element: ${marker}`);
}
for (const marker of ['createUserWithEmailAndPassword', 'signInWithEmailAndPassword', 'signInWithPopup', 'sendPasswordResetEmail']) {
  if (!authSource.includes(marker)) throw new Error(`Missing Firebase auth feature: ${marker}`);
}
console.log("NEXORA Firebase account validation passed.");

if (!authSource.includes('http://127.0.0.1:43821') ||
    !authSource.includes('X-Nexora-Challenge') ||
    !authSource.includes('stsTokenManager')) {
  throw new Error("Missing secure local Windows session handoff.");
}
if (!account.includes('id="desktop-sync-status"')) {
  throw new Error("Missing Windows account sync status.");
}
console.log("NEXORA Windows session handoff validation passed.");
