import crypto from "node:crypto";

const PROJECT_ID = "nexora-15a7f";
const SITE_URL = "https://nyawkz.github.io/NEXORA/developers/";
const APP_ID = process.env.GITHUB_APP_ID;
const APP_PRIVATE_KEY = process.env.GITHUB_APP_PRIVATE_KEY?.replace(/\\n/g, "\n");
const APP_SLUG = process.env.GITHUB_APP_SLUG;
const SIGNING_SECRET = process.env.NEXORA_SIGNING_SECRET;
const ALLOWED_ORIGIN = "https://nyawkz.github.io";
let firebaseCerts = { expiresAt: 0, certs: null };

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers });
}
function base64url(value) { return Buffer.from(value).toString("base64url"); }
function decodeJson(value) { return JSON.parse(Buffer.from(value, "base64url").toString("utf8")); }
function hmac(value) {
  if (!SIGNING_SECRET || SIGNING_SECRET.length < 48) throw new Error("NEXORA_SIGNING_SECRET is not configured");
  return crypto.createHmac("sha256", SIGNING_SECRET).update(value).digest("base64url");
}
function signPayload(payload) {
  const body = base64url(JSON.stringify(payload));
  return body + "." + hmac(body);
}
function verifyPayload(token) {
  if (typeof token !== "string" || token.length > 4096) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;
  const supplied = Buffer.from(signature);
  const expected = Buffer.from(hmac(body));
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;
  const payload = decodeJson(body);
  if (!payload || !Number.isInteger(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}
async function getFirebaseCerts() {
  if (firebaseCerts.certs && firebaseCerts.expiresAt > Date.now()) return firebaseCerts.certs;
  const response = await fetch("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new Error("Firebase public certificates unavailable");
  const certs = await response.json();
  const maxAge = Number((response.headers.get("cache-control") || "").match(/max-age=(\d+)/)?.[1] || 300);
  firebaseCerts = { certs, expiresAt: Date.now() + Math.min(maxAge, 3600) * 1000 };
  return certs;
}
async function verifyFirebaseToken(token) {
  if (typeof token !== "string" || token.length > 12000) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch { return null; }
  if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
  const cert = (await getFirebaseCerts())[header.kid];
  if (!cert) return null;
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(parts[0] + "." + parts[1]);
  verifier.end();
  if (!verifier.verify(cert, Buffer.from(parts[2], "base64url"))) return null;
  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== "https://securetoken.google.com/" + PROJECT_ID || payload.aud !== PROJECT_ID) return null;
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) return null;
  if (!Number.isInteger(payload.exp) || payload.exp <= now) return null;
  if (!Number.isInteger(payload.iat) || payload.iat > now + 60 || payload.iat < now - 3600) return null;
  if (!Number.isInteger(payload.auth_time) || payload.auth_time > now + 60) return null;
  return { uid: payload.sub };
}
async function requireUser(request) {
  const match = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try { return await verifyFirebaseToken(match[1]); }
  catch (error) {
    console.error("Firebase token verification failed:", error?.message || error);
    return null;
  }
}
function requireSecrets() {
  if (!APP_ID || !APP_PRIVATE_KEY || !APP_SLUG) throw new Error("GitHub App secrets are not configured");
  if (!SIGNING_SECRET || SIGNING_SECRET.length < 48) throw new Error("NEXORA_SIGNING_SECRET is not configured");
}
function createAppJwt() {
  requireSecrets();
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: APP_ID }));
  const unsigned = header + "." + payload;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  return unsigned + "." + signer.sign(APP_PRIVATE_KEY).toString("base64url");
}
async function githubRequest(path, { token, method = "GET", body } = {}) {
  const response = await fetch("https://api.github.com" + path, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      Authorization: "Bearer " + token,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!response.ok) {
    const error = new Error(data.message || "GitHub API request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}
async function installationToken(installationId) {
  const result = await githubRequest("/app/installations/" + installationId + "/access_tokens", {
    token: createAppJwt(), method: "POST", body: {}
  });
  if (!result.token) throw new Error("GitHub did not issue an installation token");
  return result.token;
}
async function listInstallationRepositories(token) {
  const repositories = [];
  for (let page = 1; page <= 10; page += 1) {
    const result = await githubRequest("/installation/repositories?per_page=100&page=" + page, { token });
    const batch = result.repositories || [];
    repositories.push(...batch);
    if (batch.length < 100) break;
  }
  return repositories;
}
async function userGitHubToken(request) {
  const token = request.headers.get("x-github-token") || "";
  if (!token || token.length > 8192) return null;
  try {
    const user = await githubRequest("/user", { token });
    if (!user?.login || !Number.isSafeInteger(user.id)) return null;
    return { token, login: user.login, id: user.id };
  } catch {
    return null;
  }
}
function decodeGitHubContent(file) {
  if (!file || file.type !== "file" || typeof file.content !== "string") return null;
  try { return JSON.parse(Buffer.from(file.content.replace(/\\s/g, ""), "base64").toString("utf8")); }
  catch { return null; }
}
async function accessibleRepository(token, fullName) {
  if (!/^[A-Za-z0-9_.-]+\\/[A-Za-z0-9_.-]+$/.test(fullName)) return null;
  try { return await githubRequest("/repos/" + fullName.split("/").map(encodeURIComponent).join("/"), { token }); }
  catch (error) { if (error.status === 404 || error.status === 403) return null; throw error; }
}
function cleanText(value, max, field, required = false) {
  if (typeof value !== "string") throw Object.assign(new Error("Поле «" + field + "» заполнено неверно."), { status: 400 });
  const result = value.trim();
  if (required && !result) throw Object.assign(new Error("Заполни поле «" + field + "»."), { status: 400 });
  if (result.length > max) throw Object.assign(new Error("Поле «" + field + "» слишком длинное."), { status: 400 });
  return result;
}
async function installUrl(request) {
  const user = await requireUser(request);
  if (!user) return json({ error: "Сначала войди в NEXORA." }, 401);
  requireSecrets();
  const input = await request.json().catch(() => ({}));
  const desktop = input?.source === "desktop";
  const state = signPayload({
    uid: user.uid,
    desktop,
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce: crypto.randomBytes(24).toString("base64url")
  });
  return json({ url: "https://github.com/apps/" + encodeURIComponent(APP_SLUG) + "/installations/new?state=" + encodeURIComponent(state) });
}
async function setupCallback(url) {
  const state = verifyPayload(url.searchParams.get("state") || "");
  const installationId = Number(url.searchParams.get("installation_id"));
  const action = url.searchParams.get("setup_action") || "";
  const fail = code => Response.redirect(SITE_URL + "#" + new URLSearchParams({ github_app: code }).toString(), 302);
  if (!state?.uid || !["install", "update"].includes(action) || !Number.isSafeInteger(installationId) || installationId <= 0) return fail("invalid");
  try {
    requireSecrets();
    const installation = await githubRequest("/app/installations/" + installationId, { token: createAppJwt() });
    const connection = signPayload({
      uid: state.uid,
      installationId,
      accountLogin: installation.account?.login || "",
      accountType: installation.account?.type || "",
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 90
    });
    if (state.desktop === true) {
      return Response.redirect("http://127.0.0.1:43821/github-app-callback?connection=" + encodeURIComponent(connection), 302);
    }
    const params = new URLSearchParams({ github_app: "connected", connection });
    return Response.redirect(SITE_URL + "#" + params.toString(), 302);
  } catch (error) {
    console.error("GitHub App setup callback failed:", error?.message || error);
    return fail("setup_failed");
  }
}
async function repositories(request) {
  const user = await requireUser(request);
  if (!user) return json({ error: "Сначала войди в NEXORA." }, 401);
  const github = await userGitHubToken(request);
  if (!github) return json({ error: "Подключи GitHub заново: OAuth-токен отсутствует или истёк." }, 401);
  const repositories = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await githubRequest("/user/repos?per_page=100&page=" + page + "&sort=updated&affiliation=owner,collaborator,organization_member", { token: github.token });
    repositories.push(...batch);
    if (batch.length < 100) break;
  }
  return json({
    account: github.login,
    repositories: repositories.map(repo => ({
      id: repo.id, fullName: repo.full_name, name: repo.name,
      owner: repo.owner?.login || "", private: Boolean(repo.private),
      defaultBranch: repo.default_branch || "main", url: repo.html_url
    }))
  });
}
async function readGameManifest(request) {
  const user = await requireUser(request);
  if (!user) return json({ error: "Сначала войди в NEXORA." }, 401);
  const github = await userGitHubToken(request);
  if (!github) return json({ error: "Подключи GitHub заново: OAuth-токен отсутствует или истёк." }, 401);
  const url = new URL(request.url);
  const fullName = cleanText(url.searchParams.get("repository") || "", 200, "Репозиторий", true);
  const repository = await accessibleRepository(github.token, fullName);
  if (!repository) return json({ error: "Репозиторий недоступен этому GitHub-аккаунту." }, 404);
  const readFile = async path => {
    try {
      const file = await githubRequest("/repos/" + fullName.split("/").map(encodeURIComponent).join("/") + "/contents/" + path.split("/").map(encodeURIComponent).join("/"), { token: github.token });
      return decodeGitHubContent(file);
    } catch (error) { if (error.status === 404) return null; throw error; }
  };
  const metadata = await readFile(".nexora/game.json");
  if (!metadata || metadata.platform !== "NEXORA") return json({ error: "В репозитории нет корректного .nexora/game.json." }, 404);
  const releases = await readFile(".nexora/releases.json");
  return json({ repository: repository.full_name, metadata, releases: Array.isArray(releases?.releases) ? releases.releases : [] });
}

async function saveMetadata(request) {
  const user = await requireUser(request);
  if (!user) return json({ error: "Сначала войди в NEXORA." }, 401);
  const github = await userGitHubToken(request);
  if (!github) return json({ error: "Подключи GitHub заново: OAuth-токен отсутствует или истёк." }, 401);
  let input;
  try { input = await request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  const fullName = cleanText(input?.repository, 200, "Репозиторий", true);
  const repository = await accessibleRepository(github.token, fullName);
  if (!repository) return json({ error: "Репозиторий недоступен этому GitHub-аккаунту." }, 403);
  const name = cleanText(input?.name, 80, "Название", true);
  const description = cleanText(input?.description || "", 1000, "Описание");
  const genre = cleanText(input?.genre || "", 48, "Жанр");
  const version = cleanText(input?.version || "1.0.0", 24, "Версия", true);
  const launchUrl = cleanText(input?.launchUrl || "", 2000, "Ссылка запуска");
  if (launchUrl && !/^https:\\/\\//i.test(launchUrl)) return json({ error: "Ссылка запуска должна начинаться с https://." }, 400);
  const path = ".nexora/game.json";
  const apiPath = "/repos/" + fullName.split("/").map(encodeURIComponent).join("/") + "/contents/" + path.split("/").map(encodeURIComponent).join("/");
  let existingSha;
  try { existingSha = (await githubRequest(apiPath, { token: github.token })).sha; }
  catch (error) { if (error.status !== 404) throw error; }
  const metadata = {
    schemaVersion: 1, platform: "NEXORA", name, description, genre, version,
    launchUrl, repository: repository.full_name, updatedAt: new Date().toISOString()
  };
  const saved = await githubRequest(apiPath, {
    token: github.token, method: "PUT", body: {
      message: "Update NEXORA game metadata: " + name,
      content: Buffer.from(JSON.stringify(metadata, null, 2) + "\\n", "utf8").toString("base64"),
      ...(existingSha ? { sha: existingSha } : {})
    }
  });
  return json({ success: true, path, metadata, commitUrl: saved.commit?.html_url || repository.html_url, commitSha: saved.commit?.sha || "" });
}

const BUILD_BUCKET = "nexora-game-builds";
const MAX_BUILD_BYTES = 250 * 1024 * 1024;

function awsEncode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}
function hmacBuffer(key, value) {
  return crypto.createHmac("sha256", key).update(value).digest();
}
function s3PresignedPutUrl(objectKey, expiresSeconds = 900) {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const accessKey = process.env.AWS_ACCESS_KEY_ID;
  const secretKey = process.env.AWS_SECRET_ACCESS_KEY;
  const region = process.env.AWS_REGION;
  if (!endpoint || !accessKey || !secretKey || !region) throw new Error("Neon Object Storage credentials are not available in this function.");
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = dateStamp + "/" + region + "/s3/aws4_request";
  const base = new URL(endpoint);
  const keyPath = objectKey.split("/").map(awsEncode).join("/");
  const canonicalUri = (base.pathname.replace(/\/$/, "") + "/" + awsEncode(BUILD_BUCKET) + "/" + keyPath) || "/";
  const credential = accessKey + "/" + scope;
  const query = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", credential],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresSeconds)],
    ["X-Amz-SignedHeaders", "host"]
  ].map(([key, value]) => awsEncode(key) + "=" + awsEncode(value)).sort().join("&");
  const canonicalRequest = ["PUT", canonicalUri, query, "host:" + base.host + "\n", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, crypto.createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
  const dateKey = hmacBuffer("AWS4" + secretKey, dateStamp);
  const regionKey = hmacBuffer(dateKey, region);
  const serviceKey = hmacBuffer(regionKey, "s3");
  const signingKey = hmacBuffer(serviceKey, "aws4_request");
  const signature = hmacBuffer(signingKey, stringToSign).toString("hex");
  return base.origin + canonicalUri + "?" + query + "&X-Amz-Signature=" + signature;
}
function publicBuildUrl(objectKey) {
  const endpoint = new URL(process.env.AWS_ENDPOINT_URL_S3);
  return endpoint.origin + endpoint.pathname.replace(/\/$/, "") + "/" +
    awsEncode(BUILD_BUCKET) + "/" + objectKey.split("/").map(awsEncode).join("/");
}
async function publishBuild(request) {
  const user = await requireUser(request);
  if (!user) return json({ error: "Сначала войди в NEXORA." }, 401);
  const connection = verifyConnection(request, user.uid);
  if (!connection) return json({ error: "Сначала подключи GitHub App." }, 412);
  const url = new URL(request.url);
  const fullName = cleanText(url.searchParams.get("repository") || "", 200, "Репозиторий", true);
  const name = cleanText(url.searchParams.get("name") || "", 80, "Название", true);
  const version = cleanText(url.searchParams.get("version") || "", 24, "Версия", true);
  const originalFilename = cleanText(url.searchParams.get("filename") || "", 180, "Имя файла", true);
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) return json({ error: "Некорректное имя репозитория." }, 400);
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?$/.test(version)) return json({ error: "Версия должна быть в формате 1.2.3." }, 400);
  const filename = originalFilename.split(/[\\/]/).pop().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+/, "").slice(0, 120);
  if (!filename || !/\.(zip|7z|exe|msi|apk|dmg|tar\.gz)$/i.test(filename)) return json({ error: "Поддерживаются ZIP, 7Z, EXE, MSI, APK, DMG и TAR.GZ." }, 400);
  const sizeHeader = request.headers.get("content-length");
  const declaredSize = sizeHeader === null ? null : Number(sizeHeader);
  if (!request.body || (declaredSize !== null && (!Number.isSafeInteger(declaredSize) || declaredSize <= 0))) return json({ error: "Файл пустой или его размер указан неверно." }, 400);
  if (declaredSize !== null && declaredSize > MAX_BUILD_BYTES) return json({ error: "Максимальный размер одной сборки — 250 МБ." }, 413);
  const token = await installationToken(connection.installationId);
  const installed = await listInstallationRepositories(token);
  const repository = installed.find(repo => repo.full_name.toLowerCase() === fullName.toLowerCase());
  if (!repository) return json({ error: "Этот репозиторий не доступен установленному NEXORA GitHub App." }, 403);
  const safeOwner = repository.owner.login.toLowerCase();
  const safeRepo = repository.name.toLowerCase();
  const uidHash = crypto.createHash("sha256").update(user.uid).digest("hex").slice(0, 16);
  const releasesPath = ".nexora/releases.json";
  const apiPath = "/repos/" + encodeURIComponent(repository.owner.login) + "/" + encodeURIComponent(repository.name) + "/contents/" + releasesPath.split("/").map(encodeURIComponent).join("/");
  let existingSha;
  let releases = [];
  try {
    const current = await githubRequest(apiPath, { token });
    if (current.type === "file") {
      existingSha = current.sha;
      try {
        const parsed = JSON.parse(Buffer.from(String(current.content || "").replace(/\\s/g, ""), "base64").toString("utf8"));
        if (Array.isArray(parsed.releases)) releases = parsed.releases;
      } catch { throw Object.assign(new Error("Файл .nexora/releases.json содержит некорректный JSON."), { status: 409 }); }
    }
  } catch (error) { if (error.status !== 404) throw error; }
  if (releases.some(item => item.version === version)) return json({ error: "Эта версия уже опубликована. Увеличь номер версии перед новой загрузкой." }, 409);

  const reader = request.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    received += part.value.byteLength;
    if (received > MAX_BUILD_BYTES) {
      await reader.cancel().catch(() => {});
      return json({ error: "Максимальный размер одной сборки — 250 МБ." }, 413);
    }
    chunks.push(Buffer.from(part.value));
  }
  const bytes = Buffer.concat(chunks, received);
  if (bytes.length <= 0) return json({ error: "Файл пустой." }, 400);
  if (declaredSize !== null && bytes.length !== declaredSize) return json({ error: "Размер загруженного файла не совпал с ожидаемым." }, 400);
  const objectKey = "games/" + uidHash + "/" + safeOwner + "/" + safeRepo + "/" + version + "/" + Date.now() + "-" + filename;
  const uploaded = await fetch(s3PresignedPutUrl(objectKey), {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length) },
    body: bytes
  });
  if (!uploaded.ok) {
    const details = await uploaded.text().catch(() => "");
    console.error("NEXORA build storage upload failed:", uploaded.status, details.slice(0, 500));
    return json({ error: "Не удалось сохранить сборку в хранилище NEXORA." }, 502);
  }
  const downloadUrl = publicBuildUrl(objectKey);
  const release = { version, name, filename, size: bytes.length, contentType: "application/octet-stream", downloadUrl, objectKey, createdAt: new Date().toISOString() };
  const manifest = { schemaVersion: 1, platform: "NEXORA", repository: repository.full_name, releases: [...releases, release].slice(-100) };
  const saved = await githubRequest(apiPath, {
    token, method: "PUT", body: {
      message: "Publish NEXORA build: " + name + " " + version,
      content: Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8").toString("base64"),
      ...(existingSha ? { sha: existingSha } : {})
    }
  });
  return json({ success: true, version, filename, size: bytes.length, downloadUrl, manifestPath: releasesPath, commitUrl: saved.commit?.html_url || repository.html_url, commitSha: saved.commit?.sha || "" });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    const headers = origin === ALLOWED_ORIGIN ? {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, X-GitHub-Token",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin"
    } : {};
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      if (request.method === "GET" && url.pathname === "/health") return json({ ok: true, service: "nexoraapi" }, 200, headers);
      if (request.method === "GET" && url.pathname === "/github/setup") return setupCallback(url);
      if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed." }, 403);
      let response;
      if (request.method === "POST" && url.pathname === "/github/install-url") response = await installUrl(request);
      else if (request.method === "GET" && url.pathname === "/github/repositories") response = await repositories(request);
      else if (request.method === "POST" && url.pathname === "/github/game-metadata") response = await saveMetadata(request);
      else if (request.method === "POST" && url.pathname === "/github/game-build") response = await publishBuild(request);
      else return json({ error: "Not found." }, 404, headers);
      return new Response(response.body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...headers } });
    } catch (error) {
      console.error("NEXORA API error:", error?.message || error);
      const status = Number.isInteger(error?.status) ? error.status : 500;
      return json({ error: status >= 500 ? "Внутренняя ошибка NEXORA API." : error.message }, status, headers);
    }
  }
};
