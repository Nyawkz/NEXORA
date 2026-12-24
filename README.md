# NEXORA Website

Official static website for NEXORA, published with GitHub Pages.

## Local validation

```bash
npm ci
npm run build
```

## Deployment

Every push to `main` runs `.github/workflows/deploy-pages.yml` and deploys the static site to GitHub Pages.

## Windows download publishing

The website reads the latest public GitHub Release from this repository and selects the latest Windows ZIP/EXE asset. The NEXORA source repository remains private; only release binaries are mirrored here.

To publish a private NEXORA release to this public repository, add a repository Actions secret named `NEXORA_PUBLIC_REPO_TOKEN` to `Nyawkz/nexora`. The token must have **Contents: Read and write** access to `Nyawkz/nexora-web`. Then publish a release in the private `Nyawkz/nexora` repository. The private repository's `.github/workflows/build-windows.yml` creates the private release and mirrors only the ZIP binary into a matching public release here when the secret is configured. Never put this token in the website or desktop application.
