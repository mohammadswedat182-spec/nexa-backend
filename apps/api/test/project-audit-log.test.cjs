const test = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException } = require('@nestjs/common');
const { ProjectsService } = require('../dist/projects/projects.service');

test('project creation records a non-secret audit event', async () => {
  const events = [];
  const project = { id: 'project-1', name: 'Demo', slug: 'demo', description: null, createdAt: new Date(), updatedAt: new Date() };
  const prisma = {
    project: { create: async () => project },
    projectAuditLog: { create: async (args) => { events.push(args.data); return args.data; } },
  };
  const service = new ProjectsService(prisma);
  const result = await service.create('owner-1', { name: 'Demo', slug: 'demo' });
  assert.equal(result.id, 'project-1');
  assert.equal(events.length, 1);
  assert.equal(events[0].action, 'project.created');
  assert.equal(events[0].actorId, 'owner-1');
  assert.equal(events[0].targetId, 'project-1');
});

test('audit history is limited to the latest 100 entries and requires manager access', async () => {
  let query;
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectAuditLog: { findMany: async (args) => { query = args; return []; } },
  };
  const service = new ProjectsService(prisma);
  const result = await service.listAuditLogs('owner-1', 'project-1');
  assert.deepEqual(result, []);
  assert.equal(query.take, 100);
  assert.deepEqual(query.where, { projectId: 'project-1' });
  assert.deepEqual(query.orderBy, { createdAt: 'desc' });
});

test('ordinary project members cannot read administrative audit history', async () => {
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectMember: { findUnique: async () => ({ role: 'MEMBER' }) },
    projectAuditLog: { findMany: async () => assert.fail('audit history must not be read') },
  };
  const service = new ProjectsService(prisma);
  await assert.rejects(() => service.listAuditLogs('member-1', 'project-1'), NotFoundException);
});
