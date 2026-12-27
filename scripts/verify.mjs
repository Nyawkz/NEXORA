import { access, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const required = [
  "index.html", "about/index.html", "download/index.html", "library/index.html", "developers/index.html",
  "styles.css", "app.js", "manifest.json", "sw.js", ".nojekyll",
  "assets/nexora-mark.svg", "assets/nexora-app-icon.svg", "assets/github-mark.svg", "package-lock.json",
  "firebase-client.js", "site-i18n.js", "site-session.js", "library.js", "developers.js", "firestore.rules",
  "firebase.json", ".firebaserc", "neon/functions/nexoraapi/index.mjs", "docs/neon-github-app-setup.md",
  ".github/workflows/neon-api-check.yml"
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
for (const marker of ["createUserWithEmailAndPassword", "signInWithEmailAndPassword", "signInWithPopup", "sendPasswordResetEmail"]) {
  if (!authSource.includes(marker)) throw new Error(`Missing Firebase auth feature: ${marker}`);
}
console.log("NEXORA Firebase account validation passed.");

if (!authSource.includes("http://127.0.0.1:43821") ||
    !authSource.includes("X-Nexora-Challenge") ||
    !authSource.includes("stsTokenManager")) {
  throw new Error("Missing secure local Windows session handoff.");
}
if (!account.includes('id="desktop-sync-status"')) {
  throw new Error("Missing Windows account sync status.");
}
if (account.includes('id="windows-password-panel"') || account.includes('id="set-windows-password"')) {
  throw new Error("The signed-in account page must not ask users to set a Windows password.");
}
if (!account.includes('id="language-picker"') || !i18nSource.includes("zh:") || !i18nSource.includes("ar:")) {
  throw new Error("Missing six-language website selector.");
}
if (!sessionSource.includes("onAuthStateChanged") || !sessionSource.includes("site-session-chip")) {
  throw new Error("Missing shared signed-in website state.");
}
if (!firebaseSource.includes("export const auth")) {
  throw new Error("Missing shared Firebase client.");
}
for (const page of [root, about, download]) {
  if (!page.includes('id="language-picker"') ||
      !page.includes('id="site-session-chip"') ||
      !page.includes("site-session.js")) {
    throw new Error("A public page is missing the language selector or account state UI.");
  }
}
console.log("NEXORA six-language and account-state validation passed.");
console.log("NEXORA Windows session handoff validation passed.");

const libraryPage = await readFile("library/index.html", "utf8");
const developersPage = await readFile("developers/index.html", "utf8");
const librarySource = await readFile("library.js", "utf8");
const developersSource = await readFile("developers.js", "utf8");
const firestoreRules = await readFile("firestore.rules", "utf8");
for (const marker of ['href="./library/"', 'href="./developers/"']) {
  if (!root.includes(marker)) throw new Error(`Missing library/developer navigation: ${marker}`);
}
for (const marker of ['id="library-state"', 'id="library-grid"', 'type="module"']) {
  if (!libraryPage.includes(marker)) throw new Error(`Missing library interface: ${marker}`);
}
for (const marker of ['id="github-app-install"', 'id="github-app-status"', 'id="github-repository"', 'id="github-game-save"', 'id="github-build-file"', 'id="github-build-upload"', 'id="github-build-status"', 'type="module"']) {
  if (!developersPage.includes(marker)) throw new Error(`Missing developer interface: ${marker}`);
}
if (!librarySource.includes("onSnapshot") || !librarySource.includes('"installedGames"') || !librarySource.includes("checkForUpdate")) {
  throw new Error("Library must load imported games and check their GitHub Metadata versions.");
}
if (!developersSource.includes("GithubAuthProvider") ||
    !developersSource.includes('addScope("repo")') ||
    !developersSource.includes("reauthenticateWithPopup") ||
    !developersSource.includes("/github/repositories") ||
    !developersSource.includes("/github/game?repository=")) {
  throw new Error("Developer hub must use GitHub OAuth to list repositories and import games.");
}
if (!firestoreRules.includes("request.auth.uid == userId") ||
    !firestoreRules.includes("allow create, update, delete: if false") ||
    !firestoreRules.includes("/installedGames/{gameId}")) {
  throw new Error("Firestore must protect purchased entitlements and restrict installed games to their owner.");
}
console.log("NEXORA library and GitHub OAuth game-import validation passed.");

const firebaseProject = JSON.parse(await readFile(".firebaserc", "utf8"));
if (firebaseProject.projects?.default !== "nexora-15a7f") throw new Error("Firebase CLI default project must be NEXORA.");

const neonFunction = await readFile("neon/functions/nexoraapi/index.mjs", "utf8");
const neonGuide = await readFile("docs/neon-github-app-setup.md", "utf8");
for (const marker of ['"/health"', '"/github/install-url"', '"/github/setup"', '"/github/repositories"', '"/github/game-metadata"', '"/github/game-build"', "nexora-game-builds", "MAX_BUILD_BYTES", "GITHUB_APP_PRIVATE_KEY", "NEXORA_SIGNING_SECRET"]) {
  if (!neonFunction.includes(marker)) throw new Error("Missing Neon GitHub App API feature or secret: " + marker);
}
for (const marker of ["GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_APP_SLUG", ".nexora/game.json", "github/setup"]) {
  if (!neonGuide.includes(marker)) throw new Error("Missing Neon GitHub App setup documentation: " + marker);
}
for (const marker of ["API_URL", "/github/game-build", "X-Nexora-Connection", "nexoraGithubAppConnection", "github-build-file", "github-build-upload"]) {
  if (!developersSource.includes(marker)) throw new Error("Developer UI is missing the build publishing integration: " + marker);
}
for (const marker of ["httpsCallable", "createGitHubAppInstallUrl", "listGitHubAppRepositories", "saveGitHubGameMetadata"]) {
  if (!developersSource.includes(marker)) throw new Error("Developer UI is missing Firebase GitHub App integration: " + marker);
}
console.log("NEXORA Firebase GitHub App and Neon build publishing validation passed.");

for (const file of ["auth.js", "firebase-client.js", "site-session.js", "library.js", "developers.js", "site-i18n.js", "neon/functions/nexoraapi/index.mjs"]) {
  const source = await readFile(file, "utf8");
  const check = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: source, encoding: "utf8" });
  if (check.status !== 0) throw new Error(`JavaScript syntax check failed for ${file}: ${check.stderr || check.stdout}`);
}
console.log("NEXORA frontend and Neon API JavaScript syntax checks passed.");
