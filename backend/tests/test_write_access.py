import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.deps import get_settings, get_store
from app.main import app
from app.routers import demo, oracle
from app.services.store import Store


@pytest.fixture
def setup_api(monkeypatch, tmp_path):
    store = Store(str(tmp_path / "history.db"))
    monkeypatch.setitem(app.dependency_overrides, get_store, lambda: store)

    def configure(network="localhost", enabled=True, token="operator-test", drought=False):
        s = Settings(_env_file=None, chain_network=network, enable_demo_scenarios=enabled,
                     operator_api_token=token, simulate_drought=drought)
        monkeypatch.setitem(app.dependency_overrides, get_settings, lambda: s)
        return TestClient(app), store

    return configure


@pytest.mark.parametrize("token,provided,status", [
    (None, "anything", 403), ("operator-test", None, 401), ("operator-test", "incorrect", 401),
])
def test_writes_fail_before_persistence_or_signing(setup_api, monkeypatch, token, provided, status):
    client, store = setup_api(token=token)
    for module in (demo, oracle):
        monkeypatch.setattr(module, "push_lot", lambda *args: pytest.fail("unexpected oracle call"))
    headers = {"Authorization": f"Bearer {provided}"} if provided else {}
    assert client.put("/lots/7/profile", json={"notes": "changed"}, headers=headers).status_code == status
    assert client.post("/oracle/push/7", headers=headers).status_code == status
    assert client.post("/demo/scenario/7", json={"scenario": "drought"}, headers=headers).status_code == status
    assert store.profile(7) is None and store.scenario(7) == "real"
    assert client.get("/lots/7/metrics").status_code == 200


@pytest.mark.parametrize("network,enabled", [("localhost", False), ("fuji", True), ("avalanche", True)])
def test_disabling_sandbox_ignores_persisted_and_global_overrides(setup_api, network, enabled):
    client, store = setup_api(network=network, enabled=enabled, drought=True)
    store.set_scenario(7, "excellent")
    r = client.post("/demo/scenario/7", json={"scenario": "drought", "push": False},
                    headers={"Authorization": "Bearer operator-test"})
    assert r.status_code == 404 and store.scenario(7) == "excellent"
    assert client.get("/demo/scenario/7").json()["scenario"] == "real"


def test_local_operator_can_set_scenario_without_publishing(setup_api):
    client, store = setup_api()
    r = client.post("/demo/scenario/7", json={"scenario": "drought", "push": False},
                    headers={"Authorization": "Bearer operator-test"})
    assert r.status_code == 200 and store.scenario(7) == "drought"
