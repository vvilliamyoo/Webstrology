# Webstrology

Webstrology is a browser-only Svelte 5 natal chart and horoscope app. It uses Astronomy Engine for supported planetary and lunar positions and stores user-owned data only in browser storage.

## Local setup

Requirements: Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Vite+ commands

```sh
pnpm vp dev
pnpm vp check
pnpm vp test --run
pnpm vp lint
pnpm vp fmt --check
pnpm vp build
pnpm vp preview
```

The normal scripts in `package.json` call `vp`, not the standalone Vite or Vitest CLIs.

## Deployment

The workflow at `.github/workflows/deploy-pages.yml` builds the static artifact and deploys it to GitHub Pages on pushes to `main` or a manual run.

Set the repository Pages source to GitHub Actions. The workflow sets `VITE_BASE_PATH` to `/<repository-name>/`. For a custom deployment, set `VITE_BASE_PATH` explicitly in `vite.config.ts` or the build environment.

## Privacy and calculation limits

Profiles, preferences, and cached readings stay in browser storage. Browser storage is origin-specific, unencrypted, unsynced, and can be cleared.

Place search sends only the typed place query to the Open-Meteo Geocoding API.

The app uses tropical zodiac placements and 30-degree equal houses. The initial release computes Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, and Pluto. North Node and Chiron are omitted until separately validated browser calculations are available. Birth time is required for Ascendant, Midheaven, IC, and houses.

The horoscope text is deterministic, local template prose mapped to calculated triggers. It is not AI-generated and is not professional advice.
