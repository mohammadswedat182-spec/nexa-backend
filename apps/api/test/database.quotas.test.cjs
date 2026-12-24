const test = require('node:test');
const assert = require('node:assert/strict');
const { BadRequestException } = require('@nestjs/common');
const { DatabaseService } = require('../dist/database/database.service');

function makeService(reservationResult, create = async () => ({
  id: 'doc-1', collection: 'profiles', data: { name: 'A' }, createdAt: new Date(), updatedAt: new Date(),
})) {
  const rawCalls = [];
  const prisma = {
    project: { findFirst: async () => ({ id: 'project-1' }) },
    $executeRaw: async (strings, ...values) => { rawCalls.push({ strings: [...strings], values }); return reservationResult; },
    dataDocument: { create },
  };
  prisma.$transaction = async (callback) => callback(prisma);
  const realtime = { publish: () => {} };
  return { service: new DatabaseService(prisma, realtime), rawCalls };
}

test('database document creation reserves quota atomically before inserting', async () => {
  let created = false;
  const { service, rawCalls } = makeService(1, async () => {
    created = true;
    return { id: 'doc-1', collection: 'profiles', data: {}, createdAt: new Date(), updatedAt: new Date() };
  });
  await service.create('member-1', 'project-1', 'profiles', { name: 'A' });
  assert.equal(created, true);
  assert.equal(rawCalls.length, 1);
  assert.ok(rawCalls[0].strings.join('?').includes('"documentCount"'));
});

test('database document creation rejects when the project quota is exhausted', async () => {
  let created = false;
  const { service } = makeService(0, async () => { created = true; throw new Error('must not insert'); });
  await assert.rejects(
    () => service.create('member-1', 'project-1', 'profiles', { name: 'A' }),
    BadRequestException,
  );
  assert.equal(created, false);
});
