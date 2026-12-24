const test = require('node:test');
const assert = require('node:assert/strict');
const { ServiceUnavailableException } = require('@nestjs/common');
const { HealthController } = require('../dist/health.controller');

test('readiness reports ready when the database responds', async () => {
  let queried = false;
  const controller = new HealthController({
    $queryRaw: async (query) => {
      queried = true;
      assert.match(String(query), /SELECT 1/);
      return [{ '?column?': 1 }];
    },
  });
  const result = await controller.readiness();
  assert.equal(queried, true);
  assert.equal(result.status, 'ready');
  assert.equal(result.checks.database, 'ok');
  assert.equal(result.service, 'nexa-api');
});

test('readiness returns service unavailable when the database is unreachable', async () => {
  const controller = new HealthController({
    $queryRaw: async () => { throw new Error('database unavailable'); },
  });
  await assert.rejects(
    () => controller.readiness(),
    (error) => {
      assert.ok(error instanceof ServiceUnavailableException);
      assert.equal(error.getStatus(), 503);
      assert.deepEqual(error.getResponse(), {
        status: 'not_ready',
        service: 'nexa-api',
        checks: { database: 'error' },
      });
      return true;
    },
  );
});
