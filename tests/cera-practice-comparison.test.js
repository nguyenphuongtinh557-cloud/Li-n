/**
 * Test so sánh lần luyện chương hiện tại với lần làm trước của cùng người học
 * trên cùng môn + cùng chương + cùng số câu (quy tắc cục bộ, không AI).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareChapterPracticeAttempts,
  getComparisonSubjectId
} from '../modules/ceraPracticeComparison.js';

const mkRecord = (over = {}) => ({
  id: 'r1',
  date: '2026-12-10T08:00:00.000Z',
  correct: 6,
  total: 10,
  pct: 60,
  chapterStats: { 2: { c: 6, t: 10 } },
  diffStats: { 1: { c: 2, t: 2 }, 2: { c: 2, t: 3 }, 3: { c: 2, t: 5 } },
  questionIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
  meta: {
    subjectId: 'FT4488',
    subjectCode: 'FT4488',
    total: 10,
    ceraPractice: { fromSuggestion: true, subjectId: 'FT4488', chapter: 2, chapterTitle: 'Chương 2: Thu hoạch rau quả' }
  },
  ownerUid: 'uid-A',
  ...over
});

test('getComparisonSubjectId đọc đúng môn từ meta, không suy đoán', () => {
  assert.equal(getComparisonSubjectId(mkRecord()), 'FT4488');
  assert.equal(getComparisonSubjectId({ meta: { subjectCode: 'ft4457' } }), 'FT4457');
  assert.equal(getComparisonSubjectId({ meta: { ceraPractice: { subjectId: 'FT4498' } } }), 'FT4498');
  assert.equal(getComparisonSubjectId({ meta: { subjectId: 'ALL' } }), 'ALL');
  assert.equal(getComparisonSubjectId({}), '');
  assert.equal(getComparisonSubjectId(null), '');
  assert.equal(getComparisonSubjectId('x'), '');
});

test('thiếu dữ liệu bắt buộc → status unavailable, display null', () => {
  const current = mkRecord();
  assert.equal(compareChapterPracticeAttempts({}).display, null);
  assert.equal(compareChapterPracticeAttempts({}).status, 'unavailable');
  assert.equal(compareChapterPracticeAttempts({ current }).display, null, 'thiếu chương → không hiển thị so sánh');
  const noSubjectRecord = mkRecord({ id: 'no-subject', meta: { total: 10, ceraPractice: { chapter: 2 } } });
  assert.equal(compareChapterPracticeAttempts({ current: noSubjectRecord, chapter: 2 }).display, null, 'thiếu môn → không hiển thị so sánh');
});

test('chưa có lần làm trước phù hợp → first-attempt, không bịa chênh lệch', () => {
  const current = mkRecord({ id: 'cur', correct: 8, pct: 80 });
  const history = [
    // Khác chủ
    mkRecord({ id: 'other-owner', ownerUid: 'uid-B', correct: 10, pct: 100, date: '2026-12-09T08:00:00.000Z' }),
    // Khác môn
    mkRecord({ id: 'other-subject', meta: { subjectId: 'FT4457', ceraPractice: { subjectId: 'FT4457', chapter: 2 } }, date: '2026-12-09T08:00:00.000Z' }),
    // Khác chương
    mkRecord({ id: 'other-chapter', chapterStats: { 3: { c: 10, t: 10 } }, meta: { subjectId: 'FT4488', ceraPractice: { subjectId: 'FT4488', chapter: 3 } }, date: '2026-12-09T08:00:00.000Z' }),
    // Khác số câu
    mkRecord({ id: 'other-total', total: 20, correct: 12, pct: 60, meta: { subjectId: 'FT4488', total: 20, ceraPractice: { subjectId: 'FT4488', chapter: 2 } }, date: '2026-12-09T08:00:00.000Z' }),
    // Chính là bản ghi hiện tại
    current,
  ];
  const res = compareChapterPracticeAttempts({ current, history, subjectId: 'FT4488', chapter: 2, chapterTitle: 'Chương 2: Thu hoạch rau quả' });
  assert.equal(res.status, 'first-attempt');
  assert.equal(res.previousCount, 0);
  assert.equal(res.display.tone, 'info');
  assert.equal(res.display.badge, 'Chưa có lần trước để so sánh');
  assert.equal(res.display.previousLine, 'Chưa có lần làm bài trước đó cho chương này.');
  assert.equal(res.display.deltaLine, '');
  assert.match(res.display.currentLine, /Lần này: 80% đúng \(8\/10 câu\)/);
  assert.ok(res.display.limits.length >= 5);
  assert.ok(res.display.limits.some(l => /không đủ căn cứ để khẳng định CERA/.test(l)));
  assert.ok(res.display.limits.some(l => /Chưa có lần làm trước phù hợp/.test(l)));
});

test('có lần trước cùng chủ + cùng môn + cùng chương + cùng số câu → comparable', () => {
  const current = mkRecord({
    id: 'cur', correct: 7, pct: 70, date: '2026-12-12T08:00:00.000Z', questionIds: ['a', 'b', 'c', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7']
  });
  const older = mkRecord({ id: 'prev-old', correct: 4, pct: 40, date: '2026-12-08T08:00:00.000Z' });
  const prev = mkRecord({ id: 'prev-new', correct: 6, pct: 60, date: '2026-12-10T08:00:00.000Z' });
  const otherOwner = mkRecord({ id: 'b', ownerUid: 'uid-B', correct: 10, pct: 100, date: '2026-12-11T08:00:00.000Z' });
  const res = compareChapterPracticeAttempts({
    current,
    history: [older, otherOwner, prev, current],
    subjectId: 'FT4488',
    chapter: 2,
    chapterTitle: 'Chương 2: Thu hoạch rau quả'
  });
  assert.equal(res.status, 'comparable');
  assert.equal(res.previousCount, 2);
  assert.equal(res.previousDate, prev.date);
  assert.equal(res.delta, 10);
  assert.equal(res.chapterTitle, 'Chương 2: Thu hoạch rau quả');
  assert.equal(res.display.tone, 'ok');
  assert.equal(res.display.badge, 'Đủ căn cứ so sánh tương đối');
  assert.equal(res.display.previousLine, 'Lần trước: 60% đúng (6/10 câu)');
  assert.equal(res.display.currentLine, 'Lần này: 70% đúng (7/10 câu)');
  assert.equal(res.display.deltaLine, 'Chênh lệch % đúng: +10');
  assert.match(res.display.conclusion, /cao hơn lần trước 10 điểm phần trăm/);
  assert.match(res.display.conclusion, /không khẳng định nguyên nhân đến từ CERA/);
  assert.equal(res.display.previousDifficultyLine, 'Độ khó lần trước: Dễ 2/2 · Trung bình 2/3 · Khó 2/5');
  assert.equal(res.display.currentDifficultyLine, 'Độ khó lần này: Dễ 2/2 · Trung bình 2/3 · Khó 2/5');
  assert.ok(res.display.notes.some(n => /Có 3 câu đã xuất hiện ở cả lần trước và lần này/.test(n)));
  assert.ok(res.display.limits.length >= 6);
  assert.ok(res.display.limits.some(l => /chỉ tương đồng tương đối/.test(l)));
  assert.ok(res.display.limits.some(l => /Có 2 lần làm trước/.test(l)));
});

test('giảm điểm, bằng điểm, không lặp câu, thiếu danh sách câu hỏi đều diễn đạt đúng', () => {
  const lowerCur = mkRecord({ id: 'cur-low', correct: 2, pct: 20, questionIds: ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 'z10'] });
  const prev = mkRecord({ id: 'prev', correct: 6, pct: 60 });
  const low = compareChapterPracticeAttempts({ current: lowerCur, history: [prev], subjectId: 'FT4488', chapter: 2 });
  assert.equal(low.status, 'comparable');
  assert.equal(low.delta, -40);
  assert.equal(low.display.deltaLine, 'Chênh lệch % đúng: −40');
  assert.match(low.display.conclusion, /thấp hơn lần trước 40 điểm phần trăm/);
  assert.ok(low.display.notes.some(n => /Không thấy câu hỏi nào trùng/.test(n)));

  const equalCur = mkRecord({ id: 'cur-eq', correct: 6, pct: 60, date: '2026-12-13T08:00:00.000Z' });
  const eq = compareChapterPracticeAttempts({ current: equalCur, history: [prev], subjectId: 'FT4488', chapter: 2 });
  assert.equal(eq.delta, 0);
  assert.equal(eq.display.deltaLine, 'Chênh lệch % đúng: 0');
  assert.match(eq.display.conclusion, /tỉ lệ đúng bằng nhau/);

  const noIdsCur = mkRecord({ id: 'cur-noids', questionIds: undefined });
  const noIdsPrev = mkRecord({ id: 'prev-noids', questionIds: undefined, date: '2026-12-01T08:00:00.000Z' });
  const noIds = compareChapterPracticeAttempts({ current: noIdsCur, history: [noIdsPrev], subjectId: 'FT4488', chapter: 2 });
  assert.ok(noIds.display.notes.some(n => /Không đủ danh sách câu hỏi/.test(n)));
});

test('nhận diện lần trước qua chapterStats khi bản ghi cũ thiếu meta.ceraPractice', () => {
  const current = mkRecord({ id: 'cur' });
  const legacyPrev = mkRecord({
    id: 'legacy',
    date: '2026-12-05T08:00:00.000Z',
    meta: { subjectId: 'FT4488', total: 10, review: { chapter: 2 } },
    correct: 5,
    pct: 50
  });
  const res = compareChapterPracticeAttempts({ current, history: [legacyPrev], subjectId: 'FT4488', chapter: '2' });
  assert.equal(res.status, 'comparable');
  assert.equal(res.previousDate, legacyPrev.date);
  assert.equal(res.delta, 10);
});

test('pct thiếu thì tính từ correct/total; delta làm tròn 1 chữ số thập phân', () => {
  const current = mkRecord({ id: 'cur', correct: 2, total: 3, pct: undefined, chapterStats: { 2: { c: 2, t: 3 } }, meta: { subjectId: 'FT4488', ceraPractice: { subjectId: 'FT4488', chapter: 2 } } });
  const prev = mkRecord({ id: 'prev', correct: 1, total: 3, pct: undefined, date: '2026-12-01T08:00:00.000Z', chapterStats: { 2: { c: 1, t: 3 } }, meta: { subjectId: 'FT4488', ceraPractice: { subjectId: 'FT4488', chapter: 2 } } });
  const res = compareChapterPracticeAttempts({ current, history: [prev], subjectId: 'FT4488', chapter: 2 });
  assert.equal(res.status, 'comparable');
  // 67% - 33% = 34
  assert.equal(res.delta, 34);
  assert.equal(res.display.previousLine, 'Lần trước: 33% đúng (1/3 câu)');
  assert.equal(res.display.currentLine, 'Lần này: 67% đúng (2/3 câu)');
});

test('module thuần: không phụ thuộc DOM/localStorage/mạng và không dùng AI', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = readFileSync(new URL('../modules/ceraPracticeComparison.js', import.meta.url), 'utf8');
  const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|document|window\.)\b/);
  assert.doesNotMatch(src, /OpenAI|Gemini|ai-proxy|ceraChat/);
});
