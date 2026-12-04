import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../scripts/sync.js', import.meta.url), 'utf8');

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

const response = data => ({
  ok: true,
  status: 200,
  json: async () => data
});

const createHarness = ({ fetchImpl, initialUser = { id: 'user-a', email: 'a@example.com' } }) => {
  const storage = new Map();
  const events = [];
  let currentUser = initialUser;
  const window = {
    SITE_AUTH: { url: 'https://example.supabase.co', anonKey: 'public-key' },
    siteAuth: {
      getUser: () => currentUser,
      getToken: () => currentUser ? 'token-' + currentUser.id : '',
      onChange: () => () => {},
      restore: () => Promise.resolve(null)
    },
    siteRisk: { status: async () => false },
    dispatchEvent: event => events.push(event)
  };
  class CustomEvent {
    constructor(type, options) { this.type = type; this.detail = options?.detail; }
  }
  const context = {
    window,
    localStorage: {
      getItem: key => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value))
    },
    fetch: fetchImpl,
    AppState: { bookmarks: ['local-item'] },
    saveBookmarks: () => {},
    document: { dispatchEvent: event => events.push(event) },
    CustomEvent,
    URL,
    console
  };
  vm.runInNewContext(source, context, { filename: 'scripts/sync.js' });
  return {
    api: window.siteSync,
    events,
    setUser: user => { currentUser = user; },
    getBookmarks: () => context.AppState.bookmarks
  };
};

test('concurrent startup requests for one account share a single sync run', async () => {
  const bookmarks = deferred();
  let bookmarkReads = 0;
  const harness = createHarness({
    fetchImpl: async (url, options = {}) => {
      if (String(url).includes('user_bookmarks') && (!options.method || options.method === 'GET')) {
        bookmarkReads++;
        return bookmarks.promise;
      }
      return response([]);
    }
  });

  const first = harness.api.start();
  const second = harness.api.start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(bookmarkReads, 1, 'only one bookmark pull should start');

  bookmarks.resolve(response([{ work_id: 'remote-item' }]));
  await Promise.all([first, second]);
  assert.equal(bookmarkReads, 1);
  assert.deepEqual(Array.from(harness.getBookmarks()), ['remote-item', 'local-item']);
  assert.equal(harness.api.synced, true);
});

test('a late response from a signed-out account cannot overwrite the next account', async () => {
  const userABookmarks = deferred();
  const userBBookmarks = deferred();
  const harness = createHarness({
    fetchImpl: async (url, options) => {
      if (String(url).includes('user_bookmarks')) {
        const token = options.headers.Authorization;
        return token === 'Bearer token-user-a' ? userABookmarks.promise : userBBookmarks.promise;
      }
      return response([]);
    }
  });

  const oldRun = harness.api.start();
  await new Promise(resolve => setImmediate(resolve));
  harness.setUser({ id: 'user-b', email: 'b@example.com' });
  harness.api.stop();
  const newRun = harness.api.start();

  userBBookmarks.resolve(response([{ work_id: 'user-b-item' }]));
  await newRun;
  userABookmarks.resolve(response([{ work_id: 'user-a-item' }]));
  await oldRun;

  const finalBookmarks = Array.from(harness.getBookmarks());
  assert.ok(finalBookmarks.includes('user-b-item'));
  assert.ok(finalBookmarks.includes('local-item'));
  assert.ok(!finalBookmarks.includes('user-a-item'));
  assert.equal(harness.api.active, true);
  assert.equal(harness.api.synced, true);
  assert.equal(harness.events.filter(event => event.type === 'site:synced').length, 1);
});
