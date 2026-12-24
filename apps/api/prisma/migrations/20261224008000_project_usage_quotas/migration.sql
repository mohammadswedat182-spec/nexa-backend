ALTER TABLE "Project"
  ADD COLUMN "maxDocuments" INTEGER NOT NULL DEFAULT 10000,
  ADD COLUMN "maxStorageBytes" INTEGER NOT NULL DEFAULT 1073741824,
  ADD COLUMN "maxStorageFiles" INTEGER NOT NULL DEFAULT 1000,
  ADD COLUMN "documentCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "storageBytes" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "storageFileCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "Project" p
SET "documentCount" = (
  SELECT COUNT(*)::INTEGER FROM "DataDocument" d WHERE d."projectId" = p."id"
);

UPDATE "Project" p
SET "storageBytes" = COALESCE((
  SELECT SUM(s."size")::INTEGER FROM "StorageObject" s WHERE s."projectId" = p."id"
), 0),
"storageFileCount" = (
  SELECT COUNT(*)::INTEGER FROM "StorageObject" s WHERE s."projectId" = p."id"
);
