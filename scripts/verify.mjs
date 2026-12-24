import { access, readFile } from "node:fs/promises";

const required = ["index.html", "styles.css", "app.js", "manifest.json", "sw.js", ".nojekyll", "assets/nexora-mark.svg"];
for (const file of required) await access(file);

const html = await readFile("index.html", "utf8");
for (const marker of ['id="download-button"', 'id="screens"', 'rel="manifest"', 'serviceWorker.register("./sw.js"']) {
  if (!html.includes(marker)) throw new Error(`Missing required page element: ${marker}`);
}
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
if (manifest.start_url !== "./" || manifest.scope !== "./") throw new Error("PWA paths must be relative for GitHub Pages.");
console.log("NEXORA website validation passed.");
