"""Storage and validation for the base64 image uploads shared by every module."""

import base64
import binascii
from pathlib import Path
from uuid import uuid4

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


class ImageValidationError(Exception):
    """Raised when an upload is not a supported, bounded image data URL."""


def decode_image_data_url(data_url: str) -> tuple[str, bytes]:
    """Return the content type and raw bytes of a validated image data URL."""
    try:
        header, encoded_content = data_url.split(",", 1)
        content_type = header.removeprefix("data:").removesuffix(";base64")
        raw_content = base64.b64decode(encoded_content, validate=True)
    except (ValueError, UnicodeEncodeError, binascii.Error) as error:
        raise ImageValidationError("Photo must be a valid base64 data URL.") from error
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise ImageValidationError("Only JPEG, PNG and WebP photos are supported.")
    if not raw_content or len(raw_content) > MAX_IMAGE_BYTES:
        raise ImageValidationError("Photo must be no larger than 5 MB.")
    if not _matches_image_signature(content_type, raw_content):
        raise ImageValidationError("Photo content does not match its image type.")
    return content_type, raw_content


def extension_for(content_type: str) -> str:
    return ALLOWED_IMAGE_TYPES[content_type]


def store_image_data_url(media_root: Path, folder: str, data_url: str) -> tuple[str, str]:
    """Write a validated data URL under ``folder`` and return its key and type.

    Every module keeps its own folder, so one owner's photos never collide with
    another's, and the caller only stores the returned key.
    """
    content_type, raw_content = decode_image_data_url(data_url)
    storage_key = f"{folder}/{uuid4()}.{extension_for(content_type)}"
    file_path = media_root / storage_key
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_bytes(raw_content)
    return storage_key, content_type


def _matches_image_signature(content_type: str, content: bytes) -> bool:
    if content_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
