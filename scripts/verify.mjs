import { access, readFile } from "node:fs/promises";

const required = ["index.html", "styles.css", "app.js", "manifest.json", "sw.js", ".nojekyll", "assets/nexora-mark.svg"];
for (const file of required) await access(file);

const html = await readFile("index.html", "utf8");
const app = await readFile("app.js", "utf8");
for (const marker of ['id="download-button"', 'id="screens"', 'rel="manifest"']) {
  if (!html.includes(marker)) throw new Error(`Missing required page element: ${marker}`);
}
if (!app.includes('navigator.serviceWorker.register("./sw.js"')) throw new Error("Service worker registration is missing.");
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
if (manifest.start_url !== "./" || manifest.scope !== "./") throw new Error("PWA paths must be relative for GitHub Pages.");
console.log("NEXORA website validation passed.");
