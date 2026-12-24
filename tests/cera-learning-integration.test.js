/**
 * Test tích hợp Phân tích học tập (Bước 2b) vào biên công khai ceraChat():
 *   - Hỏi điểm yếu/tiến bộ/nên ôn → ngữ cảnh gửi AI có mục "Phân tích học tập
 *     cục bộ" kèm số liệu, học liệu thật; không chứa UID/email.
 *   - Câu hỏi thường (chào hỏi, xem lịch sử) KHÔNG kích hoạt analyzer.
 *   - Chưa đủ dữ liệu (không có bài / khách) → trả lời tiếng Việt ngay tại máy,
 *     không gọi API; không lộ dữ liệu người khác.
 *   - Giữ hợp đồng ceraChat() trả chuỗi và thứ tự nhánh xác minh câu hỏi.
 *
 * Toàn bộ dữ liệu là giả; fetch được mock hoàn toàn, không có lời gọi mạng thật.
 */

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const FIREBASE_STUB_EXPORTS = [
  'initializeApp', 'getApps', 'getFirestore', 'doc', 'getDoc', 'setDoc',
  'getAuth', 'GoogleAuthProvider', 'EmailAuthProvider', 'signInWithPopup', 'signInWithRedirect',
  'getRedirectResult', 'createUserWithEmailAndPassword', 'signInWithEmailAndPassword',
  'sendPasswordResetEmail', 'updateProfile', 'linkWithCredential', 'setPersistence',
  'browserLocalPersistence', 'browserSessionPersistence', 'inMemoryPersistence',
  'signOut', 'onAuthStateChanged'
];
const stubSource = [
  'const app = { name: "[firebase-stub]" };',
  'class StubProvider { addScope() { return this; } setCustomParameters() { return this; } }',
  'const noop = () => null;',
  ...FIREBASE_STUB_EXPORTS.map(name => {
    if (name === 'GoogleAuthProvider' || name === 'EmailAuthProvider') return `export const ${name} = StubProvider;`;
    if (name === 'initializeApp') return 'export const initializeApp = () => app;';
    return `export const ${name} = noop;`;
  })
].join('\n');
const FIREBASE_STUB_URL = 'data:text/javascript,' + encodeURIComponent(stubSource);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^https:\/\//.test(specifier)) {
      return { url: FIREBASE_STUB_URL, format: 'module', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
});

// ─── Bộ nhớ và mạng giả lập ──────────────────────────────────────────────────
const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};
globalThis.window = {
  NavController: { activePage: 'home', currentUser: null },
  AuthModule: { user: null },
  location: { origin: 'http://localhost' }
};

let fetchCalls = [];
globalThis.fetch = async (url, init = {}) => {
  const href = String(url);
  let body = null;
  try { body = init?.body ? JSON.parse(init.body) : null; } catch { body = null; }
  fetchCalls.push({ url: href, body });
  if (href.includes('scholar-search')) {
    return { ok: true, status: 200, json: async () => ({ ok: true, results: [] }) };
  }
  if (href.includes('headroom-compress')) {
    return { ok: false, status: 404, json: async () => ({ ok: false }) };
  }
  return {
    ok: true,
    status: 200,
    json: async () => ({ ok: true, content: 'MOCK_REPLY', provider: 'mock', model: 'mock', usage: { total_tokens: 1 } })
  };
};

const { ceraChat, setCurrentQuestion, setCurrentReading } = await import('../modules/cera.js');
const proxyCalls = () => fetchCalls.filter(call => call.url === '/api/ai-proxy');
const lastUserPrompt = () => proxyCalls().at(-1).body.messages.at(-1).content;

const USER_A = { uid: 'uid-A', email: 'a@example.test', name: 'Bạn A' };
const USER_B = { uid: 'uid-B', email: 'b@example.test', name: 'Bạn B' };

beforeEach(() => {
  fetchCalls = [];
  setCurrentQuestion(null);
  setCurrentReading(null);
  window.NavController.currentUser = null;
  window.NavController.activePage = 'home';
  window.AuthModule.user = null;
  storage.clear();
});

function signIn(user) {
  window.NavController.currentUser = user;
  window.AuthModule.user = user;
}

// Học liệu giả cho môn FT4488 (có thật trong danh mục môn của app): chương 1 có
// 1 bài nháp + 1 bài published, chương 2 có 1 bài published.
function seedFakeDetails() {
  storage.set('qlcl_subject_details', JSON.stringify({
    FT4488: {
      chapters: [
        {
          id: 'ch1', order: 0, title: 'Chương 1: Giả định',
          lessons: [
            { id: 'les_draft', title: 'Bài nháp', status: 'draft' },
            { id: 'les_real_1', title: 'Bài thật chương 1', status: 'published' }
          ]
        },
        {
          id: 'ch2', order: 1, title: 'Chương 2: Giả định trọng tâm',
          lessons: [{ id: 'les_real_2', title: 'Bài thật chương 2', status: 'published' }]
        }
      ]
    }
  }));
}

function makeRecord({ id, date, ownerUid = 'uid-A', subjectId = 'FT4488', chapters, extra = {} }) {
  const chapterStats = {};
  for (const [key, c, t] of chapters) chapterStats[key] = { c, t };
  const total = chapters.reduce((sum, [, , t]) => sum + t, 0);
  const correct = chapters.reduce((sum, [, c]) => sum + c, 0);
  const meta = { total };
  if (subjectId) { meta.subjectId = subjectId; meta.subjectCode = subjectId; }
  return {
    id, date, correct, total,
    score: Math.round((correct / total) * 100) / 10,
    pct: Math.round((correct / total) * 100),
    timeSpent: 600, isPassed: correct / total >= 0.7,
    chapterStats, diffStats: {}, meta, ownerUid, ...extra
  };
}

// Lịch sử giả: A yếu chương 2 qua 3 bài; B giỏi chương 2; có bản ghi vô chủ.
function seedFakeHistory() {
  storage.set('qlcl_exam_history', JSON.stringify([
    makeRecord({ id: 'A1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 7, 8], [2, 2, 8]] }),
    makeRecord({ id: 'A2', date: '2026-12-03T08:00:00.000Z', chapters: [[1, 7, 8], [2, 2, 8]] }),
    makeRecord({ id: 'A3', date: '2026-12-05T08:00:00.000Z', chapters: [[1, 7, 8], [2, 3, 8]], extra: { userEmail: 'a@example.test' } }),
    makeRecord({ id: 'B1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 8, 8], [2, 8, 8]] }),
    makeRecord({ id: 'B2', date: '2026-12-04T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 8, 8], [2, 8, 8]] }),
    { id: 'U1', date: '2026-12-06T08:00:00.000Z', correct: 1, total: 16, meta: { subjectId: 'FT4488' }, chapterStats: { 1: { c: 1, t: 8 }, 2: { c: 0, t: 8 } } }
  ]));
}

// ─── 1. Hỏi điểm yếu khi đủ dữ liệu → có phân tích trong ngữ cảnh ────────────

test('hỏi điểm yếu/nên ôn: ngữ cảnh có phân tích cục bộ kèm số liệu, học liệu thật; không lộ UID/email hay lịch sử thô', async () => {
  signIn(USER_A);
  seedFakeDetails();
  seedFakeHistory();

  const reply = await ceraChat('Phân tích điểm yếu của tôi và cho mình biết nên ôn chương nào trước', [], { userId: 'uid-A' });
  assert.equal(typeof reply, 'string');
  assert.equal(reply, 'MOCK_REPLY');
  assert.equal(proxyCalls().length, 1, 'chỉ một lời gọi AI như trước, analyzer chạy cục bộ');

  const prompt = lastUserPrompt();
  assert.match(prompt, /## Phân tích học tập cục bộ/);
  // Chỉ 3 bài của A (không tính 2 bài của B, 1 bài vô chủ): 9 + 9 + 10 = 28/48 câu.
  assert.match(prompt, /Phạm vi: 3 bài hợp lệ/);
  assert.match(prompt, /48 câu/);
  assert.match(prompt, /đúng 28\/48 câu \(58\.3%\)/);
  assert.match(prompt, /FT4488 · Chương 2: Giả định trọng tâm/);
  assert.match(prompt, /đúng 7\/24 câu \(29\.2%\), sai 17, qua 3 bài/);
  assert.match(prompt, /mức yếu; chắc chắn (?:trung bình|cao)/);
  // Gợi ý trỏ tới bài published thật, không trỏ bài nháp; có đường dẫn thật.
  assert.match(prompt, /bài "Chương 2: Giả định trọng tâm — Bài thật chương 2"/);
  assert.match(prompt, /lessonId=les_real_2/);
  assert.match(prompt, /\/mon\/FT4488\/tai-lieu\/les_real_2/);
  assert.doesNotMatch(prompt, /les_draft/);
  // Không gửi toàn bộ lịch sử thi: nếu có khối lịch sử rút gọn (do câu chứa
  // "điểm" khớp ý định lịch sử cũ) thì tối đa 3 dòng, và không có UID/email.
  const historySection = prompt.split('## Lịch sử làm bài của người học (riêng)')[1] || '';
  const historyLines = historySection.split('\n').filter(line => line.startsWith('- '));
  assert.ok(historyLines.length <= 3, `tối đa 3 dòng lịch sử rút gọn, thực tế ${historyLines.length}`);
  assert.doesNotMatch(prompt, /uid-A|uid-B|a@example\.test|b@example\.test/i);
  assert.doesNotMatch(prompt, /Bài nháp/);
  // Có nhắc giới hạn cấp chương và không suy đoán cấp câu hỏi.
  assert.match(prompt, /Chỉ phân tích theo chương/);
});

test('hỏi tiến độ/tiến bộ cũng dùng phân tích; câu hỏi thường và xem lịch sử thì không', async () => {
  signIn(USER_A);
  seedFakeDetails();
  seedFakeHistory();

  await ceraChat('Dạo này tôi có tiến bộ không?', [], {});
  assert.match(lastUserPrompt(), /## Phân tích học tập cục bộ/);
  // 3 bài cùng môn FT4488 → có xu hướng nhưng độ chắc chắn thấp (nêu rõ trong ngữ cảnh).
  assert.match(lastUserPrompt(), /Xu hướng \(FT4488/);
  assert.match(lastUserPrompt(), /chắc chắn thấp/);

  fetchCalls = [];
  await ceraChat('xin chào bạn', [], {});
  assert.doesNotMatch(lastUserPrompt(), /Phân tích học tập cục bộ/);
  // Lịch sử vẫn được gửi dạng rút gọn như hành vi cũ (không có phân tích).
  assert.doesNotMatch(lastUserPrompt(), /bài hợp lệ/);

  fetchCalls = [];
  await ceraChat('xem kết quả làm bài của tôi thế nào', [], {});
  const historyPrompt = lastUserPrompt();
  assert.doesNotMatch(historyPrompt, /Phân tích học tập cục bộ/);
  assert.match(historyPrompt, /Lịch sử làm bài của người học/);
  assert.doesNotMatch(historyPrompt, /uid-A|uid-B|a@example\.test|b@example\.test/i);

  fetchCalls = [];
  await ceraChat('Điểm yếu của phương pháp tiệt trùng UHT là gì?', [], {});
  assert.doesNotMatch(lastUserPrompt(), /Phân tích học tập cục bộ/);
  assert.doesNotMatch(lastUserPrompt(), /Chương 2: Giả định trọng tâm/);
});

// ─── 2. Chưa đủ dữ liệu / khách → trả lời cục bộ, 0 lời gọi API ──────────────

test('tài khoản chưa có bài hợp lệ: trả lời cục bộ, không gọi API, không bịa điểm yếu', async () => {
  signIn(USER_A);
  seedFakeDetails();
  // Chỉ có lịch sử của người khác và bản ghi vô chủ.
  storage.set('qlcl_exam_history', JSON.stringify([
    makeRecord({ id: 'B1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 8, 8], [2, 8, 8]] }),
    { id: 'U1', date: '2026-12-06T08:00:00.000Z', correct: 1, total: 16, meta: { subjectId: 'FT4488' }, chapterStats: { 1: { c: 1, t: 8 }, 2: { c: 0, t: 8 } } }
  ]));

  const reply = await ceraChat('Mình đang yếu chương nào?', [], {});
  assert.equal(typeof reply, 'string');
  assert.equal(proxyCalls().length, 0, 'không gọi AI khi chưa đủ dữ liệu');
  assert.match(reply, /chưa có bài làm hợp lệ nào để phân tích/);
  assert.match(reply, /làm thử ít nhất một bài thi thử/);
  assert.doesNotMatch(reply, /FT4488|Chương 2|uid-B|88%|b@example\.test/i);
});

test('khách hỏi điểm yếu: không dùng lịch sử trên máy, trả lời cục bộ, 0 lời gọi API', async () => {
  seedFakeDetails();
  seedFakeHistory();

  const reply = await ceraChat('Phân tích điểm yếu của tôi giúp mình', [], {});
  assert.equal(typeof reply, 'string');
  assert.equal(proxyCalls().length, 0);
  assert.match(reply, /chế độ khách/);
  assert.match(reply, /không lấy dữ liệu của người khác/);
  assert.match(reply, /làm thử ít nhất một bài/);
  assert.doesNotMatch(reply, /FT4488|Chương 2|uid-A|uid-B|a@example\.test|87\.5%|29\.2%/i);
});

test('tài khoản A không nhận phân tích từ dữ liệu của B', async () => {
  signIn(USER_A);
  seedFakeDetails();
  storage.set('qlcl_exam_history', JSON.stringify([
    makeRecord({ id: 'B1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 8, 8], [2, 8, 8]] }),
    makeRecord({ id: 'B2', date: '2026-12-04T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 2, 8], [2, 1, 8]] })
  ]));
  const reply = await ceraChat('Tôi thường sai phần nào nhất?', [], {});
  assert.equal(typeof reply, 'string');
  assert.equal(proxyCalls().length, 0, 'không có bài của A → chưa đủ dữ liệu');
  assert.match(reply, /chưa có bài làm hợp lệ nào/);
  assert.doesNotMatch(reply, /uid-B|b@example\.test|75%|18\.8%/i);
});

// ─── 3. Giữ hợp đồng ceraChat và thứ tự nhánh cũ ────────────────────────────

test('nhánh xác minh câu hỏi vẫn đứng trước; câu báo sai không biến thành trả lời chưa đủ dữ liệu', async () => {
  signIn(USER_A);
  setCurrentQuestion({
    id: 999002,
    q: 'Câu kiểm thử: độ ẩm thực phẩm?',
    options: ['A', 'B', 'C', 'D'],
    correct: 1,
    exp: 'B đúng theo dữ liệu giả.',
    subjectId: 'FT4488',
    userAns: 0,
    isExamReview: false
  });
  // Không có lịch sử hợp lệ của A; nếu rơi nhầm sang nhánh phân tích sẽ trả lời
  // cục bộ "chưa có bài làm hợp lệ". Nhánh xác minh phải chạy trước.
  const verifyReply = await ceraChat('câu này sai rồi, xem lại giúp mình', [], {});
  assert.equal(typeof verifyReply, 'string');
  assert.ok(verifyReply.length > 0);
  assert.doesNotMatch(verifyReply, /chưa có bài làm hợp lệ nào/);
});

test('Premium vẫn giữ nhánh riêng khi hỏi phân tích học tập', async () => {
  signIn(USER_A);
  const reply = await ceraChat('Phân tích điểm yếu của tôi', [], { isPremium: true, premiumModelId: 'gpt-4o' });
  assert.equal(typeof reply, 'string');
  assert.ok(reply.startsWith('💎 **PREMIUM AI (GPT-4O)**\n\n'));
  assert.equal(proxyCalls().length, 1);
});
