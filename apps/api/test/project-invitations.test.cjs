const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { ConflictException, NotFoundException } = require('@nestjs/common');
const { ProjectsService } = require('../dist/projects/projects.service');

const hash = (value) => createHash('sha256').update(value).digest('hex');

test('accepts a valid invitation only for the matching verified account', async () => {
  const token = 'a-valid-invitation-token-that-is-long-enough';
  const calls = [];
  const prisma = {
    projectAuditLog: { create: async () => ({ id: 'audit-1' }) },
    projectInvitation: {
      findFirst: async (args) => {
        assert.equal(args.where.tokenHash, hash(token));
        return { id: 'invite-1', projectId: 'project-1', email: 'member@example.com', role: 'MEMBER' };
      },
    },
    user: { findUnique: async () => ({ id: 'user-1', email: 'member@example.com', emailVerifiedAt: new Date() }) },
    $transaction: async (work) => work({
      projectInvitation: { updateMany: async (args) => { calls.push(['consume', args]); return { count: 1 }; } },
      projectMember: { upsert: async (args) => calls.push(['membership', args]) },
    }),
  };
  const service = new ProjectsService(prisma);
  const result = await service.acceptInvitation('user-1', token);
  assert.deepEqual(result, { accepted: true, projectId: 'project-1', role: 'MEMBER' });
  assert.equal(calls[0][1].where.id, 'invite-1');
  assert.equal(calls[1][1].create.userId, 'user-1');
  assert.equal(calls[1][1].create.projectId, 'project-1');
});

test('rejects an invitation accepted by a different email address', async () => {
  const prisma = {
    projectInvitation: { findFirst: async () => ({ id: 'invite-1', projectId: 'project-1', email: 'expected@example.com', role: 'MEMBER' }) },
    user: { findUnique: async () => ({ id: 'user-2', email: 'other@example.com', emailVerifiedAt: new Date() }) },
    $transaction: async () => assert.fail('invitation must not be consumed'),
  };
  const service = new ProjectsService(prisma);
  await assert.rejects(() => service.acceptInvitation('user-2', 'some-valid-token'), ConflictException);
});

test('rejects an invitation that has expired, been revoked, or already used', async () => {
  const prisma = { projectInvitation: { findFirst: async () => null } };
  const service = new ProjectsService(prisma);
  await assert.rejects(() => service.acceptInvitation('user-1', 'some-valid-token'), NotFoundException);
});

test('does not create membership if another request consumed the invitation first', async () => {
  const prisma = {
    projectInvitation: { findFirst: async () => ({ id: 'invite-1', projectId: 'project-1', email: 'member@example.com', role: 'MEMBER' }) },
    user: { findUnique: async () => ({ id: 'user-1', email: 'member@example.com', emailVerifiedAt: new Date() }) },
    $transaction: async (work) => work({
      projectInvitation: { updateMany: async () => ({ count: 0 }) },
      projectMember: { upsert: async () => assert.fail('membership must not be created') },
    }),
  };
  const service = new ProjectsService(prisma);
  await assert.rejects(() => service.acceptInvitation('user-1', 'some-valid-token'), ConflictException);
});
