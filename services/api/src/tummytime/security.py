import hashlib

from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pwdlib import PasswordHash

from tummytime.config import get_settings

_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _password_hash.verify(password, password_hash)


class ApiTokenHasher:
    def hash(self, raw_token: str) -> str:
        pepper = get_settings().token_pepper
        return hashlib.sha256(f"{pepper}:{raw_token}".encode()).hexdigest()


api_token_hasher = ApiTokenHasher()


class SessionCodec:
    def __init__(self) -> None:
        self._salt = "tummytime-session"

    def _serializer(self) -> URLSafeTimedSerializer:
        return URLSafeTimedSerializer(
            get_settings().session_secret,
            salt=self._salt,
        )

    def dump(self, user_id: int, epoch: int = 0) -> str:
        return self._serializer().dumps({"uid": user_id, "ep": epoch})

    def load(self, token: str) -> tuple[int, int] | None:
        """Return ``(user_id, session_epoch)``; cookies without ``ep`` are epoch 0."""
        settings = get_settings()
        try:
            data = self._serializer().loads(
                token, max_age=settings.session_max_age_seconds
            )
        except (BadSignature, SignatureExpired):
            return None
        uid = data.get("uid")
        epoch = data.get("ep", 0)
        if not isinstance(uid, int) or not isinstance(epoch, int):
            return None
        return uid, epoch


session_codec = SessionCodec()
