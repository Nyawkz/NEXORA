import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const patterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /(?:client_secret|private_key)\s*[:=]\s*["'][^"'\s]{12,}["']/i
];

const tracked = spawnSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" });
if (tracked.status !== 0) throw new Error("Unable to enumerate repository files for secret scanning.");
const files = tracked.stdout.split(/\r?\n/).filter(Boolean);
const forbiddenEnv = files.filter(path => /(^|\/)\.env(?:\..*)?$/.test(path) && !/(^|\/)\.env\.example$/.test(path));
if (forbiddenEnv.length) throw new Error("Environment files must not be committed: " + forbiddenEnv.join(", "));

for (const path of files) {
  let source;
  try { source = await readFile(path, "utf8"); } catch { continue; }
  for (const pattern of patterns) {
    if (pattern.test(source)) throw new Error("Possible secret detected in tracked file: " + path + " (" + pattern + ")");
  }
}

const history = spawnSync("git", ["log", "--all", "--format=", "-p", "--"], {
  encoding: "utf8",
  maxBuffer: 40 * 1024 * 1024
});
if (history.status !== 0) throw new Error("Unable to scan Git history for leaked secrets.");
for (const pattern of patterns) {
  if (pattern.test(history.stdout)) throw new Error("Possible secret detected in Git history (" + pattern + "). Revoke it; deleting the file is not sufficient.");
}

console.log("NEXORA secret scan passed (working tree and available Git history).");
