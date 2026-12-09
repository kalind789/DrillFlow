"""'Last edited by' on drills and session plans: set by the server on every saved edit."""

from conftest import BOB
from test_drills import create_drill, create_team
from test_staff import PLAN, invite, join_as


def create_plan(client, team_id):
    response = client.post("/session-plans", json={**PLAN, "team_id": team_id})
    assert response.status_code == 201
    return response.json()


def test_a_new_drill_and_plan_have_never_been_edited(client):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    plan = create_plan(client, team["id"])

    assert drill["updated_by_name"] is None and drill["updated_at"] is None
    assert plan["updated_by_name"] is None and plan["updated_at"] is None


def test_editing_a_drill_records_who_and_when(client):
    team = create_team(client)
    drill = create_drill(client, team["id"])

    edited = client.patch(f"/drills/{drill['id']}", json={"name": "Rondo 6v2"}).json()

    assert edited["updated_by_name"] == "Alice Smith"
    assert edited["updated_at"] is not None


def test_the_next_coach_to_edit_replaces_it(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    client.patch(f"/drills/{drill['id']}", json={"name": "By Alice"})
    token = invite(client, team)
    assert join_as(client, login_as, BOB, token).status_code == 200

    edited = client.patch(f"/drills/{drill['id']}", json={"name": "By Bob"}).json()

    assert edited["updated_by_name"] == "Bob Jones"


def test_archiving_and_copying_are_not_edits(client):
    team = create_team(client)
    other = create_team(client, "U10 Hawks")
    drill = create_drill(client, team["id"])
    client.patch(f"/drills/{drill['id']}", json={"name": "Edited"})

    copy = client.post(f"/teams/{other['id']}/drills/from-library/{drill['id']}").json()  # Before archiving: archived drills can't be copied.
    archived = client.post(f"/drills/{drill['id']}/archive").json()

    assert archived["updated_by_name"] == "Alice Smith"  # Still from the edit; archiving didn't touch it.
    assert copy["updated_by_name"] is None and copy["updated_at"] is None


def test_a_client_cannot_set_the_edit_fields(client):
    team = create_team(client)
    drill = create_drill(client, team["id"])

    edited = client.patch(
        f"/drills/{drill['id']}", json={"name": "Hacked", "updated_by_name": "Someone Else", "updated_at": "2000-01-01T00:00:00"}
    ).json()

    assert edited["updated_by_name"] == "Alice Smith"
    assert edited["updated_at"] != "2000-01-01T00:00:00"


def test_editing_a_plan_records_who_and_when(client):
    team = create_team(client)
    plan = create_plan(client, team["id"])

    edited = client.patch(f"/session-plans/{plan['id']}", json={"title": "Passing"}).json()

    assert edited["updated_by_name"] == "Alice Smith"
    assert edited["updated_at"] is not None
    assert client.get(f"/session-plans/{plan['id']}").json()["updated_by_name"] == "Alice Smith"


def test_changing_a_plans_drills_counts_as_an_edit(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    plan = create_plan(client, team["id"])
    assert join_as(client, login_as, BOB, invite(client, team)).status_code == 200

    edited = client.put(
        f"/session-plans/{plan['id']}/drills", json={"drills": [{"drill_id": drill["id"], "minutes": 10}]}
    ).json()

    assert edited["updated_by_name"] == "Bob Jones"
    summary = client.get("/session-plans", params={"team_id": team["id"]}).json()[0]
    assert summary["updated_by_name"] == "Bob Jones"
