"""Unit supplements. Opaque disk keys, authenticated attachments and TA review."""
from datetime import datetime, timezone
import os
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import Depends, HTTPException, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, HttpUrl
from starlette.concurrency import run_in_threadpool

from auth import Principal, current_principal, get_store, require_csrf, require_roles

LIMIT = 10 * 1024 * 1024
TYPES = {"application/pdf": (b"%PDF-", "pdf"), "image/png": (b"\x89PNG\r\n\x1a\n", "png"),
         "image/jpeg": (b"\xff\xd8\xff", "jpg")}


class Supplement(BaseModel):
    unit: int = Field(ge=1, le=5)
    title: str = Field(min_length=1, max_length=180)
    description: str = Field(min_length=1, max_length=1200)
    url: HttpUrl | None = None
    attested: bool


def register_materials(app, records, enforce):
    def root():
        folder = os.getenv("MATERIALS_DIR")
        if not folder:
            raise HTTPException(503, "Material storage is not configured")
        return Path(folder).resolve()

    def visible(item, principal):
        return item["status"] == "approved" or principal.role == "faculty" or (
            principal.role == "admin" and principal.totp_verified) or (
            principal.role == "ta" and item["uploaderId"] == principal.user_id)

    def public(item):
        return {k: v for k, v in item.items() if k != "uploaderId"}

    def audit(request, actor, action, item):
        get_store(request).record_audit(actor.user_id, "material." + action, "material",
            item["id"], None, {k: item[k] for k in ("unit", "title", "status", "attested")})

    @app.get("/api/materials")
    def list_materials(unit: int, principal: Principal = Depends(current_principal)):
        return {"items": [public(m) for m in records.list("materials")
                          if m["unit"] == unit and visible(m, principal)]}

    @app.post("/api/materials")
    async def upload(request: Request, response: Response,
                     principal: Principal = Depends(require_roles("ta", "faculty", "admin")),
                     _: Principal = Depends(require_csrf)):
        await run_in_threadpool(enforce, request, response, "auth_mutate", principal.user_id)
        import json
        from pydantic import ValidationError
        from urllib.parse import unquote
        try:
            body = Supplement.model_validate(json.loads(unquote(request.headers.get("X-Material", ""))))
        except (ValidationError, ValueError):
            raise HTTPException(422, "Invalid material details")
        if not body.attested or not body.title.strip() or not body.description.strip():
            raise HTTPException(422, "Title, description and permission to share are required")
        key = str(uuid4())
        item = {**body.model_dump(mode="json"), "id": key, "uploader": principal.name,
                "uploaderId": principal.user_id, "date": datetime.now(timezone.utc).isoformat(),
                "status": "pending" if principal.role == "ta" else "approved"}
        if body.url:
            if body.url.scheme != "https" or body.url.username or body.url.password:
                raise HTTPException(422, "Use an HTTPS link without credentials")
        else:
            mime = request.headers.get("content-type", "")
            if mime not in TYPES:
                raise HTTPException(415, "Upload a PDF, PNG or JPEG")
            content = bytearray()
            async for chunk in request.stream():
                if len(content) + len(chunk) > LIMIT:
                    raise HTTPException(413, "File exceeds 10 MiB")
                content.extend(chunk)
            if not content.startswith(TYPES[mime][0]):
                raise HTTPException(415, "File signature does not match type")
            item["type"] = mime
            directory = root()
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
            await run_in_threadpool((directory / key).write_bytes, content)
        await run_in_threadpool(audit, request, principal, "upload", item)
        await run_in_threadpool(records.put, "materials", item)
        return public(item)

    @app.get("/api/materials/{key}")
    def download(key: UUID, principal: Principal = Depends(current_principal)):
        item = records.get("materials", str(key))
        if not item or not visible(item, principal) or item.get("url"):
            raise HTTPException(404, "Material not available")
        file = root() / str(key)
        if not file.is_file():
            raise HTTPException(404, "File unavailable")
        return FileResponse(file, media_type="application/octet-stream",
            filename=f"unit-{item['unit']}-{key}.{TYPES[item['type']][1]}",
            headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})

    @app.post("/api/materials/{key}/approve")
    @app.delete("/api/materials/{key}")
    def moderate(key: UUID, request: Request, response: Response,
                 principal: Principal = Depends(require_roles("faculty", "admin")),
                 _: Principal = Depends(require_csrf)):
        enforce(request, response, "auth_mutate", principal.user_id)
        item = records.get("materials", str(key))
        if not item:
            raise HTTPException(404, "Material not found")
        if request.method == "DELETE":
            audit(request, principal, "remove", item)
            records.remove("materials", str(key))
            if not item.get("url"):
                (root() / str(key)).unlink(missing_ok=True)
        else:
            approved = {**item, "status": "approved"}
            audit(request, principal, "approve", approved)
            records.put("materials", approved)
        return {"ok": True}
