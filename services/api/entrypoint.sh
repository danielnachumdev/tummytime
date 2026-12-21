#!/bin/sh
set -eu
alembic upgrade head
exec uvicorn tummytime.main:app --host 0.0.0.0 --port 8000 --no-access-log
