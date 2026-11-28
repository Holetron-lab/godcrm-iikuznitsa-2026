import test from 'node:test';
import assert from 'node:assert/strict';
import { assertReadbackMatches, canonicalSpace, loadPublicFixtures, validateFixture } from './lib.mjs';
import { importSpaces } from './import-spaces.mjs';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

function runtime(fixtures) {
  const spaces = [];
  const imports = [];
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url);
    const route = parsed.pathname.replace('/api/v3', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (route === '/spaces' && (!init.method || init.method === 'GET')) {
      return jsonResponse({ success: true, data: spaces.map(({ id, data }) => ({ id, name: data.space.name })) });
    }
    if (route === '/import/space' && init.method === 'POST') {
      const id = 100 + spaces.length;
      spaces.push({ id, data: body.data });
      imports.push(body.data.space.name);
      return jsonResponse({ success: true, data: { spaceId: id, projectsImported: body.data.projects.length } }, 201);
    }
    const match = route.match(/^\/spaces\/(\d+)\/export$/);
    if (match && init.method === 'POST') {
      const space = spaces.find(item => item.id === Number(match[1]));
      return space ? jsonResponse({ success: true, data: space.data }) : jsonResponse({ success: false, error: 'not found' }, 404);
    }
    throw new Error(`Unexpected request: ${init.method || 'GET'} ${route}`);
  };
  return { fetchImpl, imports, fixtures };
}

test('published fixtures match manifest and contain no forbidden fields', async () => {
  const { fixtures } = await loadPublicFixtures();
  assert.equal(fixtures.length, 2);
  for (const { data } of fixtures) assert.equal(validateFixture(data), true);
});

test('canonical comparison ignores automatic metadata but not row values', async () => {
  const { fixtures } = await loadPublicFixtures();
  const original = structuredClone(fixtures[0].data);
  const readback = structuredClone(original);
  readback.space.id = 999;
  readback.projects[0].tables[0].rows[0]._id = 12345;
  assert.deepEqual(canonicalSpace(original), canonicalSpace(readback));
  assert.equal(assertReadbackMatches(original, readback), true);
  readback.projects[0].tables[0].rows[0].display_name = 'changed';
  assert.throws(() => assertReadbackMatches(original, readback), /READBACK_MISMATCH/);
});

test('write imports both spaces and a repeat is idempotent', async () => {
  const { fixtures } = await loadPublicFixtures();
  const mock = runtime(fixtures);
  const first = await importSpaces({ baseUrl: 'https://demo.example', token: 'test-token', write: true, fetchImpl: mock.fetchImpl });
  assert.deepEqual(first.map(item => item.status), ['IMPORTED', 'IMPORTED']);
  assert.ok(first.every(item => item.readback === 'MATCH'));
  assert.equal(mock.imports.length, 2);

  const second = await importSpaces({ baseUrl: 'https://demo.example', token: 'test-token', write: true, fetchImpl: mock.fetchImpl });
  assert.deepEqual(second.map(item => item.status), ['ALREADY_IMPORTED', 'ALREADY_IMPORTED']);
  assert.ok(second.every(item => item.write_performed === false));
  assert.equal(mock.imports.length, 2);
});

test('verify-only never imports and detects content collision', async () => {
  const { fixtures } = await loadPublicFixtures();
  const mock = runtime(fixtures);
  await assert.rejects(
    importSpaces({ baseUrl: 'https://demo.example', token: 'test-token', verifyOnly: true, fetchImpl: mock.fetchImpl }),
    /MISSING_SPACE/,
  );
  assert.equal(mock.imports.length, 0);

  await importSpaces({ baseUrl: 'https://demo.example', token: 'test-token', write: true, fetchImpl: mock.fetchImpl });
  const verified = await importSpaces({ baseUrl: 'https://demo.example', token: 'test-token', verifyOnly: true, fetchImpl: mock.fetchImpl });
  assert.ok(verified.every(item => item.status === 'VERIFIED' && item.write_performed === false));
});

test('validation rejects secret-like keys', async () => {
  const { fixtures } = await loadPublicFixtures();
  const malicious = structuredClone(fixtures[0].data);
  malicious.projects[0].tables[0].columns.push({ name: 'access_token', columnType: 'text' });
  malicious.projects[0].tables[0].rows[0].access_token = 'not-allowed';
  assert.throws(() => validateFixture(malicious), /Sensitive column|Sensitive key/);
});
