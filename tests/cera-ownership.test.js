/**
 * Test đơn vị cho modules/ceraOwnership.js: chủ phiên thi được ghi nhận lúc
 * bắt đầu/khôi phục và kiểm tra lúc nộp, cùng việc DB.saveResult giữ ownerUid.
 * Toàn bộ dữ liệu là giả, không gọi mạng.
 */

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};

const {
  EXAM_OWNER_UID_FIELD,
  normalizeOwnerUid,
  normalizeOwnerEmail,
  getCeraLearnerIdentity,
  getSessionOwnerUid,
  captureExamOwner,
  restoreExamSessionOwner,
  classifyExamSessionOwner,
  resolveExamResultOwnership,
  resolveExamSessionRestore,
  isExamSessionActorCurrent,
  attachExamOwner,
  filterHistoryForLearner,
  getPersonalExamHistory
} = await import('../modules/ceraOwnership.js');
const { DB } = await import('../modules/db.js');

const USER_A = { uid: 'uid-A', email: 'A@Example.test', name: 'Bạn A' };
const USER_B = { uid: 'uid-B', email: 'b@example.test', name: 'Bạn B' };
const USER_CASE = { uid: 'UID-A', email: 'a@example.test', name: 'Bạn A hoa' };
const GUEST_SCOPE = { AuthModule: { user: null }, NavController: { currentUser: null } };
const scopeWith = user => ({ AuthModule: { user }, NavController: { currentUser: null } });

beforeEach(() => storage.clear());

// ─── Case 1: A bắt đầu và A nộp ─────────────────────────────────────────────

test('A bắt đầu và A nộp: kết quả thuộc A, giữ ownerUid qua DB.saveResult, không thêm email', () => {
  assert.equal(EXAM_OWNER_UID_FIELD, 'ownerUid');
  const scopeA = scopeWith(USER_A);
  const sessionOwner = captureExamOwner(scopeA);
  assert.equal(sessionOwner, 'uid-A');

  const input = { score: 8.5, correct: 17, total: 20, meta: { subjectCode: 'MON-A' } };
  const saved = attachExamOwner(input, sessionOwner, scopeA);
  assert.equal(saved.ownerUid, 'uid-A');
  assert.equal('userEmail' in saved, false);
  assert.equal('ownerEmail' in saved, false);
  assert.equal('ownerUid' in input, false, 'không sửa object đầu vào');
  assert.equal(saved.score, 8.5);
  assert.deepEqual(saved.meta, input.meta);

  DB.saveResult(saved);
  const [stored] = DB.getHistory();
  assert.equal(stored.ownerUid, 'uid-A');
  assert.equal(stored.score, 8.5);
  assert.equal(stored.correct, 17);
  assert.equal(stored.total, 20);
  assert.equal(stored.meta.subjectCode, 'MON-A');
  assert.equal(typeof stored.id, 'number');
  assert.equal(typeof stored.date, 'string');
});

test('phiên khách bắt đầu và khách nộp: không gắn chủ sở hữu', () => {
  const sessionOwner = captureExamOwner(GUEST_SCOPE);
  assert.equal(sessionOwner, '');
  const saved = attachExamOwner({ score: 7, ownerUid: 'uid-A' }, sessionOwner, GUEST_SCOPE);
  assert.equal('ownerUid' in saved, false);
  assert.equal(resolveExamResultOwnership(sessionOwner, GUEST_SCOPE).status, 'guest');
});

// ─── Case 2: A bắt đầu, B đăng nhập rồi nộp ─────────────────────────────────

test('A bắt đầu, B đăng nhập rồi nộp: kết quả không thuộc B và cũng không gắn chủ nào', () => {
  const scopeA = scopeWith(USER_A);
  const scopeB = scopeWith(USER_B);
  const sessionOwner = captureExamOwner(scopeA);

  const ownership = resolveExamResultOwnership(sessionOwner, scopeB);
  assert.equal(ownership.ownerUid, '');
  assert.equal(ownership.status, 'account-changed');

  const saved = attachExamOwner({ score: 9, correct: 9, total: 10, ownerUid: 'uid-B' }, sessionOwner, scopeB);
  assert.equal('ownerUid' in saved, false);

  // Scope dùng AuthModule trước NavController (giống lúc đăng xuất A rồi sang B).
  const mixedScope = { AuthModule: { user: USER_B }, NavController: { currentUser: USER_A } };
  assert.equal(getSessionOwnerUid(mixedScope), 'uid-B');
  assert.equal(attachExamOwner({ score: 9 }, sessionOwner, mixedScope).ownerUid, undefined);
  // NavController làm nguồn dự phòng khi AuthModule chưa có user.
  assert.equal(getSessionOwnerUid({ AuthModule: { user: null }, NavController: { currentUser: USER_A } }), 'uid-A');
});

test('UID khác hoa/thường khi nộp bị coi là tài khoản khác, không gắn chủ', () => {
  const sessionOwner = captureExamOwner(scopeWith(USER_A)); // 'uid-A'
  const ownership = resolveExamResultOwnership(sessionOwner, scopeWith(USER_CASE)); // 'UID-A'
  assert.equal(ownership.ownerUid, '');
  assert.equal(ownership.status, 'account-changed');
  assert.equal('ownerUid' in attachExamOwner({ score: 8 }, sessionOwner, scopeWith(USER_CASE)), false);
});

// ─── Case 3: A bắt đầu rồi đăng xuất ────────────────────────────────────────

test('A bắt đầu rồi đăng xuất trước khi nộp: không gán cho khách hay tài khoản khác', () => {
  const sessionOwner = captureExamOwner(scopeWith(USER_A));
  const ownership = resolveExamResultOwnership(sessionOwner, GUEST_SCOPE);
  assert.equal(ownership.ownerUid, '');
  assert.equal(ownership.status, 'signed-out');
  const saved = attachExamOwner({ score: 9, ownerUid: 'uid-A' }, sessionOwner, GUEST_SCOPE);
  assert.equal('ownerUid' in saved, false);
});

// ─── Case 4: Khách bắt đầu rồi đăng nhập A ──────────────────────────────────

test('khách bắt đầu rồi đăng nhập A trước khi nộp: kết quả không tự thuộc A', () => {
  const scopeA = scopeWith(USER_A);
  const sessionOwner = captureExamOwner(GUEST_SCOPE);
  assert.equal(sessionOwner, '');
  const ownership = resolveExamResultOwnership(sessionOwner, scopeA);
  assert.equal(ownership.ownerUid, '');
  assert.equal(ownership.status, 'guest-session-signed-in');
  const saved = attachExamOwner({ score: 9 }, sessionOwner, scopeA);
  assert.equal('ownerUid' in saved, false);
});

// ─── Case 5: Khôi phục phiên hợp lệ ─────────────────────────────────────────

test('khôi phục phiên hợp lệ giữ đúng chủ đã lưu; A nộp tiếp thì kết quả thuộc A', () => {
  const scopeA = scopeWith(USER_A);
  const savedSessionRaw = {
    mode: 'exam',
    questions: [{ id: 1 }],
    ownerUid: captureExamOwner(scopeA),
    savedAt: Date.now()
  };
  const restored = JSON.parse(JSON.stringify(savedSessionRaw));
  const restoredOwner = restoreExamSessionOwner(restored);
  assert.equal(restoredOwner, 'uid-A');

  const ownership = resolveExamResultOwnership(restoredOwner, scopeA);
  assert.equal(ownership.status, 'matched');
  assert.equal(ownership.ownerUid, 'uid-A');
  assert.equal(attachExamOwner({ score: 8 }, restoredOwner, scopeA).ownerUid, 'uid-A');
});

test('khôi phục phiên của A nhưng lúc nộp là B thì kết quả không thuộc B', () => {
  const restoredOwner = restoreExamSessionOwner({ ownerUid: 'uid-A' });
  assert.equal(restoredOwner, 'uid-A');
  const saved = attachExamOwner({ score: 8 }, restoredOwner, scopeWith(USER_B));
  assert.equal('ownerUid' in saved, false);
});

// ─── Case 6: Phiên cũ thiếu chủ ─────────────────────────────────────────────

test('phiên cũ thiếu ownerUid hoặc ownerUid không hợp lệ không được tự gán chủ', () => {
  assert.equal(restoreExamSessionOwner({ mode: 'exam', questions: [] }), '');
  assert.equal(restoreExamSessionOwner({ ownerUid: '' }), '');
  assert.equal(restoreExamSessionOwner({ ownerUid: 'guest' }), '');
  assert.equal(restoreExamSessionOwner({ ownerUid: null }), '');
  assert.equal(restoreExamSessionOwner({ ownerUid: {} }), '');
  assert.equal(restoreExamSessionOwner(null), '');

  // Dù A đang đăng nhập lúc khôi phục/nộp, phiên cũ thiếu chủ vẫn không được gán.
  const scopeA = scopeWith(USER_A);
  const restoredOwner = restoreExamSessionOwner({ mode: 'exam', questions: [] });
  assert.equal(restoredOwner, '');
  const ownership = resolveExamResultOwnership(restoredOwner, scopeA);
  assert.equal(ownership.ownerUid, '');
  assert.equal(ownership.status, 'guest-session-signed-in');
  assert.equal('ownerUid' in attachExamOwner({ score: 9 }, restoredOwner, scopeA), false);
});

// ─── Case 7: CERA chỉ đọc kết quả có chủ phù hợp ───────────────────────────

test('UID so khớp chính xác, phân biệt hoa thường; email chỉ chuẩn hóa trim + chữ thường', () => {
  assert.equal(normalizeOwnerUid(' uid-AbC '), 'uid-AbC');
  assert.equal(normalizeOwnerUid('uid-abc'), 'uid-abc');
  assert.notEqual(normalizeOwnerUid('UID-A'), normalizeOwnerUid('uid-a'));
  assert.equal(normalizeOwnerEmail('  A@Example.TEST '), 'a@example.test');
  assert.equal(getCeraLearnerIdentity(scopeWith(USER_A)).uid, 'uid-A');
  assert.equal(getCeraLearnerIdentity(scopeWith(USER_A)).email, 'a@example.test');
});

test('chỉ bản ghi có UID hợp lệ khớp phiên mới được đưa vào ngữ cảnh', () => {
  const identity = getCeraLearnerIdentity(scopeWith(USER_A));
  const history = [
    { tag: 'exact', ownerUid: 'uid-A' },
    { tag: 'legacy-userid', userId: 'uid-A' },
    { tag: 'with-matching-email', ownerUid: 'uid-A', userEmail: 'a@example.test' },
    { tag: 'other-account', ownerUid: 'uid-B' },
    { tag: 'case-diff', ownerUid: 'UID-A' },
    { tag: 'no-owner' },
    { tag: 'guest-owner', ownerUid: 'guest' },
    { tag: 'email-only', userEmail: 'a@example.test' },
    { tag: 'conflict-uid', ownerUid: 'uid-A', userId: 'uid-B' },
    { tag: 'conflict-uid-case', ownerUid: 'uid-A', uid: 'UID-A' },
    { tag: 'conflict-email', ownerUid: 'uid-A', userEmail: 'b@example.test' },
    { tag: 'conflict-two-emails', ownerUid: 'uid-A', userEmail: 'a@example.test', email: 'b@example.test' },
    null,
    'bad'
  ];
  const result = filterHistoryForLearner(history, identity).map(item => item.tag);
  assert.deepEqual(result, ['exact', 'legacy-userid', 'with-matching-email']);
});

test('khách không nhận lịch sử; danh tính thiếu UID hoặc chỉ có email cũng không nhận', () => {
  const history = [{ ownerUid: 'uid-A', userEmail: 'a@example.test' }];
  assert.deepEqual(filterHistoryForLearner(history, null), []);
  assert.deepEqual(filterHistoryForLearner(history, { uid: '', email: 'a@example.test' }), []);
  assert.deepEqual(filterHistoryForLearner(history, { uid: 'guest', email: '' }), []);

  // Bản ghi có UID đúng nhưng phiên không có email để đối chiếu email trên bản ghi → loại.
  assert.deepEqual(filterHistoryForLearner(history, { uid: 'uid-A', email: '' }), []);
  // Bản ghi chỉ có UID, phiên chỉ cần UID → hợp lệ.
  assert.equal(filterHistoryForLearner([{ ownerUid: 'uid-A' }], { uid: 'uid-A', email: '' }).length, 1);
});

// ─── Lịch sử cá nhân dùng chung cho giao diện và CERA ────────────────────────

test('lịch sử cá nhân cho giao diện: A chỉ thấy của A, B/khách không thấy, bỏ bản ghi vô chủ', () => {
  const history = [
    { tag: 'a-exact', ownerUid: 'uid-A', userEmail: 'a@example.test', pct: 90, timeSpent: 600 },
    { tag: 'a-legacy', uid: 'uid-A', pct: 80, timeSpent: 300 },
    { tag: 'a-case-diff', ownerUid: 'UID-A', pct: 70 },
    { tag: 'a-conflict', ownerUid: 'uid-A', userEmail: 'b@example.test', pct: 60 },
    { tag: 'a-email-only', userEmail: 'a@example.test', pct: 50 },
    { tag: 'b-exact', ownerUid: 'uid-B', pct: 85, timeSpent: 500 },
    { tag: 'unowned', pct: 40, timeSpent: 100 },
    { tag: 'guest-label', userId: 'guest', pct: 30 },
    null
  ].filter(Boolean);

  const forA = getPersonalExamHistory(history, scopeWith(USER_A));
  assert.deepEqual(forA.map(item => item.tag), ['a-exact', 'a-legacy']);
  // Cùng tập dữ liệu cho thống kê cá nhân (số bài, thời gian học).
  assert.equal(forA.length, 2);
  assert.equal(forA.reduce((sum, item) => sum + item.timeSpent, 0), 900);

  const forB = getPersonalExamHistory(history, scopeWith(USER_B));
  assert.deepEqual(forB.map(item => item.tag), ['b-exact']);

  // Khách (kể cả còn dữ liệu tài khoản cũ trong localStorage) không nhận gì.
  assert.deepEqual(getPersonalExamHistory(history, GUEST_SCOPE), []);
  assert.deepEqual(getPersonalExamHistory(history, null), []);
  assert.deepEqual(getPersonalExamHistory(history, { uid: '', email: 'a@example.test' }), []);
  assert.deepEqual(getPersonalExamHistory(history, { uid: 'guest', email: '' }), []);

  // Bản ghi vô chủ / mâu thuẫn không bao giờ vào lịch sử cá nhân.
  const unownedOnly = history.filter(item => ['unowned', 'guest-label', 'a-email-only', 'a-conflict'].includes(item.tag));
  assert.deepEqual(getPersonalExamHistory(unownedOnly, scopeWith(USER_A)), []);
  assert.deepEqual(getPersonalExamHistory(unownedOnly, scopeWith(USER_B)), []);
});

// ─── Khôi phục phiên thi theo chủ sở hữu ────────────────────────────────────

test('khôi phục phiên: A mở lại phiên của A; B hoặc khách không mở được phiên của A', () => {
  const savedA = { mode: 'exam', questions: [{ id: 1 }], ownerUid: 'uid-A', savedAt: Date.now() };

  const forA = resolveExamSessionRestore(savedA, scopeWith(USER_A));
  assert.deepEqual(forA, { allowed: true, reason: 'matched', ownerUid: 'uid-A', currentUid: 'uid-A' });
  assert.equal(isExamSessionActorCurrent('uid-A', scopeWith(USER_A)), true);

  const forB = resolveExamSessionRestore(savedA, scopeWith(USER_B));
  assert.equal(forB.allowed, false);
  assert.equal(forB.reason, 'account-mismatch');
  assert.equal(forB.ownerUid, 'uid-A');
  assert.equal(isExamSessionActorCurrent('uid-A', scopeWith(USER_B)), false);

  const forGuest = resolveExamSessionRestore(savedA, GUEST_SCOPE);
  assert.equal(forGuest.allowed, false);
  assert.equal(forGuest.reason, 'signed-out');
  assert.equal(forGuest.ownerUid, 'uid-A');

  const forCase = resolveExamSessionRestore(savedA, scopeWith(USER_CASE));
  assert.equal(forCase.allowed, false, 'UID khác hoa/thường không được coi là cùng chủ');
  assert.equal(forCase.reason, 'account-mismatch');
});

test('phiên cũ thiếu chủ hoặc ownerUid không đúng định dạng: KHÔNG khôi phục cho khách lẫn tài khoản', () => {
  const legacy = { mode: 'exam', questions: [{ id: 1 }], savedAt: Date.now() };

  // Bản lưu cũ không có trường ownerUid (hoặc giá trị không đúng định dạng mới).
  const legacyCases = [
    legacy,
    { ...legacy, ownerUid: 'guest' },
    { ...legacy, ownerUid: null },
    { ...legacy, ownerUid: {} },
    { ...legacy, ownerUid: 0 },
    { ...legacy, ownerUid: '   ' },
    null
  ];
  for (const saved of legacyCases) {
    assert.equal(classifyExamSessionOwner(saved).kind, 'legacy-unowned');
    assert.deepEqual(resolveExamSessionRestore(saved, GUEST_SCOPE), {
      allowed: false, reason: 'legacy-unowned', ownerUid: '', currentUid: ''
    });
    assert.deepEqual(resolveExamSessionRestore(saved, scopeWith(USER_A)), {
      allowed: false, reason: 'legacy-unowned', ownerUid: '', currentUid: 'uid-A'
    });
    assert.deepEqual(resolveExamSessionRestore(saved, scopeWith(USER_B)), {
      allowed: false, reason: 'legacy-unowned', ownerUid: '', currentUid: 'uid-B'
    });
  }

  // Phiên khách đang mở không khớp khi tài khoản A đăng nhập vào giữa phiên.
  assert.equal(isExamSessionActorCurrent('', GUEST_SCOPE), true);
  assert.equal(isExamSessionActorCurrent('', scopeWith(USER_A)), false);
  assert.equal(isExamSessionActorCurrent(undefined, scopeWith(USER_A)), false);
});

test('phiên khách MỚI (ownerUid: "" tường minh): khách mở được, tài khoản đăng nhập không mở được', () => {
  const newGuest = { mode: 'exam', questions: [{ id: 1 }], ownerUid: '', savedAt: Date.now() };
  assert.deepEqual(classifyExamSessionOwner(newGuest), { kind: 'guest', ownerUid: '' });
  assert.deepEqual(resolveExamSessionRestore(newGuest, GUEST_SCOPE), {
    allowed: true, reason: 'guest', ownerUid: '', currentUid: ''
  });
  assert.deepEqual(resolveExamSessionRestore(newGuest, scopeWith(USER_A)), {
    allowed: false, reason: 'guest-session-signed-in', ownerUid: '', currentUid: 'uid-A'
  });

  // Định dạng saveExamSession() hiện tại: có trường ownerUid, rỗng nếu khách.
  const savedByCurrentFormat = { mode: 'exam', questions: [{ id: 1 }], ownerUid: captureExamOwner(GUEST_SCOPE) || '' };
  assert.equal(classifyExamSessionOwner(savedByCurrentFormat).kind, 'guest');
  assert.equal(resolveExamSessionRestore(savedByCurrentFormat, GUEST_SCOPE).allowed, true);

  // Tài khoản: ownerUid hợp lệ phân loại là account, không lẫn với khách.
  assert.deepEqual(classifyExamSessionOwner({ ownerUid: 'uid-A' }), { kind: 'account', ownerUid: 'uid-A' });
  assert.equal(classifyExamSessionOwner({ ownerUid: 'guest' }).kind, 'legacy-unowned');
});

// ─── Nối UI với quy tắc chung & giữ nguyên quyền quản trị ────────────────────

test('màn lịch sử/thống kê cá nhân dùng getPersonalHistory và khôi phục phiên kiểm tra chủ', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  // Mọi nơi đọc lịch sử thi trong app.js phải đi qua getPersonalHistory().
  assert.equal((appSource.match(/DB\.getHistory\(\)/g) || []).length, 1);
  assert.match(appSource, /function getPersonalHistory\(\)\s*{\s*return getPersonalExamHistory\(DB\.getHistory\(\) \|\| \[\]\);/);
  assert.match(appSource, /function renderHistoryTab\(\)\s*{\s*const history = getPersonalHistory\(\);/);
  assert.match(appSource, /const examCount = getPersonalHistory\(\)\.length;/);
  for (const handler of ['showMoreHistory', 'toggleHistoryDetail', 'setHistorySort', 'toggleHistoryTopics']) {
    assert.match(appSource, new RegExp(`function ${handler}\\([^)]*\\)\\s*{[^}]*getPersonalHistory\\(\\)`));
  }
  assert.match(appSource, /const access = resolveExamSessionRestore\(saved\);/);
  assert.match(appSource, /access\.reason === 'legacy-unowned'\) showExamSessionNotice\(message\)/);
  assert.match(appSource, /function showExamSessionNotice\(message\)/);
  assert.match(appSource, /initAuthOwnershipWatch\(\);/);
});

test('thống kê hồ sơ cá nhân dùng chung tập lịch sử đã lọc; admin vẫn đọc toàn bộ lịch sử', () => {
  const navSource = readFileSync(new URL('../modules/navigation.js', import.meta.url), 'utf8');
  assert.equal((navSource.match(/DB\.getHistory\(\)/g) || []).length, 1);
  assert.match(navSource, /const history = getPersonalExamHistory\(DB\.getHistory\(\) \|\| \[\]\);/);

  const adminSource = readFileSync(new URL('../modules/adminDashboard.js', import.meta.url), 'utf8');
  assert.equal((adminSource.match(/DB\.getHistory\(\)/g) || []).length, 3, 'dashboard quản trị giữ nguyên nguồn lịch sử hệ thống');
  assert.doesNotMatch(adminSource, /getPersonalExamHistory|filterHistoryForLearner/, 'không áp bộ lọc cá nhân lên dashboard quản trị');
});
