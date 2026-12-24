import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import Redis from 'ioredis';

const INCREMENT_SCRIPT = `
local blockedTtl = redis.call('PTTL', KEYS[2])
local hits = tonumber(redis.call('GET', KEYS[1]) or '0')
if blockedTtl > 0 then
  local windowTtl = redis.call('PTTL', KEYS[1])
  return { hits, math.max(windowTtl, 0), blockedTtl }
end

hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end

local windowTtl = redis.call('PTTL', KEYS[1])
local blockTtl = 0
if hits > tonumber(ARGV[2]) then
  redis.call('PSETEX', KEYS[2], ARGV[3], '1')
  blockTtl = tonumber(ARGV[3])
end

return { hits, math.max(windowTtl, 0), blockTtl }
`;

type ThrottlerStorageRecord = {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
};

type LocalWindow = {
  totalHits: number;
  expiresAt: number;
  blockedUntil: number;
};

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly localFallback = new Map<string, LocalWindow>();
  private redisUnavailable = false;
  private operations = 0;

  constructor(private readonly redis: Redis) {
    this.redis.on('error', (error: Error) => {
      if (!this.redisUnavailable) {
        this.logger.warn(`Redis rate-limit storage unavailable; using per-instance fallback: ${error.message}`);
        this.redisUnavailable = true;
      }
    });
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const hitsKey = `nexa:throttle:${throttlerName}:${key}:hits`;
    const blockKey = `nexa:throttle:${throttlerName}:${key}:block`;

    try {
      const result = await this.redis.eval(
        INCREMENT_SCRIPT,
        2,
        hitsKey,
        blockKey,
        String(Math.max(1, ttl)),
        String(Math.max(1, limit)),
        String(Math.max(1, blockDuration)),
      ) as Array<number | string>;

      this.redisUnavailable = false;
      this.localFallback.clear();
      const totalHits = Number(result[0]);
      const timeToExpire = Math.ceil(Number(result[1]) / 1000);
      const timeToBlockExpire = Math.ceil(Number(result[2]) / 1000);
      return {
        totalHits,
        timeToExpire: Math.max(0, timeToExpire),
        isBlocked: timeToBlockExpire > 0,
        timeToBlockExpire: Math.max(0, timeToBlockExpire),
      };
    } catch (error) {
      if (!this.redisUnavailable) {
        const message = error instanceof Error ? error.message : 'unknown Redis error';
        this.logger.warn(`Redis rate-limit command failed; using per-instance fallback: ${message}`);
        this.redisUnavailable = true;
      }
      return this.incrementLocally(`${throttlerName}:${key}`, ttl, limit, blockDuration);
    }
  }

  onModuleDestroy(): void {
    this.localFallback.clear();
    this.redis.disconnect();
  }

  private incrementLocally(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    let entry = this.localFallback.get(key);
    if (!entry || entry.expiresAt <= now) {
      entry = { totalHits: 0, expiresAt: now + Math.max(1, ttl), blockedUntil: 0 };
      this.localFallback.set(key, entry);
    }

    if (entry.blockedUntil > now) {
      return {
        totalHits: entry.totalHits,
        timeToExpire: Math.max(0, Math.ceil((entry.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.max(0, Math.ceil((entry.blockedUntil - now) / 1000)),
      };
    }

    entry.totalHits += 1;
    if (entry.totalHits > limit) {
      entry.blockedUntil = now + Math.max(1, blockDuration);
    }

    this.operations += 1;
    if (this.operations % 256 === 0) {
      for (const [entryKey, value] of this.localFallback) {
        if (value.expiresAt <= now) {
          this.localFallback.delete(entryKey);
        }
      }
    }
    while (this.localFallback.size > 10_000) {
      const oldestKey = this.localFallback.keys().next().value;
      if (oldestKey === undefined) break;
      this.localFallback.delete(oldestKey);
    }

    return {
      totalHits: entry.totalHits,
      timeToExpire: Math.max(0, Math.ceil((entry.expiresAt - now) / 1000)),
      isBlocked: entry.blockedUntil > now,
      timeToBlockExpire: Math.max(0, Math.ceil((entry.blockedUntil - now) / 1000)),
    };
  }
}
