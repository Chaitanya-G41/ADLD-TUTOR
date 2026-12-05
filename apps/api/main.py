import json
import os
import sys
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import JSONResponse

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'packages/engines-py'))
from content import load_questions, public_question
from auth import Principal, require_roles

app = FastAPI(title="ADLD Tutor", version="0.1.0")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/readiness")
def readiness():
    missing = [
        key
        for key in ("DATABASE_URL", "REDIS_URL", "GOOGLE_CLIENT_ID")
        if not os.getenv(key)
    ]
    if missing:
        return JSONResponse(
            status_code=503,
            content={"ready": False, "missing_config": missing},
        )
    return {"ready": True}


@app.get("/api/syllabus")
def syllabus():
    path = ROOT / "content/seed/syllabus.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail="Syllabus is temporarily unavailable")


@app.get('/api/questions')
def questions():
    try:
        return [
            public_question(q)
            for q in load_questions(ROOT / 'content/seed/questions.json')
            if q.status == 'published'
        ]
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail='Course content is temporarily unavailable')


@app.get('/api/faculty/health')
def faculty_health(_: Principal = Depends(require_roles('faculty', 'admin'))):
    return {'ok': True, 'scope': 'faculty'}
