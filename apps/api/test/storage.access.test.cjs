const test = require('node:test');
const assert = require('node:assert/strict');
const { StorageService } = require('../dist/storage/storage.service');

test('storage access includes project members, not only project owners', async () => {
  let projectQuery;
  const prisma = {
    project: { findFirst: async (args) => { projectQuery = args; return { id: 'project-1' }; } },
    storageObject: { findMany: async () => [] },
  };
  const service = new StorageService(prisma);
  await service.list('member-1', 'project-1');
  assert.deepEqual(projectQuery.where.OR, [
    { ownerId: 'member-1' },
    { members: { some: { userId: 'member-1' } } },
  ]);
});

test('upload ignores client-provided MIME type and stores opaque binary content type', async () => {
  const created = [];
  const prisma = {
    project: { findFirst: async () => ({ id: 'project-1' }) },
    storageObject: { create: async (args) => { created.push(args); return args.data; } },
  };
  const service = new StorageService(prisma);
  service.client = {
    bucketExists: async () => true,
    putObject: async (_bucket, _key, _buffer, _size, metadata) => {
      assert.equal(metadata['Content-Type'], 'application/octet-stream');
    },
  };
  const result = await service.upload('member-1', 'project-1', {
    originalname: 'payload.html',
    mimetype: 'text/html',
    size: 4,
    buffer: Buffer.from('test'),
  });
  assert.equal(created[0].data.contentType, 'application/octet-stream');
  assert.equal(result.contentType, 'application/octet-stream');
});
