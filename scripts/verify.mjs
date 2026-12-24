import { access, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const required = [
  "index.html", "about/index.html", "download/index.html", "library/index.html", "developers/index.html",
  "styles.css", "app.js", "manifest.json", "sw.js", ".nojekyll",
  "assets/nexora-mark.svg", "assets/nexora-app-icon.svg", "assets/github-mark.svg", "package-lock.json",
  "firebase-client.js", "site-i18n.js", "site-session.js", "library.js", "developers.js", "github-api-config.js", "firestore.rules", "FIREBASE_GITHUB_SETUP.md", "workers/github-app/src/index.js", "workers/github-app/schema.sql", "workers/github-app/migrations/0002_developer_games.sql", "workers/github-app/wrangler.toml", "workers/github-app/README.md", "developers/add/index.html", "creator.js", "game/index.html", "game.js"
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
if (!manifest.icons?.some(icon => icon.src === "./assets/nexora-app-icon.svg")) throw new Error("PWA must use the branded NEXORA application icon.");
console.log("NEXORA website validation passed.");

const account = await readFile("account/index.html", "utf8");
const authSource = await readFile("auth.js", "utf8");
const i18nSource = await readFile("site-i18n.js", "utf8");
const sessionSource = await readFile("site-session.js", "utf8");
const firebaseSource = await readFile("firebase-client.js", "utf8");
for (const marker of ['href="./"', 'id="email-form"', 'id="google-button"', 'type="module"']) {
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
if (account.includes('id="windows-password-panel"') || account.includes('id="set-windows-password"')) {
  throw new Error("The signed-in account page must not ask users to set a Windows password.");
}
if (!account.includes('id="language-picker"') || !i18nSource.includes('zh:') || !i18nSource.includes('ar:')) {
  throw new Error("Missing six-language website selector.");
}
if (!sessionSource.includes('onAuthStateChanged') || !sessionSource.includes('site-session-chip')) {
  throw new Error("Missing shared signed-in website state.");
}
if (!firebaseSource.includes('export const auth')) {
  throw new Error("Missing shared Firebase client.");
}
for (const page of [root, about, download]) {
  if (!page.includes('id="language-picker"') ||
      !page.includes('id="site-session-chip"') ||
      !page.includes('site-session.js')) {
    throw new Error("A public page is missing the language selector or account state UI.");
  }
}
console.log("NEXORA six-language and account-state validation passed.");
console.log("NEXORA Windows session handoff validation passed.");

const libraryPage = await readFile("library/index.html", "utf8");
const developersPage = await readFile("developers/index.html", "utf8");
const librarySource = await readFile("library.js", "utf8");
const developersSource = await readFile("developers.js", "utf8");
const creatorSource = await readFile("creator.js", "utf8");
const gameSource = await readFile("game.js", "utf8");
const firestoreRules = await readFile("firestore.rules", "utf8");
const workerSource = await readFile("workers/github-app/src/index.js", "utf8");
for (const marker of ['href="./library/"', 'href="./developers/"']) {
  if (!root.includes(marker)) throw new Error(`Missing library/developer navigation: ${marker}`);
}
for (const marker of ['id="library-state"', 'id="library-grid"', 'type="module"']) {
  if (!libraryPage.includes(marker)) throw new Error(`Missing library interface: ${marker}`);
}
for (const marker of ['id="github-connect"', 'id="github-status"', 'id="developer-projects"', 'id="github-app-install"', 'id="github-repositories"', 'type="module"']) {
  if (!developersPage.includes(marker)) throw new Error(`Missing developer interface: ${marker}`);
}
if (!librarySource.includes('onSnapshot') || !librarySource.includes('users",user.uid,"library')) {
  throw new Error("Library must load account-owned games from Firestore.");
}
if (!developersPage.includes('id="add-game-button"') || !developersSource.includes('api("/games")') || !developersSource.includes('href="../game/?id="')) throw new Error("Developer hub must show owned games and link each game to its NEXORA page.");
if (!creatorSource.includes('/github/repo-files') || !creatorSource.includes('coverPortrait') || !creatorSource.includes('coverLandscape') || !creatorSource.includes('executablePath') || !gameSource.includes('/archive')) throw new Error("Missing repository file picker, game metadata, artwork or archive download flow.");
if (!developersSource.includes("linkWithPopup") || !developersSource.includes("GithubAuthProvider") || !developersSource.includes("GITHUB_API_BASE") || !authSource.includes("linkWithPopup") || developersSource.includes("linkWithRedirect") || authSource.includes("linkWithRedirect")) {
  throw new Error("Developer hub must support linking GitHub OAuth to the signed-in NEXORA account.");
}
if (!firestoreRules.includes('request.auth.uid == userId') || !firestoreRules.includes('allow create, update, delete: if false')) {
  throw new Error("Firestore ownership rules must restrict reads to the owner and prevent client-side grants.");
}
if (!workerSource.includes("securetoken@system.gserviceaccount.com") || !workerSource.includes("/github/install") || !workerSource.includes("/github/repos") || !workerSource.includes("/github/repo-files") || !workerSource.includes("/github/repo-asset") || !workerSource.includes("developer_games") || !workerSource.includes("GITHUB_APP_PRIVATE_KEY")) throw new Error("Missing secure GitHub App bridge endpoints or Firebase token verification.");
console.log("NEXORA library, developer hub, GitHub OAuth and GitHub App bridge validation passed.");

for (const file of ["auth.js", "firebase-client.js", "site-session.js", "library.js", "developers.js", "github-api-config.js", "workers/github-app/src/index.js", "site-i18n.js", "creator.js", "game.js"]) {
  const source = await readFile(file, "utf8");
  const check = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: source, encoding: "utf8" });
  if (check.status !== 0) throw new Error(`JavaScript syntax check failed for ${file}: ${check.stderr || check.stdout}`);
}
console.log("NEXORA frontend and GitHub Worker JavaScript syntax checks passed.");
