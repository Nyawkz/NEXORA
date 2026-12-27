# NEXORA GitHub OAuth integration

The developer area uses Firebase Authentication's GitHub OAuth provider. It does **not** use or require a GitHub App installation.

## User flow

1. The user signs in to their NEXORA account.
2. In Developer Space, they select **Connect GitHub**.
3. Firebase opens GitHub OAuth and requests the `repo` scope so private repositories owned by or shared with the user can be accessed.
4. The OAuth access token is kept in the current browser session (`sessionStorage`), not written to Firestore or localStorage.
5. The browser sends the Firebase ID token and GitHub OAuth token to the NEXORA API. The API validates the NEXORA identity and checks the GitHub token against GitHub's `/user` endpoint before using it.
6. The user selects a repository, saves `.nexora/game.json`, and imports the game into their NEXORA library.

## Firebase configuration

Enable **GitHub** as a sign-in provider in Firebase Authentication and configure the GitHub OAuth client ID and secret there. Add `nyawkz.github.io` to Firebase Authentication's authorized domains. The GitHub OAuth client secret must remain in Firebase configuration and must never be embedded in website JavaScript.

The OAuth provider requests:
- `repo` — list and read/write repositories the user can access, including private repositories.
- `read:user` and `user:email` — identify the connected GitHub account.

The OAuth credential is associated with the signed-in NEXORA account through Firebase `linkWithPopup`; reconnecting an already-linked provider uses `reauthenticateWithPopup` to obtain a fresh short-lived browser-session token.

## Neon API

- Project: `steep-cloud-31567558`
- Production branch: `br-mute-wave-bhishee2`
- Function: `nexoraapi`
- Invocation URL: `https://br-mute-wave-bhishee2-nexoraapi.compute.c-10.eu-central-1.aws.neon.tech/`
- Health check: `GET /health`

Routes:
- `GET /github/repositories` — Firebase ID token + GitHub OAuth token.
- `GET /github/game?repository=owner/name` — reads `.nexora/game.json` and optional `.nexora/releases.json`.
- `POST /github/game-metadata` — writes `.nexora/game.json` through the user's OAuth permissions.
- `POST /github/game-build?repository=...&name=...&version=...&filename=...` — uploads a build up to 250 MiB to NEXORA Object Storage, then writes the release record to `.nexora/releases.json`.
- `GET /health` — health check.

The browser sends the Firebase ID token in `Authorization: Bearer` and the GitHub OAuth access token in `X-GitHub-Token`. The API validates the Firebase token using Google's public Secure Token certificates and validates the GitHub token using GitHub's `/user` endpoint. GitHub App IDs, private keys, installation IDs, and signed App connection tokens are not used.

## Game metadata

Example `.nexora/game.json`:

```json
{
  "schemaVersion": 1,
  "platform": "NEXORA",
  "name": "My Game",
  "description": "A game published through GitHub",
  "genre": "Adventure",
  "version": "1.0.0",
  "launchUrl": "https://username.github.io/my-game/"
}
```

The version uses semantic versioning. When the repository's version is greater than the installed version, the NEXORA library displays an **Update** action and refreshes the installed metadata after the user activates it.

## Build storage

The production Neon branch uses the public-read Object Storage bucket `nexora-game-builds`. Neon injects `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, and `AWS_REGION` into the function. These credentials remain server-side.

Supported build formats: ZIP, 7Z, EXE, MSI, APK, DMG, and TAR.GZ, up to 250 MiB per file. Build binaries are stored in Object Storage rather than committed to the source repository. The public download URL, version, filename, byte size, and timestamp are written to `.nexora/releases.json`.
