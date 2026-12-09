# OpenAPI and the /docs page

- **OpenAPI:** a standard, machine-readable description of an API: paths, methods, request and response shapes, error codes. Tools read it to make docs pages, test clients and typed code.
- **FastAPI writes it for you:** from the route decorators, the Pydantic models and the type hints. `/openapi.json` is the raw file, `/docs` is Swagger UI (try endpoints in the browser), `/redoc` is a read-only reference.
- **Docstring = description:** the triple-quoted text under `def` becomes the endpoint's description in the docs.
- **`responses=`:** lists the other status codes an endpoint can return (403, 404, 409). FastAPI can't see them in the code, because they're raised with `HTTPException` inside the function.
- **Security scheme:** `HTTPBearer` in `auth.py` is what puts the **Authorize** button in `/docs`. Paste a Supabase access token there, and Swagger sends it as `Authorization: Bearer ...`.
- **Docs test:** `test_openapi.py` fails when someone adds an endpoint without a description, so the docs can't quietly fall behind.
