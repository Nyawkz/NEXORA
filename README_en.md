# NEXORA Games — Developer Guide

## What is NEXORA?

NEXORA is a platform for discovering, presenting, and distributing games. Games are published in GitHub repositories, and the NEXORA client uses their metadata to display game information, download the complete game package, and launch it. A game's repository is therefore the source of its distributable build—not merely a project page or a link to a standalone executable.


## Welcome

NEXORA welcomes games made by people, traditional development teams, AI-assisted workflows, and fully AI-generated code. **NEXORA is neutral toward AI-generated games.** We do not reject a game merely because it was created with an AI assistant. Every submission is evaluated by the same requirements: it must work, be complete, describe itself honestly, respect applicable law, and meet NEXORA's content and safety rules.

## The basic idea

A NEXORA game repository is the complete distributable project, not a link to a lone executable. A Windows game may need DLLs, data folders, engine runtimes, textures, audio, configuration files, and other resources beside its EXE. A web game may need HTML, JavaScript, stylesheets, assets, a service worker, and dependency lockfiles. NEXORA must be able to download the complete package, preserve its directory structure, and launch the declared entry point.

## Required repository contents

At the repository root:

- `nexora_metadata.json` — required machine-readable game manifest.
- `README.md` — recommended human-readable project overview, controls, requirements, and credits.
- The complete game package, including every runtime dependency and asset needed to launch.

For a web/PWA game, include non-empty `index.html`, `sw.js`, `manifest.json`, and `package-lock.json` when the project uses npm. Keep `package-lock.json` in version control and keep it synchronized with `package.json`. Do not add meaningless placeholder files merely to satisfy a checklist. For native games, these web files are not required unless the game itself uses a web frontend.

## Metadata

Create `nexora_metadata.json` in the repository root. Its required fields and examples are specified in [vibecode.md](vibecode.md). Paths must be relative to the repository root, use forward slashes, and point to files that actually exist. The metadata must identify the game, its version, developer, complete package layout, launch executable, working directory, target platform, and artwork.

## Artwork

Provide:
- A portrait cover with a 3:4 aspect ratio.
- A landscape cover with a 16:9 aspect ratio.
- At least one 16:9 gameplay screenshot; three or more are recommended.

Use readable, representative images. Do not use images that misrepresent the actual game. Store artwork in the repository and reference it by relative path in the metadata.

## AI-assisted / vibe-coded projects

If an AI assistant writes or edits your game, it must know NEXORA's packaging contract. Give it the complete [vibecode.md](vibecode.md) document, not just a short summary. Ask it to inspect the repository, preserve existing project architecture, implement the game, update metadata, and run the validation checklist. The AI must not invent file paths, claim a build succeeded without running it, omit dependencies, or replace a real implementation with placeholders.

## Download and launch expectations

NEXORA downloads the full selected game package or release archive, not just the executable. It preserves relative paths and launches the executable specified by `launch.executable` from `launch.working_directory`. All paths must remain inside the installed game directory. The game must not require the developer's private machine paths or credentials.

## Security and integrity

- Never commit secrets, tokens, private keys, passwords, signing credentials, or personal data.
- Do not use path traversal entries such as `../` in metadata paths.
- Do not make the game installer download and execute unrelated scripts without clear disclosure and user consent.
- Include third-party notices and licenses where required.
- Do not bundle malware, credential stealers, cryptominers, or hidden persistence mechanisms.
- Declare network access, external launchers, and additional runtime requirements honestly.

## Before publishing

1. Clone the repository into a clean directory.
2. Check that every metadata path exists.
3. Build the game from a clean checkout, if a build step is required.
4. Launch it from the declared working directory.
5. Verify that all assets and dependencies load.
6. Test the complete package, not just the developer's local build folder.
7. Update the version and metadata whenever you publish a new build.

For detailed instructions and a complete metadata template, read [vibecode.md](vibecode.md).
