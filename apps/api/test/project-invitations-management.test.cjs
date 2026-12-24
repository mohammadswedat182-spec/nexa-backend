const test = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException } = require('@nestjs/common');
const { ProjectsService } = require('../dist/projects/projects.service');

test('lists only unexpired pending invitations for project managers', async () => {
  let query;
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectInvitation: { findMany: async (args) => { query = args; return [{ id: 'invite-1', email: 'guest@example.com' }]; } },
  };
  const result = await new ProjectsService(prisma).listInvitations('owner-1', 'project-1');
  assert.equal(result.length, 1);
  assert.equal(query.where.projectId, 'project-1');
  assert.equal(query.where.acceptedAt, null);
  assert.equal(query.where.revokedAt, null);
  assert.ok(query.where.expiresAt.gt instanceof Date);
  assert.equal(query.take, undefined);
});

test('rejects invitation listing for non-managers', async () => {
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectMember: { findUnique: async () => ({ role: 'MEMBER' }) },
    projectInvitation: { findMany: async () => assert.fail('must not list invitations') },
  };
  await assert.rejects(() => new ProjectsService(prisma).listInvitations('member-1', 'project-1'), NotFoundException);
});

test('revokes a pending invitation and records a non-secret audit event', async () => {
  const audit = [];
  let update;
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectInvitation: {
      findFirst: async () => ({ id: 'invite-1', role: 'MEMBER' }),
      updateMany: async (args) => { update = args; return { count: 1 }; },
    },
    projectAuditLog: { create: async (args) => { audit.push(args); return { id: 'audit-1' }; } },
  };
  const result = await new ProjectsService(prisma).revokeInvitation('owner-1', 'project-1', 'invite-1');
  assert.deepEqual(result, { revoked: true });
  assert.equal(update.where.id, 'invite-1');
  assert.ok(update.data.revokedAt instanceof Date);
  assert.equal(audit[0].data.action, 'invitation.revoked');
  assert.equal(JSON.stringify(audit).includes('token'), false);
});

test('cannot revoke an invitation that is no longer pending', async () => {
  const prisma = {
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
    projectInvitation: { findFirst: async () => null },
  };
  await assert.rejects(() => new ProjectsService(prisma).revokeInvitation('owner-1', 'project-1', 'invite-1'), NotFoundException);
});
