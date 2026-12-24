import { Injectable, Logger, MessageEvent, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Observable, Subject, filter, map } from 'rxjs';
import Redis from 'ioredis';

export type DatabaseChange = {
  projectId: string;
  collection: string;
  operation: 'created' | 'updated' | 'deleted';
  documentId: string;
  document?: unknown;
  occurredAt: string;
};

type RedisEnvelope = { origin: string; change: DatabaseChange };

@Injectable()
export class RealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly changes = new Subject<DatabaseChange>();
  private readonly instanceId = randomUUID();
  private publisher?: Redis;
  private subscriber?: Redis;

  onModuleInit() {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      this.logger.warn('REDIS_URL is not configured; realtime events are local to this API instance');
      return;
    }

    this.publisher = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
    this.subscriber = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
    this.publisher.on('error', (error) => this.logger.warn(`Realtime Redis publisher: ${error.message}`));
    this.subscriber.on('error', (error) => this.logger.warn(`Realtime Redis subscriber: ${error.message}`));
    void this.subscriber.subscribe('nexa:realtime:database').catch((error: Error) => {
      this.logger.error(`Unable to subscribe to realtime Redis channel: ${error.message}`);
    });
    this.subscriber.on('message', (_channel, raw) => {
      try {
        const envelope = JSON.parse(raw) as RedisEnvelope;
        if (envelope.origin !== this.instanceId && envelope.change?.projectId) {
          this.changes.next(envelope.change);
        }
      } catch {
        this.logger.warn('Ignored malformed realtime Redis message');
      }
    });
  }

  onModuleDestroy() {
    this.publisher?.disconnect();
    this.subscriber?.disconnect();
    this.changes.complete();
  }

  publish(change: Omit<DatabaseChange, 'occurredAt'>) {
    const complete: DatabaseChange = { ...change, occurredAt: new Date().toISOString() };
    this.changes.next(complete);
    if (this.publisher) {
      const envelope: RedisEnvelope = { origin: this.instanceId, change: complete };
      void this.publisher.publish('nexa:realtime:database', JSON.stringify(envelope)).catch((error: Error) => {
        this.logger.warn(`Unable to publish realtime event: ${error.message}`);
      });
    }
  }

  stream(projectId: string): Observable<MessageEvent> {
    return this.changes.pipe(
      filter((change) => change.projectId === projectId),
      map((change) => ({ type: 'database.change', data: change })),
    );
  }
}
