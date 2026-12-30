# API

Current namespace: `/api/v1`

Errors use a consistent envelope with a top-level message and machine-readable
code. Validation details are only returned in development mode.

```json
{
  "success": false,
  "message": "Resource not found",
  "error": {
    "code": "NOT_FOUND"
  }
}
```

## Health

`GET /api/v1/health`

Response:

```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "ISO-8601 timestamp"
  }
}
```

## Organization settings

Organization settings require an authenticated session and the matching
permission. `organization.read` is required to read settings;
`organization.manage` is required to update them. Updates also require the
configured client origin and are recorded in the audit log in the same
transaction as the settings change.

`GET /api/v1/organization/settings`

`PATCH /api/v1/organization/settings`

The PATCH body accepts one or more of these fields:

```json
{
  "name": "Example Company",
  "legalName": null,
  "timezone": "Asia/Dhaka",
  "defaultCurrency": "BDT",
  "weekendDays": [5, 6],
  "fiscalYearStartMonth": 1,
  "logoKey": null
}
```

`weekendDays` uses JavaScript weekday numbers (`0` is Sunday, `6` is
Saturday). Unknown fields, duplicate days, and empty update bodies are
rejected.

## Organization master data

All master-data routes require an authenticated session. Reads require
`organization.read`; creates, updates, and deactivation require
`organization.manage` and the configured client origin. DELETE deactivates a
record through its `isActive` field, preserving references from employee
history.

The following resources support `GET` list, `GET /:id`, `POST`, `PATCH /:id`,
and `DELETE /:id`:

- `/api/v1/organization/branches`
- `/api/v1/organization/departments`
- `/api/v1/organization/designations`
- `/api/v1/organization/job-grades`
- `/api/v1/organization/work-locations`

List routes accept `page`, `limit` (up to 100), `search` (matches name or
code), and `isActive`. Departments also accept `branchId`. Lists return `meta`
with `page`, `limit`, `total`, and `totalPages`. Codes are stored uppercase.
A department may have no branch; if a branch is supplied, it must exist and be
active.

## Employees

`POST /api/v1/employees` requires `employee.create` and accepts employee
employment details, an initial profile, and optional master-data assignment
IDs. The backend issues the readable employee number. The employee, profile,
first assignment, `HIRED` lifecycle event, counter update, and audit entry are
committed together.

```json
{
  "hireDate": "2026-02-01",
  "employmentType": "PERMANENT",
  "profile": {
    "firstName": "Taylor",
    "lastName": "Employee",
    "personalEmail": "taylor@example.test"
  },
  "assignment": {
    "branchId": "9a4fb912-1830-4c3b-8b0e-e4c5d0db0ce2",
    "departmentId": "7d65a62f-5e95-4e55-96c7-c0cf25efb737"
  }
}
```

`GET /api/v1/employees/:id` requires `employee.read` and applies the caller’s
employee scope. `PATCH /api/v1/employees/:id/profile` requires
`employee.update`, applies the same scope, and records the profile change in
the audit log. Employee profile and assignment responses omit their UUID
`employeeId` foreign keys; the employee resource’s `employeeId` is the readable
number.

`GET /api/v1/employees/:id/assignments` returns the assignment history in
reverse chronological order, accepts `page` and `limit` (up to 100), and
requires `employee.read`. It returns the standard pagination metadata.
`POST /api/v1/employees/:id/assignments` requires `employee.update` and accepts
an effective date, a `TRANSFERRED` or `PROMOTED` event type, and at least one
assignment field to change. Omitted fields retain their current values;
explicit `null` clears an optional assignment field. The previous assignment
ends the day before the new assignment starts. The update, new assignment,
lifecycle event, and audit entry are committed together.

`GET /api/v1/employees/:id/lifecycle-events` requires `employee.read` and
returns paginated lifecycle history.
`POST /api/v1/employees/:id/separation` requires `employee.update`, sets the
employee to `SEPARATED`, closes the current assignment on the last working
date, and records the separation event and audit entry in one transaction.
`POST /api/v1/employees/:id/rehire` requires `employee.update`, creates a new
assignment, restores an `ONBOARDING` or `ACTIVE` status, and clears current
separation fields. The `REHIRED` event payload keeps the previous separation
type, reason, and last working date.

Separation values `RESIGNED`, `TERMINATED`, `RETIRED`, `CONTRACT_END`, and
`DEATH` are stored on the employee. Since `LifecycleEventType` has no separate
values for retirement, contract end, or death, those events use `TERMINATED`;
the exact separation type is included in the event payload.

Employee, lifecycle, organization settings, organization master-data, and
authentication session changes write audit records in the same database
transaction as the change. Audit records include the actor, action, entity,
request ID, request network metadata, and before/after snapshots where
available. Passwords, tokens, and cookie values are not included in audit data.
