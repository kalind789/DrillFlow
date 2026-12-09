"""Starred drills: personal to each coach, one star per coach per drill."""

from conftest import ALICE, BOB
from test_drills import create_drill, create_team, team_drills


def star(client, team_id, drill_id):
    return client.put(f"/teams/{team_id}/drills/{drill_id}/star")


def unstar(client, team_id, drill_id):
    return client.delete(f"/teams/{team_id}/drills/{drill_id}/star")


def starred_names(client, team_id):
    return [d["name"] for d in team_drills(client, team_id) if d["starred"]]


def join(client, login_as, team_id, user):
    token = client.post(f"/teams/{team_id}/invite-link").json()["token"]
    login_as(user)
    assert client.post(f"/invites/{token}/accept").status_code == 200


def test_drills_start_unstarred(client):
    team = create_team(client)
    create_drill(client, team["id"])

    assert team_drills(client, team["id"])[0]["starred"] is False


def test_star_and_unstar(client):
    team = create_team(client)
    drill = create_drill(client, team["id"])

    assert star(client, team["id"], drill["id"]).status_code == 204
    assert team_drills(client, team["id"])[0]["starred"] is True

    assert unstar(client, team["id"], drill["id"]).status_code == 204
    assert team_drills(client, team["id"])[0]["starred"] is False


def test_starring_twice_or_unstarring_an_unstarred_drill_changes_nothing(client):
    team = create_team(client)
    drill = create_drill(client, team["id"])

    assert unstar(client, team["id"], drill["id"]).status_code == 204
    assert star(client, team["id"], drill["id"]).status_code == 204
    assert star(client, team["id"], drill["id"]).status_code == 204

    assert starred_names(client, team["id"]) == ["Rondo 5v2"]


def test_starred_drills_come_first(client):
    team = create_team(client)
    create_drill(client, team["id"], name="Aaa")
    create_drill(client, team["id"], name="Bbb")
    zed = create_drill(client, team["id"], name="Zed")

    star(client, team["id"], zed["id"])

    assert [d["name"] for d in team_drills(client, team["id"])] == ["Zed", "Aaa", "Bbb"]


def test_coaches_see_each_others_stars_but_toggle_only_their_own(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    create_drill(client, team["id"], name="Aaa")
    star(client, team["id"], drill["id"])
    join(client, login_as, team["id"], BOB)

    first = team_drills(client, team["id"])[0]
    assert first["name"] == "Rondo 5v2"  # Alice's star floats it up for Bob too.
    assert first["starred"] is False  # But it isn't Bob's star.
    assert first["starred_by"] == ["Alice Smith"]

    star(client, team["id"], drill["id"])
    assert team_drills(client, team["id"])[0]["starred_by"] == ["Alice Smith", "Bob Jones"]

    unstar(client, team["id"], drill["id"])  # Bob removes his own star only.
    login_as(ALICE)
    assert team_drills(client, team["id"])[0]["starred_by"] == ["Alice Smith"]
    assert starred_names(client, team["id"]) == ["Rondo 5v2"]


def test_a_coach_who_left_no_longer_counts(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    join(client, login_as, team["id"], BOB)
    star(client, team["id"], drill["id"])
    login_as(ALICE)
    assert team_drills(client, team["id"])[0]["starred_by"] == ["Bob Jones"]

    assert client.delete(f"/teams/{team['id']}/members/{BOB.id}").status_code == 204

    assert team_drills(client, team["id"])[0]["starred_by"] == []


def test_search_and_archive_still_work_with_stars(client):
    team = create_team(client)
    rondo = create_drill(client, team["id"])
    create_drill(client, team["id"], name="Shooting")
    star(client, team["id"], rondo["id"])

    assert [d["name"] for d in team_drills(client, team["id"], search="shoot")] == ["Shooting"]

    client.post(f"/drills/{rondo['id']}/archive")
    assert team_drills(client, team["id"]) != []
    assert starred_names(client, team["id"]) == []
    assert starred_names_including_archived(client, team["id"]) == ["Rondo 5v2"]  # The star survives archiving.


def starred_names_including_archived(client, team_id):
    return [d["name"] for d in team_drills(client, team_id, include_archived=True) if d["starred"]]


def test_non_staff_cannot_star(client, login_as):
    team = create_team(client)
    drill = create_drill(client, team["id"])
    login_as(BOB)

    assert star(client, team["id"], drill["id"]).status_code == 404
    assert unstar(client, team["id"], drill["id"]).status_code == 404


def test_cannot_star_a_drill_from_another_team_or_an_idea(client, add_idea):
    team = create_team(client)
    other = create_team(client, "U10 Hawks")
    other_drill = create_drill(client, other["id"])
    idea_id = add_idea("Idea")

    assert star(client, team["id"], other_drill["id"]).status_code == 404
    assert star(client, team["id"], idea_id).status_code == 404
    assert star(client, team["id"], 9999).status_code == 404


def test_deleting_a_team_deletes_its_stars(client, TestingSession):
    from app.models import DrillStar

    team = create_team(client)
    drill = create_drill(client, team["id"])
    star(client, team["id"], drill["id"])

    assert client.delete(f"/teams/{team['id']}").status_code == 204

    with TestingSession() as db:
        assert db.query(DrillStar).count() == 0
