const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { UnauthorizedException } = require('@nestjs/common');
const { ProjectAccessGuard } = require('../dist/auth/project-access.guard');

function contextFor(request) {
  return { switchToHttp: () => ({ getRequest: () => request }) };
}

test('accepts a valid project-scoped API key and records last use', async () => {
  const token = 'nexa_example_project_secret';
  const hash = createHash('sha256').update(token).digest('hex');
  const updates = [];
  const prisma = {
    apiKey: {
      findFirst: async (args) => {
        assert.equal(args.where.secretHash, hash);
        assert.equal(args.where.projectId, 'project-1');
        return { id: 'key-1' };
      },
      update: async (args) => updates.push(args),
    },
    project: { findUnique: async () => ({ ownerId: 'owner-1' }) },
  };
  const guard = new ProjectAccessGuard(prisma, {});
  const request = { params: { projectId: 'project-1' }, headers: { authorization: `Bearer ${token}` } };
  assert.equal(await guard.canActivate(contextFor(request)), true);
  assert.deepEqual(request.user, { id: 'owner-1' });
  assert.equal(updates[0].where.id, 'key-1');
});

test('rejects a revoked, expired, or unknown project API key', async () => {
  const prisma = { apiKey: { findFirst: async () => null, update: async () => undefined }, project: { findUnique: async () => null } };
  const guard = new ProjectAccessGuard(prisma, {});
  const request = { params: { projectId: 'project-1' }, headers: { authorization: 'Bearer nexa_invalid' } };
  await assert.rejects(() => guard.canActivate(contextFor(request)), UnauthorizedException);
});

test('accepts an access JWT and attaches its subject', async () => {
  process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
  const prisma = { apiKey: { findFirst: async () => null, update: async () => undefined }, project: { findFirst: async () => ({ id: 'project-1' }) } };
  const jwt = { verifyAsync: async () => ({ sub: 'user-2', typ: 'access' }) };
  const guard = new ProjectAccessGuard(prisma, jwt);
  const request = { params: { projectId: 'project-1' }, headers: { authorization: 'Bearer access.jwt.token' } };
  assert.equal(await guard.canActivate(contextFor(request)), true);
  assert.deepEqual(request.user, { id: 'user-2' });
});


test('rejects a valid access JWT when the account is not a project member', async () => {
  process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
  const prisma = { apiKey: { findFirst: async () => null, update: async () => undefined }, project: { findFirst: async () => null } };
  const jwt = { verifyAsync: async () => ({ sub: 'outsider', typ: 'access' }) };
  const guard = new ProjectAccessGuard(prisma, jwt);
  const request = { params: { projectId: 'project-1' }, headers: { authorization: 'Bearer access.jwt.token' } };
  await assert.rejects(() => guard.canActivate(contextFor(request)), UnauthorizedException);
});
