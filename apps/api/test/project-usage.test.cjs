const test = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException } = require('@nestjs/common');
const { ProjectsService } = require('../dist/projects/projects.service');

test('project usage returns aggregated resource totals for a manager', async () => {
  const calls = {};
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    dataDocument: {
      count: async (args) => { calls.documents = args; return 12; },
      groupBy: async (args) => { calls.collections = args; return [{ collection: 'users' }, { collection: 'posts' }]; },
    },
    storageObject: {
      aggregate: async (args) => { calls.storage = args; return { _sum: { size: 4096 } }; },
      count: async (args) => { calls.files = args; return 3; },
    },
    projectMember: { count: async (args) => { calls.members = args; return 2; } },
    apiKey: { count: async (args) => { calls.keys = args; return 1; } },
  };
  const service = new ProjectsService(prisma);
  const result = await service.getUsage('owner-1', 'project-1');
  assert.deepEqual(result.database, { documents: 12, collections: 2 });
  assert.deepEqual(result.storage, { files: 3, bytes: 4096 });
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
