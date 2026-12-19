# syntax=docker/dockerfile:1

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS build
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

RUN --mount=type=cache,target=/root/.cache/uv \
    --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    uv sync --frozen --no-install-project --no-dev --no-managed-python

COPY pyproject.toml uv.lock README.md ./
COPY src ./src
COPY alembic ./alembic
COPY alembic.ini ./

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-managed-python

FROM python:3.12.10-slim-bookworm AS runtime
WORKDIR /app

# Release semver for Settings / GET /api/v1/version (never a git SHA).
ARG TUMMYTIME_VERSION=
# Same CD SHA stamped into tummytime-web (Vite bundle + deploy combine check).
ARG TUMMYTIME_BUILD_ID=

RUN groupadd --system --gid 1000 tummytime \
    && useradd --system --uid 1000 --gid tummytime --home /app --shell /usr/sbin/nologin tummytime \
    && mkdir -p /data \
    && chown tummytime:tummytime /data

COPY --from=build --chown=tummytime:tummytime /app /app
COPY --chown=tummytime:tummytime entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh \
    && printf '%s' "${TUMMYTIME_VERSION}" >/app/TUMMYTIME_VERSION \
    && printf '%s' "${TUMMYTIME_BUILD_ID}" >/app/TUMMYTIME_BUILD_ID \
    && chown tummytime:tummytime /app/TUMMYTIME_VERSION /app/TUMMYTIME_BUILD_ID

ENV PATH="/app/.venv/bin:$PATH" \
    DATABASE_URL=sqlite:////data/tummytime.db \
    MEDIA_LOCAL_ROOT=/data/media \
    PYTHONUNBUFFERED=1 \
    TUMMYTIME_VERSION=${TUMMYTIME_VERSION} \
    TUMMYTIME_BUILD_ID=${TUMMYTIME_BUILD_ID}

USER tummytime
EXPOSE 8000
VOLUME ["/data"]
ENTRYPOINT ["/app/entrypoint.sh"]
