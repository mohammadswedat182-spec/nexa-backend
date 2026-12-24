import test from 'node:test';
import assert from 'node:assert/strict';
import { NexaClient, NexaError } from '../dist/index.js';

test('login stores the access token and authenticated requests use it', async () => {
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url, init });
    if (String(url).endsWith('/auth/login')) {
      return new Response(JSON.stringify({
        accessToken: 'access-123', refreshToken: 'refresh-123',
        tokenType: 'Bearer', expiresIn: 900,
        user: { id: 'u1', email: 'dev@example.com' },
      }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify([{ id: 'p1', name: 'Demo', slug: 'demo' }]), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  const client = new NexaClient({ baseUrl: 'https://api.example.test/api/v1/', fetch: fakeFetch });
  await client.auth.login({ email: 'dev@example.com', password: 'a-secure-test-password' });
  const projects = await client.projects.list();
  assert.equal(client.getAccessToken(), 'access-123');
  assert.equal(projects[0].id, 'p1');
  assert.equal(calls[1].init.headers.get('Authorization'), 'Bearer access-123');
  assert.equal(calls[0].url, 'https://api.example.test/api/v1/auth/login');
});

test('database paths encode path segments', async () => {
  let calledUrl = '';
  const client = new NexaClient({
    baseUrl: 'https://api.example.test/api/v1',
    accessToken: 'token',
    fetch: async (url) => {
      calledUrl = String(url);
      return new Response('[]', { status: 200 });
    },
  });
  await client.database.list('project/one', 'user profiles');
  assert.equal(calledUrl, 'https://api.example.test/api/v1/projects/project%2Fone/data/user%20profiles');
});

test('HTTP errors are surfaced as NexaError', async () => {
  const client = new NexaClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetch: async () => new Response(JSON.stringify({ message: 'Not allowed' }), { status: 403 }),
  });
  await assert.rejects(() => client.projects.list(), (error) => {
    assert.ok(error instanceof NexaError);
    assert.equal(error.status, 403);
    assert.equal(error.message, 'Not allowed');
    return true;
  });
});

test('session management methods use authenticated account routes', async () => {
  const calls = [];
  const client = new NexaClient({
    baseUrl: 'https://api.example.test/api/v1',
    accessToken: 'session-token',
    fetch: async (url, init = {}) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify(calls.length === 1
        ? [{ id: 'session/one', createdAt: '2026-12-24T00:00:00.000Z', expiresAt: '2027-01-23T00:00:00.000Z', revokedAt: null }]
        : { revoked: true }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  const sessions = await client.auth.sessions();
  const result = await client.auth.revokeSession('session/one');
  assert.equal(sessions[0].id, 'session/one');
  assert.deepEqual(result, { revoked: true });
  assert.equal(calls[0].url, 'https://api.example.test/api/v1/auth/sessions');
  assert.equal(calls[1].url, 'https://api.example.test/api/v1/auth/sessions/session%2Fone');
  assert.equal(calls[1].init.method, 'DELETE');
  assert.equal(calls[1].init.headers.get('Authorization'), 'Bearer session-token');
});

test('registration returns verification-required result without setting an access token', async () => {
  let request;
  const client = new NexaClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetch: async (url, init = {}) => {
      request = { url: String(url), init };
      return new Response(JSON.stringify({ verificationRequired: true, message: 'Check your email' }), {
        status: 201, headers: { 'content-type': 'application/json' },
      });
    },
  });
  const result = await client.auth.register({ email: 'new@example.com', password: 'a-secure-test-password' });
  assert.equal(result.verificationRequired, true);
  assert.equal(client.getAccessToken(), undefined);
  assert.equal(request.url, 'https://api.example.test/api/v1/auth/register');
});

test('email verification and password reset methods call their matching endpoints', async () => {
  const calls = [];
  const client = new NexaClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetch: async (url, init = {}) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ message: 'accepted', accepted: true }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    },
  });
  await client.auth.verifyEmail('verify-token');
  await client.auth.resendVerification('person@example.com');
  await client.auth.requestPasswordReset('person@example.com');
  await client.auth.resetPassword('reset-token', 'a-new-strong-password');
  assert.deepEqual(calls.map(call => call.url), [
    'https://api.example.test/api/v1/auth/verify-email',
    'https://api.example.test/api/v1/auth/resend-verification',
    'https://api.example.test/api/v1/auth/forgot-password',
    'https://api.example.test/api/v1/auth/reset-password',
  ]);
  assert.equal(JSON.parse(calls[3].init.body).newPassword, 'a-new-strong-password');
});
