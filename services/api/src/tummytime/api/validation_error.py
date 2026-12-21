"""Safe request-validation error payload that never echoes submitted values."""

INVALID_REQUEST_DETAIL = "Invalid request"


class ValidationErrorResponse:
    """Build a client-safe 422 body for FastAPI request validation failures."""

    def payload(self) -> dict[str, str]:
        return {"detail": INVALID_REQUEST_DETAIL}
