# NEXORA GitHub App Bridge

This backend lets authenticated NEXORA developers install the NEXORA GitHub App, select one of the repositories granted to that installation, and save game metadata through the website UI. The browser never receives the GitHub App private key or an installation access token.

## Architecture

- GitHub OAuth is not required for developer features. The NEXORA GitHub App alone grants repository-scoped access.
- Firebase Authentication protects callable functions.
- Firebase Cloud Functions (Node.js 22, `europe-west1`) create installation links, list repositories, and commit metadata.
- The GitHub App installation grants repository-scoped `Contents: Read and write` and `Metadata: Read-only`.
- Metadata is stored in each selected repository at `.nexora/game.json`. NEXORA generates this file; developers edit ordinary form fields.
- Firestore stores the installation ID under `users/{uid}/integrations/githubApp`. Installation state is short-lived and single-use.
- The Windows app and website share the same Firebase UID. When GitHub App setup starts in the desktop app, `createDesktopLoginHandoff` creates a random, single-use code (2-minute lifetime) bound to the authenticated UID. The website exchanges it through `exchangeDesktopLoginHandoff` for a Firebase custom token, signs into that same UID, and automatically starts GitHub App installation if it is not already connected.
- Both clients then read the same Firestore integration through `listGitHubAppRepositories`. The desktop polls this callable after the browser flow; the website refreshes its repository list after the GitHub callback.
- The handoff code is stored only as a SHA-256 hash in Firestore. The custom token is returned only to the browser over the callable response; neither the Firebase refresh token nor GitHub App private key is put in the URL.
- The local browser bridge is used only for website-to-desktop session synchronization. It is not the source of truth for GitHub App connection state.

## 1. Create or configure the GitHub App

Open https://github.com/settings/apps and create a GitHub App.

Recommended settings:

- GitHub App name: `NEXORA`
- Homepage URL: `https://nyawkz.github.io/NEXORA/`
- Setup URL: `https://europe-west1-nexora-15a7f.cloudfunctions.net/githubAppSetup`
- Webhook: disabled for the first release
- Repository permissions:
  - Contents: Read and write
  - Metadata: Read-only
- Subscribe to no events for the first release.
- Allow installation on any account.
- Do not request organization administration, Actions, issues, or pull-request permissions.

After creating the App, generate a private key. Keep the downloaded PEM file private.

## 2. Configure Firebase secrets

Install or update Firebase CLI, sign in, and select project `nexora-15a7f`. From the repository root, run:

```bash
firebase functions:secrets:set GITHUB_APP_ID
firebase functions:secrets:set GITHUB_APP_PRIVATE_KEY
firebase functions:secrets:set GITHUB_APP_SLUG
```

Enter:
- `GITHUB_APP_ID`: the numeric App ID from the GitHub App settings.
- `GITHUB_APP_PRIVATE_KEY`: the complete PEM private key, including BEGIN/END lines.
- `GITHUB_APP_SLUG`: the URL slug from the GitHub App URL, not its display name.

Never put these values in Git, GitHub Pages, browser code, screenshots, or chat messages.

## 3. Deploy the backend

From the repository root:

```bash
cd functions
npm install
cd ..
# Keep functions/package-lock.json committed after the first install.
firebase deploy --only functions
```

The first deployment requires a Firebase project with Cloud Functions billing and the required Google Cloud APIs enabled. The first `npm install` creates `functions/package-lock.json`; keep that lockfile committed for reproducible backend installs. The root `package-lock.json` remains in place for the GitHub Pages workflow. The deployed setup URL must match the GitHub App Setup URL exactly.

## 4. Install and test

1. Open https://nyawkz.github.io/NEXORA/developers/.
2. Sign in to NEXORA.
3. Choose **Connect GitHub App**.
4. GitHub displays the repository-selection screen. Select only the repositories NEXORA should manage.
5. Return to NEXORA, choose a repository, enter the game's name, description, genre, and version, then save.
6. Verify that the commit created or updated `.nexora/game.json` in that repository.

No separate GitHub OAuth link is needed for NEXORA developer access.
