# Database

The backend uses PostgreSQL through Prisma 7 and the `@prisma/adapter-pg`
driver adapter. `prisma/schema.prisma` is the schema source of truth. Generated
client code is written to `generated/prisma/` and is not committed.

Use Prisma Migrate to apply schema changes. Do not use `prisma db push` for
deployed databases. Apply committed migrations with `prisma migrate deploy`.
PostgreSQL 15 or later is required for the `NULLS NOT DISTINCT` index below.

## Core schema

The schema contains organization settings, branches, departments, designations,
job grades, work locations, employees and profiles, effective dated employment
assignments, lifecycle events, users and auth sessions, roles and permissions,
employee document metadata, and audit logs. User accounts are separate from
employee records. File contents belong in secure object storage; PostgreSQL
stores document metadata and a storage key only.

Primary keys and foreign keys use text UUIDs, without PostgreSQL's `uuid`
column type. Date-only fields use PostgreSQL `DATE`; event and audit timestamps
use `TIMESTAMPTZ(6)`. Historical employee relations use restrictive deletion.
Auth sessions and RBAC join rows cascade when their owning user or role is
removed.

`Employee.id` is the employee's UUID. `Employee.employeeId` is the separate,
readable employee number such as `EMP-0001`. In `EmployeeProfile`,
`EmploymentAssignment`, `EmployeeLifecycleEvent`, `EmployeeDocument`, and
`User`, the `employeeId` field references `Employee.id`.

## Custom PostgreSQL constraints and indexes

The raw SQL migrations contain rules that Prisma cannot express in the schema.
Keep these migrations with the schema; a schema-only push would not reproduce
them.

| Database object                                                      | Rule enforced                                                                                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `btree_gist` extension                                               | Provides GiST equality support for the assignment exclusion constraint.                                                              |
| `Organization_fiscalYearStartMonth_check`                            | Fiscal year start month must be from 1 through 12.                                                                                   |
| `Employee_probationEndDate_check`                                    | Probation end date cannot precede the hire date.                                                                                     |
| `Employee_confirmationDate_check`                                    | Confirmation date cannot precede the hire date.                                                                                      |
| `Employee_lastWorkingDate_check`                                     | Last working date cannot precede the hire date.                                                                                      |
| `Employee_separationDetails_check`                                   | A separated employee must have a separation type; a non-separated employee cannot retain a separation type or last working date.     |
| `Employee_separationLastWorkingDate_check`                           | A separated employee must have a last working date.                                                                                  |
| `EmploymentAssignment_dateRange_check`                               | An assignment end date cannot precede its start date.                                                                                |
| `EmploymentAssignment_noOverlappingDates_excl`                       | Inclusive effective date ranges for the same employee cannot overlap. An open-ended assignment has no upper bound.                   |
| `EmploymentAssignment_oneCurrentAssignment_key` partial unique index | An employee can have at most one assignment with `effectiveTo IS NULL`.                                                              |
| `EmploymentAssignment_managerNotEmployee_check`                      | An employee cannot manage their own assignment.                                                                                      |
| `organization_single_row` unique expression index                    | Only one `Organization` settings row can exist in this single-tenant deployment.                                                     |
| `UserRole_scopeMatchesType_check`                                    | `BRANCH` requires only a branch ID; `DEPARTMENT` requires only a department ID; `ALL`, `SELF`, and `DIRECT_REPORTS` require neither. |
| `UserRole_uniqueScope_key` unique index                              | A user cannot receive the same role and scope twice. `NULLS NOT DISTINCT` also treats two unscoped assignments as duplicates.        |
| `Counter_nextValue_positive_check`                                   | Counter values must remain positive.                                                                                                 |
| `User_failedLoginAttempts_nonnegative_check`                         | Failed login attempt counts cannot be negative.                                                                                      |
| `AuthSession_expiresAfterCreated_check`                              | A session must expire after it is created.                                                                                           |
| `EmployeeDocument_sizeBytes_nonnegative_check`                       | Document size cannot be negative.                                                                                                    |
| `EmployeeDocument_fileName_notBlank_check`                           | Document file name cannot be blank.                                                                                                  |
| `EmployeeDocument_mimeType_notBlank_check`                           | Document MIME type cannot be blank.                                                                                                  |

Assignment date ranges are inclusive: the migration constructs a half-open
PostgreSQL range whose upper bound is `effectiveTo + 1 day`. Therefore an
assignment ending on one date can be followed by an assignment starting on the
next date without overlapping.

## Employee numbers

`Employee.employeeId` is required and unique. The backend formats numbers as
`EMP-0001`, `EMP-0002`, and so on. `Counter.key` is `employee`, and
`Counter.nextValue` is the next number to issue. Employee creation must read and
increment this row inside the same transaction as the employee insert. A
transaction rollback also rolls back the counter update. Never use
`count() + 1` or a database sequence for employee numbers.

## Seed data

Apply migrations before seeding. Configure these values in the environment:

- `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` for the first super admin.
- `SEED_ORGANIZATION_NAME` and
  `SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH` for the initial organization
  settings.

The organization name and fiscal year month must be supplied together. The
fiscal year month must be from 1 through 12. The seed hashes the admin password
with bcrypt and sets `mustChangePassword` for the newly created account. Bcrypt
passwords are limited to 72 UTF-8 bytes by the environment validator. The seed
does not replace an existing admin password or organization settings.

Run the seed with `npm run prisma:seed`. It upserts the seven built-in roles,
the permission catalogue, role-permission grants, the `employee` counter, the
single organization row, and the first `SUPER_ADMIN` account. Prisma 7 only
runs seed scripts when explicitly requested.

## Database tests

The normal test suite does not connect to a database. Database integration
tests require `RUN_DATABASE_INTEGRATION_TESTS=true` and use `DATABASE_URL_TEST`.
The test URL must name a dedicated database ending in `_test` or `-test`, and
must differ from `DATABASE_URL`. Apply migrations to that test database before
running the integration suite. Never point it at development or production
data.

Audit log partitioning is not enabled. If data volume later warrants it, plan a
separate migration and retention process for range partitions on `occurredAt`.
