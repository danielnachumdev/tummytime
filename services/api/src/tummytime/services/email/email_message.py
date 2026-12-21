"""Provider-independent email payload."""

from dataclasses import dataclass


@dataclass(frozen=True)
class EmailMessage:
    """A rendered email, independent of any provider."""

    to_email: str
    subject: str
    text: str
    html: str
