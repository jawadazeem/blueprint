# test_engine.py
import math
import pytest
from fastapi.testclient import TestClient

from app import app
from engine import DataPoint, forecast_periods
from lambda_handler import handler


def test_forecast_happy_path_and_horizon():
    history = [
        DataPoint(period="2026-01", charge=100.0),
        DataPoint(period="2026-02", charge=110.0),
        DataPoint(period="2026-03", charge=120.0),
    ]
    preds = forecast_periods(history, horizon=2)

    assert [p.period for p in preds] == ["2026-04", "2026-05"]
    assert all(p.charge >= 0.0 and math.isfinite(p.charge) for p in preds)
    assert preds[0].charge > 120.0


def test_spike_resistance_vs_linear_explosion():
    history = [
        DataPoint(period="2026-01", charge=50.0),
        DataPoint(period="2026-02", charge=52.0),
        DataPoint(period="2026-03", charge=54.0),
        DataPoint(period="2026-04", charge=5000.0),  # billing spike
    ]
    preds = forecast_periods(history, horizon=1)
    assert preds[0].charge < 500.0


def test_duplicate_and_out_of_order_periods():
    history = [
        DataPoint(period="2026-03", charge=300.0),
        DataPoint(period="2026-01", charge=100.0),
        DataPoint(period="2026-02", charge=200.0),
        DataPoint(period="2026-02", charge=220.0),
    ]
    preds = forecast_periods(history, horizon=1)
    assert preds[0].period == "2026-04"


@pytest.mark.parametrize(
    "bad_points",
    [
        [DataPoint(period="2026-01", charge=10.0), DataPoint(period="2026-02", charge=20.0)],
        [
            DataPoint(period="2026/01", charge=10.0),
            DataPoint(period="2026-02", charge=20.0),
            DataPoint(period="2026-03", charge=30.0),
        ],
        [
            DataPoint(period="2026-01", charge=-5.0),
            DataPoint(period="2026-02", charge=20.0),
            DataPoint(period="2026-03", charge=30.0),
        ],
    ],
)
def test_invalid_inputs_raise_value_error(bad_points):
    with pytest.raises(ValueError):
        forecast_periods(bad_points, horizon=3)


def test_fastapi_routes():
    client = TestClient(app)
    assert client.get("/health").status_code == 200

    resp = client.post(
        "/predict",
        json={
            "historical_data": [
                {"period": "2026-01", "charge": 10.0},
                {"period": "2026-02", "charge": 20.0},
                {"period": "2026-03", "charge": 30.0},
            ],
            "forecast_periods": 2,
        },
    )
    assert resp.status_code == 200
    assert len(resp.json()["predictions"]) == 2


def test_lambda_mangum_http_api_v2_smoke():
    event = {
        "version": "2.0",
        "routeKey": "GET /health",
        "rawPath": "/health",
        "rawQueryString": "",
        "headers": {},
        "requestContext": {
            "http": {
                "method": "GET",
                "path": "/health",
                "protocol": "HTTP/1.1",
                "sourceIp": "127.0.0.1",
                "userAgent": "pytest",
            }
        },
        "isBase64Encoded": False,
    }
    result = handler(event, None)
    assert result["statusCode"] == 200