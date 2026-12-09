# 006: Who last edited a drill

**Status:** To do · **Size:** Small · **Depends on:** nothing

## Why

Any staff member can edit a team drill, and it changes in every plan that uses it. Coaches want to know who changed it and when.

## What

Each team drill stores who edited it last. The UI shows "Edited by <coach> · <date>" next to "Made by".

## Acceptance criteria

1. New columns on `drills`: `updated_by` (user id, nullable), `updated_by_name` (copy of the coach's name, like `created_by_name`), `updated_at` (naive UTC, nullable). Migration needed.
2. `PATCH /drills/{id}` sets all three from the logged-in coach. Archive and unarchive do not.
3. Never sent by the client (ignored if included), like `created_by`.
4. `DrillRead` returns them. `api.ts` types match.
5. `DrillOrigin` shows "Edited by <coach> · <date>" only when the drill has been edited. Never-edited drills and drill ideas show nothing extra.
6. Copying a drill into another team starts fresh (no edit info).
7. Backend tests: edit sets the fields, a second coach editing replaces them, archive leaves them, a client-sent value is ignored, never-edited is null.

## Out of scope

- Edit history or undo
- Notifying anyone about edits
- Backfilling old drills (they stay "never edited")
