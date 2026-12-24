const test = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException } = require('@nestjs/common');
const { DatabaseService } = require('../dist/database/database.service');

function serviceFor(projectResult) {
  let projectQuery;
  const prisma = {
    project: { findFirst: async (args) => { projectQuery = args; return projectResult; } },
    dataDocument: { findMany: async () => [] },
  };
  const service = new DatabaseService(prisma, { publish: () => {} });
  return { service, getProjectQuery: () => projectQuery };
}

test('database access allows a project member and scopes documents to the project', async () => {
  const { service, getProjectQuery } = serviceFor({ id: 'project-1' });
  await service.list('member-1', 'project-1', 'profiles');
  assert.deepEqual(getProjectQuery().where, {
    id: 'project-1',
    OR: [
      { ownerId: 'member-1' },
      { members: { some: { userId: 'member-1' } } },
    ],
  });
});

test('database access rejects users who are neither owner nor member', async () => {
  const { service } = serviceFor(null);
  await assert.rejects(
    () => service.list('outsider-1', 'project-1', 'profiles'),
    NotFoundException,
  );
});
