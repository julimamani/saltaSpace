import { expect } from 'chai';
import { AVALANCHE_MAINNET, CIRCLE_USDC, paymentToken } from '../scripts/payment-token';

const FUJI = 43113;
const MAINNET_USDC = CIRCLE_USDC[AVALANCHE_MAINNET];

describe('paymentToken (deploy policy)', () => {
  it('blocks mainnet deploys unless explicitly allowed', () => {
    expect(() => paymentToken(AVALANCHE_MAINNET, {})).to.throw(/ALLOW_MAINNET_DEPLOY/);
  });

  it('always uses Circle USDC on mainnet and refuses MockUSDC or another token', () => {
    const allowed = { ALLOW_MAINNET_DEPLOY: 'true' };
    expect(paymentToken(AVALANCHE_MAINNET, allowed)).to.equal(MAINNET_USDC);
    expect(paymentToken(AVALANCHE_MAINNET, { ...allowed, USDC_ADDRESS: MAINNET_USDC.toLowerCase() })).to.equal(MAINNET_USDC);
    expect(() => paymentToken(AVALANCHE_MAINNET, { ...allowed, USE_MOCK_USDC: 'true' })).to.throw(/not allowed/);
    expect(() => paymentToken(AVALANCHE_MAINNET, { ...allowed, USDC_ADDRESS: '0x' + '11'.repeat(20) })).to.throw(/Circle USDC/);
  });

  it('uses Circle testnet USDC on Fuji unless MockUSDC is requested', () => {
    expect(paymentToken(FUJI, {})).to.equal(CIRCLE_USDC[FUJI]);
    expect(paymentToken(FUJI, { USE_MOCK_USDC: 'true' })).to.equal(undefined);
  });

  it('deploys MockUSDC on local chains unless USDC_ADDRESS is set', () => {
    expect(paymentToken(31337, {})).to.equal(undefined);
    expect(paymentToken(31337, { USDC_ADDRESS: '0x' + '22'.repeat(20) })).to.equal('0x' + '22'.repeat(20));
  });
});
