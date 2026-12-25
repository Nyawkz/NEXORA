# NEXORA Games

**NEXORA is neutral toward AI-generated games.** Games made with AI-assisted or "vibe-coding" workflows are welcome under the same technical, safety, and content requirements as any other project. The important part is that the developer provides a complete, reproducible game package and accurate metadata.

## Documentation

Read the guide in your preferred language:

- [العربية — Arabic](README_ar.md)
- [简体中文 — Chinese (Simplified)](README_zh.md)
- [English](README_en.md)
- [Français — French](README_fr.md)
- [Русский — Russian](README_ru.md)
- [Español — Spanish](README_es.md)

## For AI-assisted development

If you use an AI coding assistant, give it the complete [Vibe-coding and packaging guide](vibecode.md) **before** asking it to prepare or modify a game for NEXORA. It explains the required repository structure, the `nexora_metadata.json` contract, asset paths, launch configuration, packaging, validation, and common mistakes.

## Quick requirements

- Keep the complete game in its repository. Do not upload only the executable.
- Add a valid `nexora_metadata.json` at the repository root.
- Set the launch executable and working directory to real, repository-relative paths.
- Include all runtime libraries, assets, data files, and dependencies needed by the game.
- Provide a 3:4 portrait cover, a 16:9 landscape cover, and screenshots.
- Never commit passwords, API keys, access tokens, private keys, or other secrets.
- Use GitHub Releases for large, versioned game packages when appropriate; the package must still contain the complete game.

See [vibecode.md](vibecode.md) for the full specification.
