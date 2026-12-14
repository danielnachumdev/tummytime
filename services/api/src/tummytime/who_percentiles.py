"""Approximate WHO weight/length-for-age using LMS-style medians.

Not a clinical device — educational comparison only. Values are simplified
interpolations of WHO Child Growth Standards (birth–24 months).
"""

from __future__ import annotations

import math
from typing import Literal

Sex = Literal["female", "male"]

# (age_days, L, M, S) sparse tables — weight kg / length cm
# Medians approximate WHO; L/S simplified for percentile math.

_WEIGHT_FEMALE = [
    (0, 1.0, 3.232, 0.14602),
    (30, 1.0, 4.187, 0.13737),
    (60, 1.0, 5.128, 0.13002),
    (90, 1.0, 5.845, 0.12619),
    (180, 1.0, 7.297, 0.12204),
    (365, 1.0, 8.948, 0.12219),
    (730, 1.0, 11.565, 0.12528),
]

_WEIGHT_MALE = [
    (0, 1.0, 3.346, 0.14602),
    (30, 1.0, 4.471, 0.13395),
    (60, 1.0, 5.567, 0.12385),
    (90, 1.0, 6.376, 0.11776),
    (180, 1.0, 7.934, 0.11187),
    (365, 1.0, 9.647, 0.10924),
    (730, 1.0, 12.237, 0.11170),
]

_LENGTH_FEMALE = [
    (0, 1.0, 49.1487, 0.03790),
    (30, 1.0, 53.6872, 0.03557),
    (60, 1.0, 57.0673, 0.03424),
    (90, 1.0, 59.8029, 0.03328),
    (180, 1.0, 65.7311, 0.03165),
    (365, 1.0, 74.0150, 0.03082),
    (730, 1.0, 85.7190, 0.03150),
]

_LENGTH_MALE = [
    (0, 1.0, 49.8842, 0.03795),
    (30, 1.0, 54.7244, 0.03557),
    (60, 1.0, 58.4249, 0.03424),
    (90, 1.0, 61.4253, 0.03328),
    (180, 1.0, 67.6236, 0.03165),
    (365, 1.0, 75.7488, 0.03082),
    (730, 1.0, 86.4524, 0.03150),
]


def _interp_lms(
    table: list[tuple[float, float, float, float]], age_days: float
) -> tuple[float, float, float]:
    if age_days <= table[0][0]:
        return table[0][1], table[0][2], table[0][3]
    if age_days >= table[-1][0]:
        return table[-1][1], table[-1][2], table[-1][3]
    for i in range(len(table) - 1):
        a0, l0, m0, s0 = table[i]
        a1, l1, m1, s1 = table[i + 1]
        if a0 <= age_days <= a1:
            t = (age_days - a0) / (a1 - a0)
            return (
                l0 + t * (l1 - l0),
                m0 + t * (m1 - m0),
                s0 + t * (s1 - s0),
            )
    return table[-1][1], table[-1][2], table[-1][3]


def _norm_cdf(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def _z_score(value: float, L: float, M: float, S: float) -> float:
    if M <= 0 or S <= 0 or value <= 0:
        return float("nan")
    if abs(L) < 1e-9:
        return math.log(value / M) / S
    return ((value / M) ** L - 1.0) / (L * S)


def percentile(
    value: float,
    age_days: int,
    sex: Sex | str | None,
    kind: Literal["weight", "height"],
) -> float | None:
    if value is None or value <= 0:
        return None
    sex_key: Sex = "female" if sex == "female" else "male"
    if kind == "weight":
        table = _WEIGHT_FEMALE if sex_key == "female" else _WEIGHT_MALE
    else:
        table = _LENGTH_FEMALE if sex_key == "female" else _LENGTH_MALE
    L, M, S = _interp_lms(table, float(age_days))
    z = _z_score(value, L, M, S)
    if math.isnan(z):
        return None
    p = 100.0 * _norm_cdf(z)
    return max(0.1, min(99.9, round(p, 1)))
