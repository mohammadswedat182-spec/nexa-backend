CREATE TABLE "StorageObject" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorageObject_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StorageObject_objectKey_key" ON "StorageObject"("objectKey");
CREATE INDEX "StorageObject_projectId_createdAt_idx" ON "StorageObject"("projectId", "createdAt");
ALTER TABLE "StorageObject" ADD CONSTRAINT "StorageObject_projectId_fkey"
FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
