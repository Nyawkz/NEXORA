# NEXORA GitHub Bridge (Cloudflare Worker + D1)

This Worker is the secret-bearing backend for the NEXORA GitHub App integration. It is separate from GitHub Pages: private keys and installation tokens must never be shipped to the browser.

## What it does

- Accepts a Firebase ID token from the signed-in NEXORA user.
- Creates a short-lived, single-use installation state in D1.
- Redirects the user to install the NEXORA GitHub App on selected repositories.
- Receives the GitHub App Setup URL callback and binds the installation ID to the Firebase UID.
- Verifies Firebase ID tokens on repository-list requests.
- Creates short-lived GitHub App JWTs and installation access tokens server-side.
- Returns repository metadata to the browser. Installation tokens are never returned or persisted.

## 1. Create the D1 database

From this directory, with Wrangler installed and authenticated:

```powershell
npx wrangler login
npx wrangler d1 create nexora-github-bridge
```

Copy the returned database ID into `wrangler.toml`, replacing `REPLACE_AFTER_CREATING_D1`.

Apply the schema:

```powershell
npx wrangler d1 execute nexora-github-bridge --remote --file=schema.sql
```

## 2. First Worker deployment

```powershell
npx wrangler deploy
```

Open `https://YOUR-WORKER-URL/health`. It should return JSON with `ok: true`. The app secrets can be added after the GitHub App has been registered.

## 3. Register the GitHub App

Create a GitHub App at https://github.com/settings/apps/new with:

- Name: NEXORA
- Homepage URL: https://nyawkz.github.io/nexora-web/
- Setup URL: `https://YOUR-WORKER-URL/github/callback`
- Webhook: disabled for the initial version
- Installation: any account
- Repository permissions: Metadata — Read-only; Contents — Read-only
- Subscribe to no events for the initial repository-browser integration

Install it only on selected repositories. Do not grant organization administration or write access.

After creating the App, generate a private key. Add these Worker secrets (never commit their values):

```powershell
npx wrangler secret put GITHUB_APP_ID
npx wrangler secret put GITHUB_APP_SLUG
npx wrangler secret put GITHUB_APP_PRIVATE_KEY
```

Paste the private key exactly as downloaded, including PEM header/footer. The Worker accepts PKCS#1 and PKCS#8 PEM keys.

Deploy again after adding secrets:

```powershell
npx wrangler deploy
```

## 4. Connect the website

Edit `github-api-config.js` in the website repository and set `GITHUB_API_BASE` to the Worker URL, without a trailing slash. Push to main and wait for GitHub Pages deployment.

## API

- `GET /health` — public health check.
- `POST /github/install` — Firebase bearer token required; returns an installation URL.
- `GET /github/callback?installation_id=...&state=...` — GitHub App Setup URL callback.
- `GET /github/repos` — Firebase bearer token required; returns repositories accessible to this installation.

## Security notes

- Firebase ID tokens are verified against Google's published Secure Token JWKS and checked for project audience, issuer and expiry.
- Installation state is random, single-use and expires after 10 minutes.
- GitHub App JWTs and installation tokens are generated server-side.
- D1 stores only the installation ID and Firebase UID, never private keys or access tokens.
- CORS is restricted to the NEXORA GitHub Pages origin.
