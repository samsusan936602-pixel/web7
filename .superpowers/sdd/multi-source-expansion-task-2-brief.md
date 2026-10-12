### Task 2: Version and safely migrate checkpoints

**Files:**
- Create: `scripts/catalog/crawler/checkpoint.mjs`
- Create: `scripts/catalog/crawler/checkpoint.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- `checkpointPathFor(root, sourceId)` returns `data/catalog/crawler-checkpoints/<sourceId>.json`.
- `loadCrawlerCheckpoint({ path, source, backupRoot, now })` returns `{ discovery, crawl, requests, migrated, backupPath }`.

- [ ] **Step 1: Write RED migration test**

```js
test('upgrading discovery resets traversal and preserves crawl state', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'checkpoint-upgrade-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'ferris-wheel-press.json');
  const old = { discovery: { visitedPages: ['https://ferriswheelpress.com/collections/all'],
    productUrls: ['https://ferriswheelpress.com/products/existing'] },
    crawl: { completed: ['https://ferriswheelpress.com/products/existing'], failures: [], mediaRequests: [] }, requests: [] };
  await writeFile(file, JSON.stringify(old));
  const loaded = await loadCrawlerCheckpoint({ path: file,
    source: { id: 'ferris-wheel-press', discoveryVersion: 2 }, backupRoot: path.join(root, 'backups'),
    now: () => new Date('2026-07-14T04:00:00.000Z') });
  assert.equal(loaded.migrated, true);
  assert.deepEqual(loaded.discovery, { version: 2, visitedPages: [], productUrls: old.discovery.productUrls });
  assert.deepEqual(loaded.crawl, old.crawl);
  assert.deepEqual(JSON.parse(await readFile(loaded.backupPath, 'utf8')), old);
});
```

Add tests rejecting malformed JSON, unsafe source IDs, checkpoint/backup symlinks, and backup collisions without changing original bytes. Add an idempotence test for an already-versioned checkpoint.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/checkpoint.test.mjs`

Expected: FAIL because the module is absent.

- [ ] **Step 3: Implement source-scoped migration**

Use `lstat`, `realpath`, `copyFile(..., COPYFILE_EXCL)`, and the existing canonical atomic-write approach. Backup name:

```js
const oldVersion = Number.isSafeInteger(value.discovery?.version) ? value.discovery.version : 0;
const backupName = `${source.id}-discovery-v${oldVersion}-to-v${source.discoveryVersion}-${now().toISOString().replaceAll(':', '')}.json`;
```

On version change preserve product URLs, the full crawl object and request audit, reset only `visitedPages`, remove `nextPage`, and set the new version. A missing checkpoint returns empty versioned state without backup.

- [ ] **Step 4: Wire source-specific paths**

Replace the hard-coded Ferris checkpoint path. Save discovery state before product processing so a discovery-only result is resumable. Never delete/rewrite candidates or media during migration.

- [ ] **Step 5: Verify GREEN and regression**

Run: `node --test scripts/catalog/crawler/checkpoint.test.mjs scripts/catalog/crawler/cli.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 6: Independently review and commit**

Review backup containment, reparse points, collision behavior, partial writes, state preservation and idempotence. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/checkpoint.mjs scripts/catalog/crawler/checkpoint.test.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: version crawler discovery checkpoints"
```

