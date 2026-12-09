from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api_docs import docs
from app.auth import CurrentUser, User
from app.database import DbSession
from app.models import ArchivedDrillError, InvalidSessionTimesError, OtherTeamDrillError, SessionPlan, TeamMember
from app.routers.drills import get_drill_or_404
from app.routers.teams import get_team_or_404
from app.schemas import (
    SessionDrillsUpdate,
    SessionPlanCreate,
    SessionPlanRead,
    SessionPlanSummary,
    SessionPlanUpdate,
)

router = APIRouter(prefix="/session-plans", tags=["session plans"], responses=docs(401))


def get_plan_or_404(db: DbSession, plan_id: int, user: User) -> SessionPlan:
    plan = db.get(SessionPlan, plan_id)
    # You can use a plan if you're on its team's staff. Otherwise it gets the same 404 as a missing one.
    if plan is None or plan.team.member(user.id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Session plan {plan_id} not found")
    return plan


def check_times_or_422(db: DbSession, plan: SessionPlan) -> None:
    try:
        plan.check_times()
    except InvalidSessionTimesError as error:
        db.rollback()  # throw away the unsaved changes
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))


@router.post("", status_code=status.HTTP_201_CREATED, responses=docs(404, 422))
def create_plan(data: SessionPlanCreate, db: DbSession, user: CurrentUser) -> SessionPlanRead:
    """Create a session plan for one of your teams. Its end time must be after its start time."""
    get_team_or_404(db, data.team_id, user)  # Can only add plans to teams you coach.
    plan = SessionPlan(**data.model_dump())
    check_times_or_422(db, plan)
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return SessionPlanRead.model_validate(plan)


@router.get("", responses=docs(404))
def list_plans(db: DbSession, user: CurrentUser, team_id: int | None = None) -> list[SessionPlanSummary]:
    """Your plans, soonest first. Pass `team_id` to see one team's plans."""
    # Only plans of teams this user coaches. The join lets the database do that filtering.
    query = (
        select(SessionPlan)
        .join(TeamMember, TeamMember.team_id == SessionPlan.team_id)
        .where(TeamMember.user_id == user.id)
        # Load every plan's slots and team in extra queries, instead of one per plan (the "N+1" problem).
        .options(selectinload(SessionPlan.slots), selectinload(SessionPlan.team))
        .order_by(SessionPlan.date, SessionPlan.start_time)
    )
    if team_id is not None:
        query = query.where(SessionPlan.team_id == team_id)
    return [SessionPlanSummary.model_validate(plan) for plan in db.scalars(query)]


@router.get("/{plan_id}", responses=docs(404))
def get_plan(plan_id: int, db: DbSession, user: CurrentUser) -> SessionPlanRead:
    """One plan with its ordered drills and minutes."""
    return SessionPlanRead.model_validate(get_plan_or_404(db, plan_id, user))


@router.patch("/{plan_id}", responses=docs(404, 422))
def update_plan(plan_id: int, data: SessionPlanUpdate, db: DbSession, user: CurrentUser) -> SessionPlanRead:
    """Change a plan's details. Send only the fields to change. Sending a new `team_id` moves the plan to another of your teams and copies its drills into that team."""
    plan = get_plan_or_404(db, plan_id, user)
    fields = data.model_dump(exclude_none=True)
    new_team_id = fields.pop("team_id", None)
    for field, value in fields.items():
        setattr(plan, field, value)
    if new_team_id is not None:
        # Can only move a plan to another of your own teams. Its drills are copied into that team.
        plan.move_to(get_team_or_404(db, new_team_id, user), user.id, user.name)
    # Check after merging, so changing only end_time is still compared to the saved start_time.
    check_times_or_422(db, plan)
    plan.mark_edited(user.id, user.name)
    db.commit()
    return SessionPlanRead.model_validate(plan)


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT, responses=docs(404))
def delete_plan(plan_id: int, db: DbSession, user: CurrentUser) -> None:
    """Delete a plan and its drill list. The drills themselves stay in the library."""
    db.delete(get_plan_or_404(db, plan_id, user))
    db.commit()


@router.put("/{plan_id}/drills", responses=docs(404, 422))
def set_plan_drills(plan_id: int, data: SessionDrillsUpdate, db: DbSession, user: CurrentUser) -> SessionPlanRead:
    """Replace the plan's whole ordered drill list. Repeats are allowed; minutes must be above 0. An archived drill or another team's drill can't be newly added."""
    plan = get_plan_or_404(db, plan_id, user)
    drills = [(get_drill_or_404(db, entry.drill_id, user), entry.minutes) for entry in data.drills]
    try:
        plan.set_drills(drills)
    except ArchivedDrillError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))
    except OtherTeamDrillError as error:
        # Each team has its own drills. Another team's drill looks missing, like someone else's.
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error))
    plan.mark_edited(user.id, user.name)
    db.commit()
    return SessionPlanRead.model_validate(plan)
