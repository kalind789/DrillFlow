"""Moving plans between teams, rollbacks, database constraints, two coaches, and invite boundaries."""

import datetime as dt
from unittest.mock import patch
from uuid import UUID

import pytest
from conftest import ALICE, BOB
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from test_drills import create_drill, create_team, team_drills
from test_staff import PLAN, invite, join_as

from app.main import app
from app.models import INVITE_DAYS, Drill, DrillStar, InvalidInviteError, SessionDrill, Team, TeamMember


def create_plan(client, team_id, **overrides):
    response = client.post("/session-plans", json={**PLAN, "team_id": team_id, **overrides})
    assert response.status_code == 201
    return response.json()


def put_drills(client, plan_id, entries):
    response = client.put(
        f"/session-plans/{plan_id}/drills", json={"drills": [{"drill_id": d, "minutes": m} for d, m in entries]}
    )
    assert response.status_code == 200
    return response.json()


def slot_drill_ids(plan):
    return [slot["drill"]["id"] for slot in plan["slots"]]


# --- Moving a session that has drills between teams ---


def test_moving_a_plan_copies_its_drills_into_the_new_team(client):
    eagles = create_team(client, "U12 Eagles")
    hawks = create_team(client, "U10 Hawks")
    rondo = create_drill(client, eagles["id"], name="Rondo")
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(rondo["id"], 15)])

    moved = client.patch(f"/session-plans/{plan['id']}", json={"team_id": hawks["id"]})

    assert moved.status_code == 200
    (slot,) = moved.json()["slots"]
    assert moved.json()["team"]["id"] == hawks["id"]
    assert slot["minutes"] == 15
    assert slot["drill"]["id"] != rondo["id"]  # The plan now holds a copy...
    assert slot["drill"]["team_id"] == hawks["id"]  # ...that belongs to the Hawks.
    assert slot["drill"]["name"] == "Rondo"
    assert slot["drill"]["created_by_name"] == "Alice Smith"  # Credit is kept.
    assert [d["name"] for d in team_drills(client, eagles["id"])] == ["Rondo"]  # The original stays put.
    assert [d["name"] for d in team_drills(client, hawks["id"])] == ["Rondo"]


def test_a_drill_used_twice_is_copied_once_and_order_and_minutes_stay(client, add_idea):
    eagles = create_team(client, "U12 Eagles")
    hawks = create_team(client, "U10 Hawks")
    rondo = create_drill(client, eagles["id"], name="Rondo")
    gates = create_drill(client, eagles["id"], name="Gates")
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(rondo["id"], 10), (gates["id"], 20), (rondo["id"], 5)])

    moved = client.patch(f"/session-plans/{plan['id']}", json={"team_id": hawks["id"]}).json()

    ids = slot_drill_ids(moved)
    assert ids[0] == ids[2] and ids[0] != ids[1]
    assert [(s["drill"]["name"], s["minutes"]) for s in moved["slots"]] == [("Rondo", 10), ("Gates", 20), ("Rondo", 5)]
    assert len(team_drills(client, hawks["id"])) == 2


def test_drill_ideas_stay_ideas_when_a_plan_moves(client, add_idea):
    eagles = create_team(client, "U12 Eagles")
    hawks = create_team(client, "U10 Hawks")
    idea_id = add_idea("Idea")
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(idea_id, 10)])

    moved = client.patch(f"/session-plans/{plan['id']}", json={"team_id": hawks["id"]}).json()

    assert slot_drill_ids(moved) == [idea_id]
    assert team_drills(client, hawks["id"]) == []


def test_a_moved_plan_has_only_its_new_teams_drills(client):
    """The regression: after a move, no slot may point at a drill of the old team."""
    eagles = create_team(client, "U12 Eagles")
    hawks = create_team(client, "U10 Hawks")
    rondo = create_drill(client, eagles["id"], name="Rondo")
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(rondo["id"], 15)])

    client.patch(f"/session-plans/{plan['id']}", json={"team_id": hawks["id"]})

    moved = client.get(f"/session-plans/{plan['id']}").json()
    assert {slot["drill"]["team_id"] for slot in moved["slots"]} == {hawks["id"]}


def test_moving_to_the_same_team_changes_nothing(client):
    eagles = create_team(client, "U12 Eagles")
    rondo = create_drill(client, eagles["id"])
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(rondo["id"], 15)])

    client.patch(f"/session-plans/{plan['id']}", json={"team_id": eagles["id"]})

    assert slot_drill_ids(client.get(f"/session-plans/{plan['id']}").json()) == [rondo["id"]]
    assert len(team_drills(client, eagles["id"])) == 1


def test_a_failed_move_copies_nothing(client, TestingSession):
    eagles = create_team(client, "U12 Eagles")
    hawks = create_team(client, "U10 Hawks")
    rondo = create_drill(client, eagles["id"])
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(rondo["id"], 15)])

    bad = client.patch(f"/session-plans/{plan['id']}", json={"team_id": hawks["id"], "end_time": "17:00"})

    assert bad.status_code == 422  # end_time is before start_time.
    after = client.get(f"/session-plans/{plan['id']}").json()
    assert after["team"]["id"] == eagles["id"] and slot_drill_ids(after) == [rondo["id"]]
    assert team_drills(client, hawks["id"]) == []  # No stray copy.


def test_cannot_move_a_plan_to_a_team_you_are_not_on(client, login_as):
    eagles = create_team(client, "U12 Eagles")
    plan = create_plan(client, eagles["id"])
    login_as(BOB)
    strangers = create_team(client, "Strangers")
    login_as(ALICE)

    assert client.patch(f"/session-plans/{plan['id']}", json={"team_id": strangers["id"]}).status_code == 404
    assert client.get(f"/session-plans/{plan['id']}").json()["team"]["id"] == eagles["id"]


# --- Failed updates and rollbacks ---


def test_a_failed_update_changes_no_field(client):
    team = create_team(client)
    plan = create_plan(client, team["id"], title="Original")

    bad = client.patch(f"/session-plans/{plan['id']}", json={"title": "Changed", "end_time": "17:00"})

    assert bad.status_code == 422
    after = client.get(f"/session-plans/{plan['id']}").json()
    assert after["title"] == "Original" and after["end_time"] == "19:30:00"
    assert after["updated_by_name"] is None  # Not marked as edited either.


def test_a_rejected_drill_list_leaves_the_old_list_alone(client):
    eagles = create_team(client, "U12 Eagles")
    hawks = create_team(client, "U10 Hawks")
    mine = create_drill(client, eagles["id"], name="Mine")
    theirs = create_drill(client, hawks["id"], name="Theirs")
    plan = create_plan(client, eagles["id"])
    put_drills(client, plan["id"], [(mine["id"], 15)])

    bad = client.put(
        f"/session-plans/{plan['id']}/drills",
        json={"drills": [{"drill_id": mine["id"], "minutes": 30}, {"drill_id": theirs["id"], "minutes": 10}]},
    )

    assert bad.status_code == 404
    after = client.get(f"/session-plans/{plan['id']}").json()
    assert [(s["drill"]["name"], s["minutes"]) for s in after["slots"]] == [("Mine", 15)]


def test_a_database_failure_at_commit_rolls_everything_back(client):
    team = create_team(client)
    unsafe = TestClient(app, raise_server_exceptions=False)  # Return the 500 instead of raising it in the test.

    with patch.object(Session, "commit", side_effect=RuntimeError("database went away")):
        response = unsafe.post(f"/teams/{team['id']}/drills", json={"name": "Lost drill"})

    assert response.status_code == 500
    assert team_drills(client, team["id"]) == []  # Nothing half-saved.
    assert create_drill(client, team["id"], name="Works again")["name"] == "Works again"


# --- Database constraints (the database enforces these, not just the code) ---


def make_team(db, name="Eagles"):
    team = Team(name=name)
    db.add(team)
    db.flush()
    return team


def test_a_coach_cannot_star_a_drill_twice(TestingSession):
    with TestingSession() as db:
        drill = Drill(name="Rondo", team=make_team(db))
        db.add(drill)
        db.flush()
        db.add_all([DrillStar(user_id=ALICE.id, drill_id=drill.id), DrillStar(user_id=ALICE.id, drill_id=drill.id)])

        with pytest.raises(IntegrityError):
            db.flush()


def test_a_coach_cannot_be_on_a_team_twice(TestingSession):
    with TestingSession() as db:
        team = make_team(db)
        db.add_all(
            [
                TeamMember(team_id=team.id, user_id=ALICE.id, role="coach"),
                TeamMember(team_id=team.id, user_id=ALICE.id, role="coach"),
            ]
        )

        with pytest.raises(IntegrityError):
            db.flush()


def test_two_teams_cannot_share_an_invite_token(TestingSession):
    with TestingSession() as db:
        db.add_all([Team(name="A", invite_token="same-token"), Team(name="B", invite_token="same-token")])

        with pytest.raises(IntegrityError):
            db.flush()


def test_a_slot_must_point_at_a_real_plan_and_drill(TestingSession):
    """Foreign keys: SQLite only checks these when asked, PostgreSQL always does."""
    with TestingSession() as db:
        if db.bind.dialect.name == "sqlite":
            db.connection().exec_driver_sql("PRAGMA foreign_keys=ON")
        db.add(SessionDrill(session_plan_id=999, drill_id=999, position=0, minutes=5))

        with pytest.raises(IntegrityError):
            db.flush()


# --- Two coaches changing the same drill ---


def test_two_coaches_editing_different_fields_both_keep_their_change(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    assert join_as(client, login_as, BOB, invite(client, team)).status_code == 200

    client.patch(f"/drills/{drill['id']}", json={"name": "Bob's name"})  # Bob is logged in.
    login_as(ALICE)
    client.patch(f"/drills/{drill['id']}", json={"description": "Alice's text"})

    final = client.get(f"/drills/{drill['id']}").json()
    assert final["name"] == "Bob's name" and final["description"] == "Alice's text"
    assert final["updated_by_name"] == "Alice Smith"


def test_two_coaches_editing_the_same_field_last_save_wins(client, login_as):
    """Documents today's behavior: no version check, so the second save silently replaces the first."""
    team = create_team(client)
    drill = create_drill(client, team["id"])
    assert join_as(client, login_as, BOB, invite(client, team)).status_code == 200

    client.patch(f"/drills/{drill['id']}", json={"name": "Bob's version"})
    login_as(ALICE)
    client.patch(f"/drills/{drill['id']}", json={"name": "Alice's version"})

    assert client.get(f"/drills/{drill['id']}").json()["name"] == "Alice's version"


def test_two_coaches_starring_the_same_drill_both_count(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    assert join_as(client, login_as, BOB, invite(client, team)).status_code == 200

    client.put(f"/teams/{team['id']}/drills/{drill['id']}/star")
    login_as(ALICE)
    client.put(f"/teams/{team['id']}/drills/{drill['id']}/star")

    assert team_drills(client, team["id"])[0]["starred_by"] == ["Alice Smith", "Bob Jones"]


# --- Invite links at their boundaries ---

NOW = dt.datetime(2026, 12, 9, 12, 0, 0)


def invited_team():
    team = Team(name="Eagles")
    team.new_invite(NOW)
    return team


def test_an_invite_is_valid_up_to_the_exact_moment_it_expires():
    team = invited_team()
    assert team.invite_expires_at == NOW + dt.timedelta(days=INVITE_DAYS)

    team.check_invite(team.invite_token, team.invite_expires_at - dt.timedelta(seconds=1))
    team.check_invite(team.invite_token, team.invite_expires_at)  # Exactly at expiry still works.


def test_an_invite_is_expired_one_moment_later():
    team = invited_team()

    with pytest.raises(InvalidInviteError, match="expired"):
        team.check_invite(team.invite_token, team.invite_expires_at + dt.timedelta(microseconds=1))


@pytest.mark.parametrize("bad_token", ["", "x", "A", "not-the-token"])
def test_a_wrong_token_is_rejected(bad_token):
    team = invited_team()

    with pytest.raises(InvalidInviteError):
        team.check_invite(bad_token, NOW)


def test_a_token_that_is_one_character_off_is_rejected():
    team = invited_team()
    token = team.invite_token
    off_by_one = token[:-1] + ("a" if token[-1] != "a" else "b")

    with pytest.raises(InvalidInviteError):
        team.check_invite(off_by_one, NOW)
    with pytest.raises(InvalidInviteError):
        team.check_invite(token + "x", NOW)
    with pytest.raises(InvalidInviteError):
        team.check_invite(token[:-1], NOW)


def test_a_turned_off_invite_rejects_every_token():
    team = invited_team()
    token = team.invite_token
    team.turn_off_invite()

    with pytest.raises(InvalidInviteError):
        team.check_invite(token, NOW)
    with pytest.raises(InvalidInviteError):
        team.check_invite("", NOW)


def test_a_new_link_replaces_the_old_one():
    team = invited_team()
    old = team.invite_token
    team.new_invite(NOW)

    team.check_invite(team.invite_token, NOW)
    with pytest.raises(InvalidInviteError):
        team.check_invite(old, NOW)


def test_over_http_an_expired_link_is_refused_and_a_junk_link_too(client, login_as, TestingSession):
    team = create_team(client)
    token = invite(client, team)
    with TestingSession() as db:
        db.get(Team, team["id"]).invite_expires_at = dt.datetime(2000, 1, 1)
        db.commit()
    login_as(BOB)

    accepted = client.post(f"/invites/{token}/accept")
    assert accepted.status_code == 404 and "expired" in accepted.json()["detail"]
    assert client.get("/teams").json() == []  # Bob didn't get in.
    assert client.get("/invites/nonsense").status_code == 404
