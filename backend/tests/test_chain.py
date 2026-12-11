from types import SimpleNamespace

import pytest

from app.config import Settings
from app.services.chain import Chain, ChainNotConfigured

# Hardhat's well-known account #0 test key (public, never funded outside local nodes).
TEST_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"


def chain(network="fuji", rpc_chain_id=43113, deployed_chain_id=43113):
    c = Chain(Settings(_env_file=None, chain_network=network, oracle_private_key=TEST_KEY))
    c.__dict__["w3"] = SimpleNamespace(eth=SimpleNamespace(chain_id=rpc_chain_id))
    c.__dict__["deployment"] = {"chainId": deployed_chain_id, "contracts": {}}
    return c


def test_oracle_refuses_to_sign_on_a_chain_other_than_the_deployment():
    c = chain(rpc_chain_id=43114)
    c.__dict__["oracle"] = SimpleNamespace(functions=SimpleNamespace(latestMetrics=lambda *_: pytest.fail("must not reach the contract")))
    with pytest.raises(ChainNotConfigured, match="43114"):
        c.push_metrics(0, ndvi=0.5, ndwi=0.1, risk_score=10, yield_index=1.0, water_balance_mm=0, critical_dry_days=0,
                       rain_vs_normal=1.0, ndvi_drop=0.0, soil_dry_days=0, data_hash="0x" + "00" * 32)


@pytest.mark.parametrize("network,url", [("fuji", "https://testnet.snowtrace.io/tx/0xab"), ("avalanche", "https://snowtrace.io/tx/0xab"), ("localhost", None)])
def test_explorer_links_follow_the_c_chain_network(network, url):
    assert chain(network=network).explorer_url("0xab") == url
