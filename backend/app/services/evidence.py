"""Publication gate: the oracle only signs metrics backed by real, recent and sufficient
observations. Shared by manual pushes and the scheduler (see docs/roadmap-tecnico.md, OR-01).

The thresholds are provisional operating defaults, not an agronomic validation; tune them
per crop/region with field evidence before any financial use."""

from __future__ import annotations

from datetime import date

from ..config import Settings
from ..schemas import AnalysisResult


class InsufficientEvidence(RuntimeError):
    def __init__(self, reasons: list[str]):
        super().__init__("; ".join(reasons))
        self.reasons = reasons


def assess(result: AnalysisResult, s: Settings, today: date | None = None) -> list[str]:
    """Reasons why `result` must not be published (empty list = publishable)."""
    today = today or date.today()
    reasons: list[str] = []
    latest, sar, w = result.ndvi, result.sar, result.weather

    if not s.local_demo_enabled:
        if latest.source != "sentinel-2":
            reasons.append("Sentinel-2 no disponible: la serie óptica es simulada")
        if sar.source != "sentinel-1":
            reasons.append("Sentinel-1 no disponible: sin radar real para la humedad del suelo")

    if latest.source == "sentinel-2":
        age = (today - latest.date).days
        if age > s.oracle_max_optical_age_days:
            reasons.append(f"Última escena Sentinel-2 del {latest.date} ({age} días > {s.oracle_max_optical_age_days})")
        if (latest.valid_pixels or 0) < s.oracle_min_valid_pixels:
            reasons.append(f"Escena Sentinel-2 con {latest.valid_pixels or 0} píxeles válidos (< {s.oracle_min_valid_pixels})")
    if sar.source == "sentinel-1" and sar.observations:
        sar_date = sar.observations[-1].date
        age = (today - sar_date).days
        if age > s.oracle_max_sar_age_days:
            reasons.append(f"Última escena Sentinel-1 del {sar_date} ({age} días > {s.oracle_max_sar_age_days})")

    measured = [d for d in w.daily if d.precipitation_mm is not None]
    if not measured:
        reasons.append("Sin datos diarios de clima (Open-Meteo y NASA POWER fallaron)")
    else:
        age = (today - measured[-1].date).days
        if age > s.oracle_max_weather_age_days:
            reasons.append(f"Último dato de clima del {measured[-1].date} ({age} días > {s.oracle_max_weather_age_days})")
    if result.water_balance.rain_vs_normal is None:
        reasons.append("Sin climatología NASA POWER: no se puede comparar la lluvia con el histórico")
    return reasons
