from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api_docs import DESCRIPTION, TAGS
from app.database import DbSession
from app.routers import drills, invites, session_plans, teams
from app.settings import FRONTEND_ORIGINS

# Tables are created and changed by Alembic migrations: run `uv run alembic upgrade head`.
app = FastAPI(title="DrillFlow API", description=DESCRIPTION, openapi_tags=TAGS, version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(drills.router)
app.include_router(drills.ideas_router)
app.include_router(drills.library_router)
app.include_router(session_plans.router)
app.include_router(teams.router)
app.include_router(invites.router)


@app.get("/health", tags=["status"])
def health(db: DbSession) -> dict[str, str]:
    """Is the server up and the database reachable? No login needed. Render checks this."""
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/version", tags=["status"])
def version() -> dict[str, str]:
    """The API version. No login needed."""
    return {"version": "0.1.0"}
