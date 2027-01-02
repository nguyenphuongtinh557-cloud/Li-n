/**
 * Test đơn vị cho mô-đun phân tích năng lực học tập (modules/ceraLearningAnalyzer.js).
 *
 * Toàn bộ dữ liệu là dữ liệu giả; module thuần nên không cần trình duyệt/mạng.
 * Phủ các quy tắc bắt buộc của Bước 2b:
 *   1. Nhiều lỗi ở một chương → ưu tiên chương đó khi đủ dữ liệu.
 *   2. Tỷ lệ đúng/sai tính theo số câu thực tế khi các bài khác số câu.
 *   3. Bài thi đơn lẻ không bị kết luận quá mức.
 *   4. Không có lịch sử → trạng thái chưa đủ dữ liệu.
 *   5. Bản ghi lỗi/trùng/thiếu dữ liệu được xử lý rõ ràng.
 *   6. Tài khoản A không nhận kết quả của B.
 *   7. Khách không nhận dữ liệu cá nhân.
 *   8. Xu hướng chỉ được kết luận khi các lần làm bài đủ khả năng so sánh.
 *   9. Câu hỏi thường không kích hoạt phân tích.
 *  10. Gợi ý ôn tập chỉ tham chiếu chương/bài có thật trong danh mục.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeLearning,
  isLearningAnalysisQuery,
  formatLearningAnalysisContext,
  formatLearningInsufficientReply,
  CERA_LEARNING_THRESHOLDS
} from '../modules/ceraLearningAnalyzer.js';

const USER_A = { uid: 'uid-A', email: 'a@example.test', name: 'Bạn A' };
const USER_B = { uid: 'uid-B', email: 'b@example.test', name: 'Bạn B' };

// Danh mục giả: có chương/bài published lẫn draft để kiểm tra chỉ trỏ học liệu thật.
const CATALOG = {
  MON1: {
    id: 'MON1',
    code: 'MON1',
    name: 'Môn giả 1',
    chapters: [
      {
        id: 'ch1',
        order: 0,
        title: 'Chương 1: Mở đầu',
        lessons: [
          { id: 'l1d', title: 'Bài 1.1 nháp', status: 'draft' },
          { id: 'l1', title: 'Bài 1.2 thật', status: 'published' }
        ]
      },
      {
        id: 'ch2',
        order: 1,
        title: 'Chương 2: Trọng tâm',
        lessons: [
          { id: 'l2d', title: 'Bài 2.1 nháp', status: 'draft' },
          { id: 'l2', title: 'Bài 2.2 thật', status: 'published' }
        ]
      },
      {
        id: 'ch3',
        order: 2,
        title: 'Chương 3: Chưa có bài',
        lessons: [{ id: 'l3d', title: 'Bài 3.1 nháp', status: 'draft' }]
      },
      {
        id: 'ch4',
        order: 3,
        title: 'Chương 4: Ổn định',
        lessons: [{ id: 'l4', title: 'Bài 4.1', status: 'published' }]
      }
    ]
  },
  MON2: {
    id: 'MON2',
    code: 'MON2',
    name: 'Môn giả 2',
    chapters: [{ id: 'm2c1', order: 0, title: 'Chương 1: Khác', lessons: [{ id: 'm2l1', title: 'Bài M2.1', status: 'published' }] }]
  },
  MON3: { id: 'MON3', code: 'MON3', name: 'Môn giả 3', chapters: [] }
};

/**
 * Tạo bản ghi lịch sử giả. `chapters` là mảng [khóa chương, số đúng, tổng câu].
 */
function makeRecord({
  id,
  date,
  ownerUid = 'uid-A',
  subjectId = 'MON1',
  chapters = [],
  total,
  correct,
  omitChapterStats = false,
  metaExtra = {},
  extraFields = {}
} = {}) {
  const chapterStats = {};
  for (const [key, c, t] of chapters) chapterStats[key] = { c, t };
  const computedTotal = total ?? chapters.reduce((sum, [, , t]) => sum + t, 0);
  const computedCorrect = correct ?? chapters.reduce((sum, [, c]) => sum + c, 0);
  const meta = { ...metaExtra };
  if (subjectId) {
    meta.subjectId = subjectId;
    meta.subjectCode = subjectId;
  }
  const record = {
    id,
    date,
    score: computedTotal ? Math.round((computedCorrect / computedTotal) * 100) / 10 : 0,
    correct: computedCorrect,
    total: computedTotal,
    pct: computedTotal ? Math.round((computedCorrect / computedTotal) * 100) : 0,
    timeSpent: 600,
    isPassed: computedTotal ? computedCorrect / computedTotal >= 0.7 : false,
    diffStats: {},
    meta
  };
  if (!omitChapterStats) record.chapterStats = chapterStats;
  // ownerUid: null = bản ghi vô chủ (không có trường); chuỗi = ghi đúng giá trị.
  if (ownerUid !== null) record.ownerUid = ownerUid;
  return { ...record, ...extraFields };
}

// Bộ dữ liệu giả A: thành thạo chương 1, yếu chương 2, ổn định chương 4 qua 3 bài.
function weakChapterHistory() {
  const shape = [[1, 7, 8], [2, 2, 8], [4, 4, 4]];
  return [1, 2, 3].map(i => makeRecord({
    id: `A-${i}`,
    date: `2026-12-0${i}T08:00:00.000Z`,
    chapters: shape
  }));
}

// ─── 1. Ưu tiên chương nhiều lỗi khi đủ dữ liệu ─────────────────────────────

test('nhiều lỗi chương 2 qua nhiều bài → chương 2 đứng đầu ưu tiên khi đủ dữ liệu', () => {
  const result = analyzeLearning({
    history: weakChapterHistory(),
    identity: USER_A,
    catalog: CATALOG
  });

  assert.equal(result.status, 'sufficient');
  assert.equal(result.quality.validExams, 3);
  assert.equal(result.overall.exams, 3);
  assert.equal(result.overall.questions, 60);
  assert.equal(result.overall.correct, 39);
  assert.equal(result.overall.accuracyPct, 65);
  assert.equal(result.overall.confidence, 'medium');

  const ch2 = result.groups.find(group => group.chapterKey === '2');
  assert.equal(ch2.correct, 6);
  assert.equal(ch2.attempts, 24);
  assert.equal(ch2.wrong, 18);
  assert.equal(ch2.accuracyPct, 25);
  assert.equal(ch2.status, 'weak');
  assert.equal(ch2.confidence, 'high', '3 bài × 8 câu = 24 câu, đủ căn cứ mức cao');
  assert.equal(ch2.tentative, false);

  const ch1 = result.groups.find(group => group.chapterKey === '1');
  assert.equal(ch1.accuracyPct, 87.5);
  assert.equal(ch1.status, 'strong');

  assert.equal(result.recommendations.length, 1, 'chỉ nhóm yếu/cần lưu ý mới vào ưu tiên');
  const top = result.recommendations[0];
  assert.equal(top.rank, 1);
  assert.equal(top.groupKey, 'MON1||2');
  assert.equal(top.label, 'MON1 · Chương 2: Trọng tâm');
  assert.equal(top.status, 'weak');
  assert.equal(top.confidence, 'high');
  assert.equal(top.tentative, false);
  assert.equal(top.correct, 6);
  assert.equal(top.attempts, 24);
  assert.equal(top.wrong, 18);
  assert.equal(top.accuracyPct, 25);
  assert.equal(top.exams, 3);
  assert.match(top.reason, /Sai 18\/24 câu \(25% đúng\) qua 3 bài/);
  assert.match(top.reason, /đủ căn cứ ở mức cao/);
});

// ─── 2. Tỷ lệ theo số câu thực tế ───────────────────────────────────────────

test('tỷ lệ đúng tính theo tổng câu thực tế khi các bài khác số câu (không lấy trung bình %)', () => {
  const history = [
    makeRecord({ id: 'T1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 8, 10]] }), // 80%
    makeRecord({ id: 'T2', date: '2026-12-02T08:00:00.000Z', chapters: [[1, 12, 30]] }) // 40%
  ];
  const result = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });
  const group = result.groups.find(item => item.chapterKey === '1');

  // Trung bình % các bài sẽ là (80 + 40) / 2 = 60% — sai. Đúng phải là 20/40 = 50%.
  assert.equal(group.correct, 20);
  assert.equal(group.attempts, 40);
  assert.equal(group.wrong, 20);
  assert.equal(group.accuracy, 0.5);
  assert.equal(group.accuracyPct, 50);
  assert.equal(group.wrongRatePct, 50);
  assert.equal(group.exams, 2);
  assert.equal(group.confidence, 'medium');

  assert.equal(result.overall.questions, 40);
  assert.equal(result.overall.correct, 20);
  assert.equal(result.overall.wrong, 20);
  assert.equal(result.overall.accuracyPct, 50);
});

// ─── 3. Bài thi đơn lẻ không kết luận quá mức ───────────────────────────────

test('bài thi đơn lẻ chỉ cho nhận xét sơ bộ, đánh dấu tentative và không kết luận xu hướng', () => {
  const history = [
    makeRecord({
      id: 'S1',
      date: '2026-12-10T08:00:00.000Z',
      chapters: [[1, 3, 10], [2, 0, 4]]
    })
  ];
  const result = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });

  assert.equal(result.status, 'limited');
  assert.equal(result.reason, 'few-exams');
  assert.equal(result.overall.exams, 1);
  assert.equal(result.overall.confidence, 'low');
  assert.equal(result.overall.questions, 14);
  assert.equal(result.overall.correct, 3);
  assert.equal(result.overall.accuracyPct, 21.4);

  const ch1 = result.groups.find(group => group.chapterKey === '1');
  assert.equal(ch1.status, 'weak');
  assert.equal(ch1.confidence, 'low');
  assert.equal(ch1.tentative, true, 'mới 1 lần làm phải được đánh dấu là dấu hiệu, không phải kết luận chắc');

  // Chương chỉ có 4 câu (dưới ngưỡng 5 câu) dù sai hết vẫn "chưa đủ dữ liệu".
  const ch2 = result.groups.find(group => group.chapterKey === '2');
  assert.equal(ch2.attempts, 4);
  assert.equal(ch2.status, 'insufficient');
  assert.equal(ch2.needsReview, false);
  assert.equal(result.recommendations.some(item => item.groupKey === 'MON1||2'), false);

  assert.equal(result.recommendations.length, 1);
  const top = result.recommendations[0];
  assert.equal(top.groupKey, 'MON1||1');
  assert.equal(top.tentative, true);
  assert.equal(top.confidence, 'low');
  assert.match(top.reason, /mới có 1 lần làm nên cần thêm bài để xác nhận/);

  assert.equal(result.trend.status, 'insufficient-data');
  assert.equal(result.trend.requiredExams, CERA_LEARNING_THRESHOLDS.minExamsForTrend);
  assert.match(result.trend.reason, /cần ít nhất 3 lần làm/);
  assert.ok(result.limitations.some(line => /Chưa đủ căn cứ kết luận xu hướng/.test(line)));
  assert.ok(result.limitations.some(line => /chỉ là dấu hiệu ban đầu/.test(line)));

  const context = formatLearningAnalysisContext(result);
  assert.match(context, /ít dữ liệu \(chỉ nhận xét sơ bộ\)/);
  assert.match(context, /mới ít dữ liệu, cần thêm bài để xác nhận/);
  assert.match(context, /chưa đủ dữ liệu \(mới 4 câu\)/);
  assert.match(context, /Xu hướng: chưa kết luận/);
});

// ─── 4. Không có lịch sử → chưa đủ dữ liệu ──────────────────────────────────

test('không có lịch sử hoặc lịch sử rỗng → chưa đủ dữ liệu, không bịa nhận định', () => {
  for (const history of [[], undefined, null, 'not-an-array']) {
    const result = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });
    assert.equal(result.status, 'insufficient');
    assert.equal(result.reason, 'no-valid-exams');
    assert.equal(result.isGuest, false);
    assert.equal(result.quality.validExams, 0);
    assert.equal(result.overall.exams, 0);
    assert.equal(result.overall.accuracyPct, null);
    assert.equal(result.overall.confidence, 'none');
    assert.deepEqual(result.groups, []);
    assert.deepEqual(result.recommendations, []);
    assert.equal(result.trend.status, 'insufficient-data');
    assert.equal(result.trend.deltaPts, null);

    const context = formatLearningAnalysisContext(result);
    assert.match(context, /CHƯA ĐỦ DỮ LIỆU/);
    assert.match(context, /làm ít nhất 1 bài thi thử/);
    assert.match(context, /không suy đoán theo câu hỏi hay khái niệm/);
    assert.doesNotMatch(context, /Ưu tiên ôn \(/);
  }

  const reply = formatLearningInsufficientReply(
    analyzeLearning({ history: [], identity: USER_A, catalog: CATALOG })
  );
  assert.match(reply, /chưa có bài làm hợp lệ nào/);
  assert.match(reply, /làm thử ít nhất một bài thi thử/);
});

// ─── 5. Bản ghi lỗi / trùng / thiếu dữ liệu ─────────────────────────────────

test('bản ghi lỗi, trùng lặp và thiếu chapterStats được loại/ghi nhận rõ ràng', () => {
  const validA = makeRecord({ id: 'V1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 6, 10]] });
  const history = [
    validA,
    { ...validA }, // trùng id
    makeRecord({ id: 'V1-COPY', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 6, 10]] }), // khác id nhưng trùng nội dung/thời điểm
    null,
    'rác',
    makeRecord({ id: 'BAD-DATE', date: 'không-phải-ngày', chapters: [[1, 5, 10]] }),
    makeRecord({ id: 'BAD-TOTAL', date: '2026-12-02T08:00:00.000Z', chapters: [], total: 0, correct: 0 }),
    makeRecord({ id: 'BAD-CORRECT', date: '2026-12-02T08:00:00.000Z', chapters: [], total: 10, correct: 11 }),
    // chapterStats lệch tổng bài (2/5 so với total 10) → dữ liệu hỏng, bỏ cả bản ghi
    makeRecord({ id: 'MISMATCH', date: '2026-12-02T08:00:00.000Z', chapters: [[1, 2, 5]], total: 10, correct: 2 }),
    // thiếu chapterStats: vẫn tính cho tổng thể nhưng không gom theo chương
    { id: 'NO-CHAPTERS', date: '2026-12-02T08:00:00.000Z', correct: 8, total: 10, meta: { total: 10 }, ownerUid: 'uid-A' },
    // có 1 mục chương lỗi (t = 0) cạnh các mục hợp lệ → chỉ bỏ mục lỗi
    makeRecord({
      id: 'PARTIAL',
      date: '2026-12-03T08:00:00.000Z',
      chapters: [[1, 5, 8], [2, 4, 4], [9, 0, 0]]
    })
  ];

  const result = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });
  assert.equal(result.quality.recordsProvided, history.length);
  assert.equal(result.quality.validExams, 3, 'chỉ còn V1, NO-CHAPTERS, PARTIAL');
  assert.equal(result.quality.duplicatesRemoved, 2);
  // null và 'rác' bị bộ lọc chủ sở hữu loại trước (không phải object).
  assert.equal(result.quality.excludedByOwnership, 2);
  assert.equal(result.quality.invalidRecords, 4);
  assert.deepEqual(result.quality.invalidReasons, {
    invalidDate: 1,
    invalidResult: 2,
    chapterStatsMismatch: 1
  });
  assert.equal(result.quality.invalidChapterEntries, 1);
  assert.equal(result.quality.recordsWithoutChapterData, 1);

  assert.equal(result.overall.exams, 3);
  assert.equal(result.overall.questions, 32);
  assert.equal(result.overall.correct, 23);
  assert.equal(result.overall.accuracyPct, 71.9);

  // V1 (6/10) + PARTIAL (5/8) = 11/18; mục chương lỗi của PARTIAL không được cộng.
  const ch1 = result.groups.find(group => group.chapterKey === '1');
  assert.equal(ch1.correct, 11);
  assert.equal(ch1.attempts, 18);
  assert.equal(ch1.accuracyPct, 61.1);
  assert.equal(ch1.exams, 2);
  assert.equal(result.groups.some(group => group.chapterKey === '9'), false);
  const ch2 = result.groups.find(group => group.chapterKey === '2');
  assert.equal(ch2.correct, 4);
  assert.equal(ch2.attempts, 4);
  assert.equal(ch2.status, 'insufficient');

  // Bản ghi trùng/lỗi không làm sai tổng thể; số liệu bỏ qua được ghi vào ngữ cảnh.
  const context = formatLearningAnalysisContext(result);
  assert.match(context, /3 bài hợp lệ/);
  assert.match(context, /2 bản ghi trùng/);
  assert.match(context, /4 bản ghi lỗi/);
  assert.match(context, /1 mục chương lỗi/);
  assert.match(context, /1 bài làm chưa ghi môn học/);
});

test('bản ghi chỉ có lỗi/trùng → chưa đủ dữ liệu, nêu rõ số đã bỏ qua; còn 1 bài thì chỉ nhận xét sơ bộ', () => {
  const good = makeRecord({ id: 'X', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 6, 10]] });
  // Còn đúng 1 bài hợp lệ sau khi bỏ trùng + lỗi → 'limited', không phải 'insufficient'.
  const oneValid = analyzeLearning({
    history: [{ ...good }, { ...good }, { ownerUid: 'uid-A', date: 'bad', total: 10, correct: 5 }],
    identity: USER_A,
    catalog: CATALOG
  });
  assert.equal(oneValid.status, 'limited');
  assert.equal(oneValid.quality.validExams, 1, 'bản gốc vẫn hợp lệ nên còn 1 bài');
  assert.equal(oneValid.quality.duplicatesRemoved, 1);
  assert.equal(oneValid.quality.invalidRecords, 1);

  // Chỉ có bản ghi lỗi → 'insufficient' và câu trả lời nêu rõ đã bỏ qua.
  const onlyBad = analyzeLearning({
    history: [
      { ownerUid: 'uid-A', date: 'bad', total: 10, correct: 5 },
      { ownerUid: 'uid-A', date: '2026-12-02T08:00:00.000Z', total: 10, correct: 12 }
    ],
    identity: USER_A,
    catalog: CATALOG
  });
  assert.equal(onlyBad.status, 'insufficient');
  assert.equal(onlyBad.quality.validExams, 0);
  assert.equal(onlyBad.quality.invalidRecords, 2);
  assert.equal(onlyBad.quality.duplicatesRemoved, 0);
  const reply = formatLearningInsufficientReply(onlyBad);
  assert.match(reply, /chưa có bài làm hợp lệ nào/);
  assert.match(reply, /đã bỏ qua 2 bản ghi lỗi/);
  const onlyBadContext = formatLearningAnalysisContext(onlyBad);
  assert.match(onlyBadContext, /đã loại 2 bản ghi lỗi/);
});

// ─── 6. Tài khoản A không nhận kết quả của B ────────────────────────────────

test('tài khoản A chỉ nhận bài của A; bản ghi của B, vô chủ, sai hoa/thường hay mâu thuẫn đều bị loại', () => {
  const history = [
    makeRecord({ id: 'A-1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 9, 10]] }),
    makeRecord({ id: 'B-1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[1, 1, 10]] }),
    makeRecord({ id: 'UNOWNED', date: '2026-12-03T08:00:00.000Z', ownerUid: null, chapters: [[1, 0, 10]] }),
    makeRecord({ id: 'GUEST-LABEL', date: '2026-12-04T08:00:00.000Z', ownerUid: 'guest', chapters: [[1, 0, 10]] }),
    makeRecord({ id: 'CASE', date: '2026-12-05T08:00:00.000Z', ownerUid: 'UID-A', chapters: [[1, 0, 10]] }),
    makeRecord({ id: 'CONFLICT', date: '2026-12-06T08:00:00.000Z', ownerUid: 'uid-A', extraFields: { userEmail: 'b@example.test' }, chapters: [[1, 0, 10]] })
  ];
  const forA = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });
  assert.equal(forA.quality.recordsProvided, history.length);
  assert.equal(forA.quality.excludedByOwnership, 5);
  assert.equal(forA.quality.validExams, 1);
  assert.equal(forA.overall.exams, 1);
  assert.equal(forA.overall.questions, 10);
  assert.equal(forA.overall.correct, 9);
  assert.equal(forA.overall.accuracyPct, 90);
  assert.equal(forA.groups.length, 1);
  assert.equal(forA.groups[0].correct, 9);
  assert.equal(forA.groups[0].attempts, 10);

  const forB = analyzeLearning({ history, identity: USER_B, catalog: CATALOG });
  assert.equal(forB.overall.exams, 1);
  assert.equal(forB.overall.questions, 10);
  assert.equal(forB.overall.correct, 1);
  assert.equal(forB.overall.accuracyPct, 10);
  assert.equal(forB.groups[0].correct, 1);
  assert.equal(forB.groups[0].attempts, 10);
});

// ─── 7. Khách không nhận dữ liệu cá nhân ────────────────────────────────────

test('khách không nhận lịch sử của bất kỳ ai, kể cả bản ghi vô chủ hay nhãn guest', () => {
  const history = [
    makeRecord({ id: 'A-1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 9, 10]] }),
    makeRecord({ id: 'B-1', date: '2026-12-02T08:00:00.000Z', ownerUid: 'uid-B', chapters: [[2, 0, 10]] }),
    makeRecord({ id: 'UNOWNED', date: '2026-12-03T08:00:00.000Z', ownerUid: null, chapters: [[2, 0, 10]] }),
    makeRecord({ id: 'GUEST-LABEL', date: '2026-12-04T08:00:00.000Z', ownerUid: 'guest', chapters: [[2, 0, 10]] })
  ];
  for (const identity of [null, undefined, {}, { uid: '' }, { uid: 'guest' }, { email: 'a@example.test' }]) {
    const result = analyzeLearning({ history, identity, catalog: CATALOG });
    assert.equal(result.isGuest, true);
    assert.equal(result.status, 'insufficient');
    assert.equal(result.reason, 'guest-no-personal-history');
    assert.equal(result.quality.validExams, 0);
    assert.equal(result.quality.excludedByOwnership, history.length);
    assert.equal(result.overall.exams, 0);
    assert.equal(result.overall.accuracyPct, null);
    assert.deepEqual(result.groups, []);
    assert.deepEqual(result.recommendations, []);

    const context = formatLearningAnalysisContext(result);
    assert.match(context, /CHƯA ĐỦ DỮ LIỆU/);
    assert.match(context, /chưa đăng nhập nên không dùng lịch sử cá nhân nào/);
    assert.doesNotMatch(context, /MON1|Chương 1|90%|A-1|uid-A|uid-B|a@example\.test/);

    const reply = formatLearningInsufficientReply(result);
    assert.match(reply, /chế độ khách/);
    assert.match(reply, /làm thử ít nhất một bài/);
  }
});

// ─── 8. Xu hướng chỉ khi đủ khả năng so sánh ───────────────────────────────

test('xu hướng cần >= 3 lần làm trong cùng một môn; phát hiện tiến bộ và không trộn bài thiếu môn', () => {
  // 3 bài môn MON1: 40% → 60% → 80%: bài gần nhất (80%) so với 1 bài trước (60%) = +20 điểm %.
  const improving = [4, 6, 8].map((correct, index) => makeRecord({
    id: `I-${index}`,
    date: `2026-12-0${index + 1}T08:00:00.000Z`,
    chapters: [[1, correct, 10]]
  }));
  const result = analyzeLearning({ history: improving, identity: USER_A, catalog: CATALOG });
  assert.equal(result.trend.status, 'improving');
  assert.equal(result.trend.scopeKey, 'MON1');
  assert.equal(result.trend.scopeLabel, 'MON1 · Môn giả 1');
  assert.equal(result.trend.exams, 3);
  assert.equal(result.trend.comparedExams, 1);
  assert.equal(result.trend.earlierAvgPct, 60);
  assert.equal(result.trend.recentAvgPct, 80);
  assert.equal(result.trend.deltaPts, 20);
  assert.equal(result.trend.confidence, 'low');
  assert.equal(result.trend.requiredExams, 3);
  const context = formatLearningAnalysisContext(result);
  assert.match(context, /Xu hướng \(MON1 · Môn giả 1\): 1 bài gần nhất TB 80% so với 1 bài trước đó TB 60%/);
  assert.match(context, /\+20 điểm %: có dấu hiệu tiến bộ/);

  // 6 bài: cửa sổ so sánh 3 bài gần nhất với 3 bài trước đó.
  const stable = [5, 5, 5, 5, 6, 6].map((correct, index) => makeRecord({
    id: `S-${index}`,
    date: `2026-12-0${index + 1}T08:00:00.000Z`,
    chapters: [[1, correct, 10]]
  }));
  const stableResult = analyzeLearning({ history: stable, identity: USER_A, catalog: CATALOG });
  assert.equal(stableResult.trend.exams, 6);
  assert.equal(stableResult.trend.comparedExams, 3);
  assert.equal(stableResult.trend.earlierAvgPct, 50);
  assert.equal(stableResult.trend.recentAvgPct, 56.7, 'TB 3 bài gần nhất (50%, 60%, 60%)');
  assert.equal(stableResult.trend.deltaPts, 6.7);
  assert.equal(stableResult.trend.status, 'improving');
  assert.equal(stableResult.trend.confidence, 'high');

  const flat = [5, 5, 5, 5, 5, 5].map((correct, index) => makeRecord({
    id: `F-${index}`,
    date: `2026-12-0${index + 1}T08:00:00.000Z`,
    chapters: [[1, correct, 10]]
  }));
  const flatResult = analyzeLearning({ history: flat, identity: USER_A, catalog: CATALOG });
  assert.equal(flatResult.trend.deltaPts, 0);
  assert.equal(flatResult.trend.status, 'stable');
  assert.equal(flatResult.trend.confidence, 'high');

  // 2 bài cùng môn + 2 bài không ghi môn: không được gộp chung để kết luận xu hướng.
  const mixed = [
    makeRecord({ id: 'M-1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 4, 10]] }),
    makeRecord({ id: 'M-2', date: '2026-12-02T08:00:00.000Z', chapters: [[1, 8, 10]] }),
    makeRecord({ id: 'U-1', date: '2026-12-03T08:00:00.000Z', subjectId: '', chapters: [[1, 2, 10]] }),
    makeRecord({ id: 'U-2', date: '2026-12-04T08:00:00.000Z', subjectId: '', chapters: [[1, 9, 10]] })
  ];
  const mixedResult = analyzeLearning({ history: mixed, identity: USER_A, catalog: CATALOG });
  assert.equal(mixedResult.trend.status, 'insufficient-data');
  assert.equal(mixedResult.trend.scopeKey, null);
  assert.equal(mixedResult.trend.maxComparableExams, 2);
  assert.match(mixedResult.trend.reason, /cần ít nhất 3 lần làm bài trong cùng một môn/);
  assert.match(mixedResult.trend.reason, /các bài chưa ghi môn học không được gộp để so sánh/);
  assert.equal(mixedResult.trend.deltaPts, null);
});

// ─── 9. Câu hỏi thường không kích hoạt phân tích ────────────────────────────

test('isLearningAnalysisQuery chỉ nhận câu hỏi về việc học của chính người học', () => {
  const shouldMatch = [
    'Phân tích điểm yếu của tôi đi',
    'Mình đang yếu chương nào?',
    'Tôi thường sai phần nào nhất?',
    'Nên ôn gì trước khi thi?',
    'Cho mình biết nên ôn chương nào trước',
    'Kết quả học tập của tôi thế nào?',
    'Dạo này tôi có tiến bộ không?',
    'Tôi có tiến bộ hơn không?',
    'Đánh giá năng lực học tập của mình giúp tớ',
    'Xem lại quá trình học của tôi',
    'Học lực của em dạo này ra sao?',
    'Tình hình học tập của mình hiện tại thế nào',
    'Mình bị mất gốc phần nào?',
    'Tôi hay sai kiến thức gì?',
    'Kết quả làm bài của tôi có cải thiện chưa?'
  ];
  for (const query of shouldMatch) {
    assert.equal(isLearningAnalysisQuery(query), true, `phải kích hoạt: ${query}`);
  }

  const shouldNotMatch = [
    'xin chào bạn',
    'Xem lịch sử làm bài của tôi',
    'xem kết quả làm bài của tôi thế nào',
    'Điểm yếu của phương pháp tiệt trùng UHT là gì?',
    'Điểm mạnh và điểm yếu của bao bì thủy tinh?',
    'Giải thích histamine trong nước mắm',
    'Tiến bộ hóa học là gì?',
    'Nên ôn thi môn Vật lý đại cương cần tài liệu nào?',
    'Câu hỏi trắc nghiệm chương 2 có đáp án gì?',
    '',
    null
  ];
  for (const query of shouldNotMatch) {
    assert.equal(isLearningAnalysisQuery(query), false, `không được kích hoạt: ${query}`);
  }
});

// ─── 10. Gợi ý chỉ tham chiếu học liệu có thật ─────────────────────────────

test('gợi ý gắn đúng chương/bài published có thật; draft, thiếu chương, thiếu môn không bị bịa', () => {
  const history = [
    // MON1: chương 1 yếu; chương 3 (chỉ có bài nháp) yếu; chương 4 ổn.
    makeRecord({ id: 'R1', date: '2026-12-01T08:00:00.000Z', chapters: [[1, 2, 10], [3, 1, 10], [4, 9, 10]] }),
    makeRecord({ id: 'R2', date: '2026-12-02T08:00:00.000Z', chapters: [[1, 2, 10], [3, 2, 10], [4, 9, 10]] }),
    // MON2: không có chương 7 trong danh mục.
    makeRecord({ id: 'R3', date: '2026-12-03T08:00:00.000Z', subjectId: 'MON2', chapters: [[7, 0, 10]] }),
    // MON3: có trong danh mục nhưng chưa có chương/bài nào.
    makeRecord({ id: 'R4', date: '2026-12-04T08:00:00.000Z', subjectId: 'MON3', chapters: [[1, 0, 10]] }),
    // Môn không có trong danh mục.
    makeRecord({ id: 'R5', date: '2026-12-05T08:00:00.000Z', subjectId: 'MON-MISSING', chapters: [[1, 0, 10]] }),
    // Bài cũ không ghi môn.
    makeRecord({ id: 'R6', date: '2026-12-06T08:00:00.000Z', subjectId: '', chapters: [[1, 0, 10]] })
  ];
  const result = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });

  // Tối đa 3 nhóm ưu tiên.
  assert.equal(result.recommendations.length, 3);
  assert.deepEqual(result.recommendations.map(item => item.rank), [1, 2, 3]);

  const weakCh2 = result.groups.find(group => group.groupKey === 'MON1||1');
  assert.equal(weakCh2.link.kind, 'lesson');
  assert.equal(weakCh2.link.subjectId, 'MON1');
  assert.equal(weakCh2.link.chapterId, 'ch1');
  assert.equal(weakCh2.link.lessonId, 'l1', 'bỏ qua bài draft, lấy bài published đầu tiên');
  assert.equal(weakCh2.link.title, 'Bài 1.2 thật');
  assert.equal(weakCh2.link.path, '/mon/MON1/tai-lieu/l1');
  assert.deepEqual(weakCh2.link.readerContext, {
    subjectId: 'MON1',
    chapterId: 'ch1',
    lessonId: 'l1',
    returnPage: 'subject-detail'
  });
  assert.equal(weakCh2.linkStatus, 'linked');
  assert.equal(weakCh2.linkReason, '');

  // Chương chỉ có bài draft → chỉ trỏ tới chương/môn, nêu rõ chưa có bài phát hành.
  const ch3 = result.groups.find(group => group.groupKey === 'MON1||3');
  assert.equal(ch3.link.kind, 'subject');
  assert.equal(ch3.link.chapterId, 'ch3');
  assert.equal(ch3.link.path, '/mon/MON1');
  assert.equal(ch3.linkStatus, 'linked');
  assert.equal(ch3.linkReason, 'chapter-has-no-published-lesson');
  assert.match(ch3.linkReasonLabel, /chưa có bài giảng nào được phát hành/);

  const noChapter = result.groups.find(group => group.groupKey === 'MON2||7');
  assert.equal(noChapter.link, null);
  assert.equal(noChapter.linkStatus, 'no-link');
  assert.equal(noChapter.linkReason, 'no-matching-chapter');
  assert.match(noChapter.linkReasonLabel, /Chưa có chương tương ứng/);

  const noCatalogChapter = result.groups.find(group => group.groupKey === 'MON3||1');
  assert.equal(noCatalogChapter.link, null);
  assert.equal(noCatalogChapter.linkReason, 'no-matching-chapter');

  const missingSubject = result.groups.find(group => group.groupKey === 'MON-MISSING||1');
  assert.equal(missingSubject.link, null);
  assert.equal(missingSubject.linkReason, 'subject-not-in-catalog');

  const noSubject = result.groups.find(group => group.groupKey === '||1');
  assert.equal(noSubject.link, null);
  assert.equal(noSubject.linkReason, 'missing-subject-in-record');

  // Không có danh mục truyền vào: không bao giờ tự bịa liên kết.
  const withoutCatalog = analyzeLearning({ history, identity: USER_A });
  for (const group of withoutCatalog.groups) {
    assert.equal(group.link, null);
    assert.notEqual(group.linkStatus, 'linked');
  }
  const fallback = formatLearningAnalysisContext(withoutCatalog);
  assert.match(fallback, /CHƯA CÓ LIÊN KẾT bài học/);

  // Mọi liên kết bài học đều phải trỏ đúng dữ liệu có thật trong danh mục đã truyền.
  const context = formatLearningAnalysisContext(result);
  for (const group of result.groups.filter(item => item.link?.kind === 'lesson')) {
    const subject = CATALOG[group.link.subjectId];
    const chapter = subject.chapters.find(item => item.id === group.link.chapterId);
    const lesson = chapter.lessons.find(item => item.id === group.link.lessonId);
    assert.ok(lesson, 'bài học phải tồn tại thật');
    assert.notEqual(lesson.status, 'draft', 'không trỏ tới bài nháp');
    assert.ok(context.includes(group.link.path) || result.recommendations.some(item => item.link?.path === group.link.path)
      || group.attempts > 0);
  }
  const rec = result.recommendations[0];
  assert.ok(rec.link?.path?.startsWith('/mon/'));
  assert.match(context, /có liên kết: bài "/);
  assert.match(context, /đường dẫn \/mon\/MON1\/tai-lieu\/l\d/);
});

test('context phân tích không chứa UID hay email người học', () => {
  const history = weakChapterHistory().map(record => ({
    ...record,
    ownerEmail: 'a@example.test',
    meta: { ...record.meta, userEmail: 'a@example.test' }
  }));
  const result = analyzeLearning({ history, identity: USER_A, catalog: CATALOG });
  const context = formatLearningAnalysisContext(result);
  assert.ok(result.overall.exams > 0);
  assert.doesNotMatch(context, /uid-A|uid-B|a@example\.test|b@example\.test/i);
  assert.doesNotMatch(JSON.stringify(result), /uid-A|uid-B|a@example\.test/i);
});
