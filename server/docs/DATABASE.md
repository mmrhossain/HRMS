# Database

Prisma 7 uses PostgreSQL through the `@prisma/adapter-pg` driver adapter. The
schema is in `prisma/schema.prisma`; migrations are stored in
`prisma/migrations/` and must be applied with Prisma Migrate in deployed
environments. Do not use `db push` as a production migration strategy.

## Core schema

The schema covers organization settings, branches, departments, designations,
job grades, work locations, employees and profiles, effective dated assignments,
lifecycle events, users and sessions, roles and permissions, employee document
metadata, and audit logs. Employee accounts and user login accounts are separate
records. File contents belong in secure object storage; `EmployeeDocument`
stores metadata and a storage key.

Date-only values use PostgreSQL `DATE`; event and audit timestamps use
`TIMESTAMPTZ(6)`. Relations use restrictive deletion where history must remain
available. Auth sessions and RBAC join rows cascade when their owning user or
role is removed.

## Employee IDs

`Employee.employeeId` is required and unique. The backend formats identifiers as
`EMP-0001`, `EMP-0002`, and so on. A transaction locks the `EMPLOYEE_ID` row in
`Counter`, reads its current value, and increments it before returning the ID.
The counter is initialized by the seed script. The unique employee ID constraint
is the final duplicate safeguard.

## Database constraints

The follow-up migration adds PostgreSQL checks for fiscal-year month bounds,
employment dates and separation details, positive counters, nonnegative login
attempts and document sizes, valid session expiry, assignment date ranges, and
role scope fields. It also adds a GiST exclusion constraint preventing inclusive
effective date ranges for one employee from overlapping. The `btree_gist`
extension is required.

`UserRole` uniqueness uses `NULLS NOT DISTINCT` so unscoped role assignments are
unique too. This requires PostgreSQL 15 or later.

## Seed data

Run `npm run prisma:seed` (or `npx prisma db seed`) after applying migrations.
The script idempotently creates the seven built-in roles, the initial permission
catalogue, role-to-permission grants, and the employee ID counter. Prisma 7 only
runs seed scripts when explicitly requested.

## Database tests

The normal test suite never connects to a database. Database integration tests
run only when `RUN_DATABASE_INTEGRATION_TESTS=true` and `DATABASE_URL_TEST` is
set to a dedicated database whose name ends in `_test` or `-test`. Keep
`DATABASE_URL` and `DATABASE_URL_TEST` pointed at different databases, apply
migrations to the test database, then run `npm test`; never point integration
tests at the development or production database.

Audit log partitioning is not enabled. If data volume later warrants it, plan a
separate migration and retention process for range partitions on `occurredAt`.
