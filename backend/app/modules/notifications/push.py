"""Handing one reminder to one device."""

import asyncio
import json
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from pathlib import Path
from typing import Any, Protocol, cast
from uuid import UUID

import httpx
from app.modules.notifications.domain import PushProvider, ReminderItemType
from app.modules.notifications.models import PushSubscription
from google.auth.transport.requests import Request
from google.oauth2 import service_account
from pywebpush import WebPushException, webpush

#: A push service answers with one of these when the device is gone for good.
GONE_STATUS_CODES = frozenset({404, 410})
MAX_ERROR_LENGTH = 500
FCM_SCOPES = ("https://www.googleapis.com/auth/firebase.messaging",)
FCM_UNREGISTERED_CODES = frozenset({"UNREGISTERED", "NOT_FOUND", "INVALID_ARGUMENT"})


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
        return json.dumps(self.to_dict(), ensure_ascii=False)

    def to_dict(self) -> dict[str, str | int]:
        return {
            "kind": self.kind.value,
            "title": self.title,
            "offset_minutes": self.offset_minutes,
            "due_at": self.due_at.isoformat(),
            "scheduled_id": str(self.scheduled_id),
            "rule_id": str(self.rule_id),
        }

    def to_fcm_data(self) -> dict[str, str]:
        """FCM data payloads must be string values."""
        return {key: str(value) for key, value in self.to_dict().items()}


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

    Web Push and FCM sit behind the same Protocol so the dispatcher never learns
    which transport a subscription uses.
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


class FcmSender:
    """Firebase Cloud Messaging HTTP v1, authenticated with a service account."""

    def __init__(self, *, project_id: str, service_account_json: str) -> None:
        self._project_id = project_id.strip()
        self._service_account_json = service_account_json.strip()
        self._credentials: service_account.Credentials | None = None
        if self.is_configured:
            self._credentials = self._load_credentials(self._service_account_json)

    @property
    def is_configured(self) -> bool:
        return bool(self._project_id and self._service_account_json)

    async def send(
        self, *, subscription: PushSubscription, payload: ReminderPayload
    ) -> PushResult:
        if not self.is_configured or self._credentials is None:
            return PushResult(PushOutcome.FAILED, "The server has no FCM credentials.")
        if not subscription.endpoint:
            return PushResult(PushOutcome.EXPIRED, "The subscription has no FCM device token.")
        try:
            access_token = await asyncio.to_thread(self._access_token)
        except Exception as error:
            return PushResult(PushOutcome.FAILED, str(error)[:MAX_ERROR_LENGTH])
        url = f"https://fcm.googleapis.com/v1/projects/{self._project_id}/messages:send"
        # `notification` shows a system tray entry when the app is backgrounded;
        # `data` carries the structured reminder facts for the Capacitor WebView.
        body = {
            "message": {
                "token": subscription.endpoint,
                "notification": {
                    "title": payload.title,
                    "body": payload.kind.value,
                },
                "data": payload.to_fcm_data(),
                "android": {"priority": "HIGH"},
            }
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.post(
                    url,
                    headers={
                        "Authorization": f"Bearer {access_token}",
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                    json=body,
                )
        except Exception as error:
            return PushResult(PushOutcome.FAILED, str(error)[:MAX_ERROR_LENGTH])
        if response.status_code == 200:
            return PushResult(PushOutcome.DELIVERED)
        if response.status_code in GONE_STATUS_CODES or self._is_unregistered(response):
            return PushResult(
                PushOutcome.EXPIRED, f"FCM answered {response.status_code}: {response.text[:200]}"
            )
        detail = f"FCM answered {response.status_code}: {response.text[:MAX_ERROR_LENGTH]}"
        return PushResult(PushOutcome.FAILED, detail)

    def _access_token(self) -> str:
        assert self._credentials is not None
        self._credentials.refresh(Request())  # type: ignore[no-untyped-call]
        token = cast(str | None, self._credentials.token)
        if not token:
            raise RuntimeError("FCM credentials refreshed without an access token.")
        return token

    @staticmethod
    def _load_credentials(raw: str) -> service_account.Credentials:
        if raw.startswith("{"):
            info = json.loads(raw)
            credentials = service_account.Credentials.from_service_account_info(  # type: ignore[no-untyped-call]
                info, scopes=FCM_SCOPES
            )
            return cast(service_account.Credentials, credentials)
        path = Path(raw)
        credentials = service_account.Credentials.from_service_account_file(  # type: ignore[no-untyped-call]
            path, scopes=FCM_SCOPES
        )
        return cast(service_account.Credentials, credentials)

    @staticmethod
    def _is_unregistered(response: httpx.Response) -> bool:
        try:
            payload = response.json()
        except ValueError:
            return False
        error = payload.get("error") if isinstance(payload, dict) else None
        if not isinstance(error, dict):
            return False
        status = str(error.get("status", ""))
        details = error.get("details")
        if status in FCM_UNREGISTERED_CODES:
            return True
        if isinstance(details, list):
            for detail in details:
                if isinstance(detail, dict) and detail.get("errorCode") in FCM_UNREGISTERED_CODES:
                    return True
        return False


class CompositePushSender:
    """Route each subscription to the sender that speaks its provider."""

    def __init__(self, *, web_push: WebPushSender, fcm: FcmSender) -> None:
        self._web_push = web_push
        self._fcm = fcm

    @property
    def is_configured(self) -> bool:
        return self._web_push.is_configured or self._fcm.is_configured

    async def send(
        self, *, subscription: PushSubscription, payload: ReminderPayload
    ) -> PushResult:
        if subscription.provider == PushProvider.FCM:
            return await self._fcm.send(subscription=subscription, payload=payload)
        if subscription.provider == PushProvider.WEB_PUSH:
            return await self._web_push.send(subscription=subscription, payload=payload)
        return PushResult(
            PushOutcome.FAILED, f"Push provider {subscription.provider.value} is not supported."
        )
