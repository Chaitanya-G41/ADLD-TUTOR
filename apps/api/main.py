from fastapi import FastAPI
app = FastAPI(title="ADLD Tutor", version="0.1.0")
@app.get("/health")
def health():
    return {"status": "ok"}
@app.get("/readiness")
def readiness():
    return {"ready": False, "reason": "Database and identity configuration pending"}
