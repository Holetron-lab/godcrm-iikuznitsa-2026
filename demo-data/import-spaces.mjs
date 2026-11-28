#!/usr/bin/env node
import { assertReadbackMatches, loadPublicFixtures } from './lib.mjs';

function parseArgs(argv) {
  const options = { write: false, verifyOnly: false, localOnly: false };
  for (const arg of argv) {
    if (arg === '--write') options.write = true;
    else if (arg === '--verify-only') options.verifyOnly = true;
    else if (arg === '--local-only') options.localOnly = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (options.write && options.verifyOnly) throw new Error('--write and --verify-only are mutually exclusive');
  return options;
}

async function apiRequest({ baseUrl, token, fetchImpl }, route, { method = 'GET', body } = {}) {
  const response = await fetchImpl(`${baseUrl}/api/v3${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(120000),
  });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`API ${method} ${route} returned non-JSON HTTP ${response.status}`);
  }
  if (!response.ok || payload.success === false) {
    const message = String(payload.error || payload.message || `HTTP ${response.status}`).replaceAll(token, '[REDACTED]').slice(0, 300);
    throw new Error(`API ${method} ${route}: ${message}`);
  }
  return payload;
}

export async function importSpaces(options) {
  const { baseUrl, token, write = false, verifyOnly = false, fetchImpl = fetch, fixtureDirectory } = options;
  if (!baseUrl || !token) throw new Error('GODCRM_URL and GODCRM_TOKEN are required');
  const { fixtures } = await loadPublicFixtures(fixtureDirectory);
  const context = { baseUrl: baseUrl.replace(/\/$/, ''), token, fetchImpl };
  const listPayload = await apiRequest(context, '/spaces');
  const existingSpaces = listPayload.data || listPayload.spaces;
  if (!Array.isArray(existingSpaces)) throw new Error('Unexpected GET /spaces response');
  const results = [];

  for (const { data } of fixtures) {
    const existing = existingSpaces.find(space => space.name === data.space.name);
    if (existing && verifyOnly === false && !write) {
      // Existing spaces are always verified, even during a dry run.
    }
    let spaceId = existing?.id;
    let status;

    if (!spaceId) {
      if (verifyOnly) throw new Error(`MISSING_SPACE: ${data.space.name}`);
      if (!write) {
        results.push({ space_name: data.space.name, status: 'READY_TO_IMPORT', write_performed: false });
        continue;
      }
      const imported = await apiRequest(context, '/import/space', {
        method: 'POST',
        body: { data, newName: data.space.name },
      });
      spaceId = imported.data?.spaceId;
      if (!Number.isInteger(spaceId)) throw new Error(`Import returned no numeric spaceId for ${data.space.name}`);
      status = 'IMPORTED';
    } else {
      status = 'ALREADY_IMPORTED';
    }

    const exported = await apiRequest(context, `/spaces/${spaceId}/export`, {
      method: 'POST',
      body: { includeSettings: true },
    });
    if (!exported.data || exported.data.type !== 'space') throw new Error(`Unexpected export response for space ${spaceId}`);
    try {
      assertReadbackMatches(data, exported.data);
    } catch (error) {
      if (existing) throw new Error(`NAME_COLLISION: ${data.space.name}; ${error.message}`);
      throw error;
    }
    results.push({
      space_name: data.space.name,
      space_id: spaceId,
      status: verifyOnly ? 'VERIFIED' : status,
      write_performed: status === 'IMPORTED',
      readback: 'MATCH',
    });
  }
  return results;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const { fixtures } = await loadPublicFixtures();
  if (options.localOnly) {
    console.log(JSON.stringify({ ok: true, mode: 'LOCAL_ONLY', fixtures: fixtures.map(({ data }) => data.space.name) }, null, 2));
    return;
  }
  const baseUrl = process.env.GODCRM_URL;
  const token = process.env.GODCRM_TOKEN;
  if (!baseUrl || !token) throw new Error('Set GODCRM_URL and GODCRM_TOKEN, or use --local-only');
  const results = await importSpaces({
    baseUrl,
    token,
    write: options.write,
    verifyOnly: options.verifyOnly,
  });
  console.log(JSON.stringify({ ok: true, mode: options.verifyOnly ? 'VERIFY_ONLY' : options.write ? 'WRITE' : 'DRY_RUN', results }, null, 2));
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  main().catch(error => {
    console.error(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  });
}
