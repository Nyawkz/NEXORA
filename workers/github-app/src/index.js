const SITE_ORIGIN = "https://nyawkz.github.io";
const SITE_RETURN_URL = "https://nyawkz.github.io/NEXORA/developers/?github=connected";
const FIREBASE_PROJECT_ID = "nexora-15a7f";
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const encoder = new TextEncoder();
const corsHeaders = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    try {
      if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "nexora-github-bridge" });
      if (url.pathname === "/github/install" && request.method === "POST") return await startInstallation(request, env);
      if (url.pathname === "/github/callback" && request.method === "GET") return await finishInstallation(url, env);
      if (url.pathname === "/github/repos" && request.method === "GET") return await listRepositories(request, env);
      if (url.pathname === "/github/repo-files" && request.method === "GET") return await listRepositoryFiles(request, url, env);
      if (url.pathname === "/github/repo-asset" && request.method === "GET") return await getRepositoryAsset(request, url, env);
      if (url.pathname === "/games" && request.method === "GET") return await listDeveloperGames(request, env);
      if (url.pathname === "/games" && request.method === "POST") return await createDeveloperGame(request, env);
      const gameMatch = url.pathname.match(/^\/games\/([a-f0-9-]{36})(?:\/(archive|asset))?$/i);
      if (gameMatch && request.method === "GET") { if (gameMatch[2] === "asset") return await getGameAsset(request, gameMatch[1], url, env); if (gameMatch[2] === "archive") return await downloadGameArchive(request, gameMatch[1], env); return await getDeveloperGame(request, gameMatch[1], env); }
      return json({ error: "Not found" }, 404);
    } catch (error) {
      if (error instanceof Response) return new Response(error.body, { status: error.status, headers: { ...corsHeaders, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
      console.error("NEXORA GitHub bridge error:", error);
      return json({ error: "Internal integration error" }, 500);
    }
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function html(message, status = 200) {
  const safe = String(message).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NEXORA GitHub</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#090812;color:#f5f2ff;font:16px system-ui"><main style="max-width:560px;padding:32px;text-align:center"><h1>NEXORA</h1><p>${safe}</p><a style="color:#b89aff" href="${SITE_RETURN_URL}">Вернуться в NEXORA</a></main></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, ch => ch.charCodeAt(0));
}
function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}
async function firebaseUser(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) throw new Response("Unauthorized", { status: 401 });
  const parts = token.split(".");
  if (parts.length !== 3 || token.length > 16384) throw new Response("Invalid token", { status: 401 });
  const header = decodeJsonPart(parts[0]);
  const payload = decodeJsonPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Response("Invalid token", { status: 401 });
  const keysResponse = await fetch(FIREBASE_JWKS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!keysResponse.ok) throw new Error("Could not retrieve Firebase signing keys");
  const keys = await keysResponse.json();
  const jwk = keys.keys?.find(key => key.kid === header.kid);
  if (!jwk) throw new Response("Unknown token key", { status: 401 });
  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decodeBase64Url(parts[2]), encoder.encode(parts[0] + "." + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!valid || payload.aud !== FIREBASE_PROJECT_ID || payload.iss !== "https://securetoken.google.com/" + FIREBASE_PROJECT_ID || typeof payload.sub !== "string" || payload.sub.length < 1 || payload.sub.length > 128 || !Number.isSafeInteger(payload.exp) || payload.exp <= now || !Number.isSafeInteger(payload.iat) || payload.iat > now + 60 || payload.iat < now - 3600 || !Number.isSafeInteger(payload.auth_time) || payload.auth_time > now + 60) {
    throw new Response("Invalid or expired Firebase token", { status: 401 });
  }
  return { uid: payload.sub, email: payload.email || "" };
}
function randomState() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return base64Url(bytes);
}
async function startInstallation(request, env) {
  const user = await firebaseUser(request);
  if (!env.GITHUB_APP_SLUG) return json({ error: "GitHub App slug is not configured" }, 503);
  const state = randomState();
  const expires = Math.floor(Date.now() / 1000) + 600;
  await env.DB.prepare("INSERT INTO pending_github_installations (state, firebase_uid, expires_at) VALUES (?, ?, ?)").bind(state, user.uid, expires).run();
  const installUrl = `https://github.com/apps/${encodeURIComponent(env.GITHUB_APP_SLUG)}/installations/new?state=${encodeURIComponent(state)}`;
  return json({ installUrl });
}
async function finishInstallation(url, env) {
  const state = url.searchParams.get("state") || "";
  const installationId = url.searchParams.get("installation_id") || "";
  const action = url.searchParams.get("setup_action") || "";
  if (!state || !/^\d+$/.test(installationId) || !["install", "update"].includes(action)) return html("Не удалось подтвердить установку GitHub App. Вернитесь в NEXORA и попробуйте ещё раз.", 400);
  const pending = await env.DB.prepare("SELECT firebase_uid, expires_at FROM pending_github_installations WHERE state = ?").bind(state).first();
  if (!pending || pending.expires_at < Math.floor(Date.now() / 1000)) return html("Ссылка установки устарела или уже использована. Запустите подключение из NEXORA ещё раз.", 400);
  // Confirm the installation belongs to this exact GitHub App before binding it to a NEXORA user.
  const appJwt = await githubAppJwt(env);
  const verifyResponse = await fetch("https://api.github.com/app/installations/" + encodeURIComponent(installationId), {
    headers: { Authorization: "Bearer " + appJwt, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!verifyResponse.ok) return html("GitHub не подтвердил установку этого приложения.", 400);
  const installation = await verifyResponse.json();
  if (String(installation.app_id) !== String(env.GITHUB_APP_ID) || installation.suspended_at) {
    return html("Установка не принадлежит NEXORA или была приостановлена.", 403);
  }
  const consumed = await env.DB.prepare(
    "DELETE FROM pending_github_installations WHERE state = ? AND expires_at >= ? RETURNING firebase_uid"
  ).bind(state, Math.floor(Date.now() / 1000)).first();
  if (!consumed) return html("Ссылка установки уже использована или устарела.", 400);
  const accountLogin = typeof installation.account?.login === "string" ? installation.account.login : null;
  await env.DB.prepare(
    "INSERT INTO github_installations (firebase_uid, installation_id, account_login, created_at) VALUES (?, ?, ?, ?) " +
    "ON CONFLICT(firebase_uid) DO UPDATE SET installation_id = excluded.installation_id, account_login = excluded.account_login, created_at = excluded.created_at"
  ).bind(consumed.firebase_uid, installationId, accountLogin, Math.floor(Date.now() / 1000)).run();
  return html("GitHub App успешно подключён. Теперь можно вернуться в NEXORA и просмотреть выбранные репозитории.");
}
function derLength(length) {
  if (length < 128) return Uint8Array.of(length);
  const bytes = [];
  let value = length;
  while (value > 0) { bytes.unshift(value & 255); value >>>= 8; }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}
function der(tag, body) {
  const length = derLength(body.length);
  const out = new Uint8Array(1 + length.length + body.length);
  out[0] = tag; out.set(length, 1); out.set(body, 1 + length.length);
  return out;
}
function concatBytes(...arrays) {
  const out = new Uint8Array(arrays.reduce((sum, item) => sum + item.length, 0));
  let offset = 0;
  for (const item of arrays) { out.set(item, offset); offset += item.length; }
  return out;
}
function pemToPkcs8(pem) {
  const clean = pem.replace(/-----BEGIN [^-]+-----/g, "").replace(/-----END [^-]+-----/g, "").replace(/\s/g, "");
  const binary = atob(clean);
  const keyBytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
  if (pem.includes("BEGIN PRIVATE KEY")) return keyBytes;
  if (!pem.includes("BEGIN RSA PRIVATE KEY")) throw new Error("Unsupported GitHub App private key PEM format");
  const version = Uint8Array.of(0x02, 0x01, 0x00);
  const rsaAlgorithm = Uint8Array.of(0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00);
  return der(0x30, concatBytes(version, rsaAlgorithm, der(0x04, keyBytes)));
}
async function githubAppJwt(env) {
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) throw new Error("GitHub App secrets are not configured");
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: env.GITHUB_APP_ID })));
  const unsigned = header + "." + payload;
  const keyBytes = pemToPkcs8(env.GITHUB_APP_PRIVATE_KEY);
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(unsigned));
  return unsigned + "." + base64Url(new Uint8Array(signature));
}
async function listRepositories(request, env) {
  const user = await firebaseUser(request);
  const installation = await env.DB.prepare("SELECT installation_id FROM github_installations WHERE firebase_uid = ?").bind(user.uid).first();
  if (!installation) return json({ error: "GitHub App is not installed for this NEXORA account" }, 409);
  const jwt = await githubAppJwt(env);
  const tokenResponse = await fetch(`https://api.github.com/app/installations/${installation.installation_id}/access_tokens`, {
    method: "POST",
    headers: { Authorization: "Bearer " + jwt, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!tokenResponse.ok) throw new Error("GitHub refused to create an installation token");
  const tokenData = await tokenResponse.json();
  const reposResponse = await fetch("https://api.github.com/installation/repositories?per_page=100", {
    headers: { Authorization: "Bearer " + tokenData.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!reposResponse.ok) throw new Error("Could not list installed GitHub repositories");
  const data = await reposResponse.json();
  const repositories = (data.repositories || []).map(repo => ({
    id: repo.id, name: repo.name, fullName: repo.full_name, private: repo.private,
    htmlUrl: repo.html_url, defaultBranch: repo.default_branch, description: repo.description || ""
  }));
  return json({ repositories });
}


async function installationContext(request, env) {
  const user = await firebaseUser(request, env);
  const installation = await env.DB.prepare("SELECT installation_id FROM github_installations WHERE firebase_uid = ?").bind(user.uid).first();
  if (!installation) return { user, installation: null, token: null };
  const jwt = await githubAppJwt(env);
  const tokenResponse = await fetch("https://api.github.com/app/installations/" + installation.installation_id + "/access_tokens", {
    method: "POST",
    headers: { Authorization: "Bearer " + jwt, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!tokenResponse.ok) throw new Error("GitHub refused to create an installation token");
  const tokenData = await tokenResponse.json();
  return { user, installation, token: tokenData.token };
}
function validRepoName(value) {
  return typeof value === "string" && /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value);
}
async function repositoryTree(repo, branch, token) {
  const headers = { Authorization: "Bearer " + token, Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" };
  const commitResponse = await fetch("https://api.github.com/repos/" + repo + "/commits/" + encodeURIComponent(branch), { headers });
  if (!commitResponse.ok) throw new Response("Could not resolve repository branch", { status: commitResponse.status === 404 ? 404 : 502 });
  const commitData = await commitResponse.json();
  const treeSha = commitData.commit?.tree?.sha;
  if (typeof treeSha !== "string" || !/^[a-f0-9]{40,64}$/i.test(treeSha))
    throw new Response("GitHub returned an invalid repository tree reference", { status: 502 });
  const response = await fetch("https://api.github.com/repos/" + repo + "/git/trees/" + treeSha + "?recursive=1", { headers });
  if (!response.ok) throw new Response("Could not read repository tree", { status: response.status === 404 ? 404 : 502 });
  const data = await response.json();
  if (data.truncated) throw new Response("Repository is too large to enumerate safely. Use a smaller repository.", { status: 413 });
  const files = (data.tree || []).filter(item => item.type === "blob").map(item => item.path);
  if (files.length > 5000) throw new Response("Repository has more than 5000 files. Use a smaller repository.", { status: 413 });
  return files;
}
async function ensureInstalledRepo(repo, token) {
  const response = await fetch("https://api.github.com/installation/repositories?per_page=100", {
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!response.ok) throw new Error("Could not verify installed repository access");
  const data = await response.json();
  const match = (data.repositories || []).find(item => item.full_name.toLowerCase() === repo.toLowerCase());
  if (!match) throw new Response("This repository is not granted to the NEXORA GitHub App installation", { status: 403 });
  return match;
}
async function listRepositoryFiles(request, url, env) {
  const repo = url.searchParams.get("repo") || "";
  const branch = url.searchParams.get("branch") || "main";
  if (!validRepoName(repo) || branch.length > 200 || /[\r\n]/.test(branch)) return json({ error: "Invalid repository or branch" }, 400);
  const ctx = await installationContext(request, env);
  if (!ctx.token) return json({ error: "GitHub App is not installed" }, 409);
  const repository = await ensureInstalledRepo(repo, ctx.token);
  const files = await repositoryTree(repo, branch, ctx.token);
  return json({ repository: { fullName: repository.full_name, defaultBranch: repository.default_branch }, files });
}
async function listDeveloperGames(request, env) {
  const { user } = await installationContext(request, env);
  const result = await env.DB.prepare(
    "SELECT id, repo_full_name, branch, title, description, executable_path, cover_portrait, cover_landscape, screenshots_json, created_at, updated_at FROM developer_games WHERE firebase_uid = ? ORDER BY updated_at DESC"
  ).bind(user.uid).all();
  return json({ games: (result.results || []).map(row => ({ ...row, screenshots: safeJsonArray(row.screenshots_json) })) });
}
function safeJsonArray(value) {
  try { const parsed = JSON.parse(value || "[]"); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}
function cleanText(value, max) {
  return typeof value === "string" ? value.trim().replace(/\u0000/g, "").slice(0, max) : "";
}
async function createDeveloperGame(request, env) {
  const { user, token } = await installationContext(request, env);
  if (!token) return json({ error: "GitHub App is not installed" }, 409);
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > 65536) return json({ error: "Payload is too large" }, 413);
  const bodyText = await request.text();
  if (bodyText.length > 65536) return json({ error: "Payload is too large" }, 413);
  let body;
  try { body = JSON.parse(bodyText); } catch { return json({ error: "Invalid JSON" }, 400); }
  const repo = cleanText(body.repoFullName, 205);
  const branch = cleanText(body.branch, 200);
  const title = cleanText(body.title, 100);
  const description = cleanText(body.description, 4000);
  const executable = cleanText(body.executablePath, 500);
  const portrait = cleanText(body.coverPortrait, 500);
  const landscape = cleanText(body.coverLandscape, 500);
  const screenshots = Array.isArray(body.screenshots) ? body.screenshots.map(item => cleanText(item, 500)).filter(Boolean).slice(0, 8) : [];
  if (!validRepoName(repo) || !branch || !title || !executable || !portrait || !landscape)
    return json({ error: "Repository, branch, title, executable and both covers are required" }, 400);
  if (!/\.exe$/i.test(executable)) return json({ error: "The executable must be a Windows .exe file" }, 400);
  const repository = await ensureInstalledRepo(repo, token);
  const files = await repositoryTree(repo, branch, token);
  const fileSet = new Set(files);
  const requested = [executable, portrait, landscape, ...screenshots];
  if (requested.some(path => !fileSet.has(path))) return json({ error: "One or more selected files are not present in the chosen repository branch" }, 400);
  if (![portrait, landscape, ...screenshots].every(path => /\.(png|jpe?g|webp|avif)$/i.test(path)))
    return json({ error: "Covers and screenshots must be image files" }, 400);
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO developer_games (id, firebase_uid, repo_full_name, branch, title, description, executable_path, cover_portrait, cover_landscape, screenshots_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(id, user.uid, repository.full_name, branch, title, description, executable, portrait, landscape, JSON.stringify(screenshots), now, now).run();
  return json({ game: { id, repoFullName: repository.full_name, branch, title, description, executablePath: executable, coverPortrait: portrait, coverLandscape: landscape, screenshots, createdAt: now, updatedAt: now } }, 201);
}
async function getDeveloperGame(request, id, env) {
  const { user } = await installationContext(request, env);
  const row = await env.DB.prepare(
    "SELECT id, repo_full_name, branch, title, description, executable_path, cover_portrait, cover_landscape, screenshots_json, created_at, updated_at FROM developer_games WHERE id = ? AND firebase_uid = ?"
  ).bind(id, user.uid).first();
  if (!row) return json({ error: "Game not found" }, 404);
  return json({ game: { ...row, screenshots: safeJsonArray(row.screenshots_json) } });
}
async function downloadGameArchive(request, id, env) {
  const { user, token } = await installationContext(request, env);
  if (!token) return json({ error: "GitHub App is not installed" }, 409);
  const row = await env.DB.prepare("SELECT repo_full_name, branch, title FROM developer_games WHERE id = ? AND firebase_uid = ?").bind(id, user.uid).first();
  if (!row) return json({ error: "Game not found" }, 404);
  await ensureInstalledRepo(row.repo_full_name, token);
  const response = await fetch("https://api.github.com/repos/" + row.repo_full_name + "/zipball/" + encodeURIComponent(row.branch), {
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" },
    redirect: "follow"
  });
  if (!response.ok || !response.body) return json({ error: "Could not download game files from GitHub" }, 502);
  const safeName = row.title.replace(/[^A-Za-z0-9 _.-]/g, "_").slice(0, 80) || "NEXORA-Game";
  return new Response(response.body, { status: 200, headers: {
    ...corsHeaders, "Content-Type": "application/zip", "Content-Disposition": "attachment; filename=\"" + safeName + ".zip\"",
    "Cache-Control": "no-store"
  } });
}

async function getGameAsset(request, id, url, env) {
  const { user, token } = await installationContext(request, env);
  if (!token) return json({ error: "GitHub App is not installed" }, 409);
  const row = await env.DB.prepare(
    "SELECT repo_full_name, branch, cover_portrait, cover_landscape, screenshots_json FROM developer_games WHERE id = ? AND firebase_uid = ?"
  ).bind(id, user.uid).first();
  if (!row) return json({ error: "Game not found" }, 404);
  const kind = url.searchParams.get("asset");
  let path = "";
  if (kind === "portrait") path = row.cover_portrait;
  else if (kind === "landscape") path = row.cover_landscape;
  else if (kind && /^screenshot-[0-7]$/.test(kind)) path = safeJsonArray(row.screenshots_json)[Number(kind.slice(11))] || "";
  if (!path) return json({ error: "Asset not found" }, 404);
  const response = await fetch("https://api.github.com/repos/" + row.repo_full_name + "/contents/" + path.split("/").map(encodeURIComponent).join("/") + "?ref=" + encodeURIComponent(row.branch), {
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github.raw",
      "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!response.ok) return json({ error: "Could not load game artwork" }, 502);
  const contentType = response.headers.get("Content-Type") || "application/octet-stream";
  if (!/^image\/(png|jpeg|webp|avif)/i.test(contentType)) return json({ error: "Invalid image type" }, 415);
  return new Response(response.body, { headers: { ...corsHeaders, "Content-Type": contentType, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
}

async function getRepositoryAsset(request, url, env) {
  const repo = url.searchParams.get("repo") || "";
  const branch = url.searchParams.get("branch") || "main";
  const path = url.searchParams.get("path") || "";
  if (!validRepoName(repo) || !branch || branch.length > 200 || !path || path.length > 500 || /[\r\n]/.test(branch + path))
    return json({ error: "Invalid repository asset request" }, 400);
  if (!/\.(png|jpe?g|webp|avif)$/i.test(path)) return json({ error: "Unsupported artwork format" }, 415);
  const { token } = await installationContext(request, env);
  if (!token) return json({ error: "GitHub App is not installed" }, 409);
  await ensureInstalledRepo(repo, token);
  const files = await repositoryTree(repo, branch, token);
  if (!files.includes(path)) return json({ error: "File not found in repository branch" }, 404);
  const response = await fetch("https://api.github.com/repos/" + repo + "/contents/" + path.split("/").map(encodeURIComponent).join("/") + "?ref=" + encodeURIComponent(branch), {
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github.raw",
      "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NEXORA-GitHub-Bridge" }
  });
  if (!response.ok) return json({ error: "Could not load repository artwork" }, 502);
  const contentType = response.headers.get("Content-Type") || "application/octet-stream";
  if (!/^image\/(png|jpeg|webp|avif)/i.test(contentType)) return json({ error: "Invalid image content type" }, 415);
  return new Response(response.body, { headers: { ...corsHeaders, "Content-Type": contentType, "Cache-Control": "private, max-age=120", "X-Content-Type-Options": "nosniff" } });
}
