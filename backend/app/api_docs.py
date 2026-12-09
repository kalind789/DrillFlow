"""Text for the interactive API docs (/docs) and the OpenAPI description (/openapi.json).

FastAPI builds both from the code. This file holds the words that code can't say by itself: what the API is
for, what each group of endpoints is, and what an error code means.
"""

DESCRIPTION = """
The backend of **DrillFlow**, a practice planner for soccer coaches.

**Logging in.** Every endpoint except `/health` and `/version` needs a Supabase access token. Click
**Authorize** and paste the token (without the word `Bearer`). Without one, you get a `401`.

**Who can see what.** A team's plans and drills belong to its staff. Someone else's team, plan or
invite gets a `404`, never a `403`, so nothing reveals what exists. A `403` means you can see it but
may not change it (for example, editing another team's drill, or a team you only coach on).

**Errors.** Failures come back as JSON: `{"detail": "what went wrong"}`.
"""

TAGS = [
    {"name": "status", "description": "Is the server up? No login needed."},
    {"name": "teams", "description": "Teams, their staff, invite links, and each team's own drill library and stars."},
    {"name": "session plans", "description": "Practice plans: details, plus the ordered drills with minutes."},
    {"name": "drills", "description": "Single drills, the built-in drill ideas, and the shared drill library."},
]

# What each error code means across the API. Used as the `responses=` of an endpoint through docs().
MESSAGES = {
    401: "Not logged in, or the token is missing, invalid or expired.",
    403: "You can see this, but only the right person may change it (for example the team's head coach).",
    404: "Not found, or not yours to see.",
    422: "The request is invalid (a wrong value, or a rule was broken, such as an end time before the start).",
    409: "Conflicts with the current state (for example, it's already there, or the team still has plans).",
}


def docs(*codes: int) -> dict:
    """The error responses to list under an endpoint: `responses=docs(403, 404)`."""
    return {code: {"description": MESSAGES[code]} for code in codes}
