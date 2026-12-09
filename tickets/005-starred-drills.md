# 005: Starred drills

**Status:** To do · **Size:** Small · **Depends on:** nothing

## Why

A team's library grows. Coaches want their go-to drills at the top, without hunting.

## What

A coach can star a drill in a team's library. Starred drills sort first. The star belongs to that coach on that team: it says "Starred by you".

## Acceptance criteria

1. New table `drill_stars` (`user_id`, `team_id`, `drill_id`), unique on all three. Migration includes `ENABLE ROW LEVEL SECURITY` on Postgres.
2. `PUT /teams/{id}/drills/{drill_id}/star` and `DELETE` the same path. Staff only (404 for non-staff). Starring twice or unstarring a drill that isn't starred changes nothing.
3. `GET /teams/{id}/drills` returns `starred: bool` for the logged-in coach. Other coaches' stars never show.
4. Team drills list starred drills first, then the existing order.
5. Drill cards in the Drills tab have a star button (filled when starred, with a label for screen readers). It updates right away and rolls back with a toast if the request fails.
6. The Add drills panel's Team drills view also lists starred drills first.
7. Backend tests: star, unstar, repeat, two coaches on one team see their own stars, non-staff get 404, archived drills keep their star.

## Out of scope

- Team-wide favorites, a "Starred" filter, starring drill ideas or other teams' drills
- Showing who else starred a drill

## Notes

- Stars are per team *and* per coach, so a coach on two teams stars separately on each.
- Deleting a team deletes its stars; removing a coach from a team should delete theirs (check `TeamMember` removal).
