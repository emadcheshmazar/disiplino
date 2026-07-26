from datetime import date
from pathlib import Path
from uuid import uuid4

import pytest
from app.modules.goals.models import Goal, GoalLinkType
from app.modules.goals.schemas import GoalActionRequest, GoalRequest, GoalResponse
from app.modules.goals.service import GoalImageNotFoundError, GoalService
from app.modules.identity.models import Profile
from app.modules.tasks.domain import TaskKind, TaskPriority, TaskStatus
from app.modules.tasks.models import Task
from sqlalchemy.ext.asyncio import AsyncSession

PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgo="


async def create_profile(session: AsyncSession) -> Profile:
    profile = Profile(display_name="عماد", token_hash=uuid4().hex)
    session.add(profile)
    await session.flush()
    return profile


@pytest.mark.asyncio
async def test_created_goal_is_serializable_with_its_actions(session: AsyncSession) -> None:
    profile = await create_profile(session)
    task = Task(
        profile_id=profile.id,
        kind=TaskKind.ONE_OFF,
        title="یک قدم",
        priority=TaskPriority.NORMAL,
        status=TaskStatus.INBOX,
    )
    session.add(task)
    await session.flush()
    service = GoalService(session)

    goal = await service.create(
        profile_id=profile.id,
        payload=GoalRequest(
            title="دویدن ۱۰ کیلومتر",
            target_date=date(2026, 9, 1),
            actions=[GoalActionRequest(item_type=GoalLinkType.TASK, item_id=task.id)],
        ),
    )

    # Serialization must not need a lazy load, which would fail outside the async context.
    response = GoalResponse.model_validate(goal)
    assert response.title == "دویدن ۱۰ کیلومتر"
    assert [action.item_id for action in response.actions] == [task.id]
    assert response.has_image is False


@pytest.mark.asyncio
async def test_goal_cover_image_is_stored_replaced_and_removed(
    session: AsyncSession, tmp_path: Path
) -> None:
    profile = await create_profile(session)
    service = GoalService(session, str(tmp_path))
    goal = await service.create(
        profile_id=profile.id,
        payload=GoalRequest(title="مطالعه", target_date=date(2026, 8, 20)),
    )

    with_image = await service.set_image(
        profile_id=profile.id, goal_id=goal.id, data_url=PNG_DATA_URL
    )
    assert with_image.has_image is True
    _, first_path = await service.get_image_file(profile_id=profile.id, goal_id=goal.id)
    assert first_path.is_file()

    await service.set_image(profile_id=profile.id, goal_id=goal.id, data_url=PNG_DATA_URL)
    assert not first_path.exists()

    _, second_path = await service.get_image_file(profile_id=profile.id, goal_id=goal.id)
    cleared = await service.delete_image(profile_id=profile.id, goal_id=goal.id)
    assert cleared.has_image is False
    assert not second_path.exists()
    with pytest.raises(GoalImageNotFoundError):
        await service.get_image_file(profile_id=profile.id, goal_id=goal.id)


@pytest.mark.asyncio
async def test_every_goal_change_returns_a_fully_loaded_response(
    session: AsyncSession, tmp_path: Path
) -> None:
    profile = await create_profile(session)
    service = GoalService(session, str(tmp_path))
    goal = await service.create(
        profile_id=profile.id,
        payload=GoalRequest(title="سفر", target_date=date(2026, 12, 1)),
    )

    # Each response is serialized right away: a server-side column such as
    # updated_at must never be left expired, or serialization would need lazy IO.
    renamed = GoalResponse.model_validate(
        await service.update(
            profile_id=profile.id,
            goal_id=goal.id,
            payload=GoalRequest(title="سفر شمال", target_date=date(2026, 12, 2)),
        )
    )
    with_image = GoalResponse.model_validate(
        await service.set_image(profile_id=profile.id, goal_id=goal.id, data_url=PNG_DATA_URL)
    )
    completed = GoalResponse.model_validate(
        await service.complete(profile_id=profile.id, goal_id=goal.id)
    )
    reopened = GoalResponse.model_validate(
        await service.reopen(profile_id=profile.id, goal_id=goal.id)
    )
    without_image = GoalResponse.model_validate(
        await service.delete_image(profile_id=profile.id, goal_id=goal.id)
    )

    assert renamed.title == "سفر شمال"
    assert with_image.has_image is True
    assert completed.completed_at is not None
    assert reopened.completed_at is None
    assert without_image.has_image is False
    assert without_image.updated_at >= renamed.updated_at


@pytest.mark.asyncio
async def test_editing_a_goal_keeps_the_links_it_already_had(session: AsyncSession) -> None:
    profile = await create_profile(session)
    kept = Task(
        profile_id=profile.id,
        kind=TaskKind.ONE_OFF,
        title="کار ماندگار",
        priority=TaskPriority.NORMAL,
        status=TaskStatus.INBOX,
    )
    added = Task(
        profile_id=profile.id,
        kind=TaskKind.ONE_OFF,
        title="کار تازه",
        priority=TaskPriority.NORMAL,
        status=TaskStatus.INBOX,
    )
    session.add_all([kept, added])
    await session.flush()
    service = GoalService(session)
    goal = await service.create(
        profile_id=profile.id,
        payload=GoalRequest(
            title="هدف اول",
            target_date=date(2026, 9, 1),
            actions=[GoalActionRequest(item_type=GoalLinkType.TASK, item_id=kept.id)],
        ),
    )

    # Resending an unchanged link must not insert a second identical row.
    renamed = await service.update(
        profile_id=profile.id,
        goal_id=goal.id,
        payload=GoalRequest(
            title="هدف ویرایش‌شده",
            target_date=date(2026, 10, 1),
            actions=[
                GoalActionRequest(item_type=GoalLinkType.TASK, item_id=kept.id),
                GoalActionRequest(item_type=GoalLinkType.TASK, item_id=added.id),
            ],
        ),
    )

    assert renamed.title == "هدف ویرایش‌شده"
    assert {
        action.item_id for action in renamed.actions if action.deleted_at is None
    } == {kept.id, added.id}

    unlinked = await service.update(
        profile_id=profile.id,
        goal_id=goal.id,
        payload=GoalRequest(title="هدف ویرایش‌شده", target_date=date(2026, 10, 1)),
    )
    assert [action for action in unlinked.actions if action.deleted_at is None] == []
    assert all(action.deleted_at is not None for action in unlinked.actions)


@pytest.mark.asyncio
async def test_goal_is_scoped_to_its_own_profile(session: AsyncSession) -> None:
    owner = await create_profile(session)
    other_profile = await create_profile(session)
    service = GoalService(session)
    goal = await service.create(
        profile_id=owner.id,
        payload=GoalRequest(title="هدف شخصی", target_date=date(2026, 10, 5)),
    )

    with pytest.raises(ValueError):
        await service.complete(profile_id=other_profile.id, goal_id=goal.id)

    assert await session.get(Goal, goal.id) is not None
