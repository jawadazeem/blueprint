# app.py
from fastapi import FastAPI, HTTPException
from engine import PredictionRequest, PredictionResponse, forecast_periods

app = FastAPI(title="Prediction Service", version="1.0.0")

@app.get("/health")
def health_check():
    return {"status": "healthy"}

@app.post("/predict", response_model=PredictionResponse)
def predict(request: PredictionRequest):
    try:
        preds = forecast_periods(request.historical_data, request.forecast_periods)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return PredictionResponse(predictions=preds)