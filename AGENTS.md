# AGENTS.md

## Layout
- `front/` — Angular 21 (standalone + SSR), viem, Tailwind v4.
- `backend/` — Python 3.11 FastAPI: satellite/weather analytics, oracle + scheduler, SQLite history and a JSON-RPC proxy (`POST /rpc`, `app/routers/rpc.py`) used by the front.
- `contracts/` — Solidity 0.8.24 + Hardhat (TypeScript). Deploy scripts export ABIs/addresses to `front/src/app/web3/generated/` and `backend/app/chain/`.
- `docs/` — scoring, insurance, deploy (C-Chain; optional L1) and demo docs. `docker-compose.yml` at the root.
- There is no root `package.json` or workspace. Run npm commands from `front/` or `contracts/`.

## Networks
- Target: Avalanche C-Chain — Fuji (43113) for testnet, mainnet (43114) only after the production blockers in `docs/roadmap-tecnico.md`. Guide: `docs/deploy-c-chain.md`. The front picks mainnet > Fuji > local by exported deployment (`resolveChainId` in `front/src/app/core/config.ts`). No Fuji deployment exists yet (needs `npm run deploy:fuji` with a funded key).
- Payment token policy in `contracts/scripts/payment-token.ts`: Circle USDC on Fuji (MockUSDC with `USE_MOCK_USDC=true`), Circle USDC only on mainnet behind `ALLOW_MAINNET_DEPLOY=true`.
- The old OrbiTag L1 (500301) is retired (validator out of balance, RPC down); its deployment is archived in `contracts/deployments/archive/`. Custom L1 support is optional (`window.AGRO_L1`, `docs/deploy-l1.md`).
- Local Hardhat (31337): `docker compose --profile local up -d --build` with the localhost env vars (see `docker-compose.yml`), front with `?chain=31337`.
- Public RPCs are rate limited (HTTP 429). Front reads go through the backend `/rpc` proxy (batching, cache, retries); front target and backend `CHAIN_NETWORK`/`RPC_URL` must be the same chain. Avoid high-frequency polling.
- Never commit `.env` files (they hold deployer/oracle private keys).

## Commands
- Front (`front/`): `npm install`, `npm start` (http://localhost:4200), `npm run build` (default config is `production`), `npm test` (Vitest + jsdom, not Karma; `ng test --no-watch` for a one-shot run), `npm run serve:ssr:front` (SSR server on `PORT`, default 4000).
- Backend (`backend/`): `pip install -r requirements-dev.txt`, `pytest`, `uvicorn app.main:app --reload --port 8000`. Config via `backend/.env` (see `.env.example`).
- Contracts (`contracts/`): `npm test`, `npm run deploy:local|deploy:fuji|deploy:avalanche`, `npm run seed:<network>`.
- No lint script exists in the front. Format with `npx prettier --write .`; config in `.prettierrc` (100 cols, single quotes, Angular parser for `*.html`).

## Conventions & gotchas
- SSR is enabled: `outputMode: server`, entry `src/main.server.ts`, Express handler in `src/server.ts`. `src/app/app.routes.server.ts` prerenders `/` and `/nosotros`; `window` is not available there, so chain config must not depend on `window` alone.
- Tailwind CSS v4 is wired through `@tailwindcss/postcss`; `src/styles.css` uses `@import 'tailwindcss'`. There is no `tailwind.config` file.
- TypeScript is `strict` with `strictTemplates`. `noPropertyAccessFromIndexSignature` is on, so index-signature access must use brackets (e.g. `process.env['PORT']`).
- Angular component prefix is `app`; use the CLI (`ng generate ...`) for scaffolding.
- Tests use Vitest globals — `describe`/`it`/`expect` need no import (`tsconfig.spec.json` includes `vitest/globals`).

## Roadmap and handoff
- Remaining technical work and its progress log live in `docs/roadmap-tecnico.md` (section "Registro de avance"). Read it before starting and update it when you finish a task.
- CI: `.github/workflows/ci.yml` runs backend pytest, front build + tests and Hardhat tests.
- Oracle writes require `OPERATOR_API_TOKEN`; the oracle refuses to sign without fresh real evidence (`backend/app/services/evidence.py`).
