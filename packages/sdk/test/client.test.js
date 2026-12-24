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
