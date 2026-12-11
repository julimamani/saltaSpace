import { AVALANCHE_MAINNET_ID, FUJI_ID, resolveChainId } from './config';

const LOCAL = 31337;
const L1 = 12345;
const KNOWN = [AVALANCHE_MAINNET_ID, FUJI_ID, LOCAL, L1];

describe('resolveChainId', () => {
  it('prefers Avalanche mainnet, then Fuji, then a custom L1, then local', () => {
    expect(resolveChainId([LOCAL, FUJI_ID, AVALANCHE_MAINNET_ID, L1], KNOWN)).toBe(AVALANCHE_MAINNET_ID);
    expect(resolveChainId([LOCAL, FUJI_ID, L1], KNOWN)).toBe(FUJI_ID);
    expect(resolveChainId([LOCAL, L1], KNOWN)).toBe(L1);
    expect(resolveChainId([LOCAL], KNOWN)).toBe(LOCAL);
  });

  it('ignores a deployment for an unknown chain (e.g. the retired L1 500301)', () => {
    expect(resolveChainId([LOCAL, 500301], [AVALANCHE_MAINNET_ID, FUJI_ID, LOCAL])).toBe(LOCAL);
  });

  it('honours a requested chain only when it is known and deployed', () => {
    expect(resolveChainId([LOCAL, FUJI_ID], KNOWN, [LOCAL])).toBe(LOCAL);
    expect(resolveChainId([LOCAL, FUJI_ID], KNOWN, [AVALANCHE_MAINNET_ID, null])).toBe(FUJI_ID);
  });
});
