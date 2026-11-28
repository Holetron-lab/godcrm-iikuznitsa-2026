#!/usr/bin/env node
import { fixtureCounts, loadPublicFixtures } from './lib.mjs';

const { manifest, fixtures } = await loadPublicFixtures();
console.log(JSON.stringify({
  ok: true,
  dataset_kind: manifest.dataset_kind,
  fidelity: manifest.fidelity,
  fixtures: fixtures.map(({ entry, data }) => ({
    file: entry.file,
    space_name: data.space.name,
    sha256: entry.sha256,
    counts: fixtureCounts(data),
  })),
}, null, 2));
