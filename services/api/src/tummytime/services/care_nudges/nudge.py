from dataclasses import dataclass


@dataclass(frozen=True)
class ActiveNudge:
    key: str
    kind: str  # feed_gap | diaper_gap | measurement_gap
    baby_id: int
    baby_name: str
    title: str
    body: str
    url: str
