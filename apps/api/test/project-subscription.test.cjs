const test = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException } = require('@nestjs/common');
const { ProjectsService } = require('../dist/projects/projects.service');

test('subscription endpoint returns a safe not-configured state without a provider record', async () => {
  const prisma = {
    project: { findUnique: async () => ({ id: 'project-1', plan: 'FREE', subscription: null }) },
    projectMember: { findUnique: async () => ({ role: 'ADMIN' }) },
  };
  const result = await new ProjectsService(prisma).getProjectSubscription('admin-1', 'project-1');
  assert.equal(result.billingEnabled, false);
  assert.equal(result.subscription.status, 'NOT_CONFIGURED');
  assert.equal(result.canManageBilling, false);
  assert.equal(result.subscription.provider, null);
});

test('subscription endpoint exposes lifecycle metadata but no provider identifiers', async () => {
  const periodEnd = new Date('2027-01-01T00:00:00.000Z');
  const prisma = {
    project: { findUnique: async () => ({ id: 'project-1', plan: 'PRO', subscription: {
      id: 'sub-1', plan: 'PRO', status: 'ACTIVE', provider: 'example',
      currentPeriodStart: null, currentPeriodEnd: periodEnd, cancelAtPeriodEnd: true,
      canceledAt: null, endedAt: null, createdAt: new Date(), updatedAt: new Date(),
    } }) },
    projectMember: { findUnique: async () => ({ role: 'ADMIN' }) },
  };
  const result = await new ProjectsService(prisma).getProjectSubscription('admin-1', 'project-1');
  assert.equal(result.subscription.status, 'ACTIVE');
  assert.equal(result.subscription.cancelAtPeriodEnd, true);
  assert.equal(result.subscription.currentPeriodEnd, periodEnd);
  assert.equal('providerCustomerId' in result.subscription, false);
  assert.equal('providerSubscriptionId' in result.subscription, false);
});

test('ordinary members cannot read subscription administration metadata', async () => {
  const prisma = {
    project: { findUnique: async () => ({ id: 'project-1', ownerId: 'owner-1' }) },
    projectMember: { findUnique: async () => ({ role: 'MEMBER' }) },
  };
  await assert.rejects(() => new ProjectsService(prisma).getProjectSubscription('member-1', 'project-1'), NotFoundException);
});
