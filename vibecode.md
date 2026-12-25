# NEXORA Vibe-Coding and Game Packaging Specification

**Audience:** AI coding assistants, autonomous coding agents, and developers using AI-assisted workflows.  
**Status:** Repository packaging contract for NEXORA game projects.

## 1. NEXORA's position on AI-generated games

NEXORA is neutral toward games created with AI. A game may be hand-written, AI-assisted, or generated mostly or entirely by an AI coding system. The origin of the code is not, by itself, a reason to accept or reject a submission.

However, an AI-generated game must meet exactly the same technical and content requirements as any other game. A game that only works inside an AI preview, contains placeholder buttons, lacks runtime files, or cannot be launched from a clean download is not a complete NEXORA package.

**If you want to vibe-code a game for NEXORA, the AI assistant must know the complete NEXORA packaging contract before it starts implementing the project.** Give the assistant this document and the repository's existing files. Do not merely tell it "make a game for NEXORA" and expect it to guess the launcher requirements.

## 2. Instructions to give your AI coding assistant

Use a prompt similar to this:

> Read the complete NEXORA Vibe-Coding and Game Packaging Specification before changing anything. Inspect the entire existing repository and identify its framework, build process, runtime dependencies, and current entry point. Preserve the project's existing architecture unless a change is necessary and explained.
>
> Implement a complete, working game. Do not create placeholder-only screens or fake functionality. Ensure the repository contains the complete distributable game, including runtime libraries, assets, data files, and all dependencies required after download.
>
> Create and maintain a valid `nexora_metadata.json` at the repository root using the exact schema in this document. Every path must be repository-relative and must point to a real file. Configure the correct executable, working directory, arguments, platform, version, and artwork.
>
> For web/PWA games, ensure `index.html`, `sw.js`, and `manifest.json` exist and are non-empty. If npm is used, commit a valid `package-lock.json` synchronized with `package.json`. Do not omit the lockfile.
>
> Before finishing, run the project's real build and validation commands. Test the game from a clean checkout or clean packaged directory, not only from the development environment. Verify that the declared launch path works and that all resources load. Never claim a build or test passed unless you actually ran it. Report any test you could not run.

The developer remains responsible for reviewing the generated code, licenses, assets, dependencies, and final package.

## 3. Required repository layout

A typical native Windows game repository:

```text
my-game/
├── nexora_metadata.json
├── README.md
├── LICENSE
├── Game.exe
├── Game_Data/
│   ├── ...
├── runtime/
│   ├── required-runtime-files...
├── assets/
│   ├── cover-portrait.png
│   ├── cover-landscape.png
│   ├── screenshot-01.png
│   └── screenshot-02.png
└── third-party-notices.txt
```

A typical web/PWA game repository:

```text
my-web-game/
├── nexora_metadata.json
├── README.md
├── index.html
├── sw.js
├── manifest.json
├── package.json
├── package-lock.json
├── src/
├── public/
│   ├── assets/
│   └── icons/
└── assets/
    ├── cover-portrait.png
    ├── cover-landscape.png
    └── screenshots/
```

These are examples, not mandatory directory names. Your actual paths must match the metadata exactly. Keep the whole distributable game in the repository or in the complete release archive referenced by the package configuration. Do not commit generated caches, temporary build folders, editor swap files, or unnecessary intermediate artifacts.

### 3.1 Complete package rule

NEXORA must obtain everything required to run the game. Do not point the launcher only to an EXE while leaving required DLLs, data directories, engine files, textures, audio, fonts, configuration, or runtime components out of the downloadable package.

The executable's neighboring files and directory hierarchy may be essential. Preserve them. If a game requires an installer or a separate runtime, document it clearly and do not silently execute external installers.

For large games, a versioned GitHub Release archive can be used instead of storing large binaries directly in Git history. The archive must contain the complete game package and must match the metadata version. Do not use a source-code ZIP as a substitute if it does not contain the built runtime package.

## 4. The `nexora_metadata.json` file

This file is mandatory and must be placed at the repository root. It is the machine-readable contract between the game repository and NEXORA.

### 4.1 Required schema

```json
{
  "schema_version": 1,
  "id": "studio-name.game-slug",
  "title": "Example Game",
  "version": "1.0.0",
  "description": "A concise and accurate description of the game.",
  "developer": {
    "name": "Studio or Developer Name",
    "url": "https://github.com/example"
  },
  "repository": {
    "provider": "github",
    "branch": "main",
    "package_path": ".",
    "release_tag": null
  },
  "platforms": [
    {
      "os": "windows",
      "architecture": "x64"
    }
  ],
  "launch": {
    "type": "executable",
    "executable": "Game.exe",
    "working_directory": ".",
    "arguments": [],
    "requires_admin": false
  },
  "assets": {
    "portrait_cover": "assets/cover-portrait.png",
    "landscape_cover": "assets/cover-landscape.png",
    "screenshots": [
      "assets/screenshot-01.png",
      "assets/screenshot-02.png"
    ]
  },
  "requirements": {
    "internet": "optional",
    "runtime": [],
    "notes": ""
  },
  "content": {
    "genre": ["adventure"],
    "tags": [],
    "language": ["en"],
    "age_rating": "not_rated"
  }
}
```

### 4.2 Field definitions

| Field | Required | Meaning |
|---|---:|---|
| `schema_version` | Yes | Metadata schema version. Use integer `1`. |
| `id` | Yes | Stable unique slug, preferably `developer.game-name`. Do not change it between releases. |
| `title` | Yes | Public game title. |
| `version` | Yes | Game version, preferably semantic versioning such as `1.2.0`. |
| `description` | Yes | Accurate short description. Do not use marketing claims that the game does not support. |
| `developer.name` | Yes | Public developer or studio name. |
| `developer.url` | No | Public developer/project URL. |
| `repository.provider` | Yes | Currently `github`. |
| `repository.branch` | Yes | Branch containing the package. |
| `repository.package_path` | Yes | Package root relative to the repository root; usually `.`. |
| `repository.release_tag` | No | GitHub Release tag when using a complete release archive; otherwise `null`. |
| `platforms` | Yes | Supported operating systems and architectures. |
| `launch.type` | Yes | Currently `executable` for native games. |
| `launch.executable` | Yes | Relative path to the actual executable or approved launcher entry point. |
| `launch.working_directory` | Yes | Relative working directory; usually `.` or the executable's containing folder. |
| `launch.arguments` | Yes | Array of command-line arguments. Use an empty array when none are needed. |
| `launch.requires_admin` | Yes | Must normally be `false`. Explain any exceptional requirement. |
| `assets.portrait_cover` | Yes | Relative path to a 3:4 portrait cover. |
| `assets.landscape_cover` | Yes | Relative path to a 16:9 landscape cover. |
| `assets.screenshots` | Yes | Array of one or more real gameplay screenshots. |
| `requirements.internet` | Yes | One of `required`, `optional`, or `offline`. |
| `requirements.runtime` | Yes | Additional runtime prerequisites, such as a named .NET Desktop Runtime or VC++ Redistributable. Use an empty array if none. |
| `requirements.notes` | Yes | Additional launch notes; use an empty string if none. |
| `content.genre` | Yes | One or more genres. |
| `content.tags` | Yes | Search/discovery tags. |
| `content.language` | Yes | Supported in-game language codes. |
| `content.age_rating` | Yes | Declared age-rating value; use `not_rated` if no rating has been assigned. |

The example is a template. Replace every example value with accurate project information. Do not leave `Example Game`, `studio-name.game-slug`, or other sample values in a real submission.

### 4.3 Path rules

- All file and directory paths are relative to the repository root or the declared package root.
- Use forward slashes (`/`) on every operating system.
- Do not use absolute paths such as `C:\Games\MyGame\Game.exe`.
- Do not use parent traversal such as `../secret/file`.
- Do not use URLs where a local file path is expected.
- Match filename capitalization exactly.
- Every referenced executable, working directory, cover, screenshot, and required resource must exist.
- Keep the executable and its supporting files in the same relative layout in the downloaded package.

### 4.4 Example for a game inside a subfolder

If the game is stored in `release/windows/`, set:

```json
{
  "repository": {
    "provider": "github",
    "branch": "main",
    "package_path": "release/windows",
    "release_tag": null
  },
  "launch": {
    "type": "executable",
    "executable": "Game.exe",
    "working_directory": ".",
    "arguments": [],
    "requires_admin": false
  }
}
```

The executable path is relative to `package_path`, not the repository root. Keep this convention consistent throughout the project.

## 5. Artwork requirements

Required artwork:

- **Portrait cover:** 3:4 aspect ratio. Recommended size: 900 × 1200 px.
- **Landscape cover:** 16:9 aspect ratio. Recommended size: 1600 × 900 px.
- **Screenshots:** 16:9 preferred. Recommended size: 1280 × 720 px or higher.

PNG and JPEG are acceptable. Use descriptive filenames and keep them inside the repository. Screenshots must come from the actual game. Do not pass off AI concept art as a gameplay screenshot. AI-generated cover art is acceptable when you have the rights to use it and it does not misrepresent the game.

## 6. Web games and PWA requirements

For a web/PWA game, the repository must contain non-empty:

- `index.html` — real game entry page.
- `sw.js` — service worker implementing the intended caching/offline behavior.
- `manifest.json` — valid web app manifest.
- `package-lock.json` — when npm is used.

If `package.json` exists, keep `package-lock.json` committed and synchronized. Run `npm install` when dependency declarations change, then run the project's build and test commands. Do not delete the lockfile to bypass dependency issues.

A PWA should cache the files it actually needs for offline launch. Do not claim offline support if essential assets are fetched from an uncached external host. Avoid caching private account data or authentication tokens in the service worker.

For a web game, the launch configuration must use the web-game launch type supported by the NEXORA client version. Until that client capability is available, do not pretend a web URL is a native executable. Keep the actual browser entry point at the repository root or document its subdirectory clearly.

## 7. Build, dependencies, and runtime

- Include all redistributable runtime files required by the game.
- Document prerequisites that cannot legally or practically be bundled.
- Pin dependencies using the project's lockfile.
- Do not rely on files that exist only on the developer's computer.
- Do not hardcode a developer's home directory, username, machine-specific drive, or local absolute path.
- Do not assume the user has the same SDK, editor, game engine, or development tools installed.
- If a build is required, provide a reproducible build process in `README.md`.
- If distributing a prebuilt game, include the complete runtime output, not only the source project.

## 8. Security, permissions, and user trust

A game package is downloaded and executed on a user's computer. Treat that as a high-trust operation.

- Never include passwords, API keys, OAuth secrets, GitHub tokens, private keys, certificates, or personal data in the repository or metadata.
- Do not ask the AI assistant to reveal, print, or commit secrets.
- Do not use metadata to request administrator privileges unless strictly necessary and explicitly justified.
- Do not add hidden startup tasks, persistence, credential collection, process injection, or unrelated background activity.
- Do not bundle malware, ransomware, spyware, cryptominers, or credential theft.
- Disclose network communication, telemetry, account requirements, external launchers, and third-party services.
- Respect licenses for engines, libraries, fonts, music, images, and other third-party content.
- Keep a `LICENSE` and third-party notices where appropriate.

## 9. Versioning and updates

- Keep `id` stable across releases.
- Update `version` whenever you publish a materially new build.
- Keep the repository branch or release tag accurate.
- Ensure the metadata and downloaded package refer to the same version.
- Prefer immutable, versioned GitHub Release assets for large builds.
- Do not overwrite an existing release asset with different contents while keeping the same version identifier.

## 10. Validation checklist

Before marking a game ready for NEXORA, verify all of the following:

- [ ] `nexora_metadata.json` exists at the repository root and is valid JSON.
- [ ] Every required metadata field is present and has the correct type.
- [ ] The game ID is stable and unique.
- [ ] Every metadata path exists and stays inside the package.
- [ ] The executable and working directory are correct.
- [ ] The complete game package includes all DLLs, data, assets, and runtime dependencies.
- [ ] The portrait cover is 3:4.
- [ ] The landscape cover is 16:9.
- [ ] At least one real gameplay screenshot is included.
- [ ] For web/PWA games: `index.html`, `sw.js`, and `manifest.json` are non-empty.
- [ ] For npm projects: `package-lock.json` exists and matches `package.json`.
- [ ] No secrets or personal data are committed.
- [ ] The game builds from a clean checkout, if applicable.
- [ ] The game launches from the declared working directory.
- [ ] The complete downloaded package was tested, not just the local development folder.
- [ ] The README explains controls, requirements, build steps, and known limitations.
- [ ] Version and release information are consistent.

## 11. What the AI assistant must report

When the implementation is finished, the AI assistant must provide a concise engineering report containing:

1. The files it created or changed.
2. The final game ID and version.
3. The executable and working directory declared in metadata.
4. The package layout and where the complete distributable files are stored.
5. The build and test commands it actually ran.
6. The result of each test, including failures.
7. Any requirement it could not verify.
8. Any external runtime, network, or account requirement.

The assistant must not say "everything works" merely because code was generated. It must distinguish implemented, built, and actually tested behavior.

---

**The central rule:** NEXORA does not care whether a game was vibe-coded. It cares that the delivered repository is a complete, safe, accurately described, and launchable game package.
