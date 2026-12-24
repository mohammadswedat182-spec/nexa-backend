const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { UnauthorizedException } = require('@nestjs/common');
const { AuthService } = require('../dist/auth/auth.service');

const hash = (value) => createHash('sha256').update(value).digest('hex');

test('email verification consumes a valid token and marks the account verified', async () => {
  const token = 'verification-token-for-test-only';
  const calls = [];
  const prisma = {
    authToken: {
      findFirst: async (args) => {
        assert.equal(args.where.tokenHash, hash(token));
        assert.equal(args.where.purpose, 'EMAIL_VERIFICATION');
        return { id: 'token-1', userId: 'user-1' };
      },
    },
    $transaction: async (work) => work({
      authToken: { updateMany: async (args) => { calls.push(['consume', args]); return { count: 1 }; } },
      user: { update: async (args) => calls.push(['verify', args]) },
    }),
  };
  const service = new AuthService(prisma, {});
  const result = await service.verifyEmail(token);
  assert.equal(result.verified, true);
  assert.equal(calls[0][1].where.id, 'token-1');
  assert.equal(calls[1][1].where.id, 'user-1');
  assert.ok(calls[1][1].data.emailVerifiedAt instanceof Date);
});

test('email verification rejects a token that was already consumed', async () => {
  const prisma = {
    authToken: { findFirst: async () => ({ id: 'token-1', userId: 'user-1' }) },
    $transaction: async (work) => work({
      authToken: { updateMany: async () => ({ count: 0 }) },
      user: { update: async () => assert.fail('user must not be verified') },
    }),
  };
  const service = new AuthService(prisma, {});
  await assert.rejects(() => service.verifyEmail('already-used-token'), UnauthorizedException);
});

test('password reset hashes the new password and revokes active sessions', async () => {
  const token = 'password-reset-token-for-test';
  const calls = [];
  const prisma = {
    authToken: {
      findFirst: async (args) => {
        assert.equal(args.where.tokenHash, hash(token));
        assert.equal(args.where.purpose, 'PASSWORD_RESET');
        return { id: 'reset-1', userId: 'user-2' };
      },
    },
    $transaction: async (work) => work({
      authToken: { updateMany: async (args) => { calls.push(['consume', args]); return { count: 1 }; } },
      user: { update: async (args) => calls.push(['password', args]) },
      session: { updateMany: async (args) => calls.push(['sessions', args]) },
    }),
  };
  const service = new AuthService(prisma, {});
  const result = await service.resetPassword(token, 'a-new-strong-password');
  assert.equal(result.passwordReset, true);
  assert.equal(await bcrypt.compare('a-new-strong-password', calls.find(x => x[0] === 'password')[1].data.passwordHash), true);
  assert.deepEqual(calls.find(x => x[0] === 'sessions')[1].where, { userId: 'user-2', revokedAt: null });
  assert.ok(calls.find(x => x[0] === 'sessions')[1].data.revokedAt instanceof Date);
});

test('password reset rejects invalid or expired tokens before changing credentials', async () => {
  const prisma = { authToken: { findFirst: async () => null } };
  const service = new AuthService(prisma, {});
  await assert.rejects(() => service.resetPassword('not-valid', 'a-new-strong-password'), UnauthorizedException);
});
