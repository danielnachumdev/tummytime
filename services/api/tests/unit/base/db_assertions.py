"""ORM/SQL assertions for the Db test layer."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session


def row_count[T](db: Session, model: type[T], **filters: Any) -> int:
    stmt = select(model)
    for key, value in filters.items():
        stmt = stmt.where(getattr(model, key) == value)
    return len(db.scalars(stmt).all())


def assert_row_count[T](db: Session, model: type[T], expected: int, **filters: Any) -> None:
    actual = row_count(db, model, **filters)
    if actual != expected:
        raise AssertionError(
            f"{model.__name__} count expected {expected}, got {actual} filters={filters!r}"
        )


def assert_row_exists[T](db: Session, model: type[T], **filters: Any) -> T:
    stmt = select(model)
    for key, value in filters.items():
        stmt = stmt.where(getattr(model, key) == value)
    row = db.scalars(stmt).first()
    if row is None:
        raise AssertionError(f"{model.__name__} not found filters={filters!r}")
    return row


def assert_row_absent[T](db: Session, model: type[T], **filters: Any) -> None:
    stmt = select(model)
    for key, value in filters.items():
        stmt = stmt.where(getattr(model, key) == value)
    row = db.scalars(stmt).first()
    if row is not None:
        raise AssertionError(f"{model.__name__} unexpectedly present filters={filters!r}")


def assert_columns(row: Any, **expected: Any) -> None:
    mismatches: list[str] = []
    for key, want in expected.items():
        got = getattr(row, key)
        if got != want:
            mismatches.append(f"{key}: expected {want!r}, got {got!r}")
    if mismatches:
        raise AssertionError("; ".join(mismatches))
