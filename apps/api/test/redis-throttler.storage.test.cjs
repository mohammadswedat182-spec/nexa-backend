const test = require('node:test');
const assert = require('node:assert/strict');
const { RedisThrottlerStorage } = require('../dist/throttling/redis-throttler.storage');

function fakeRedis(evalImpl) {
  return {
    on() {},
    eval: evalImpl,
    disconnect() {},
  };
}

test('Redis throttler storage returns the shared counter and block state', async () => {
  let args;
  const storage = new RedisThrottlerStorage(fakeRedis(async (...values) => {
    args = values;
    return [101, 45_000, 30_000];
  }));
  const result = await storage.increment('client-key', 60_000, 100, 30_000, 'default');
  assert.equal(args[1], 2);
  assert.match(args[2], /nexa:throttle:default:client-key:hits/);
  assert.equal(result.totalHits, 101);
  assert.equal(result.timeToExpire, 45);
  assert.equal(result.isBlocked, true);
  assert.equal(result.timeToBlockExpire, 30);
  storage.onModuleDestroy();
});

test('Redis throttler storage uses a bounded local fallback when Redis is unavailable', async () => {
  const storage = new RedisThrottlerStorage(fakeRedis(async () => {
    throw new Error('connection refused');
  }));
  const first = await storage.increment('client-key', 60_000, 1, 10_000, 'default');
  const second = await storage.increment('client-key', 60_000, 1, 10_000, 'default');
  const third = await storage.increment('client-key', 60_000, 1, 10_000, 'default');
  assert.equal(first.totalHits, 1);
  assert.equal(first.isBlocked, false);
  assert.equal(second.totalHits, 2);
  assert.equal(second.isBlocked, true);
  assert.equal(third.totalHits, 2);
  assert.equal(third.isBlocked, true);
  assert.ok(third.timeToBlockExpire > 0);
  storage.onModuleDestroy();
});
