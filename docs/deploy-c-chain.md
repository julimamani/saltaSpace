# Deploy en la Avalanche C-Chain (Fuji y mainnet)

OrbiTag se despliega en la **C-Chain** de Avalanche: Fuji para testnet (target por defecto) y
mainnet sólo cuando estén cerrados los bloqueantes de producción de
[roadmap-tecnico.md](roadmap-tecnico.md). La L1 propia 500301 quedó retirada (motivos en
[deploy-l1.md](deploy-l1.md)).

| Dato | Fuji (testnet) | Mainnet |
|---|---|---|
| Red Hardhat / `CHAIN_NETWORK` | `fuji` | `avalanche` |
| Chain ID | 43113 | 43114 |
| RPC público | https://api.avax-test.network/ext/bc/C/rpc | https://api.avax.network/ext/bc/C/rpc |
| Explorer | https://testnet.snowtrace.io | https://snowtrace.io |
| USDC de Circle (6 decimales) | `0x5425890298aed601595a70AB815c96711a31Bc65` | `0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E` |
| Faucets | AVAX: https://core.app/tools/testnet-faucet/?subnet=c&token=c · USDC: https://faucet.circle.com | — |

Las direcciones de USDC son las publicadas por Circle
(https://developers.circle.com/stablecoins/usdc-contract-addresses). El deploy verifica que
el token tenga código y 6 decimales en la red destino.

## Política del token de pago (`contracts/scripts/payment-token.ts`)

- **Fuji**: USDC de Circle por defecto. `USE_MOCK_USDC=true` despliega `MockUSDC` con faucet
  público, útil para demos donde cada inversor necesita saldo rápido.
- **Mainnet**: siempre USDC de Circle; `MockUSDC` u otro token se rechazan. Además el deploy
  exige `ALLOW_MAINNET_DEPLOY=true`, que **no** debe activarse antes de cerrar los bloqueantes
  (correcciones de contratos, auditoría, roles en multisig).
- **Local (31337)**: `MockUSDC`, salvo `USDC_ADDRESS`.
- `npm run seed:*` está deshabilitado en mainnet.

## Fuji paso a paso

1. **Wallets**: deployer y oráculo (idealmente distintas), con AVAX de test del faucet.
2. **Contratos**
   ```bash
   cd contracts
   cp .env.example .env    # DEPLOYER_PRIVATE_KEY=0x...  ORACLE_ADDRESS=0x...  COMPLIANCE_ADDRESS=0x...
   npm install
   npm test
   npm run deploy:fuji     # deployments/fuji.json + ABIs/direcciones a front/ y backend/
   npm run seed:fuji       # opcional: 2 lotes de ejemplo (con USDC de Circle no siembra inversiones ni pool)
   ```
   El deployer queda como admin (`DEFAULT_ADMIN_ROLE`, `PAUSER_ROLE`, `SETTLER_ROLE`);
   `ORACLE_ADDRESS` recibe `ORACLE_ROLE` y `COMPLIANCE_ADDRESS`, `COMPLIANCE_ROLE`.
   Commiteá `contracts/deployments/fuji.json` y los archivos exportados para que el front y el
   backend lo usen.
3. **Backend** (`backend/.env`)
   ```bash
   CHAIN_NETWORK=fuji
   RPC_URL=https://api.avax-test.network/ext/bc/C/rpc   # o un RPC pago: queda del lado del servidor
   ORACLE_PRIVATE_KEY=0x...   # la wallet de ORACLE_ADDRESS, con AVAX de test
   OPERATOR_API_TOKEN=...     # sólo si se necesitan pushes/perfiles manuales
   ```
   El oráculo se niega a firmar si `RPC_URL` responde un chainId distinto al del archivo de
   deployment.
4. **Front**: con `fuji` exportado en `front/src/app/web3/generated/deployments.ts`, la app
   usa Fuji por defecto (`?chain=31337` vuelve a local). Las lecturas pasan por el proxy
   `POST /rpc` del backend (caché, reintentos y RPC pago sin exponer su clave); la wallet
   firma con su propio RPC. El botón de la wallet agrega/cambia a Fuji y enlaza los faucets.
5. **Verificación opcional** en Snowtrace: `npx hardhat verify --network fuji <address> <args>`.

## Mainnet (cuando corresponda)

Mismos pasos con `npm run deploy:avalanche`, `CHAIN_NETWORK=avalanche` y
`RPC_URL=https://api.avax.network/ext/bc/C/rpc` (o un RPC pago). Antes: roles admin y
compliance en multisig, oráculo con clave propia y saldo mínimo, contratos auditados.
El front elige mainnet automáticamente cuando su deployment está exportado.

## Notas

- La C-Chain no permite adelantar el tiempo: para la demo creá lotes con "plazos cortos" o
  liquidá con la cuenta admin (`SETTLER_ROLE`, sólo testnet).
- El RPC público limita el rango de `eth_getLogs`; el front lee eventos desde el bloque de
  deploy y, si falla, recorre ventanas de 2.000 bloques recientes.
- Nunca commitees `.env` ni claves privadas.
