"""Domain primitives for the anonymous, device-local Profile."""

from dataclasses import dataclass
from hashlib import sha256
from secrets import token_urlsafe

PROFILE_TOKEN_HEADER = "X-Disiplino-Profile-Token"
TOKEN_BYTES = 32


class ProfileNotFoundError(Exception):
    """Raised when the supplied device token has no active Profile."""


@dataclass(frozen=True, slots=True)
class IssuedProfileToken:
    raw_value: str
    hash_value: str


def issue_profile_token() -> IssuedProfileToken:
    """Create an opaque token and the only representation retained by the API."""
    raw_value = token_urlsafe(TOKEN_BYTES)
    return IssuedProfileToken(raw_value=raw_value, hash_value=hash_profile_token(raw_value))


def hash_profile_token(raw_token: str) -> str:
    """Return a fixed-length, non-reversible representation of a profile token."""
    return sha256(raw_token.encode("utf-8")).hexdigest()
