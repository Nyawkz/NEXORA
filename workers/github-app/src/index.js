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
