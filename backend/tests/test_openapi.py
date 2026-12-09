"""The generated API documentation (OpenAPI, shown at /docs) stays complete."""

import pytest

from app.main import app

PUBLIC_PATHS = {"/health", "/version"}


def operations():
    for path, methods in app.openapi()["paths"].items():
        for method, operation in methods.items():
            yield path, method, operation


def test_the_schema_builds_with_a_title_and_description():
    schema = app.openapi()

    assert schema["info"]["title"] == "DrillFlow API"
    assert "Authorize" in schema["info"]["description"]


def test_every_endpoint_has_a_description():
    missing = [f"{method.upper()} {path}" for path, method, op in operations() if not op.get("description")]

    assert missing == [], f"Add a docstring to: {missing}"


def test_every_endpoint_belongs_to_a_described_tag():
    described = {tag["name"] for tag in app.openapi()["tags"]}
    used = {tag for _, _, op in operations() for tag in op.get("tags", [])}

    assert used <= described, f"Describe these tags in api_docs.TAGS: {used - described}"


def test_logged_in_endpoints_ask_for_a_token_and_document_the_401():
    for path, method, op in operations():
        if path in PUBLIC_PATHS:
            assert "security" not in op, f"{method.upper()} {path} should need no login"
        else:
            assert op.get("security"), f"{method.upper()} {path} has no login requirement in the docs"
            assert "401" in op["responses"], f"{method.upper()} {path} doesn't document the 401"


def test_the_bearer_token_scheme_is_declared():
    assert app.openapi()["components"]["securitySchemes"]["HTTPBearer"] == {"type": "http", "scheme": "bearer"}


@pytest.mark.parametrize(
    ("method", "path", "codes"),
    [
        ("patch", "/drills/{drill_id}", {"403", "404"}),
        ("delete", "/teams/{team_id}", {"403", "404", "409"}),
        ("post", "/teams/{team_id}/drills/from-library/{drill_id}", {"404", "409"}),
        ("put", "/teams/{team_id}/drills/{drill_id}/star", {"404"}),
        ("put", "/session-plans/{plan_id}/drills", {"404", "422"}),
    ],
)
def test_error_responses_are_listed(method, path, codes):
    assert codes <= set(app.openapi()["paths"][path][method]["responses"])


def test_the_docs_pages_are_served(client):
    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200
    assert client.get("/openapi.json").json()["openapi"].startswith("3.")
