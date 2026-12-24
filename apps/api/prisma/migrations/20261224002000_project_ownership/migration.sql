-- Preserve any pre-existing projects under a non-login legacy owner.
ALTER TABLE "Project" ADD COLUMN "ownerId" TEXT;

INSERT INTO "User" ("id", "email", "passwordHash", "createdAt", "updatedAt")
SELECT 'nexa_legacy_owner', 'legacy-owner@nexa.invalid', '!', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Project");

UPDATE "Project"
SET "ownerId" = 'nexa_legacy_owner'
WHERE "ownerId" IS NULL;

ALTER TABLE "Project" ALTER COLUMN "ownerId" SET NOT NULL;
ALTER TABLE "Project"
ADD CONSTRAINT "Project_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Project_ownerId_createdAt_idx" ON "Project"("ownerId", "createdAt");
