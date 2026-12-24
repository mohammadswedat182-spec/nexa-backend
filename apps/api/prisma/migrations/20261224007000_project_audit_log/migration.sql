CREATE TABLE "ProjectAuditLog" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProjectAuditLog_projectId_createdAt_idx" ON "ProjectAuditLog"("projectId", "createdAt");
CREATE INDEX "ProjectAuditLog_projectId_action_createdAt_idx" ON "ProjectAuditLog"("projectId", "action", "createdAt");
CREATE INDEX "ProjectAuditLog_actorId_createdAt_idx" ON "ProjectAuditLog"("actorId", "createdAt");
ALTER TABLE "ProjectAuditLog" ADD CONSTRAINT "ProjectAuditLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
