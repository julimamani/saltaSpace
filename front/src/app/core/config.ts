import { defineChain, type Chain } from 'viem';
import { avalanche, avalancheFuji } from 'viem/chains';
import { DEPLOYMENTS, type Deployment } from '../web3/generated/deployments';

/** Hardhat node used by `docker compose up` / `npm run node` in contracts/. */
export const hardhatLocal = defineChain({
  id: 31337,
  name: 'Hardhat local',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['http://127.0.0.1:8545'] } },
});

const apiBase =
  (typeof window !== 'undefined' && (window as { AGRO_API_URL?: string }).AGRO_API_URL) || 'http://localhost:8000';

/**
 * Optional custom Avalanche L1 (not the default target; see docs/deploy-l1.md). Only enabled
 * with an inline <script> in index.html, so SSR/prerender keeps resolving the C-Chain:
 *   window.AGRO_L1 = { chainId: 12345, rpcUrl: '/rpc', name: 'Mi L1', currencySymbol: 'GAS' };
 * rpcUrl may be a path ('/rpc') resolved against the API origin (backend JSON-RPC proxy).
 */
export interface L1Config {
  chainId: number;
  rpcUrl: string;
  name?: string;
  currencyName?: string;
  currencySymbol?: string;
  currencyDecimals?: number;
  explorerUrl?: string;
  gasFaucetUrl?: string;
}

const l1Config: L1Config | undefined =
  (typeof window !== 'undefined' && (window as { AGRO_L1?: L1Config }).AGRO_L1) || undefined;

const l1Chain: Chain | undefined =
  l1Config?.chainId && l1Config.rpcUrl
    ? defineChain({
        id: l1Config.chainId,
        name: l1Config.name ?? 'Avalanche L1',
        nativeCurrency: {
          name: l1Config.currencyName ?? l1Config.currencySymbol ?? 'Gas',
          symbol: l1Config.currencySymbol ?? 'GAS',
          decimals: l1Config.currencyDecimals ?? 18,
        },
        rpcUrls: {
          default: { http: [l1Config.rpcUrl.startsWith('/') ? `${apiBase}${l1Config.rpcUrl}` : l1Config.rpcUrl] },
        },
        blockExplorers: l1Config.explorerUrl
          ? { default: { name: 'Explorer', url: l1Config.explorerUrl } }
          : undefined,
      })
    : undefined;

export const AVALANCHE_MAINNET_ID = avalanche.id;
export const FUJI_ID = avalancheFuji.id;
const LOCAL_ID: number = hardhatLocal.id;
const PINNED: readonly number[] = [AVALANCHE_MAINNET_ID, FUJI_ID, LOCAL_ID];

const CHAINS: Record<number, Chain> = {
  [AVALANCHE_MAINNET_ID]: avalanche,
  [FUJI_ID]: avalancheFuji,
  [LOCAL_ID]: hardhatLocal,
  ...(l1Chain ? { [l1Chain.id]: l1Chain } : {}),
};

/**
 * Target chain among the chains that have an exported deployment: Avalanche C-Chain mainnet,
 * then Fuji, then a configured custom L1, then the local Hardhat node. `requested` (from
 * `?chain=<id>` or localStorage) wins when that chain is known and deployed.
 */
export function resolveChainId(
  deployed: readonly number[],
  known: readonly number[],
  requested: readonly (number | null)[] = [],
): number {
  const ok = (id: number | null): id is number => !!id && deployed.includes(id) && known.includes(id);
  const pick = requested.find(ok);
  if (pick) return pick;
  const priority = [AVALANCHE_MAINNET_ID, FUJI_ID, ...known.filter((id) => !PINNED.includes(id))];
  return priority.find(ok) ?? LOCAL_ID;
}

function requestedChainIds(): (number | null)[] {
  if (typeof window === 'undefined') return [];
  const fromUrl = Number(new URLSearchParams(window.location.search).get('chain')) || null;
  if (fromUrl && DEPLOYMENTS[fromUrl] && CHAINS[fromUrl]) localStorage.setItem('agro.chainId', String(fromUrl));
  return [fromUrl, Number(localStorage.getItem('agro.chainId')) || null];
}

export const TARGET_CHAIN_ID = resolveChainId(Object.keys(DEPLOYMENTS).map(Number), Object.keys(CHAINS).map(Number), requestedChainIds());
export const TARGET_CHAIN: Chain = CHAINS[TARGET_CHAIN_ID];
export const DEPLOYMENT: Deployment | undefined = DEPLOYMENTS[TARGET_CHAIN_ID];
export const IS_LOCAL_CHAIN = TARGET_CHAIN_ID === LOCAL_ID;
export const IS_FUJI = TARGET_CHAIN_ID === FUJI_ID;
export const IS_MAINNET = TARGET_CHAIN_ID === AVALANCHE_MAINNET_ID;

export const API_URL = apiBase;

/**
 * Reads on the C-Chain go through the backend JSON-RPC proxy (POST /rpc): it caches, caps
 * concurrency and retries, and lets the operator use a paid RPC without exposing its key.
 * The front target and the backend CHAIN_NETWORK/RPC_URL must be the same chain.
 * Wallet writes use the wallet's own RPC; `wallet_addEthereumChain` gets the public RPC.
 */
export const READ_RPC_URL: string | undefined = IS_FUJI || IS_MAINNET ? `${API_URL}/rpc` : undefined;

export const EXPLORER_URL = IS_LOCAL_CHAIN ? null : (TARGET_CHAIN.blockExplorers?.default.url ?? null);

export const AVAX_FAUCET_URL = 'https://core.app/tools/testnet-faucet/?subnet=c&token=c';
/** Circle's faucet for testnet USDC (Fuji deployments use Circle USDC unless USE_MOCK_USDC). */
export const CIRCLE_USDC_FAUCET_URL = 'https://faucet.circle.com';
/** Where to get native gas tokens on the active chain (null = not applicable / unknown). */
export const GAS_FAUCET_URL: string | null = IS_FUJI ? AVAX_FAUCET_URL : (l1Chain && TARGET_CHAIN_ID === l1Chain.id ? (l1Config?.gasFaucetUrl ?? null) : null);

export function txUrl(hash: string): string | null {
  return EXPLORER_URL ? `${EXPLORER_URL}/tx/${hash}` : null;
}
export function addressUrl(addr: string): string | null {
  return EXPLORER_URL ? `${EXPLORER_URL}/address/${addr}` : null;
}

export const USDC_DECIMALS = 6;
