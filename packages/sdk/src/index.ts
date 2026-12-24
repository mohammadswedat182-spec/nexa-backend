export type NexaOptions = {
  baseUrl: string;
  accessToken?: string;
  fetch?: typeof fetch;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
};

export type AuthSession = AuthTokens & {
  user: { id: string; email: string; createdAt?: string };
};

export type RegistrationResult = {
  verificationRequired: boolean;
  message: string;
};

export type AuthActionResult = {
  accepted?: boolean;
  verified?: boolean;
  passwordReset?: boolean;
  message: string;
};

export type AuthSessionInfo = {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type Project = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DocumentRecord<T = Record<string, unknown>> = {
  id: string;
  collection: string;
  data: T;
  createdAt: string;
  updatedAt: string;
};

export type StorageFile = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  createdAt: string;
};

export type DatabaseChange<T = unknown> = {
  projectId: string;
  collection: string;
  operation: 'created' | 'updated' | 'deleted';
  documentId: string;
  document?: T;
  occurredAt: string;
};

export class NexaError extends Error {
  constructor(message: string, readonly status: number, readonly details?: unknown) {
    super(message);
    this.name = 'NexaError';
  }
}

type RequestOptions = {
  method?: string;
  body?: BodyInit | null;
  headers?: HeadersInit;
  signal?: AbortSignal;
};

export class NexaClient {
  private readonly baseUrl: string;
  private readonly requestFetch: typeof fetch;
  private accessToken: string | undefined;

  readonly auth = {
    register: (input: { email: string; password: string }) =>
      this.request<RegistrationResult>('/auth/register', { method: 'POST', body: JSON.stringify(input) }),
    verifyEmail: (token: string) =>
      this.request<AuthActionResult>('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),
    resendVerification: (email: string) =>
      this.request<AuthActionResult>('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }),
    requestPasswordReset: (email: string) =>
      this.request<AuthActionResult>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
    resetPassword: (token: string, newPassword: string) =>
      this.request<AuthActionResult>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) }),
    login: async (input: { email: string; password: string }) => {
      const session = await this.request<AuthSession>('/auth/login', { method: 'POST', body: JSON.stringify(input) });
      this.setAccessToken(session.accessToken);
      return session;
    },
    refresh: async (refreshToken: string) => {
      const tokens = await this.request<AuthTokens>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) });
      this.setAccessToken(tokens.accessToken);
      return tokens;
    },
    logout: async (refreshToken: string) => {
      const result = await this.request<{ loggedOut: boolean }>('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) });
      this.setAccessToken(undefined);
      return result;
    },
    me: () => this.request<{ id: string; email: string }>('/auth/me'),
    sessions: () => this.request<AuthSessionInfo[]>('/auth/sessions'),
    revokeSession: (sessionId: string) =>
      this.request<{ revoked: boolean }>(`/auth/sessions/${this.segment(sessionId)}`, { method: 'DELETE' }),
  };

  readonly projects = {
    list: () => this.request<Project[]>('/projects'),
    get: (projectId: string) => this.request<Project>(`/projects/${this.segment(projectId)}`),
    create: (input: { name: string; slug: string; description?: string }) =>
      this.request<Project>('/projects', { method: 'POST', body: JSON.stringify(input) }),
    update: (projectId: string, input: { name?: string; slug?: string; description?: string }) =>
      this.request<Project>(`/projects/${this.segment(projectId)}`, { method: 'PATCH', body: JSON.stringify(input) }),
    remove: (projectId: string) =>
      this.request<{ deleted: boolean }>(`/projects/${this.segment(projectId)}`, { method: 'DELETE' }),
  };

  readonly database = {
    list: <T = Record<string, unknown>>(projectId: string, collection: string, limit?: number) => {
      const query = limit === undefined ? '' : `?limit=${encodeURIComponent(String(limit))}`;
      return this.request<DocumentRecord<T>[]>(this.projectPath(projectId, collection) + query);
    },
    get: <T = Record<string, unknown>>(projectId: string, collection: string, documentId: string) =>
      this.request<DocumentRecord<T>>(`${this.projectPath(projectId, collection)}/${this.segment(documentId)}`),
    create: <T = Record<string, unknown>>(projectId: string, collection: string, data: T) =>
      this.request<DocumentRecord<T>>(this.projectPath(projectId, collection), { method: 'POST', body: JSON.stringify({ data }) }),
    update: <T = Record<string, unknown>>(projectId: string, collection: string, documentId: string, data: T) =>
      this.request<DocumentRecord<T>>(`${this.projectPath(projectId, collection)}/${this.segment(documentId)}`, { method: 'PATCH', body: JSON.stringify({ data }) }),
    remove: (projectId: string, collection: string, documentId: string) =>
      this.request<{ deleted: boolean }>(`${this.projectPath(projectId, collection)}/${this.segment(documentId)}`, { method: 'DELETE' }),
  };

  readonly storage = {
    list: (projectId: string) =>
      this.request<StorageFile[]>(`/projects/${this.segment(projectId)}/storage`),
    upload: (projectId: string, file: File | Blob, filename?: string) => {
      const form = new FormData();
      form.append('file', file, filename ?? (typeof File !== 'undefined' && file instanceof File ? file.name : 'upload.bin'));
      return this.request<StorageFile>(`/projects/${this.segment(projectId)}/storage`, { method: 'POST', body: form });
    },
    download: async (projectId: string, fileId: string, signal?: AbortSignal) => {
      const requestOptions: RequestOptions = {};
      if (signal) requestOptions.signal = signal;
      const response = await this.raw(`/projects/${this.segment(projectId)}/storage/${this.segment(fileId)}/download`, requestOptions);
      if (!response.ok) throw await this.toError(response);
      return response.blob();
    },
    remove: (projectId: string, fileId: string) =>
      this.request<{ deleted: boolean }>(`/projects/${this.segment(projectId)}/storage/${this.segment(fileId)}`, { method: 'DELETE' }),
  };

  constructor(options: NexaOptions) {
    if (!options.baseUrl.trim()) throw new Error('Nexa baseUrl is required');
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.requestFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.accessToken = options.accessToken;
  }

  setAccessToken(token?: string) {
    this.accessToken = token || undefined;
  }

  getAccessToken() {
    return this.accessToken;
  }

  async *subscribe<T = unknown>(projectId: string, options: { signal?: AbortSignal } = {}): AsyncGenerator<DatabaseChange<T>> {
    const requestOptions: RequestOptions = { headers: { Accept: 'text/event-stream' } };
    if (options.signal) requestOptions.signal = options.signal;
    const response = await this.raw(`/projects/${this.segment(projectId)}/realtime/events`, requestOptions);
    if (!response.ok) throw await this.toError(response);
    if (!response.body) throw new NexaError('Realtime response has no readable body', response.status);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n');
        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          let eventType = 'message';
          const data: string[] = [];
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
          }
          if (eventType === 'database.change' && data.length) yield JSON.parse(data.join('\n')) as DatabaseChange<T>;
          boundary = buffer.indexOf('\n\n');
        }
        if (done) break;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }

  private projectPath(projectId: string, collection: string) {
    return `/projects/${this.segment(projectId)}/data/${this.segment(collection)}`;
  }

  private segment(value: string) {
    if (!value || value.includes('\0')) throw new Error('Path parameters must be non-empty strings');
    return encodeURIComponent(value);
  }

  private async raw(path: string, options: RequestOptions = {}) {
    const headers = new Headers(options.headers);
    if (this.accessToken) headers.set('Authorization', `Bearer ${this.accessToken}`);
    if (options.body !== undefined && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const init: RequestInit = { method: options.method ?? 'GET', headers };
    if (options.body !== undefined) init.body = options.body;
    if (options.signal !== undefined) init.signal = options.signal;
    return this.requestFetch(`${this.baseUrl}${path}`, init);
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await this.raw(path, options);
    if (!response.ok) throw await this.toError(response);
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }

  private async toError(response: Response) {
    let payload: unknown;
    try { payload = await response.json(); } catch { payload = await response.text().catch(() => undefined); }
    const message = typeof payload === 'object' && payload !== null && 'message' in payload
      ? String((payload as { message: unknown }).message)
      : `Nexa request failed with HTTP ${response.status}`;
    return new NexaError(message, response.status, payload);
  }
}
