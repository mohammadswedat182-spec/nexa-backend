CREATE TABLE "DataDocument" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "collection" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DataDocument_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DataDocument_projectId_collection_createdAt_idx"
ON "DataDocument"("projectId", "collection", "createdAt");

CREATE INDEX "DataDocument_projectId_collection_id_idx"
ON "DataDocument"("projectId", "collection", "id");

ALTER TABLE "DataDocument"
ADD CONSTRAINT "DataDocument_projectId_fkey"
FOREIGN KEY ("projectId") REFERENCES "Project"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
