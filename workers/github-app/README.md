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
- Homepage URL: https://nyawkz.github.io/NEXORA/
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

## Creator Space game publishing API

The Worker also stores developer-owned game metadata in D1. The source repository remains on GitHub; NEXORA stores only the game page metadata and selected repository paths.

Apply the migration to the existing D1 database before deploying this version:

```bash
npx wrangler d1 migrations apply nexora-github-bridge --remote
npx wrangler deploy
```

The migration is in `migrations/0002_developer_games.sql`. Keep the original GitHub App installation restricted to only the repositories the developer selects.

New authenticated endpoints:
- `GET /github/repo-files?repo=owner/name&branch=main` — list files from an installed repository branch.
- `GET /github/repo-asset?repo=owner/name&branch=main&path=assets/cover.png` — stream a selected private image for cover-ratio validation.
- `GET /games` — list the signed-in developer's own games.
- `POST /games` — create a game page after the Worker verifies the selected executable and artwork paths against the repository tree.
- `GET /games/{id}` — read the owner's game metadata.
- `GET /games/{id}/asset?asset=landscape|portrait|screenshot-0` — stream selected private artwork through the Worker.
- `GET /games/{id}/archive` — stream a repository archive for the owner's desktop NEXORA client.

The browser and desktop client never receive a GitHub installation token. The Worker creates short-lived installation tokens server-side and checks ownership on each game-specific request.
