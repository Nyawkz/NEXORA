const crypto = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");

initializeApp();
const db = getFirestore();
const REGION = "europe-west1";
const SITE_URL = "https://nyawkz.github.io/NEXORA/developers/";
const APP_ID = defineSecret("GITHUB_APP_ID");
const APP_PRIVATE_KEY = defineSecret("GITHUB_APP_PRIVATE_KEY");
const APP_SLUG = defineSecret("GITHUB_APP_SLUG");

function requiredAuth(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Войди в NEXORA.");
  return request.auth.uid;
}

exports.createDesktopLoginHandoff = onCall({ region: REGION }, async request => {
  const uid = requiredAuth(request);
  const code = crypto.randomBytes(32).toString("hex");
  const codeHash = crypto.createHash("sha256").update(code).digest("hex");
  await db.collection("desktopLoginHandoffs").doc(codeHash).set({
    uid,
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + 2 * 60 * 1000)
  });
  return { url: SITE_URL + "?desktop_login=" + encodeURIComponent(code) + "&connect=github-app" };
});

exports.exchangeDesktopLoginHandoff = onCall({ region: REGION }, async request => {
  const code = typeof request.data?.code === "string" ? request.data.code : "";
  if (!/^[a-f0-9]{64}$/.test(code))
    throw new HttpsError("invalid-argument", "Код входа NEXORA недействителен.");

  const codeHash = crypto.createHash("sha256").update(code).digest("hex");
  const handoffRef = db.collection("desktopLoginHandoffs").doc(codeHash);
  const uid = await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(handoffRef);
    if (!snapshot.exists) return null;
    const data = snapshot.data();
    transaction.delete(handoffRef);
    if (!data.uid || !data.expiresAt || data.expiresAt.toMillis() < Date.now()) return null;
    return data.uid;
  });

  if (!uid) throw new HttpsError("deadline-exceeded", "Ссылка входа истекла или уже использована. Повтори подключение из приложения.");
  const customToken = await getAuth().createCustomToken(uid);
  return { customToken };
});

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function createAppJwt() {
  const appId = APP_ID.value();
  const privateKey = APP_PRIVATE_KEY.value().replace(/\\n/g, "\n");
  if (!appId || !privateKey) throw new Error("GitHub App secrets are not configured.");
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }));
  const unsigned = header + "." + payload;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  return unsigned + "." + signer.sign(privateKey).toString("base64url");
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
    const error = new Error(data.message || "GitHub API request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function installationToken(installationId) {
  const jwt = createAppJwt();
  const result = await githubRequest(`/app/installations/${installationId}/access_tokens`, {
    token: jwt,
    method: "POST",
    body: {}
  });
  if (!result.token) throw new Error("GitHub did not issue an installation token.");
  return result.token;
}

async function listInstallationRepositories(token) {
  const repositories = [];
  for (let page = 1; page <= 10; page += 1) {
    const result = await githubRequest(`/installation/repositories?per_page=100&page=${page}`, { token });
    const batch = result.repositories || [];
    repositories.push(...batch);
    if (batch.length < 100) break;
  }
  return repositories;
}

async function connectedInstallation(uid) {
  const ref = db.doc(`users/${uid}/integrations/githubApp`);
  const snapshot = await ref.get();
  if (!snapshot.exists || !snapshot.data()?.installationId) {
    throw new HttpsError("failed-precondition", "Сначала подключи GitHub App.");
  }
  return { ref, ...snapshot.data() };
}

function cleanText(value, max, field, required = false) {
  if (typeof value !== "string") throw new HttpsError("invalid-argument", `Поле «${field}» заполнено неверно.`);
  const result = value.trim();
  if (required && !result) throw new HttpsError("invalid-argument", `Заполни поле «${field}».`);
  if (result.length > max) throw new HttpsError("invalid-argument", `Поле «${field}» слишком длинное.`);
  return result;
}

exports.createGitHubAppInstallUrl = onCall({ region: REGION, secrets: [APP_SLUG] }, async request => {
  const uid = requiredAuth(request);
  const slug = APP_SLUG.value().trim();
  if (!slug) throw new HttpsError("failed-precondition", "GitHub App slug is not configured.");
  const state = crypto.randomBytes(32).toString("hex");
  await db.collection("githubAppInstallStates").doc(state).set({
    uid,
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000)
  });
  return { url: `https://github.com/apps/${encodeURIComponent(slug)}/installations/new?state=${state}` };
});

exports.listGitHubAppRepositories = onCall({
  region: REGION,
  secrets: [APP_ID, APP_PRIVATE_KEY]
}, async request => {
  const uid = requiredAuth(request);
  const connection = await connectedInstallation(uid);
  const token = await installationToken(connection.installationId);
  const availableRepositories = await listInstallationRepositories(token);
  const repositories = availableRepositories.map(repo => ({
    id: repo.id,
    fullName: repo.full_name,
    name: repo.name,
    owner: repo.owner?.login || "",
    private: Boolean(repo.private),
    defaultBranch: repo.default_branch || "main",
    url: repo.html_url
  }));
  return {
    account: connection.accountLogin || "",
    repositories
  };
});

exports.saveGitHubGameMetadata = onCall({
  region: REGION,
  secrets: [APP_ID, APP_PRIVATE_KEY]
}, async request => {
  const uid = requiredAuth(request);
  const connection = await connectedInstallation(uid);
  const fullName = cleanText(request.data?.repository, 200, "Репозиторий", true);
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) {
    throw new HttpsError("invalid-argument", "Некорректное имя репозитория.");
  }
  const name = cleanText(request.data?.name, 80, "Название", true);
  const description = cleanText(request.data?.description || "", 1000, "Описание");
  const genre = cleanText(request.data?.genre || "", 48, "Жанр");
  const version = cleanText(request.data?.version || "1.0.0", 24, "Версия", true);

  const token = await installationToken(connection.installationId);
  const installedRepositories = await listInstallationRepositories(token);
  const repository = installedRepositories.find(repo => repo.full_name.toLowerCase() === fullName.toLowerCase());
  if (!repository) throw new HttpsError("permission-denied", "Этот репозиторий не доступен установленному NEXORA GitHub App.");

  const path = ".nexora/game.json";
  let existingSha;
  try {
    const current = await githubRequest(`/repos/${encodeURIComponent(repository.owner.login)}/${encodeURIComponent(repository.name)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, { token });
    if (current.type === "file") existingSha = current.sha;
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  const metadata = {
    schemaVersion: 1,
    platform: "NEXORA",
    name,
    description,
    genre,
    version,
    updatedAt: new Date().toISOString()
  };
  const payload = {
    message: `Update NEXORA game metadata: ${name}`,
    content: Buffer.from(JSON.stringify(metadata, null, 2) + "\n", "utf8").toString("base64"),
    ...(existingSha ? { sha: existingSha } : {})
  };
  const saved = await githubRequest(
    `/repos/${encodeURIComponent(repository.owner.login)}/${encodeURIComponent(repository.name)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`,
    { token, method: "PUT", body: payload }
  );
  return {
    success: true,
    path,
    commitUrl: saved.commit?.html_url || repository.html_url,
    commitSha: saved.commit?.sha || ""
  };
});

exports.githubAppSetup = onRequest({
  region: REGION,
  secrets: [APP_ID, APP_PRIVATE_KEY]
}, async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const installationId = Number(req.query.installation_id);
  const action = typeof req.query.setup_action === "string" ? req.query.setup_action : "";
  const fail = code => res.redirect(302, SITE_URL + "?github_app=" + encodeURIComponent(code));

  if (!/^[a-f0-9]{64}$/.test(state) || !Number.isSafeInteger(installationId) || installationId <= 0 ||
      !["install", "update"].includes(action)) return fail("invalid");
  try {
    const stateRef = db.collection("githubAppInstallStates").doc(state);
    const stateData = await db.runTransaction(async transaction => {
      const stateSnapshot = await transaction.get(stateRef);
      if (!stateSnapshot.exists) return null;
      const data = stateSnapshot.data();
      transaction.delete(stateRef);
      if (!data.uid || !data.expiresAt || data.expiresAt.toMillis() < Date.now()) return null;
      return data;
    });
    if (!stateData) return fail("expired");

    const jwt = createAppJwt();
    const installation = await githubRequest(`/app/installations/${installationId}`, { token: jwt });
    const accountLogin = installation.account?.login || "";
    const accountType = installation.account?.type || "";
    await db.doc(`users/${stateData.uid}/integrations/githubApp`).set({
      installationId,
      accountLogin,
      accountType,
      repositorySelection: installation.repository_selection || "selected",
      connectedAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    }, { merge: true });
    return res.redirect(302, SITE_URL + "?github_app=connected");
  } catch (error) {
    console.error("NEXORA GitHub App setup failed:", error);
    return fail("setup_failed");
  }
});
