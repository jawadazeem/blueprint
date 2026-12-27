from fastapi import FastAPI, HTTPException
from engine import AuditRequest, AuditResponse, run_audit_engine

app = FastAPI(title="Audit Service", version="1.0.0")


@app.get("/health")
def health_check():
    return {"status": "healthy"}


@app.post("/audit", response_model=AuditResponse)
def run_audit(request: AuditRequest):
    try:
        return run_audit_engine(request.records)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5001)