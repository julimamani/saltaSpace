import time
from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.deps import get_chain, get_settings, get_store
from app.main import app
from app.services import analysis, oracle
from app.services.evidence import InsufficientEvidence, assess
from app.schemas import SarObservation
from app.services.store import Store
from tests.test_api import GEOM, fake_sar, fake_weather

TODAY = date.today()


def settings(**kw):
    return Settings(_env_file=None, force_mock_ndvi=True, operator_api_token="operator-test", **kw)


@pytest.fixture
def real_result(monkeypatch):
    """An analysis that looks like fresh, real Sentinel-2/1 + weather evidence."""
    monkeypatch.setattr(analysis.weather, "get_weather", fake_weather)
    monkeypatch.setattr(analysis.sar_svc, "get_sar", fake_sar)
    r = analysis.analyze(GEOM, TODAY - timedelta(days=60), TODAY, settings(), crop="poroto", sowing=TODAY - timedelta(days=50))
    sar_obs = [SarObservation(date=TODAY - timedelta(days=3), vv_db=-11.0, vh_db=-18.0, ratio_db=-7.0, rvi=0.5, dry_soil=False, source="sentinel-1")]
    return r.model_copy(update={
        "ndvi": r.ndvi.model_copy(update={"source": "sentinel-2", "date": TODAY - timedelta(days=4), "valid_pixels": 400}),
        "sar": r.sar.model_copy(update={"source": "sentinel-1", "observations": sar_obs}),
    })


def test_fresh_real_evidence_is_publishable(real_result):
    assert assess(real_result, settings(), TODAY) == []


def test_simulated_sources_are_rejected_outside_local_demo(real_result):
    r = real_result.model_copy(update={"ndvi": real_result.ndvi.model_copy(update={"source": "mock"}),
                                       "sar": real_result.sar.model_copy(update={"source": "mock"})})
    reasons = assess(r, settings(chain_network="fuji"), TODAY)
    assert any("Sentinel-2" in m for m in reasons) and any("Sentinel-1" in m for m in reasons)
    assert assess(r, settings(chain_network="localhost", enable_demo_scenarios=True), TODAY) == []


def test_stale_or_insufficient_evidence_is_rejected(real_result):
    old = TODAY - timedelta(days=45)
    r = real_result.model_copy(update={"ndvi": real_result.ndvi.model_copy(update={"date": old, "valid_pixels": 2})})
    reasons = assess(r, settings(), TODAY)
    assert any(str(old) in m for m in reasons) and any("píxeles" in m for m in reasons)
    assert any("clima" in m for m in assess(real_result, settings(), TODAY + timedelta(days=10)))


def test_missing_weather_and_climatology_are_rejected(real_result):
    r = real_result.model_copy(update={
        "weather": real_result.weather.model_copy(update={"daily": []}),
        "water_balance": real_result.water_balance.model_copy(update={"rain_vs_normal": None}),
    })
    reasons = assess(r, settings(), TODAY)
    assert any("clima" in m for m in reasons) and any("climatología" in m for m in reasons)


class FakeChain:
    def __init__(self):
        self.pushed = []
        self.vault = SimpleNamespace(functions=SimpleNamespace(getLotState=lambda i: SimpleNamespace(call=lambda: [1])))

    def lot_count(self):
        return 1

    def push_metrics(self, lot_id, **kw):
        self.pushed.append(lot_id)
        return {"tx_hash": "0x" + "ab" * 32, "block_number": 1, "timestamp": int(time.time()) + 1}

    def explorer_url(self, tx):
        return None


def test_rejected_publication_is_recorded_and_never_signed(real_result, monkeypatch, tmp_path):
    store, chain, s = Store(str(tmp_path / "h.db")), FakeChain(), settings(chain_network="fuji")
    stale = real_result.model_copy(update={"ndvi": real_result.ndvi.model_copy(update={"source": "mock"})})
    monkeypatch.setattr(oracle, "analyze_lot", lambda *a: ("real", stale))
    with pytest.raises(InsufficientEvidence):
        oracle.push_lot(0, chain, store, s)
    oracle.push_active_lots(chain, store, s)  # scheduler path: no exception, no signature
    assert chain.pushed == [] and store.metrics(0) == []
    assert "Sentinel-2" in store.latest_rejection(0)["reasons"][0]

    monkeypatch.setitem(app.dependency_overrides, get_settings, lambda: s)
    monkeypatch.setitem(app.dependency_overrides, get_store, lambda: store)
    monkeypatch.setitem(app.dependency_overrides, get_chain, lambda: chain)
    client = TestClient(app)
    r = client.post("/oracle/push/0", headers={"Authorization": "Bearer operator-test"})
    assert r.status_code == 409 and r.json()["detail"]["reasons"] and chain.pushed == []
    assert client.get("/lots/0/metrics").json()["latest_rejection"]["reasons"]


def test_valid_publication_records_observation_date_and_clears_rejection(real_result, monkeypatch, tmp_path):
    store, chain, s = Store(str(tmp_path / "h.db")), FakeChain(), settings(chain_network="fuji")
    store.add_rejection(0, int(time.time()), ["old failure"], "real", "0x00")
    monkeypatch.setattr(oracle, "analyze_lot", lambda *a: ("real", real_result))
    oracle.push_lot(0, chain, store, s)
    assert chain.pushed == [0] and store.metrics(0)[-1]["observed_at"] == str(real_result.ndvi.date)
    monkeypatch.setitem(app.dependency_overrides, get_store, lambda: store)
    monkeypatch.setitem(app.dependency_overrides, get_chain, lambda: chain)
    assert TestClient(app).get("/lots/0/metrics").json()["latest_rejection"] is None
