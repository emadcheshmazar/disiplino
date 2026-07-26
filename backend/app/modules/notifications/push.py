"""Handing one reminder to one device."""

import asyncio
import json
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Any, Protocol
from uuid import UUID

from app.modules.notifications.domain import ReminderItemType
from app.modules.notifications.models import PushSubscription
from pywebpush import WebPushException, webpush

#: A push service answers with one of these when the device is gone for good.
GONE_STATUS_CODES = frozenset({404, 410})
MAX_ERROR_LENGTH = 500


@dataclass(frozen=True, slots=True)
class ReminderPayload:
    """What the Service Worker receives.

    The sentence the user reads is deliberately missing: translation catalogs
    live in the frontend, so the payload carries facts and the Service Worker
    writes the text in whichever language the app is currently set to.
    """

    kind: ReminderItemType
    title: str
    offset_minutes: int
    due_at: datetime
    scheduled_id: UUID
    rule_id: UUID

    def to_json(self) -> str:
        return json.dumps(
            {
                "kind": self.kind.value,
                "title": self.title,
                "offset_minutes": self.offset_minutes,
                "due_at": self.due_at.isoformat(),
                "scheduled_id": str(self.scheduled_id),
                "rule_id": str(self.rule_id),
            },
            ensure_ascii=False,
        )


class PushOutcome(StrEnum):
    DELIVERED = "delivered"
    #: The device will never accept another message and has to be forgotten.
    EXPIRED = "expired"
    FAILED = "failed"


@dataclass(frozen=True, slots=True)
class PushResult:
    outcome: PushOutcome
    detail: str | None = None


class PushSender(Protocol):
    """One way of reaching a device.

    Web Push is the only implementation today.  FCM and APNs sit next to it when
    the native shell arrives, without the dispatcher learning anything new.
    """

    @property
    def is_configured(self) -> bool: ...

    async def send(
        self, *, subscription: PushSubscription, payload: ReminderPayload
    ) -> PushResult: ...


class WebPushSender:
    def __init__(self, *, public_key: str, private_key: str, subject: str) -> None:
        self._public_key = public_key
        self._private_key = private_key
        self._subject = subject

    @property
    def is_configured(self) -> bool:
        """Whether a VAPID key pair exists; without one no browser accepts a push."""
        return bool(self._public_key and self._private_key)

    async def send(
        self, *, subscription: PushSubscription, payload: ReminderPayload
    ) -> PushResult:
        if not self.is_configured:
            return PushResult(PushOutcome.FAILED, "The server has no VAPID key pair.")
        if subscription.p256dh_key is None or subscription.auth_key is None:
            return PushResult(PushOutcome.EXPIRED, "The subscription lost its Web Push keys.")
        subscription_info = {
            "endpoint": subscription.endpoint,
            "keys": {"p256dh": subscription.p256dh_key, "auth": subscription.auth_key},
        }
        # pywebpush encrypts and posts synchronously, so it runs off the loop that
        # the scheduler and every request share.
        return await asyncio.to_thread(self._deliver, subscription_info, payload.to_json())

    def _deliver(self, subscription_info: dict[str, Any], data: str) -> PushResult:
        try:
            webpush(
                subscription_info=subscription_info,
                data=data,
                vapid_private_key=self._private_key,
                vapid_claims={"sub": self._subject},
            )
        except WebPushException as error:
            status_code = getattr(error.response, "status_code", None)
            if status_code in GONE_STATUS_CODES:
                return PushResult(PushOutcome.EXPIRED, f"The push service answered {status_code}.")
            return PushResult(PushOutcome.FAILED, str(error)[:MAX_ERROR_LENGTH])
        except Exception as error:  # Network and encryption failures must not stop a tick.
            return PushResult(PushOutcome.FAILED, str(error)[:MAX_ERROR_LENGTH])
        return PushResult(PushOutcome.DELIVERED)
