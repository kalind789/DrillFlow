"""Every setting the app reads from the environment, in one place."""

import os

from dotenv import load_dotenv

# Copy settings from backend/.env (if it exists) into the environment. The file is gitignored,
# because it holds the database password. A variable already set in the shell wins over the file.
load_dotenv()


def normalize_url(url: str) -> str:
    """Supabase gives "postgresql://..."; SQLAlchemy needs to be told to use the psycopg driver."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


# Without a .env file, everything stays on the local SQLite file, so the app works offline.
DATABASE_URL = normalize_url(os.environ.get("DATABASE_URL", "sqlite:///./planner.db"))


def parse_origins(value: str) -> list[str]:
    """"https://a.com/, https://b.com" → ["https://a.com", "https://b.com"].

    A browser sends its address without a trailing slash, so one pasted by mistake would block every request.
    """
    return [origin for part in value.split(",") if (origin := part.strip().rstrip("/"))]


# The addresses the React app runs at, separated by commas (a site can have more than one).
# Browsers block any other address from calling this API.
FRONTEND_ORIGINS = parse_origins(os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173"))

# Your Supabase project, e.g. https://abcd1234.supabase.co. Used to check login tokens.
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
