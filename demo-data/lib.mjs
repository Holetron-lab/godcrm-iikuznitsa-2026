import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FORBIDDEN_KEY = /password|api.?key|secret|token|credential|private.?key|cookie/i;
const FORBIDDEN_VALUE = /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|\bBearer\s+[A-Za-z0-9._~+\/-]+=|\bgh[pousr]_[A-Za-z0-9]{20,}|\b\d{8,12}:[A-Za-z0-9_-]{30,}/;

export function fixtureCounts(data) {
  const projects = data.projects || [];
  const tables = projects.flatMap(project => project.tables || []);
  return {
    projects: projects.length,
    tables: tables.length,
    rows: tables.reduce((sum, table) => sum + (table.rows || []).length, 0),
  };
}

function walkValues(value, visit, key = '') {
  visit(value, key);
  if (Array.isArray(value)) {
    for (const item of value) walkValues(item, visit);
  } else if (value && typeof value === 'object') {
    for (const [childKey, childValue] of Object.entries(value)) walkValues(childValue, visit, childKey);
  }
}

export function validateFixture(data) {
  if (!data || data.type !== 'space') throw new Error('Fixture type must be space');
  if (!data.space?.name || !data.space?.type) throw new Error('Space name and type are required');
  if (data.meta?.dataset_kind !== 'CURATED_PUBLIC_SYNTHETIC') throw new Error('Fixture must be marked CURATED_PUBLIC_SYNTHETIC');
  if (!Array.isArray(data.projects)) throw new Error('Space projects must be an array');

  const projectNames = new Set();
  for (const project of data.projects) {
    if (project.type !== 'project' || !project.project?.name) throw new Error('Invalid project entry');
    if (projectNames.has(project.project.name)) throw new Error(`Duplicate project: ${project.project.name}`);
    projectNames.add(project.project.name);
    if (!Array.isArray(project.tables)) throw new Error(`Project tables must be an array: ${project.project.name}`);
    const tableNames = new Set();
    for (const table of project.tables) {
      if (table.type !== 'table' || !table.table?.name) throw new Error('Invalid table entry');
      if (tableNames.has(table.table.name)) throw new Error(`Duplicate table in project: ${table.table.name}`);
      tableNames.add(table.table.name);
      if (!Array.isArray(table.columns) || !Array.isArray(table.rows)) throw new Error(`Table columns/rows must be arrays: ${table.table.name}`);
      const columnNames = new Set();
      for (const column of table.columns) {
        if (!column.name || !column.columnType) throw new Error(`Incomplete column in ${table.table.name}`);
        if (FORBIDDEN_KEY.test(column.name) || FORBIDDEN_KEY.test(column.columnType)) throw new Error(`Sensitive column is forbidden: ${column.name}`);
        if (columnNames.has(column.name)) throw new Error(`Duplicate column: ${table.table.name}.${column.name}`);
        columnNames.add(column.name);
      }
      for (const row of table.rows) {
        for (const key of Object.keys(row)) {
          if (!columnNames.has(key) && !key.startsWith('_')) throw new Error(`Row key has no declared column: ${table.table.name}.${key}`);
        }
      }
    }
  }

  walkValues(data, (value, key) => {
    if (FORBIDDEN_KEY.test(key)) throw new Error(`Sensitive key is forbidden: ${key}`);
    if (typeof value === 'string' && FORBIDDEN_VALUE.test(value)) throw new Error('Fixture contains a secret-like value');
  });
  return true;
}

function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !key.startsWith('_'))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => [key, normalize(child)]));
  }
  return value;
}

export function canonicalSpace(data) {
  return {
    name: data.space?.name,
    projects: (data.projects || []).map(project => ({
      name: project.project?.name,
      tables: (project.tables || []).map(table => ({
        name: table.table?.name,
        rows: (table.rows || []).map(normalize).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      })).sort((a, b) => a.name.localeCompare(b.name)),
    })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function assertReadbackMatches(expected, actual) {
  const expectedJson = JSON.stringify(canonicalSpace(expected));
  const actualJson = JSON.stringify(canonicalSpace(actual));
  if (expectedJson !== actualJson) {
    throw new Error(`READBACK_MISMATCH: expected ${JSON.stringify(fixtureCounts(expected))}, got ${JSON.stringify(fixtureCounts(actual))}`);
  }
  return true;
}

export async function loadPublicFixtures(directory = HERE) {
  const manifestPath = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.schema !== 1 || manifest.dataset_kind !== 'CURATED_PUBLIC_SYNTHETIC') throw new Error('Unsupported manifest');
  const fixtures = [];
  for (const entry of manifest.fixtures) {
    if (path.basename(entry.file) !== entry.file) throw new Error('Manifest fixture path must be a basename');
    const bytes = await readFile(path.join(directory, entry.file));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== entry.sha256) throw new Error(`SHA256_MISMATCH: ${entry.file}`);
    const data = JSON.parse(bytes.toString('utf8'));
    validateFixture(data);
    if (data.space.name !== entry.space_name) throw new Error(`SPACE_NAME_MISMATCH: ${entry.file}`);
    if (JSON.stringify(fixtureCounts(data)) !== JSON.stringify(entry.counts)) throw new Error(`COUNT_MISMATCH: ${entry.file}`);
    fixtures.push({ entry, data });
  }
  return { manifest, fixtures };
}
