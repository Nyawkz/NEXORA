# NEXORA Neon GitHub App bridge

The developer GitHub App bridge is deployed as the Neon Function `nexoraapi`.

## Function

- Project: `steep-cloud-31567558`
- Branch: `production` (`br-mute-wave-bhishee2`)
- Slug: `nexoraapi`
- Invocation URL: `https://br-mute-wave-bhishee2-nexoraapi.compute.c-10.eu-central-1.aws.neon.tech/`
- Health check: `GET /health`

## Neon secrets

All required secrets are configured on the active function deployment:

- `GITHUB_APP_ID`
- `GITHUB_APP_SLUG`
- `GITHUB_APP_PRIVATE_KEY`
- `NEXORA_SIGNING_SECRET`

The GitHub App private key remains server-side in Neon. Never put it in GitHub, source files, issues, or chat messages.

## GitHub App setup callback

After the website change in this branch is merged and deployed, update the GitHub App's **Setup URL** to:

`https://br-mute-wave-bhishee2-nexoraapi.compute.c-10.eu-central-1.aws.neon.tech/github/setup`

Do not change the Setup URL before the website change is live: the callback returns a signed connection token in the URL fragment, and the updated developer page stores it locally.

## API routes

- `POST /github/install-url` — Firebase ID token required.
- `GET /github/setup` — GitHub App installation callback.
- `GET /github/repositories` — Firebase ID token and signed connection token required.
- `POST /github/game-metadata` — Firebase ID token and signed connection token required.
- `POST /github/game-build` — Firebase ID token and signed connection token required; uploads a build up to 250 MiB to Neon Object Storage and writes `.nexora/releases.json`.
- `GET /health` — health check.

The function validates Firebase ID tokens against Google's published Secure Token certificates. Installation state and connection claims are HMAC-signed; no private key or GitHub installation token is sent to the browser. The browser stores only the signed, user-bound connection token in localStorage. The token expires after 90 days and can be renewed by reinstalling/reconnecting the GitHub App.

When a developer saves a game's metadata, the API writes it to the selected repository at `.nexora/game.json` using the GitHub App installation token.

The existing Firebase Authentication flow remains in place. Firebase callable Functions are no longer used by the updated developer page.

## Game build storage

The production branch has a public-read Neon Object Storage bucket named `nexora-game-builds`. The Function receives `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, and `AWS_REGION` as server-side secrets/configuration. The S3 access key is a scoped Neon credential with `storage:write`; no storage key is exposed to the browser.

The developer page accepts `.zip`, `.7z`, `.exe`, `.msi`, `.apk`, `.dmg`, and `.tar.gz` files up to 250 MiB. The Function validates the Firebase user, signed GitHub App connection, and selected installation repository before uploading. It then writes the public download URL, filename, version, byte size, and timestamp to `.nexora/releases.json` in that repository. A version can be published only once; increment the semantic version for each new build.

Build files are stored in the project's Object Storage, not committed to Git. The bucket is public-read so published download links can be opened without signing in. The Neon Free plan currently includes 5 GB of Object Storage per project; monitor usage before publishing large collections.
