# AURORA command centre

Node.js 24:

```bash
npm ci
npm run dev
```

Select **Simulation** for the complete browser-only demo, or **Connected Data**
for the configured API. Simulation never requires Python, Azure or credentials.

```bash
npm run lint
npm run test
npx playwright install chromium
npm run test:offline
```

The offline suite builds and tests the production frontend without an API.
`npm run test:e2e` additionally requires the root Python virtual environment;
it starts an isolated seeded backend automatically.

`npm run build` produces `dist/`. `npm run preview` serves it locally.
Serve over HTTP(S), not `file://`; static hosts must rewrite application routes
to `index.html`. The included Dockerfile supplies that behavior on port 8080.

Optional public API base URL: `.env.example`. The default `/api` is proxied to
loopback port 8000 by the development/preview server. The standalone container
does not proxy to a live API and instead returns an explicit unavailable response.
Never put credentials in any `VITE_` variable.

See the [root quickstart](../README.md), [operations guide](../docs/deployment.md)
and [dependency advisory](../docs/security.md#development-dependency-advisory).
