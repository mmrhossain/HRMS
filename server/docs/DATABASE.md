# Database

Prisma 7 is configured for PostgreSQL. Phase 2 will add the core HRMS models and migrations.

Set `DATABASE_URL` in `.env` before running Prisma commands that require database configuration.

## Core schema

The initial migration includes organizations, organizational units, employees, profiles,
effective-dated employment assignments, lifecycle events, users/sessions, RBAC,
documents, and audit logs.

Employee identifiers use PostgreSQL sequence `employee_id_seq` and are generated as
`EMP-0001`, `EMP-0002`, and so on. The identifier is a required, unique database default
and is not a separate Prisma sequence model.

The migration also adds date constraints, assignment overlap protection using
`btree_gist`, and restrict-style foreign keys for important historical records.

Database integration tests require a running PostgreSQL instance. Docker/PostgreSQL was
not available in the implementation environment, so migration application and seed
execution remain to be performed with a configured database.

## AuditLog monthly partitioning

`AuditLog` is currently an indexed table. For a production volume that warrants
partitioning, convert it to a range-partitioned table on `occurredAt` and create
monthly partitions (for example `AuditLog_2026_01` through `AuditLog_2026_12`)
in advance. Keep the partition key in every primary key/unique constraint and create
the partitioned table only during a maintenance window or initial schema setup.
Application inserts should target the parent table so PostgreSQL routes rows to the
correct month partition; add a scheduled job to create future partitions and archive
or detach old partitions according to retention policy.
