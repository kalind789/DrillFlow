# PostgreSQL tests, and moving a plan between teams

- **Two test layers:** fast tests on in-memory SQLite (every run), and the same tests on a real PostgreSQL (CI). SQLite is forgiving: it doesn't always enforce foreign keys or column types. PostgreSQL is what production runs, so it catches what SQLite lets through.
- **Service container:** GitHub Actions starts a PostgreSQL next to the job. A health check makes the job wait until it accepts connections.
- **`TEST_DATABASE_URL`:** the tests only use PostgreSQL when this is set. It must point at a throwaway database, because the tests drop its tables.
- **Constraint:** a rule the database itself enforces (primary key, unique, foreign key). A test that expects `IntegrityError` proves it's the database, not just our code, saying no.
- **Rollback:** if a request fails before `commit()`, nothing it changed is saved. The tests check that a failed move leaves no copied drills behind.
- **Regression test:** a test written for a bug that was found, so it can't come back. Moving a plan used to leave it holding the old team's drills.
- **Why copy on move:** a plan may only hold its own team's drills. Copying keeps the plan working in the new team, and the old team keeps its originals.
- **Boundary tests:** check the exact edge: valid at the moment it expires, expired one microsecond later.
- **Last write wins:** two coaches saving the same field: the second save replaces the first. A test documents this so a change is deliberate.
