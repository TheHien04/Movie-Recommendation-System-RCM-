# Cinemate Web

Active React 19 + TypeScript frontend for Cinemate. It uses Vite for local development and production builds.

## Development

```bash
npm ci
npm run dev
```

Local development proxies API requests to `http://127.0.0.1:5001`; set `VITE_API_PROXY_TARGET` in the shell to use another backend. Production builds can set `VITE_API_URL` when the API is hosted on a separate origin. Same-origin deployments use the current host automatically.

## Quality commands

```bash
npm run lint
npm run test
npm run build
npm run test:e2e
```

## Source layout

- `src/pages/` contains route-level screens.
- `src/components/` contains reusable interface components.
- `src/lib/api/` contains API transport and domain calls; `src/lib/api.ts` preserves a single import surface for pages.
- `src/lib/` contains client-side state, storage, localization, and other shared utilities.
- `src/styles/` contains global foundation styles and home-page styles.
- `e2e/` contains Playwright browser flows.
