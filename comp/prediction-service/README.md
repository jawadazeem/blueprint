# Prediction Service

Forecasts future monthly billing charges from historical `YYYY-MM` observations while preserving the FastAPI request/response contract.

## Forecasting Math (`engine.py`)

* **Calendar alignment:** Parses `YYYY-MM` into a monotonic month index (`year * 12 + month - 1`) so sorting and horizon rollouts respect real elapsed months and gaps rather than string order.
* **Duplicate deduplication:** Groups observations by month index and takes the median per bucket so repeated entries do not skew the series.
* **Robust trend (Theil-Sen):** Estimates slope as the median of all pairwise slopes `(y_j - y_i) / (x_j - x_i)` so single-month spikes cannot hijack the forecast.
* **Robust level:** Computes the intercept from residuals (`y - slope * x`) using the median for short series and MAD-based Huber-style weighting (`1.5 * 1.4826 * MAD`) for longer series.
* **Damped projection:** Applies a damping factor `phi` (`0.85` for `< 6` periods, `0.92` otherwise) to the trend each step so multi-month forecasts flatten instead of extrapolating linearly to infinity, clamping outputs to finite non-negative values rounded to two decimals.

## Lambda & Local Choice

* **Split boundaries:** Keep pure domain math in `engine.py`, HTTP routes in `app.py`, and AWS event translation in `lambda_handler.py` (Mangum).
* **Local dev:** Run `uvicorn app:app --port 5000` (or Docker Compose with a `command:` override) for fast iteration without Lambda event wrappers.
* **AWS Lambda:** Package on the Lambda Python container base image so cold/warm invocations use the runtime interface without managing a persistent server or background port.
* **Why Mangum here:** It is a community ASGI adapter (not AWS-maintained), acceptable for a low-traffic HTTP learning tool as long as `engine.py` stays free of Mangum/AWS imports and non-HTTP triggers use dedicated handlers.