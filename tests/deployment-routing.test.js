import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import handler from '../api/ai-proxy.js';

test('tra cứu học thuật dùng lại một hàm Vercel', async () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const route = config.rewrites.find(r => r.source === '/api/scholar-search');
  assert.equal(route?.destination, '/api/ai-proxy.js?__route=scholar-search');
  const apiFiles = readdirSync(new URL('../api/', import.meta.url), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'));
  assert.ok(apiFiles.length <= 12, 'Vượt giới hạn hàm của Vercel Hobby');
  let status, body;
  const res = {
    setHeader() { return this; },
    status(n) { status = n; return this; },
    end(s) { body = JSON.parse(s); return this; }
  };
  await handler({ method: 'GET', query: { __route: 'scholar-search', q: 'a' } }, res);
  assert.equal(status, 400);
  assert.equal(body.reason, 'query-too-short');
});
