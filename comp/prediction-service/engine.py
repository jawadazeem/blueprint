# engine.py
import math
import re
from typing import Iterable
import numpy as np
from pydantic import BaseModel, Field

_PERIOD_RE = re.compile(r"^(\d{4})-(\d{2})$")


class DataPoint(BaseModel):
    period: str
    charge: float


class PredictionRequest(BaseModel):
    historical_data: list[DataPoint]
    forecast_periods: int = Field(default=3, ge=1)


class PredictionResponse(BaseModel):
    predictions: list[DataPoint]


def _parse_period(period: str) -> tuple[int, int]:
    match = _PERIOD_RE.match(period.strip())
    if not match:
        raise ValueError("Invalid period format. Expected YYYY-MM")
    year = int(match.group(1))
    month = int(match.group(2))
    if not (1 <= month <= 12):
        raise ValueError("Invalid period format. Expected YYYY-MM")
    return year, month


def _month_index(year: int, month: int) -> int:
    return year * 12 + (month - 1)


def _format_month_index(idx: int) -> str:
    year, rem = divmod(idx, 12)
    return f"{year:04d}-{rem + 1:02d}"


def _theil_sen_slope(x: np.ndarray, y: np.ndarray) -> float:
    slopes: list[float] = []
    n = len(x)
    for i in range(n):
        for j in range(i + 1, n):
            dx = x[j] - x[i]
            if dx != 0.0:
                slopes.append((y[j] - y[i]) / dx)
    if not slopes:
        return 0.0
    return float(np.median(np.asarray(slopes, dtype=np.float64)))


def _robust_level(residuals: np.ndarray) -> float:
    n = len(residuals)
    if n < 5:
        return float(np.median(residuals))
    med = float(np.median(residuals))
    mad = float(np.median(np.abs(residuals - med)))
    if mad == 0.0:
        return med
    # Huber-like weight attenuation for extreme billing spikes
    scale = 1.4826 * mad
    weights = np.where(np.abs(residuals - med) <= 1.5 * scale, 1.0, 0.25)
    return float(np.sum(weights * residuals) / np.sum(weights))


def forecast_periods(
    historical_data: Iterable[DataPoint],
    horizon: int = 3,
) -> list[DataPoint]:
    if not isinstance(horizon, int) or isinstance(horizon, bool):
        raise ValueError("horizon must be an integer.")
    if horizon < 1 or horizon > 120:
        raise ValueError("horizon must be between 1 and 120.")

    points = list(historical_data)
    if len(points) < 3:
        raise ValueError("At least 3 historical data points are required for prediction.")

    buckets: dict[int, list[float]] = {}
    for dp in points:
        year, month = _parse_period(dp.period)
        charge = float(dp.charge)
        if not math.isfinite(charge) or charge < 0.0:
            raise ValueError("Charges must be finite, non-negative numbers.")
        buckets.setdefault(_month_index(year, month), []).append(charge)

    if len(buckets) < 3:
        raise ValueError("At least 3 distinct historical periods are required for prediction.")

    sorted_indices = sorted(buckets.keys())
    base_idx = sorted_indices[0]
    x = np.array([idx - base_idx for idx in sorted_indices], dtype=np.float64)
    # Median per bucket resists a single bad duplicate row better than mean
    y = np.array([float(np.median(buckets[idx])) for idx in sorted_indices], dtype=np.float64)

    slope = _theil_sen_slope(x, y)
    intercept = _robust_level(y - slope * x)

    # Dampen trend more aggressively on short series; keep finite
    phi = 0.85 if len(x) < 6 else 0.92
    if not math.isfinite(slope):
        slope = 0.0
    if not math.isfinite(intercept):
        intercept = float(y[-1])

    last_idx = sorted_indices[-1]
    last_x = float(last_idx - base_idx)
    current_level = max(0.0, intercept + slope * last_x)
    damped_trend = slope * phi

    predictions: list[DataPoint] = []
    for step in range(1, horizon + 1):
        current_level = max(0.0, current_level + damped_trend)
        damped_trend *= phi
        val = current_level if math.isfinite(current_level) else float(y[-1])
        predictions.append(
            DataPoint(period=_format_month_index(last_idx + step), charge=round(val, 2))
        )

    return predictions