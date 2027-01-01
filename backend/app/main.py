"""Liquidity's private, versioned backend API."""

import logging
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse
from starlette.exceptions import HTTPException

from . import (
    auth_api,
    backtest_api,
    chart_api,
    community_api,
    ingestion,
    providers,
    repository_api,
    strategy_api,
)
from .health import router as health_router
from .request_limits import BodyLimitMiddleware

log = logging.getLogger(__name__)
app = FastAPI(title="Liquidity API", version="1.0")
app.add_middleware(BodyLimitMiddleware)
for router in (
    health_router,
    auth_api.router,
    repository_api.router,
    strategy_api.router,
    ingestion.router,
    providers.router,
    backtest_api.router,
    chart_api.router,
    community_api.router,
):
    app.include_router(router)


@app.middleware("http")
async def request_id(request: Request, call_next):
    request.state.request_id = str(uuid4())
    # Reject oversized declared uploads before multipart parsing.
    length = request.headers.get("content-length")
    if length and (not length.isdigit() or int(length) > 10_100_000):
        return JSONResponse(
            status_code=413,
            content={
                "error": {
                    "code": "BODY_TOO_LARGE",
                    "message": "Request body exceeds the limit",
                    "field_errors": [],
                    "request_id": request.state.request_id,
                }
            },
            headers={"X-Request-ID": request.state.request_id},
        )
    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.request_id
    return response


def error_response(
    request: Request, status: int, code: str, message: str, fields=None
) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={
            "error": {
                "code": code,
                "message": message,
                "field_errors": fields or [],
                "request_id": getattr(request.state, "request_id", None),
            }
        },
    )


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    response = error_response(request, exc.status_code, f"HTTP_{exc.status_code}", str(exc.detail))
    if exc.headers:
        response.headers.update(exc.headers)
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # Never echo submitted values, especially passwords and source code.
    fields = [
        {"field": ".".join(str(x) for x in e["loc"]), "message": e["msg"]} for e in exc.errors()
    ]
    return error_response(request, 422, "VALIDATION_ERROR", "Invalid request", fields)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    log.error(
        "Unhandled request error request_id=%s",
        getattr(request.state, "request_id", None),
        exc_info=(type(exc), exc, exc.__traceback__),
    )
    return error_response(request, 500, "INTERNAL_ERROR", "An unexpected error occurred")


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/docs")


@app.api_route(
    "/api/{legacy_path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
def retired_api(legacy_path: str):
    from fastapi import HTTPException

    if legacy_path.startswith("v1/"):
        raise HTTPException(404, "Endpoint not found")
    raise HTTPException(410, "Legacy API retired. Use authenticated /api/v1 endpoints.")
