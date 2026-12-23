import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import worker from '../worker/index.js';

test('Node adapter serves the original UI and API errors', async () => {
  const child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  // Read the actual listening port from a separate explicit startup message.
  try {
    const [chunk] = await once(child.stdout, 'data');
    const port = String(chunk).match(/port (\d+)/)?.[1];
    assert.ok(port && port !== '0');
    const base = `http://127.0.0.1:${port}`;
    const root = await fetch(base);
    assert.equal(root.status, 200);
    assert.match(await root.text(), /Trend Text Lab/);
    const invalid = await fetch(`${base}/api/trends?geo=INVALID`);
    assert.equal(invalid.status, 400);
    assert.ok((await invalid.json()).error);
    assert.equal((await fetch(`${base}/missing`)).status, 404);
    assert.equal((await fetch(base, { method: 'HEAD' })).status, 200);
  } finally { child.kill('SIGTERM'); await once(child, 'exit'); }
});

test('RSS parsing, caching and stale fallback preserve real upstream data', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response('<rss><channel><item><title><![CDATA[Example &amp; news]]></title><ht:approx_traffic>1000+</ht:approx_traffic></item></channel></rss>');
  };
  try {
    const url = 'http://localhost/api/trends?geo=US';
    const first = await (await worker.fetch(new Request(url))).json();
    assert.equal(first.items[0].title, 'Example & news');
    await worker.fetch(new Request(url));
    assert.equal(calls, 1);
    globalThis.fetch = async () => { throw new Error('Upstream unavailable'); };
    const stale = await (await worker.fetch(new Request(url + '&refresh=1'))).json();
    assert.equal(stale.stale, true);
    assert.deepEqual(stale.items, first.items);
  } finally { globalThis.fetch = originalFetch; }
});
