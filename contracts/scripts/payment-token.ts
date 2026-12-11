/** Payment-token policy for deploys (see scripts/deploy.ts and docs/deploy-c-chain.md). */
// Circle-issued native USDC on the Avalanche C-Chain (https://developers.circle.com/stablecoins/usdc-contract-addresses).
export const CIRCLE_USDC: Record<number, string> = {
  43113: '0x5425890298aed601595a70AB815c96711a31Bc65',
  43114: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
};
export const AVALANCHE_MAINNET = 43114;

type Env = Record<string, string | undefined>;

/** Payment token for a deploy: an address, or undefined to deploy MockUSDC. Throws when not allowed. */
export function paymentToken(chainId: number, env: Env): string | undefined {
  const explicit = env.USDC_ADDRESS;
  const circle = CIRCLE_USDC[chainId];
  if (chainId === AVALANCHE_MAINNET) {
    if (env.ALLOW_MAINNET_DEPLOY !== 'true') {
      throw new Error('Mainnet deploy blocked: set ALLOW_MAINNET_DEPLOY=true only after the production blockers in docs/roadmap-tecnico.md are closed.');
    }
    if (env.USE_MOCK_USDC === 'true') throw new Error('MockUSDC is not allowed on Avalanche mainnet.');
    if (explicit && explicit.toLowerCase() !== circle.toLowerCase()) {
      throw new Error(`On mainnet the payment token must be Circle USDC (${circle}), got ${explicit}.`);
    }
    return circle;
  }
  if (explicit) return explicit;
  if (env.USE_MOCK_USDC === 'true') return undefined;
  return circle;
}
