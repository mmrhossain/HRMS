CREATE EXTENSION IF NOT EXISTS "btree_gist";

ALTER TABLE "CompanySettings" RENAME TO "Organization";

ALTER TABLE "Employee" RENAME COLUMN "employeeNumber" TO "employeeId";
ALTER INDEX "Employee_employeeNumber_key" RENAME TO "Employee_employeeId_key";

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_fiscalYearStartMonth_check"
  CHECK ("fiscalYearStartMonth" BETWEEN 1 AND 12);

ALTER TABLE "Employee"
  ADD CONSTRAINT "Employee_probationEndDate_check"
  CHECK ("probationEndDate" IS NULL OR "probationEndDate" >= "hireDate"),
  ADD CONSTRAINT "Employee_confirmationDate_check"
  CHECK ("confirmationDate" IS NULL OR "confirmationDate" >= "hireDate"),
  ADD CONSTRAINT "Employee_lastWorkingDate_check"
  CHECK ("lastWorkingDate" IS NULL OR "lastWorkingDate" >= "hireDate"),
  ADD CONSTRAINT "Employee_separationDetails_check"
  CHECK (
    ("employmentStatus" = 'SEPARATED' AND "separationType" IS NOT NULL)
    OR
    ("employmentStatus" <> 'SEPARATED' AND "separationType" IS NULL AND "lastWorkingDate" IS NULL)
  );

ALTER TABLE "Counter"
  ADD CONSTRAINT "Counter_nextValue_positive_check"
  CHECK ("nextValue" > 0);

ALTER TABLE "User"
  ADD CONSTRAINT "User_failedLoginAttempts_nonnegative_check"
  CHECK ("failedLoginAttempts" >= 0);

ALTER TABLE "AuthSession"
  ADD CONSTRAINT "AuthSession_expiresAfterCreated_check"
  CHECK ("expiresAt" > "createdAt");

ALTER TABLE "EmploymentAssignment"
  ADD CONSTRAINT "EmploymentAssignment_dateRange_check"
  CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom");

ALTER TABLE "EmploymentAssignment"
  ADD CONSTRAINT "EmploymentAssignment_noOverlappingDates_excl"
  EXCLUDE USING gist (
    "employeeId" WITH =,
    daterange(
      "effectiveFrom",
      CASE WHEN "effectiveTo" IS NULL THEN NULL ELSE "effectiveTo" + 1 END,
      '[)'
    ) WITH &&
  );

ALTER TABLE "UserRole"
  ADD CONSTRAINT "UserRole_scopeMatchesType_check"
  CHECK (
    ("scopeType" = 'BRANCH' AND "scopeBranchId" IS NOT NULL AND "scopeDepartmentId" IS NULL)
    OR ("scopeType" = 'DEPARTMENT' AND "scopeDepartmentId" IS NOT NULL AND "scopeBranchId" IS NULL)
    OR ("scopeType" NOT IN ('BRANCH', 'DEPARTMENT') AND "scopeBranchId" IS NULL AND "scopeDepartmentId" IS NULL)
  );

CREATE UNIQUE INDEX "UserRole_uniqueScope_key"
  ON "UserRole" ("userId", "roleId", "scopeType", "scopeBranchId", "scopeDepartmentId")
  NULLS NOT DISTINCT;

ALTER TABLE "EmployeeDocument"
  ADD CONSTRAINT "EmployeeDocument_sizeBytes_nonnegative_check"
  CHECK ("sizeBytes" >= 0),
  ADD CONSTRAINT "EmployeeDocument_fileName_notBlank_check"
  CHECK (length(btrim("fileName")) > 0),
  ADD CONSTRAINT "EmployeeDocument_mimeType_notBlank_check"
  CHECK (length(btrim("mimeType")) > 0);
