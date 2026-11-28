import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dbRun, destroyAdapter, resetAdapter } from '../../database/connection.js';
import { ExportService } from '../ExportService.js';
import { ImportService } from '../ImportService.js';
import { assertReadbackMatches, loadPublicFixtures } from '../../../demo-data/lib.mjs';

const DEMO_NAME_PATTERN = '%публичное демо';
const TEST_EMAIL = 'public-demo-import@example.invalid';

async function cleanup() {
  await dbRun('DELETE FROM table_rows WHERE table_id IN (SELECT id FROM universal_tables WHERE project_id IN (SELECT id FROM projects WHERE space_id IN (SELECT id FROM spaces WHERE name LIKE ?)))', [DEMO_NAME_PATTERN]);
  await dbRun('DELETE FROM table_columns WHERE table_id IN (SELECT id FROM universal_tables WHERE project_id IN (SELECT id FROM projects WHERE space_id IN (SELECT id FROM spaces WHERE name LIKE ?)))', [DEMO_NAME_PATTERN]);
  await dbRun('DELETE FROM universal_tables WHERE project_id IN (SELECT id FROM projects WHERE space_id IN (SELECT id FROM spaces WHERE name LIKE ?))', [DEMO_NAME_PATTERN]);
  await dbRun('DELETE FROM projects WHERE space_id IN (SELECT id FROM spaces WHERE name LIKE ?)', [DEMO_NAME_PATTERN]);
  await dbRun('DELETE FROM spaces WHERE name LIKE ?', [DEMO_NAME_PATTERN]);
  await dbRun('DELETE FROM users WHERE email = ?', [TEST_EMAIL]);
}

describe('public demo spaces through the real import/export services', () => {
  beforeEach(async () => {
    process.env.TEST_MODE = 'true';
    process.env.SKIP_DEV_USER = 'true';
    await resetAdapter();
  });

  afterEach(async () => {
    await cleanup();
    await destroyAdapter();
  });

  it('imports both public fixtures and reads every row back', async () => {
    const owner = await dbRun(
      'INSERT INTO users (email, password_hash, name, encryption_key_encrypted, email_verified, role) VALUES (?, ?, ?, ?, ?, ?)',
      [TEST_EMAIL, 'not-a-password', 'Public Demo Test', 'not-a-key', 1, 'user'],
    );
    const ownerId = owner.lastInsertRowid;
    const { fixtures } = await loadPublicFixtures();

    for (const { data } of fixtures) {
      const imported = await ImportService.importSpace(data, { ownerId, newName: data.space.name });
      expect(imported.spaceId).toBeDefined();
      expect(imported.projectsImported).toBe(data.projects.length);
      const exported = await ExportService.exportSpace(imported.spaceId, {}, { userId: ownerId });
      expect(assertReadbackMatches(data, exported)).toBe(true);
    }
  });
});
