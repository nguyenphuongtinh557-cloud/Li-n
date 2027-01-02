/**
 * Test xác minh mục tiêu "Luyện tập chương này" từ thẻ gợi ý CERA.
 * Chỉ dùng ngân hàng câu hỏi thật được truyền vào; không gọi AI/mạng/DOM.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CERA_CHAPTER_PRACTICE_MAX_QUESTIONS,
  isValidPracticeQuestion,
  resolveChapterPracticeTarget
} from '../modules/ceraChapterPractice.js';

const mkQ = (id, subjectId, chapter, extra = {}) => ({
  id,
  subjectId,
  chapter,
  q: `Câu hỏi ${id}?`,
  options: ['A', 'B', 'C', 'D'],
  correct: 0,
  difficulty: 1,
  ...extra
});

test('isValidPracticeQuestion chỉ nhận câu có đề, lựa chọn và đáp án hợp lệ', () => {
  assert.equal(isValidPracticeQuestion(mkQ(1, 'FT4488', 2)), true);
  assert.equal(isValidPracticeQuestion({ ...mkQ(2, 'FT4488', 2), options: ['A', 'B'], correct: 1 }), true);
  assert.equal(isValidPracticeQuestion(null), false);
  assert.equal(isValidPracticeQuestion('x'), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(3, 'FT4488', 2), q: '   ' }), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(4, 'FT4488', 2), options: ['A'] }), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(5, 'FT4488', 2), options: 'ABCD' }), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(6, 'FT4488', 2), correct: 4 }), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(7, 'FT4488', 2), correct: -1 }), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(8, 'FT4488', 2), correct: 1.5 }), false);
  assert.equal(isValidPracticeQuestion({ ...mkQ(9, 'FT4488', 2), invalid: true }), false);
});

test('resolveChapterPracticeTarget: đủ câu đúng môn + đúng chương → có nút, tối đa 10 câu', () => {
  const bank = [
    ...Array.from({ length: 14 }, (_, i) => mkQ(100 + i, 'FT4488', 2)),
    mkQ(201, 'FT4488', 3),          // khác chương
    mkQ(202, 'FT4457', 2),          // khác môn
    mkQ(203, 'FT4488', '2', { q: '' }), // câu lỗi
  ];
  const res = resolveChapterPracticeTarget({
    groupKey: 'FT4488||2', subjectId: 'FT4488', chapterTitle: 'Chương 2: Thu hoạch rau quả'
  }, { bank, subjectIds: ['FT4488', 'FT4457'] });
  assert.equal(res.ok, true);
  assert.equal(res.subjectId, 'FT4488');
  assert.equal(res.chapter, 2);
  assert.equal(res.chapterTitle, 'Chương 2: Thu hoạch rau quả');
  assert.equal(res.groupKey, 'FT4488||2');
  assert.equal(res.poolSize, 14);
  assert.equal(res.questionCount, Math.min(CERA_CHAPTER_PRACTICE_MAX_QUESTIONS, 14));
  assert.equal(res.questionCount, 10);
  assert.match(res.sourceNote, /ngân hàng thật/i);
  assert.match(res.sourceNote, /không tự tạo câu hỏi bằng AI/i);
  assert.ok(!('message' in res));
});

test('resolveChapterPracticeTarget suy ra số chương từ groupKey hoặc tiêu đề khi thiếu trường chapter', () => {
  const bank = [mkQ(1, 'FT4488', 2), mkQ(2, 'FT4488', 2)];
  const byGroup = resolveChapterPracticeTarget({
    groupKey: 'FT4488||2', subjectId: 'FT4488', chapterTitle: 'Chương 2: Thu hoạch rau quả'
  }, { bank, subjectIds: ['FT4488'] });
  assert.equal(byGroup.ok, true);
  assert.equal(byGroup.chapter, 2);

  const byTitle = resolveChapterPracticeTarget({
    subjectId: 'FT4488', chapterTitle: 'Chương 2: Thu hoạch rau quả'
  }, { bank, subjectIds: ['FT4488'] });
  assert.equal(byTitle.ok, true);
  assert.equal(byTitle.chapter, 2);

  // groupKey lệch môn thì không dùng số chương từ đó.
  const mismatch = resolveChapterPracticeTarget({
    groupKey: 'FT4457||2', subjectId: 'FT4488', chapterTitle: 'Chương 2: Thu hoạch rau quả'
  }, { bank, subjectIds: ['FT4488'] });
  assert.equal(mismatch.ok, true);
  assert.equal(mismatch.chapter, 2);
});

test('resolveChapterPracticeTarget từ chối khi thiếu môn/chương hoặc môn không còn trong danh mục', () => {
  const bank = [mkQ(1, 'FT4488', 2), mkQ(2, 'FT4488', 2)];
  for (const item of [null, undefined, {}, { subjectId: 'FT4488' }, { chapterTitle: 'Chương 2: X' }]) {
    const res = resolveChapterPracticeTarget(item, { bank, subjectIds: ['FT4488'] });
    assert.equal(res.ok, false);
    assert.ok(res.message.length > 0);
  }
  const notInCatalog = resolveChapterPracticeTarget({
    subjectId: 'FT9999', chapter: 2, chapterTitle: 'Chương 2'
  }, { bank, subjectIds: ['FT4488'] });
  assert.equal(notInCatalog.ok, false);
  assert.match(notInCatalog.message, /không còn trong danh mục môn học/i);
});

test('resolveChapterPracticeTarget báo thiếu câu khi ngân hàng không đủ (0 câu hoặc < 2 câu)', () => {
  const zero = resolveChapterPracticeTarget({
    groupKey: 'FT4488||9', subjectId: 'FT4488', chapter: 9, chapterTitle: 'Chương 9'
  }, { bank: [mkQ(1, 'FT4488', 2)], subjectIds: ['FT4488'] });
  assert.equal(zero.ok, false);
  assert.equal(zero.questionCount, undefined);
  assert.match(zero.message, /chưa đủ câu hỏi phù hợp/);
  assert.match(zero.message, /0 câu hỏi phù hợp/);
  assert.match(zero.message, /vẫn có thể mở học liệu/i);

  const one = resolveChapterPracticeTarget({
    subjectId: 'FT4488', chapter: 2, chapterTitle: 'Chương 2: Thu hoạch rau quả'
  }, { bank: [mkQ(1, 'FT4488', 2), mkQ(2, 'FT4488', 2, { invalid: true }), mkQ(3, 'FT4488', '2', { correct: 9 })], subjectIds: ['FT4488'] });
  assert.equal(one.ok, false);
  assert.match(one.message, /chưa đủ câu hỏi phù hợp/);
  assert.match(one.message, /chỉ có 1 câu/);
});

test('resolveChapterPracticeTarget: câu không ghi subjectId mặc định thuộc FT4468 (cùng quy ước DB)', () => {
  const legacy = [
    { id: 1, chapter: 1, q: 'Câu cũ 1?', options: ['A', 'B'], correct: 0 },
    { id: 2, chapter: '1', q: 'Câu cũ 2?', options: ['A', 'B'], correct: 1 }
  ];
  const ok = resolveChapterPracticeTarget({ subjectId: 'FT4468', chapter: 1, chapterTitle: 'Chương 1' }, { bank: legacy, subjectIds: ['FT4468'] });
  assert.equal(ok.ok, true);
  assert.equal(ok.questionCount, 2);
  assert.equal(ok.chapter, 1);

  const other = resolveChapterPracticeTarget({ subjectId: 'FT4488', chapter: 1, chapterTitle: 'Chương 1' }, { bank: legacy, subjectIds: ['FT4468', 'FT4488'] });
  assert.equal(other.ok, false);
  assert.match(other.message, /0 câu hỏi phù hợp/);
});

test('resolveChapterPracticeTarget không tự sinh câu khi ngân hàng rỗng hoặc thiếu context', () => {
  const noBank = resolveChapterPracticeTarget({ subjectId: 'FT4488', chapter: 2, chapterTitle: 'Chương 2' }, { subjectIds: ['FT4488'] });
  assert.equal(noBank.ok, false);
  assert.match(noBank.message, /0 câu hỏi phù hợp/);
  const noContext = resolveChapterPracticeTarget({ subjectId: 'FT4488', chapter: 2, chapterTitle: 'Chương 2' });
  assert.equal(noContext.ok, false);
  assert.match(noContext.message, /0 câu hỏi phù hợp/);
});
