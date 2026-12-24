const test = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException } = require('@nestjs/common');
const { ProjectsService } = require('../dist/projects/projects.service');

test('project usage returns live counters and configured limits for a manager', async () => {
  const calls = {};
  const prisma = {
    project: {
      findUnique: async (args) => args.select?.ownerId
        ? ({ ownerId: 'owner-1' })
        : ({
            documentCount: 12, maxDocuments: 100,
            storageBytes: 4096, maxStorageBytes: 8192,
            storageFileCount: 3, maxStorageFiles: 10,
          }),
    },
    dataDocument: { groupBy: async (args) => { calls.collections = args; return [{ collection: 'users' }, { collection: 'posts' }]; } },
    projectMember: { count: async (args) => { calls.members = args; return 2; } },
    apiKey: { count: async (args) => { calls.keys = args; return 1; } },
  };
  const service = new ProjectsService(prisma);
  const result = await service.getUsage('owner-1', 'project-1');
  assert.deepEqual(result.database, { documents: 12, collections: 2, limit: 100 });
  assert.deepEqual(result.storage, { files: 3, bytes: 4096, maxFiles: 10, maxBytes: 8192 });
  assert.deepEqual(result.collaboration, { members: 2 });
  assert.deepEqual(result.apiKeys, { active: 1 });
  for (const args of Object.values(calls)) assert.equal(args.where.projectId, 'project-1');
});

test('ordinary project members cannot read project usage metrics', async () => {
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectMember: { findUnique: async () => ({ role: 'MEMBER' }) },
  };
  const service = new ProjectsService(prisma);
  await assert.rejects(() => service.getUsage('member-1', 'project-1'), NotFoundException);
});

test('only project owners can update resource limits', async () => {
  const audit = [];
  const prisma = {
    project: { findFirst: async () => ({ id: 'project-1' }), update: async (args) => ({ id: 'project-1', ...args.data }) },
    projectAuditLog: { create: async (args) => { audit.push(args.data); return args.data; } },
  };
  const service = new ProjectsService(prisma);
  const result = await service.updateLimits('owner-1', 'project-1', { maxDocuments: 250 });
  assert.equal(result.maxDocuments, 250);
  assert.equal(audit[0].action, 'project.limits_updated');
});
