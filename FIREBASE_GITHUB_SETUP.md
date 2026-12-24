# NEXORA: Firebase and GitHub setup

The website now has a Firestore-backed owned-game library, a developer workspace, Firebase GitHub OAuth linking, and a Cloudflare Worker bridge for GitHub App repository access. The following account-owner setup is still required.

## 1. Enable Cloud Firestore

1. Open https://console.firebase.google.com/project/nexora-15a7f/firestore
2. Create the default Firestore database in production mode.
3. Open Rules and publish the contents of `firestore.rules` from this repository.

Collections:
- `users/{uid}/library/{gameId}` — games owned by the account.
- `users/{uid}/developerProjects/{projectId}` — developer projects.

The browser is intentionally denied all writes. Ownership and publication records must be granted by a trusted server/admin process; otherwise users could add games to their own libraries for free.

Suggested library document fields: `title`, `developer`, `description`, `coverUrl`, `version`, `acquiredAt` (Firestore Timestamp), `launchUrl` (HTTPS).

## 2. Enable GitHub OAuth for Firebase Authentication

1. Open https://console.firebase.google.com/project/nexora-15a7f/authentication/providers
2. Enable the GitHub provider.
3. Create a GitHub OAuth App at https://github.com/settings/developers.
4. Set its Authorization callback URL to exactly: `https://nexora-15a7f.firebaseapp.com/__/auth/handler`.
5. Copy the GitHub OAuth Client ID and Client Secret into Firebase GitHub provider settings, then save.
6. Ensure Firebase authorized domains include `nyawkz.github.io`.

The website uses this OAuth App only to sign in or link a GitHub identity to an existing NEXORA account. It requests `read:user` and `user:email`, not broad private-repository access.

## 3. Deploy the GitHub App repository bridge

The Cloudflare Worker implementation is in `workers/github-app/`. Follow its [README](workers/github-app/README.md):

1. Create a Cloudflare D1 database and replace the placeholder ID in `workers/github-app/wrangler.toml`.
2. Apply `workers/github-app/schema.sql`.
3. Deploy the Worker once and verify its `/health` endpoint.
4. Register a separate GitHub App at https://github.com/settings/apps/new. Set its Setup URL to `https://YOUR-WORKER-URL/github/callback`.
5. Grant only Repository Metadata (read-only) and Contents (read-only). Install it on selected repositories.
6. Add Worker secrets `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, and `GITHUB_APP_PRIVATE_KEY`, then deploy again.
7. Set the Worker URL in `github-api-config.js` and push the website changes.

The GitHub OAuth App in step 2 and the GitHub App in this step are separate registrations with different purposes. The Worker verifies Firebase ID tokens and generates short-lived GitHub installation tokens on the server. It never sends installation tokens or private keys to the browser.

## 4. Ownership and publishing backend

The Library and Developer pages read user-scoped Firestore records. They deliberately cannot create purchase or project records from the browser. A trusted backend must issue library ownership after a purchase/grant and create developer project records after repository import/publication. This prevents users from granting themselves paid games by editing browser requests.

The GitHub bridge now handles selected-repository installation and listing. Game upload storage, purchase processing, release moderation, and publishing still need a trusted backend and storage bucket; those are not safely executable on GitHub Pages.

## 5. Deploy and verify

Push to `main`, then wait for the Deploy NEXORA website GitHub Actions workflow to finish. Verify the Library and Developer pages at the public site.
