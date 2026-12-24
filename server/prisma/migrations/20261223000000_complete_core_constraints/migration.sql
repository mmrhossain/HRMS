-- Keep organization settings limited to the single-company row expected by the application.
CREATE UNIQUE INDEX "organization_single_row"
  ON "Organization" ((true));

-- An employee can have only one assignment without an end date.
CREATE UNIQUE INDEX "EmploymentAssignment_oneCurrentAssignment_key"
  ON "EmploymentAssignment" ("employeeId")
  WHERE "effectiveTo" IS NULL;

-- A manager cannot be the employee assigned in the same assignment.
ALTER TABLE "EmploymentAssignment"
  ADD CONSTRAINT "EmploymentAssignment_managerNotEmployee_check"
  CHECK ("managerId" IS NULL OR "managerId" <> "employeeId");

-- A separated employee must have a final working date.
ALTER TABLE "Employee"
  ADD CONSTRAINT "Employee_separationLastWorkingDate_check"
  CHECK ("employmentStatus" <> 'SEPARATED' OR "lastWorkingDate" IS NOT NULL);

-- Document the custom constraints created by the preceding migration.
COMMENT ON CONSTRAINT "Organization_fiscalYearStartMonth_check" ON "Organization"
  IS 'The fiscal year start month must be between 1 and 12.';
COMMENT ON CONSTRAINT "Employee_probationEndDate_check" ON "Employee"
  IS 'The probation end date cannot be before the hire date.';
COMMENT ON CONSTRAINT "Employee_confirmationDate_check" ON "Employee"
  IS 'The confirmation date cannot be before the hire date.';
COMMENT ON CONSTRAINT "Employee_lastWorkingDate_check" ON "Employee"
  IS 'The last working date cannot be before the hire date.';
COMMENT ON CONSTRAINT "Employee_separationDetails_check" ON "Employee"
  IS 'Separated employees require a separation type; active employees cannot retain separation type or last working date.';
COMMENT ON CONSTRAINT "Employee_separationLastWorkingDate_check" ON "Employee"
  IS 'Separated employees require a last working date.';
COMMENT ON CONSTRAINT "Counter_nextValue_positive_check" ON "Counter"
  IS 'Counter values must remain positive.';
COMMENT ON CONSTRAINT "User_failedLoginAttempts_nonnegative_check" ON "User"
  IS 'Failed login attempt counts cannot be negative.';
COMMENT ON CONSTRAINT "AuthSession_expiresAfterCreated_check" ON "AuthSession"
  IS 'An authentication session must expire after it is created.';
COMMENT ON CONSTRAINT "EmploymentAssignment_dateRange_check" ON "EmploymentAssignment"
  IS 'An assignment end date cannot be before its start date.';
COMMENT ON CONSTRAINT "EmploymentAssignment_noOverlappingDates_excl" ON "EmploymentAssignment"
  IS 'Assignment date ranges for the same employee cannot overlap.';
COMMENT ON CONSTRAINT "EmploymentAssignment_managerNotEmployee_check" ON "EmploymentAssignment"
  IS 'An employee cannot manage their own assignment.';
COMMENT ON CONSTRAINT "UserRole_scopeMatchesType_check" ON "UserRole"
  IS 'Role scope type must match the populated branch or department scope column.';
COMMENT ON CONSTRAINT "EmployeeDocument_sizeBytes_nonnegative_check" ON "EmployeeDocument"
  IS 'Employee document size cannot be negative.';
COMMENT ON CONSTRAINT "EmployeeDocument_fileName_notBlank_check" ON "EmployeeDocument"
  IS 'Employee document file name cannot be blank.';
COMMENT ON CONSTRAINT "EmployeeDocument_mimeType_notBlank_check" ON "EmployeeDocument"
  IS 'Employee document MIME type cannot be blank.';

-- Document the uniqueness rules that are represented by custom indexes.
COMMENT ON INDEX "organization_single_row"
  IS 'Allows only one organization settings row for this single-tenant deployment.';
COMMENT ON INDEX "EmploymentAssignment_oneCurrentAssignment_key"
  IS 'Allows only one current assignment per employee.';
COMMENT ON INDEX "UserRole_uniqueScope_key"
  IS 'Prevents duplicate user role assignments, treating NULL scope columns as equal.';
