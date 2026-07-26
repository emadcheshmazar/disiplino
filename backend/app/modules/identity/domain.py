"""Domain primitives for Profile identity and optional user accounts."""

from dataclasses import dataclass
from hashlib import sha256
from secrets import token_urlsafe

PROFILE_TOKEN_HEADER = "X-Disiplino-Profile-Token"
TOKEN_BYTES = 32


class ProfileNotFoundError(Exception):
    """Raised when the supplied device token has no active Profile."""


class AuthError(Exception):
    """Base error for register/login failures."""


class EmailAlreadyRegisteredError(AuthError):
    """Raised when register is called with an email that already exists."""


class InvalidCredentialsError(AuthError):
    """Raised when email/password do not match a user."""


class ProfileAlreadyLinkedError(AuthError):
    """Raised when an anonymous profile already belongs to another user."""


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
