"""App entry: uvicorn target `app.main:app`."""
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.api.routes import router
from app.api.moderation import router as moderation_router

app = FastAPI(title="Higher Education & Admission Finder", version="0.1.0")

app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_methods=["*"], allow_headers=["*"])

app.include_router(router)
app.include_router(moderation_router)
from app.api.users_admin import router as users_admin_router
from app.api.auth_routes import router as auth_router
app.include_router(users_admin_router)
app.include_router(auth_router)


@app.get("/health")
def health():
    return {"status": "ok"}

# Single-port serving: built frontend (web/dist) is served by this same
# process, so one uvicorn port = API + UI. nginx gets a single upstream.
_DIST = os.path.join(os.path.dirname(__file__), "..", "web", "dist")
if os.path.isdir(_DIST):
    app.mount("/assets", StaticFiles(directory=os.path.join(_DIST, "assets")),
              name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        candidate = os.path.join(_DIST, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_DIST, "index.html"))  # SPA fallback
else:
    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/")
    def root():
        return {"status": "ok", "hint": "build web/ and restart to serve the UI here"}
