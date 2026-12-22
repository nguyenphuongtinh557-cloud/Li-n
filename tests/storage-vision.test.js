import test from 'node:test';
import assert from 'node:assert/strict';
import { DB } from '../modules/db.js';

test('không báo thêm câu khi localStorage hết dung lượng', () => {
  const values = new Map([['qlcl_question_bank', '[]']]);
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (key === 'qlcl_question_bank') throw new DOMException('full', 'QuotaExceededError');
      values.set(key, String(value));
    },
    removeItem: key => values.delete(key)
  };
  assert.throws(() => DB.addQuestions([{ q: 'Câu thử quota', options: ['a', 'b'], correct: 0 }], { skipSync: true }),
    { code: 'QUESTION_BANK_STORAGE_FULL' });
  assert.equal(values.get('qlcl_question_bank'), '[]');
  assert.equal(DB.getBank().some(q => q.q === 'Câu thử quota'), false);
});

test('hoàn tác bản sửa câu tĩnh khi lưu ngân hàng thất bại', () => {
  const values = new Map([
    ['qlcl_question_bank', '[]'],
    ['qlcl_static_question_overrides', '{}']
  ]);
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (key === 'qlcl_question_bank') throw new DOMException('full', 'QuotaExceededError');
      values.set(key, String(value));
    },
    removeItem: key => values.delete(key)
  };
  const bank = DB.getBank();
  const index = bank.findIndex(q => q._static);
  bank[index] = { ...bank[index], q: bank[index].q + ' (sửa thử)' };
  bank.push({ id: 99999999, q: 'Câu mới', options: ['a', 'b'], correct: 0 });
  assert.throws(() => DB.setBank(bank), { code: 'QUESTION_BANK_STORAGE_FULL' });
  assert.equal(values.get('qlcl_static_question_overrides'), '{}');
  assert.equal(values.get('qlcl_question_bank'), '[]');
});

test('khách không thể chuyển model Premium qua vision', async () => {
  for (const key of ['GROQ_API_KEY', 'GROQ_API_KEYS', 'GEMINI_API_KEY', 'GEMINI_API_KEYS',
    'OPENROUTER_API_KEY', 'OPENROUTER_API_KEYS', 'FIREBASE_SERVICE_ACCOUNT_JSON']) delete process.env[key];
  process.env.AI_GATEWAY_URL = 'https://example.invalid';
  process.env.AI_GATEWAY_KEY = 'test';
  const oldFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, json: async () => ({ content: 'ok' }) }; };
  try {
    const { default: handler } = await import('../api/ai-proxy.js');
    let status, body;
    const res = {
      setHeader() { return this; },
      status(n) { status = n; return this; },
      end(s) { body = JSON.parse(s); return this; }
    };
    await handler({ method: 'POST', headers: {}, body: {
      mode: 'vision', provider: 'openrouter', model: 'anthropic/claude-3.5-sonnet',
      prompt: 'test', images: [{ data: 'AA==', mimeType: 'image/png' }]
    } }, res);
    assert.equal(status, 403);
    assert.equal(body.error, 'email-verification-required');
    assert.equal(calls, 0);
    await handler({ method: 'POST', headers: {}, body: {
      mode: 'vision', provider: 'openrouter', model: 'qwen/qwen-2.5-vl-72b-instruct',
      prompt: 'test', images: [{ data: 'AA==', mimeType: 'image/png' }]
    } }, res);
    assert.equal(status, 200);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = oldFetch;
  }
});
