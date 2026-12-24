import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, filter, map } from 'rxjs';

export type DatabaseChange = {
  projectId: string;
  collection: string;
  operation: 'created' | 'updated' | 'deleted';
  documentId: string;
  document?: unknown;
  occurredAt: string;
};

@Injectable()
export class RealtimeService {
  private readonly changes = new Subject<DatabaseChange>();

  publish(change: Omit<DatabaseChange, 'occurredAt'>) {
    this.changes.next({ ...change, occurredAt: new Date().toISOString() });
  }

  stream(projectId: string): Observable<MessageEvent> {
    return this.changes.pipe(
      filter((change) => change.projectId === projectId),
      map((change) => ({ type: 'database.change', data: change })),
    );
  }
}
