# Starred drills and "last edited by"

- **Join table:** a table whose rows say "this coach and this drill are linked". `drill_stars` has one row per starred drill per coach. A single column on `drills` could only hold one coach, and stars are personal.
- **Composite primary key:** `(user_id, drill_id)` together are the row's identity, so the same star can't be stored twice.
- **Endpoint = verb + path:** the path names the thing (`/teams/7/drills/42/star`), the method says what to do to it (`PUT` = make it exist, `DELETE` = make it not exist).
- **Idempotent:** doing it twice has the same result as once. Starring an already starred drill changes nothing, so a double tap or a retry can't undo the star. A "toggle" endpoint would not be safe this way.
- **LEFT JOIN (`outerjoin`):** keep every drill, and attach this coach's star row when there is one. No row means `starred: false`.
- **`ON DELETE CASCADE` and ORM cascade:** deleting a drill also deletes its stars. The database rule does it on Postgres. SQLite ignores that rule by default, so the model also has `cascade="all, delete-orphan"`.
- **Mixin:** `EditTracking` is a small class holding the three "last edited" columns. Drills and session plans both inherit it, so the columns and `mark_edited()` are written once.
- **Server-set fields:** `updated_by_name` and `updated_at` are in the read schemas but not the update schemas, so a client can't send them.
- **Naive UTC:** the time is stored without a time zone. The frontend adds `Z` to read it as UTC, then shows it in the coach's own time zone.
- **Optimistic update:** the star changes on screen at once, then the request is sent. If it fails, the old state comes back with a toast.
