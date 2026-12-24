# NEXORA: Firebase and GitHub setup

Client-side library, developer workspace, GitHub account linking and Firestore rules are now in the repository. The following console-side setup must be completed by the project owner.

## 1. Enable Cloud Firestore

1. Open https://console.firebase.google.com/project/nexora-15a7f/firestore
2. Create the default Firestore database in production mode.
3. Open Rules and publish the contents of `firestore.rules`.

Collections:
- `users/{uid}/library/{gameId}` — games owned by the account.
- `users/{uid}/developerProjects/{projectId}` — developer projects.

The browser is intentionally denied all writes. Ownership and publication records must be granted by a trusted server/admin process; otherwise users could add games to their own libraries for free.

Suggested library document fields: `title`, `developer`, `description`, `coverUrl`, `version`, `acquiredAt` (Firestore Timestamp), `launchUrl` (HTTPS).

## 2. Enable GitHub OAuth for Firebase Authentication

1. Open https://console.firebase.google.com/project/nexora-15a7f/authentication/providers
2. Enable the GitHub provider.
3. Create a GitHub OAuth App at https://github.com/settings/developers.
4. Set its Authorization callback URL to exactly: `https://nexora-15a7f.firebaseapp.com/__/auth/handler`
5. Copy the GitHub OAuth Client ID and Client Secret into Firebase GitHub provider settings, then save.
6. Ensure Firebase authorized domains include `nyawkz.github.io`.

The website uses GitHub OAuth to sign in or link a GitHub identity to an existing NEXORA account. It requests only `read:user` and `user:email`; it does not request broad private repository access.

## 3. Repository integration (GitHub App)

A GitHub identity link is not repository access. To list and import repositories safely, NEXORA needs a GitHub App with selected-repository permissions and a trusted backend that can hold its private key and exchange installation tokens.

Do not put a GitHub App private key, OAuth client secret, or installation token in this static website or public repository. GitHub Pages cannot run the required secret-bearing callback/API.

After registering the GitHub App, we need its App ID and slug, Client ID and Client Secret, private key, callback/webhook URLs, and a server deployment target with secret storage and a small persistent database. These values cannot be fabricated from the repository.

## 4. Deploy and verify

Push to `main`, then wait for the Deploy NEXORA website GitHub Actions workflow to finish. Verify the Library and Developer pages at the public site.

The frontend remains read-only for ownership and project records until the trusted backend is configured.
