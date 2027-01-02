/**
 * Test gợi ý ôn tập có cấu trúc cho giao diện chat (Bước 2c):
 *   - buildLearningSuggestions(): dữ liệu thẻ lấy từ analyzer (không gọi AI),
 *     số liệu/lý do/độ chắc chắn/mức dữ liệu, tối đa 3, không UID/email, bài
 *     nháp bị loại, chương thiếu học liệu có trạng thái rõ ràng.
 *   - resolveLearningLinkTarget(): kiểm tra lại liên kết trước khi mở (bài nháp,
 *     bài bị gỡ, chương/môn không tồn tại đều bị từ chối).
 *   - Kênh nội bộ onLearningSuggestions của ceraChat(): vẫn trả chuỗi; chỉ phát
 *     khi đủ dữ liệu và trả lời qua AI; không phát ở Premium/khách/chưa đủ dữ
 *     liệu; A và B không nhận gợi ý của nhau.
 *   - Dây nối giao diện trong app.js/index.html/style.css dùng đúng hàm điều
 *     hướng sẵn có, không chèn HTML từ văn bản AI, có dọn gợi ý khi đổi tài khoản.
 *
 * Toàn bộ dữ liệu là giả; fetch được mock hoàn toàn, không có lời gọi mạng thật.
 */

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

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

const { analyzeLearning, buildLearningSuggestions, formatLearningAnalysisContext } = await import('../modules/ceraLearningAnalyzer.js');
const { resolveLearningLinkTarget } = await import('../modules/ceraContext.js');
const { ceraChat, setCurrentQuestion, setCurrentReading } = await import('../modules/cera.js');
const proxyCalls = () => fetchCalls.filter(call => call.url === '/api/ai-proxy');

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

// Học liệu giả FT4488: ch1 có bài nháp + bài published; ch2 có 2 bài published;
// ch3 chỉ có bài nháp; ch4 không có bài nào.
function seedDetails(status = 'published') {
  storage.set('qlcl_subject_details', JSON.stringify({
    FT4488: {
      status,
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
          lessons: [
            { id: 'les_real_2', title: 'Bài thật chương 2', status: 'published' },
            { id: 'les_real_2b', title: 'Bài thật chương 2 (tiếp)', status: 'published' }
          ]
        },
        {
          id: 'ch3', order: 2, title: 'Chương 3: Chỉ có bài nháp',
          lessons: [{ id: 'les_draft_3', title: 'Bài nháp ch3', status: 'draft' }]
        },
        { id: 'ch4', order: 3, title: 'Chương 4: Chưa có bài', lessons: [] }
      ]
    }
  }));
}

// ─── 1. Dữ liệu gợi ý thuần từ analyzer ──────────────────────────────────────

test('buildLearningSuggestions: tối đa 3 ưu tiên, đúng số liệu/lý do, bỏ bài nháp, nêu rõ chương thiếu học liệu', () => {
  const catalog = {
    MON1: {
      id: 'MON1', code: 'MON1', name: 'Môn Một', status: 'published',
      chapters: [
        { id: 'c1', order: 0, title: 'Chương 1: Một', lessons: [{ id: 'l1d', title: 'Nháp 1', status: 'draft' }] },
        {
          id: 'c2', order: 1, title: 'Chương 2: Hai',
          lessons: [
            { id: 'l2d', title: 'Nháp 2', status: 'draft' },
            { id: 'l2', title: 'Bài hai', status: 'published' },
            { id: 'l2b', title: 'Bài hai B', status: 'published' }
          ]
        },
        { id: 'c3', order: 2, title: 'Chương 3: Ba', lessons: [] }
      ]
    }
  };
  const history = [
    makeRecord({ id: 'H1', date: '2026-12-01T08:00:00.000Z', subjectId: 'MON1', chapters: [[1, 1, 8], [2, 2, 8], [3, 0, 4]] }),
    makeRecord({ id: 'H2', date: '2026-12-02T08:00:00.000Z', subjectId: 'MON1', chapters: [[1, 1, 8], [2, 2, 8], [3, 0, 4]] }),
    makeRecord({ id: 'H3', date: '2026-12-03T08:00:00.000Z', subjectId: 'MON1', chapters: [[1, 1, 8], [2, 2, 8], [3, 0, 4]] })
  ];
  const analysis = analyzeLearning({ history, identity: USER_A, catalog });
  const payload = buildLearningSuggestions(analysis);

  assert.equal(payload.kind, 'cera-learning-suggestions');
  assert.equal(payload.status, 'sufficient');
  assert.equal(payload.lowDataNote, '');
  assert.equal(payload.recommendations.length, 3, 'tối đa 3 gợi ý');
  assert.deepEqual(payload.recommendations.map(item => item.rank), [1, 2, 3]);

  const [first, second, third] = payload.recommendations;
  // #1: chương 1 yếu nhất, chỉ có bài nháp → liên kết cấp môn kèm lý do.
  assert.equal(first.label, 'MON1 · Chương 1: Một');
  assert.equal(first.correct, 3);
  assert.equal(first.attempts, 24);
  assert.equal(first.wrong, 21);
  assert.equal(first.accuracyPct, 12.5);
  assert.equal(first.exams, 3);
  assert.equal(first.status, 'weak');
  assert.equal(first.statusLabel, 'Yếu');
  assert.equal(first.dataNote, 'Đủ căn cứ ở mức cao');
  assert.match(first.reason, /Sai 21\/24 câu \(12\.5% đúng\) qua 3 bài/);
  assert.equal(first.link.kind, 'subject');
  assert.equal(first.link.path, '/mon/MON1');
  assert.equal(first.linkStatus, 'linked');
  assert.equal(first.materialKind, 'same-chapter-subject');
  assert.equal(first.linkReasonLabel, 'Chương có trong hệ thống nhưng chưa có bài giảng nào được phát hành');
  assert.match(first.materialNote, /chưa có bài giảng/);
  assert.equal(first.link.lessonId, '');

  // #2: chương 2 yếu thứ nhì → bài published đầu tiên, bỏ bài nháp và bài sau.
  assert.equal(second.label, 'MON1 · Chương 2: Hai');
  assert.equal(second.link.kind, 'lesson');
  assert.equal(second.link.lessonId, 'l2');
  assert.equal(second.link.title, 'Bài hai');
  assert.equal(second.link.path, '/mon/MON1/tai-lieu/l2');
  assert.deepEqual(second.link.readerContext, { subjectId: 'MON1', chapterId: 'c2', lessonId: 'l2', returnPage: 'subject-detail' });
  assert.equal(second.linkStatus, 'linked');
  assert.equal(second.linkReason, '');
  assert.equal(second.materialKind, 'same-chapter-lesson');
  assert.match(second.materialNote, /Học liệu cùng chương/);
  assert.match(second.materialNote, /không khẳng định bài này xử lý chính xác lỗi khái niệm/);

  // #3: chương 3 yếu nhưng chương chưa có bài nào → liên kết cấp môn.
  assert.equal(third.label, 'MON1 · Chương 3: Ba');
  assert.equal(third.status, 'weak');
  assert.equal(third.link.kind, 'subject');
  assert.equal(third.link.path, '/mon/MON1');

  const serialized = JSON.stringify(payload);
  assert.doesNotMatch(serialized, /uid-A|a@example\.test|ownerUid|ownerEmail/i);
  assert.doesNotMatch(serialized, /l1d|l2d|Nháp/);
  assert.doesNotMatch(serialized, /l2b/, 'không đưa nhiều bài cùng chương vào một gợi ý');
});

test('buildLearningSuggestions: dữ liệu ít có cảnh báo rõ; chưa có liên kết thì nêu trạng thái, không bịa đường dẫn', () => {
  // Một lần làm duy nhất → limited + tentative.
  const lowCatalog = {
    MON1: { id: 'MON1', code: 'MON1', name: 'Môn Một', status: 'published', chapters: [{ id: 'c1', order: 0, title: 'Chương 1: Một', lessons: [] }] }
  };
  const lowAnalysis = analyzeLearning({
    history: [makeRecord({ id: 'L1', date: '2026-12-01T08:00:00.000Z', subjectId: 'MON1', chapters: [[1, 4, 8], [2, 0, 2]] })],
    identity: USER_A,
    catalog: lowCatalog
  });
  assert.equal(lowAnalysis.status, 'limited');
  const lowPayload = buildLearningSuggestions(lowAnalysis);
  assert.match(lowPayload.lowDataNote, /Dữ liệu còn ít \(1 bài, 10 câu\)/);
  assert.equal(lowPayload.recommendations.length, 1, 'chương 2 chỉ 2 câu chưa đủ xếp loại nên không vào gợi ý');
  const lowFirst = lowPayload.recommendations[0];
  assert.equal(lowFirst.label, 'MON1 · Chương 1: Một');
  assert.equal(lowFirst.tentative, true);
  assert.equal(lowFirst.confidence, 'low');
  assert.match(lowFirst.dataNote, /Mới ít dữ liệu/);
  assert.match(lowFirst.materialNote, /chưa có bài giảng/);

  // Môn không có trong danh mục → không có liên kết.
  const unknownPayload = buildLearningSuggestions(analyzeLearning({
    history: [1, 2, 3].map(n => makeRecord({ id: `U${n}`, date: `2026-12-0${n}T08:00:00.000Z`, subjectId: 'MON2', chapters: [[1, 1, 8]] })),
    identity: USER_A,
    catalog: lowCatalog
  }));
  const unknownFirst = unknownPayload.recommendations[0];
  assert.equal(unknownFirst.label, 'MON2 · Chương 1');
  assert.equal(unknownFirst.link, null);
  assert.equal(unknownFirst.linkStatus, 'no-link');
  assert.equal(unknownFirst.materialKind, 'none');
  assert.equal(unknownFirst.linkReason, 'subject-not-in-catalog');
  assert.match(unknownFirst.linkReasonLabel, /Không tìm thấy môn học này/);
  assert.match(unknownFirst.materialNote, /Chưa có bài học liên kết trong hệ thống/);

  // Bài cũ không ghi môn → không suy đoán chương/bài.
  const noSubjectPayload = buildLearningSuggestions(analyzeLearning({
    history: [1, 2, 3].map(n => makeRecord({ id: `N${n}`, date: `2026-12-0${n}T08:00:00.000Z`, subjectId: '', chapters: [[2, 1, 8]] })),
    identity: USER_A,
    catalog: lowCatalog
  }));
  const noSubjectFirst = noSubjectPayload.recommendations[0];
  assert.equal(noSubjectFirst.link, null);
  assert.equal(noSubjectFirst.linkReason, 'missing-subject-in-record');
  assert.equal(noSubjectFirst.linkReasonLabel, 'Bài làm không ghi môn học nên chưa xác định được chương/bài tương ứng');
  assert.equal(buildLearningSuggestions(null), null);
});

// ─── 2. Kiểm tra lại liên kết trước khi điều hướng ───────────────────────────

test('resolveLearningLinkTarget: chỉ chấp nhận bài published có thật; từ chối nháp, bài bị gỡ, chương/môn không tồn tại', () => {
  seedDetails('published');
  const lesson = { kind: 'lesson', subjectId: 'FT4488', chapterId: 'ch2', lessonId: 'les_real_2', path: '/mon/FT4488/tai-lieu/les_real_2' };
  const okLesson = resolveLearningLinkTarget(lesson);
  assert.deepEqual(okLesson, {
    ok: true,
    kind: 'lesson',
    readerContext: { subjectId: 'FT4488', chapterId: 'ch2', lessonId: 'les_real_2', returnPage: 'subject-detail' }
  });

  // Bài nháp trong chương thật → từ chối.
  assert.deepEqual(
    resolveLearningLinkTarget({ ...lesson, chapterId: 'ch1', lessonId: 'les_draft' }),
    { ok: false, reason: 'lesson-draft' }
  );
  assert.deepEqual(
    resolveLearningLinkTarget({ ...lesson, chapterId: 'ch3', lessonId: 'les_draft_3' }),
    { ok: false, reason: 'lesson-draft' }
  );
  // Bài bị gỡ khỏi chương / sai chương / chương không tồn tại.
  assert.deepEqual(resolveLearningLinkTarget({ ...lesson, lessonId: 'les_deleted' }), { ok: false, reason: 'lesson-not-found' });
  assert.deepEqual(resolveLearningLinkTarget({ ...lesson, chapterId: 'ch1' }), { ok: false, reason: 'lesson-not-found' });
  assert.deepEqual(resolveLearningLinkTarget({ ...lesson, chapterId: 'ch99' }), { ok: false, reason: 'no-matching-chapter' });
  assert.deepEqual(resolveLearningLinkTarget({ ...lesson, subjectId: 'MON_KHONG_TON_TAI' }), { ok: false, reason: 'subject-not-in-catalog' });
  assert.deepEqual(resolveLearningLinkTarget({ ...lesson, kind: 'http-link' }), { ok: false, reason: 'unsupported-link' });
  assert.deepEqual(resolveLearningLinkTarget(null), { ok: false, reason: 'no-link' });

  // Liên kết cấp môn (chương tồn tại, chưa có bài phát hành).
  const subjectTarget = resolveLearningLinkTarget({ kind: 'subject', subjectId: 'FT4488', chapterId: 'ch4' });
  assert.deepEqual(subjectTarget, { ok: true, kind: 'subject', subjectId: 'FT4488', tab: 'study-space', chapterId: 'ch4' });
  assert.deepEqual(resolveLearningLinkTarget({ kind: 'subject', subjectId: 'FT4488', chapterId: 'ch99' }), { ok: false, reason: 'no-matching-chapter' });

  // Môn đang ở trạng thái nháp → không mở.
  seedDetails('draft');
  assert.deepEqual(resolveLearningLinkTarget(lesson), { ok: false, reason: 'subject-not-published' });
});

// ─── 3. Kênh nội bộ onLearningSuggestions của ceraChat ───────────────────────

function seedHistory() {
  storage.set('qlcl_exam_history', JSON.stringify([
    makeRecord({ id: 'A1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 7, 8], [2, 2, 8]] }),
    makeRecord({ id: 'A2', date: '2026-12-03T08:00:00.000Z', chapters: [[1, 7, 8], [2, 2, 8]] }),
    makeRecord({ id: 'A3', date: '2026-12-05T08:00:00.000Z', chapters: [[1, 7, 8], [2, 3, 8]], extra: { userEmail: 'a@example.test' } }),
    makeRecord({ id: 'B1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 1, 8], [2, 8, 8]] }),
    makeRecord({ id: 'B2', date: '2026-12-04T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 2, 8], [2, 8, 8]] }),
    makeRecord({ id: 'B3', date: '2026-12-06T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 1, 8], [2, 8, 8]] }),
    { id: 'U1', date: '2026-12-07T08:00:00.000Z', correct: 1, total: 16, meta: { subjectId: 'FT4488' }, chapterStats: { 1: { c: 1, t: 8 }, 2: { c: 0, t: 8 } } }
  ]));
}

test('ceraChat("Tôi nên ôn gì tiếp?"): vẫn trả chuỗi, 1 lời gọi AI, phát gợi ý đúng số liệu + bài thật, không UID/email', async () => {
  signIn(USER_A);
  seedDetails();
  seedHistory();

  let received = null;
  const reply = await ceraChat('Tôi nên ôn gì tiếp?', [], { onLearningSuggestions: (payload) => { received = payload; } });
  assert.equal(typeof reply, 'string');
  assert.equal(reply, 'MOCK_REPLY');
  assert.equal(proxyCalls().length, 1);
  assert.ok(received, 'callback nhận được gợi ý');
  assert.equal(received.status, 'sufficient');
  assert.equal(received.lowDataNote, '');
  assert.equal(received.recommendations.length, 1);
  const rec = received.recommendations[0];
  // A: chương 2 đúng 7/24 (29.2%), sai 17, qua 3 bài; chương 1 đúng 21/24 → không vào ưu tiên.
  assert.equal(rec.label, 'FT4488 · Chương 2: Giả định trọng tâm');
  assert.equal(rec.correct, 7);
  assert.equal(rec.attempts, 24);
  assert.equal(rec.wrong, 17);
  assert.equal(rec.accuracyPct, 29.2);
  assert.equal(rec.exams, 3);
  assert.equal(rec.status, 'weak');
  assert.equal(rec.link.kind, 'lesson');
  assert.equal(rec.link.lessonId, 'les_real_2');
  assert.equal(rec.link.path, '/mon/FT4488/tai-lieu/les_real_2');
  assert.equal(rec.link.title, 'Bài thật chương 2');
  assert.match(rec.reason, /Sai 17\/24 câu \(29\.2% đúng\) qua 3 bài/);

  const serialized = JSON.stringify(received);
  assert.doesNotMatch(serialized, /uid-A|uid-B|a@example\.test|b@example\.test|ownerUid|ownerEmail/i);
  assert.doesNotMatch(serialized, /les_draft|Bài nháp/);
  // Ngữ cảnh gửi AI cũng không chứa dữ liệu định danh (giữ nguyên hành vi cũ).
  const prompt = proxyCalls()[0].body.messages.at(-1).content;
  assert.doesNotMatch(prompt, /uid-A|uid-B|a@example\.test|b@example\.test/i);
});

test('A và B chỉ nhận gợi ý của chính mình; đổi tài khoản đổi gợi ý', async () => {
  seedDetails();
  seedHistory();

  signIn(USER_A);
  let payloadA = null;
  await ceraChat('Tôi nên ôn gì tiếp?', [], { onLearningSuggestions: (payload) => { payloadA = payload; } });
  assert.equal(payloadA.recommendations.length, 1);
  assert.match(payloadA.recommendations[0].label, /Chương 2/);
  assert.equal(payloadA.recommendations[0].link.lessonId, 'les_real_2');
  assert.equal(payloadA.recommendations[0].correct, 7);
  assert.equal(payloadA.recommendations[0].attempts, 24);

  fetchCalls = [];
  signIn(USER_B);
  let payloadB = null;
  await ceraChat('Tôi nên ôn gì tiếp?', [], { onLearningSuggestions: (payload) => { payloadB = payload; } });
  assert.equal(proxyCalls().length, 1);
  assert.equal(payloadB.recommendations.length, 1);
  // B yếu chương 1 (1+2+1 = 4/24), chương 2 đúng 24/24 → không lẫn gợi ý chương 2 của A.
  assert.match(payloadB.recommendations[0].label, /Chương 1/);
  assert.equal(payloadB.recommendations[0].link.lessonId, 'les_real_1');
  assert.equal(payloadB.recommendations[0].correct, 4);
  assert.equal(payloadB.recommendations[0].attempts, 24);
  assert.doesNotMatch(JSON.stringify(payloadB), /Chương 2|les_real_2|uid-A|uid-B|a@example\.test|b@example\.test/i);
  assert.doesNotMatch(JSON.stringify(payloadA), /uid-B|b@example\.test|Chương 1: Giả định/);
});

test('dữ liệu ít: callback vẫn phát kèm cảnh báo rõ; chưa đủ dữ liệu/khách/Premium/câu thường thì không phát', async () => {
  // Chỉ 1 bài của A → limited + tentative.
  signIn(USER_A);
  seedDetails();
  storage.set('qlcl_exam_history', JSON.stringify([
    makeRecord({ id: 'A1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 4, 8], [2, 0, 2]] })
  ]));
  let limited = null;
  const limitedReply = await ceraChat('Tôi nên ôn gì tiếp?', [], { onLearningSuggestions: (payload) => { limited = payload; } });
  assert.equal(typeof limitedReply, 'string');
  assert.equal(proxyCalls().length, 1);
  assert.ok(limited);
  assert.equal(limited.status, 'limited');
  assert.match(limited.lowDataNote, /Dữ liệu còn ít \(1 bài, 10 câu\)/);
  assert.equal(limited.recommendations[0].label, 'FT4488 · Chương 1: Giả định');
  assert.equal(limited.recommendations[0].tentative, true);
  assert.match(limited.recommendations[0].dataNote, /Mới ít dữ liệu/);
  assert.equal(limited.recommendations[0].link.lessonId, 'les_real_1');

  // Chưa đủ dữ liệu (A chỉ có lịch sử của B + vô chủ) → trả lời cục bộ, 0 API, không phát.
  fetchCalls = [];
  storage.set('qlcl_exam_history', JSON.stringify([
    makeRecord({ id: 'B1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 1, 8], [2, 8, 8]] })
  ]));
  let insufficientPayload = null;
  let callbackCalled = 0;
  const insuffReply = await ceraChat('Tôi nên ôn gì tiếp?', [], { onLearningSuggestions: () => { callbackCalled += 1; } });
  assert.equal(proxyCalls().length, 0);
  assert.equal(callbackCalled, 0);
  assert.match(insuffReply, /chưa có bài làm hợp lệ nào/);

  // Khách → 0 API, không phát.
  seedHistory();
  window.NavController.currentUser = null;
  window.AuthModule.user = null;
  const guestReply = await ceraChat('Tôi nên ôn gì tiếp?', [], { onLearningSuggestions: () => { callbackCalled += 1; } });
  assert.equal(proxyCalls().length, 0);
  assert.equal(callbackCalled, 0);
  assert.match(guestReply, /chế độ khách/);

  // Câu thường → không phát.
  signIn(USER_A);
  let greetingPayload = null;
  await ceraChat('xin chào bạn', [], { onLearningSuggestions: (payload) => { greetingPayload = payload; } });
  assert.equal(greetingPayload, null);

  // Premium → giữ nhánh riêng, không phát thẻ gợi ý.
  fetchCalls = [];
  let premiumPayload = null;
  const premiumReply = await ceraChat('Tôi nên ôn gì tiếp?', [], {
    isPremium: true,
    premiumModelId: 'gpt-4o',
    onLearningSuggestions: (payload) => { premiumPayload = payload; }
  });
  assert.ok(premiumReply.startsWith('💎 **PREMIUM AI (GPT-4O)**\n\n'));
  assert.equal(proxyCalls().length, 1);
  assert.equal(premiumPayload, null);
});

// ─── 4. Dây nối giao diện (kiểm tra cấu trúc mã nguồn) ───────────────────────

test('app.js gắn thẻ gợi ý bằng DOM an toàn, mở bằng NavController, dọn khi đổi tài khoản; index/style đã nạp bản mới', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const styleSource = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const indexSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(appSource, /onLearningSuggestions:\s*\(payload\)\s*=>\s*\{\s*if\s*\(isCurrentRequest\(\)\)\s*pendingLearningPayload = payload;/);
  assert.match(appSource, /if \(pendingLearningPayload && isCurrentRequest\(\)\)\s*\{\s*renderCeraLearningCards\(botMsg\.querySelector\('\.cera-msg-bubble'\), pendingLearningPayload\);/);
  assert.match(appSource, /NavController\.openStudyReader\(target\.readerContext\)/);
  assert.match(appSource, /NavController\.openSubjectDetail\(target\.subjectId, 'study-space'\)/);
  assert.match(appSource, /const target = resolveLearningLinkTarget\(item\?\.link\);/);
  // Đổi tài khoản: reset hội thoại/gợi ý ngay trong initAuthOwnershipWatch.
  const watchBlock = appSource.slice(appSource.indexOf('function initAuthOwnershipWatch()'), appSource.indexOf('function renderExamQuestion()'));
  assert.match(watchBlock, /resetCeraConversationForIdentityChange\(\);/);

  // Hàm dựng thẻ chỉ dùng textContent/createElement, không innerHTML từ văn bản AI.
  const cardStart = appSource.indexOf('function createCeraLearningCard(item)');
  const cardEnd = appSource.indexOf('function renderCeraLearningCards(bubble, payload)');
  assert.ok(cardStart > 0 && cardEnd > cardStart);
  const cardSource = appSource.slice(cardStart, cardEnd);
  assert.doesNotMatch(cardSource, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.doesNotMatch(cardSource, /formatCeraReply|reply/);

  // Không tự đọc đường dẫn từ DOM/AI để điều hướng: handler nhận item từ closure.
  assert.doesNotMatch(cardSource, /dataset\.(path|url|href)|location\.(href|assign|replace)/);

  assert.match(styleSource, /\.cera-learning-cards\s*\{/);
  assert.match(styleSource, /\.cera-learning-open-btn\s*\{/);
  // Chỉ cần cache-busting ?v=... khớp giữa index.html và app.js (phiên bản tăng theo đợt sửa UI).
  const styleVer = indexSource.match(/style\.css\?v=([\w-]+)/)?.[1];
  const appVer = indexSource.match(/app\.js\?v=([\w-]+)/)?.[1];
  const ceraVer = appSource.match(/cera\.js\?v=([\w-]+)/)?.[1];
  assert.ok(styleVer && appVer && appVer === styleVer, `style/app cùng phiên bản trong index.html (${styleVer}/${appVer})`);
  assert.ok(ceraVer && ceraVer === appVer, `cera.js cùng phiên bản với app.js (${ceraVer}/${appVer})`);
});
