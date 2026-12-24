/**
 * ceraLearningAnalyzer.js — Phân tích kết quả học tập cục bộ cho CERA.
 *
 * Module THUẦN: không gọi mạng/AI, không đọc/ghi localStorage, không thao tác
 * DOM. Nhận lịch sử thi (thô hoặc đã lọc), danh tính phiên học và danh mục
 * môn/chương/bài có thật, rồi trả về kết quả có cấu trúc để CERA giải thích.
 *
 * Nguyên tắc:
 *   - Chỉ dùng bản ghi thuộc đúng tài khoản hiện tại, nhờ filterHistoryForLearner
 *     của ceraOwnership.js (dùng chung quy tắc sở hữu); khách luôn nhận 0 bài.
 *   - Bỏ bản ghi lỗi, bản ghi trùng; tỷ lệ luôn tính từ correct/total thực tế
 *     (cộng câu đúng / cộng câu làm), không lấy trung bình phần trăm các bài.
 *   - Dữ liệu lịch sử chỉ có chapterStats (cấp chương) và diffStats; KHÔNG có
 *     dữ liệu cấp câu hỏi/khái niệm nên không kết luận ở cấp đó.
 *   - Một lần làm bài chưa đủ kết luận chắc chắn: nhóm mới 1 lần làm hoặc ít
 *     câu bị hạ độ chắc chắn xuống 'low', đánh dấu tentative và luôn xếp sau
 *     nhóm đã đủ căn cứ.
 *   - Xu hướng chỉ tính khi có >= 3 lần làm bài trong cùng một môn đã ghi rõ;
 *     các bài cũ không ghi môn không được gộp chung để so sánh.
 *   - Gợi ý ôn tập chỉ trỏ tới chương/bài có thật trong danh mục được truyền
 *     vào (dựng từ DB.getSubjectDetails/getSubjects); không tự tạo tên bài,
 *     mã môn hay đường dẫn.
 *
 * Mọi ngưỡng nằm trong CERA_LEARNING_THRESHOLDS để dễ kiểm tra/điều chỉnh.
 */

import { filterHistoryForLearner, normalizeOwnerUid } from './ceraOwnership.js';

export const CERA_LEARNING_THRESHOLDS = Object.freeze({
  // Cấp nhóm (chương)
  minQuestionsPerGroup: 5,      // dưới ngưỡng này: chưa đủ căn cứ xếp loại
  confidentExamsPerGroup: 2,    // cần >= 2 lần làm bài khác nhau mới đủ chắc chắn
  solidQuestionsPerGroup: 10,   // cần >= 10 câu cho độ chắc chắn trung bình
  highExamsPerGroup: 3,         // >= 3 lần làm + >= 20 câu: độ chắc chắn cao
  highQuestionsPerGroup: 20,
  weakAccuracy: 0.5,            // tỷ lệ đúng < 0.5  → 'weak'
  watchAccuracy: 0.7,           // 0.5 <= tỷ lệ đúng < 0.7 → 'watch'
  strongAccuracy: 0.85,         // 0.7–0.85 → 'stable'; >= 0.85 → 'strong'
  // Cấp tổng thể
  minOverallExams: 2,
  minOverallQuestions: 10,
  highOverallExams: 4,
  highOverallQuestions: 40,
  // Xu hướng theo thời gian
  minExamsForTrend: 3,          // cần >= 3 lần làm trong cùng một môn
  trendWindowExams: 3,          // so sánh trung bình k lần gần nhất với k lần trước
  trendMinDeltaPts: 5,          // |chênh lệch| < 5 điểm % → 'stable'
  trendMediumExams: 4,
  trendHighExams: 6,
  // Giới hạn trình bày / dữ liệu
  maxRecommendations: 3,
  maxOtherGroupsInContext: 3,
  maxChapterKeyLength: 40,
  maxQuestionsPerExam: 1000,
  maxQuestionsPerChapterEntry: 500
});

const T = CERA_LEARNING_THRESHOLDS;

/* ─── Nhận diện câu hỏi cần phân tích học tập cá nhân ──────────────────────── */

// Các mẫu đã đủ rõ là hỏi về việc học của chính người học (không cần đại từ).
const LEARNING_QUERY_PATTERNS = [
  /(?:điểm yếu|phần yếu|chỗ yếu|yếu nhất|học yếu|học kém|mất gốc)\s+của\s+(?:tôi|mình|em|tớ|con|bản thân)/,
  /\b(?:yếu|kém)\s+(?:ở\s+|về\s+)?(?:phần|chương|môn|bài|kiến thức|kỹ năng|chỗ|dạng|nội dung|chủ đề)/,
  /\b(?:yếu|kém)\s+(?:nhất\s+)?(?:ở\s+)?(?:đâu|phần nào|chương nào|môn nào)/,
  /\b(?:tôi|mình|em|tớ|con)\s+(?:đang\s+|bị\s+)?(?:yếu|kém)\s+(?:nhất\s+)?(?:phần|chương|môn|bài|kiến thức|chỗ|dạng|nội dung|chủ đề|ở)/,
  /\b(?:thường|hay|đang|bị|toàn)\s+(?:bị\s+)?sai\s+(?:kiến thức|phần|chương|dạng|câu|chỗ|lỗi|nhiều|ở\s+(?:phần|chương|chủ đề))/,
  /\bsai\s+(?:kiến thức|phần|chương|chủ đề|dạng|câu)\s+(?:gì|nào)/,
  /\b(?:câu|phần|chương|kiến thức)\s+nào\s+(?:tôi|mình|em|tớ)?\s*(?:hay|thường)?\s*sai/,
  /\bsai\s+(?:nhiều\s+)?(?:ở\s+)?(?:đâu|phần nào|chương nào)/,
  /\b(?:nên|cần|muốn|phải)\s+(?:ôn|luyện|học lại|xem lại)\s+(?:tập\s+|lại\s+)?(?:chương|phần|bài|chủ đề|kiến thức|môn)?\s*(?:nào|gì|ở đâu|trước)/,
  /\bôn\s+(?:chương|phần|bài|chủ đề|kiến thức)\s+nào\b/,
  /\b(?:nên|ưu tiên)\s+ôn\s+(?:tập\s+)?(?:gì|chỗ nào|phần nào|chương nào|bài nào)/,
  /\b(?:ôn|học)\s+(?:tập\s+)?trung\s+vào\s+(?:đâu|phần nào|chương nào|gì)/,
  /\b(?:kết quả học(?: tập)?|tình hình học(?: tập)?|học lực|năng lực học(?: tập)?|sự tiến bộ|mức tiến bộ)\s+(?:của\s+(?:tôi|mình|em|tớ|con)|gần đây|dạo này|hiện tại|thế nào|ra sao|thế nào rồi|có tốt|đến đâu)/,
  /\b(?:kết quả học(?: tập)?|học lực|tình hình học(?: tập)?)\s+của\s+(?:tôi|mình|em|tớ|con)\b/,
  /\b(?:tôi|mình|em|tớ|con)\s+(?:đã\s+|đang\s+|có\s+|học\s+|dạo này\s+)*(?:tiến bộ|cải thiện|khá lên|tốt lên|tệ đi|giảm sút|kém đi|ổn định hơn|chắc hơn)/,
  /\b(?:có|đã)\s+(?:tiến bộ|cải thiện|khá hơn|tốt hơn)\s+(?:không|chưa|gì|đâu)/,
  /\b(?:phân tích|đánh giá|xem lại|xem)\s+(?:kết quả\s+(?:học|ôn tập)|năng lực|học lực|tình hình học|điểm yếu|sự tiến bộ|quá trình học)/,
  /\b(?:phân tích|đánh giá|xem lại)\s+(?:kết quả\s+(?:bài thi|làm bài)|điểm mạnh|điểm yếu)/,
  /\b(?:dạo này|gần đây|hiện tại)\s+(?:tôi|mình|em|tớ|con)\s+(?:học|học hành|làm bài|thi)\s+(?:thế nào|ra sao|ổn không|tốt không|khá lên không)/,
  /\b(?:mất gốc|hổng kiến thức)\b/
];

// Cụm từ có thể là câu hỏi chuyên môn ("điểm yếu của phương pháp X") nên chỉ
// kích hoạt khi câu có dấu hiệu nói về chính người học.
const AMBIGUOUS_LEARNING_PATTERNS = [
  /(?:^|[^a-zà-ỹ])điểm yếu(?:$|[^a-zà-ỹ])/,
  /(?:^|[^a-zà-ỹ])điểm mạnh(?:$|[^a-zà-ỹ])/,
  /(?:^|[^a-zà-ỹ])chưa vững(?:$|[^a-zà-ỹ])/,
  /năng lực hiện tại/
];

const PERSONAL_MARKER = /(?:^|[^a-zà-ỹ])(?:tôi|mình|em|tớ|con|bản thân)(?=$|[^a-zà-ỹ])|của tôi|của mình|của em|của tớ|cho tôi|cho mình|cho em|giúp tôi|giúp mình|giúp em/;

/**
 * Câu hỏi có cần chạy Learning Analyzer hay không.
 * Câu hỏi chuyên môn thông thường ("điểm yếu của phương pháp tiệt trùng",
 * "histamine trong nước mắm…", "xin chào") trả về false.
 * @param {string} text
 * @returns {boolean}
 */
export function isLearningAnalysisQuery(text) {
  const lower = String(text || '').toLocaleLowerCase('vi-VN');
  if (!lower.trim()) return false;
  if (LEARNING_QUERY_PATTERNS.some(pattern => pattern.test(lower))) return true;
  return PERSONAL_MARKER.test(lower) && AMBIGUOUS_LEARNING_PATTERNS.some(pattern => pattern.test(lower));
}

/* ─── Tiện ích chuẩn hóa ───────────────────────────────────────────────────── */

function plain(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function pct1(ratio) {
  return Math.round(ratio * 1000) / 10;
}

function encodeRouteSegment(value) {
  return encodeURIComponent(String(value));
}

/**
 * Môn học được ghi trên một bản ghi lịch sử (nếu có). Đề gộp nhiều môn ('ALL')
 * hoặc bản ghi cũ chưa ghi môn trả về '' — không suy đoán môn.
 * @param {object} record
 * @returns {string}
 */
export function getLearningRecordSubjectId(record) {
  const meta = record?.meta && typeof record.meta === 'object' && !Array.isArray(record.meta)
    ? record.meta
    : {};
  const candidates = [meta.subjectId, record?.subjectId, meta.subjectCode, record?.subjectCode];
  for (const raw of candidates) {
    if (typeof raw !== 'string' && typeof raw !== 'number') continue;
    const value = String(raw).trim();
    if (!value) continue;
    if (value.toUpperCase() === 'ALL') return '';
    return value.slice(0, 40);
  }
  return '';
}

function normalizeChapterKey(key) {
  const raw = String(key ?? '').trim();
  if (!raw) return '';
  if (/^-?\d+$/.test(raw)) {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 200) return '';
    return String(n);
  }
  return plain(raw).slice(0, T.maxChapterKeyLength);
}

function failRecord(quality, reason) {
  quality.invalidRecords += 1;
  quality.invalidReasons[reason] = (quality.invalidReasons[reason] || 0) + 1;
}

function readChapterStats(rawStats, quality) {
  const merged = new Map();
  if (!rawStats || typeof rawStats !== 'object' || Array.isArray(rawStats)) return { chapters: [], hadRaw: false };
  const entries = Object.entries(rawStats);
  for (const [rawKey, rawStat] of entries) {
    const key = normalizeChapterKey(rawKey);
    if (!key || !rawStat || typeof rawStat !== 'object' || Array.isArray(rawStat)) {
      quality.invalidChapterEntries += 1;
      continue;
    }
    const t = Number(rawStat.t);
    const c = Number(rawStat.c);
    if (!Number.isInteger(t) || t <= 0 || t > T.maxQuestionsPerChapterEntry
      || !Number.isInteger(c) || c < 0 || c > t) {
      quality.invalidChapterEntries += 1;
      continue;
    }
    const prev = merged.get(key);
    merged.set(key, prev ? { key, c: prev.c + c, t: prev.t + t } : { key, c, t });
  }
  return { chapters: [...merged.values()], hadRaw: entries.length > 0 };
}

function normalizeRecord(item, quality) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    failRecord(quality, 'invalidRecord');
    return null;
  }
  const time = Date.parse(item.date);
  if (!Number.isFinite(time)) {
    failRecord(quality, 'invalidDate');
    return null;
  }
  const total = Number(item.total);
  const correct = Number(item.correct);
  if (!Number.isInteger(total) || total <= 0 || total > T.maxQuestionsPerExam
    || !Number.isInteger(correct) || correct < 0 || correct > total) {
    failRecord(quality, 'invalidResult');
    return null;
  }
  const { chapters, hadRaw } = readChapterStats(item.chapterStats, quality);
  if (hadRaw && chapters.length) {
    // chapterStats phải khớp với tổng bài; lệch nghĩa là dữ liệu hỏng → bỏ cả bản ghi.
    const sumT = chapters.reduce((sum, chapter) => sum + chapter.t, 0);
    const sumC = chapters.reduce((sum, chapter) => sum + chapter.c, 0);
    if (sumT !== total || sumC !== correct) {
      failRecord(quality, 'chapterStatsMismatch');
      return null;
    }
  }
  const subjectKey = getLearningRecordSubjectId(item);
  const rawId = item.id;
  const idKey = (typeof rawId === 'string' || typeof rawId === 'number') && String(rawId).trim()
    ? `id:${String(rawId).trim()}`
    : '';
  const chapterFingerprint = chapters
    .map(chapter => `${chapter.key}:${chapter.c}/${chapter.t}`)
    .sort()
    .join(',');
  // Bản ghi bị sao chép (cùng id, hoặc khác id nhưng trùng thời điểm + kết quả +
  // môn + chapterStats) được coi là trùng và chỉ đếm một lần.
  const fingerprint = `fp:${time}|${total}|${correct}|${subjectKey}|${chapterFingerprint}`;
  return {
    idKey,
    fingerprint,
    time,
    date: new Date(time).toISOString(),
    total,
    correct,
    subjectKey,
    chapters
  };
}

/* ─── Gắn nhóm với chương/bài có thật trong danh mục ───────────────────────── */

function findCatalogChapter(subjectEntry, chapterKey) {
  if (!subjectEntry || !Array.isArray(subjectEntry.chapters)) return null;
  if (!/^\d+$/.test(chapterKey)) return null;
  const num = Number(chapterKey);
  const chapters = subjectEntry.chapters.filter(chapter => chapter && chapter.id);
  const byTitle = chapters.find(chapter => {
    const match = String(chapter.title || '').match(/chương\s*(\d+)/i);
    return match && Number(match[1]) === num;
  });
  if (byTitle) return byTitle;
  return chapters.find(chapter => Number.isInteger(chapter.order) && chapter.order + 1 === num) || null;
}

const LINK_REASON_LABELS = {
  'missing-subject-in-record': 'Bài làm không ghi môn học nên chưa xác định được chương/bài tương ứng',
  'subject-not-in-catalog': 'Không tìm thấy môn học này trong danh mục môn hiện có',
  'no-matching-chapter': 'Chưa có chương tương ứng trong học liệu của môn',
  'chapter-has-no-published-lesson': 'Chương có trong hệ thống nhưng chưa có bài giảng nào được phát hành'
};

function resolveGroupLink({ subjectId, subjectEntry, chapterKey, chapterTitle }) {
  if (!subjectId) return { link: null, linkReason: 'missing-subject-in-record' };
  if (!subjectEntry) return { link: null, linkReason: 'subject-not-in-catalog' };
  const chapter = findCatalogChapter(subjectEntry, chapterKey);
  if (!chapter) return { link: null, linkReason: 'no-matching-chapter' };

  const subjectIdEncoded = encodeRouteSegment(subjectEntry.id);
  const lesson = (chapter.lessons || []).find(item => item && item.id && item.title && item.status !== 'draft');
  if (lesson) {
    const lessonId = String(lesson.id);
    return {
      link: {
        kind: 'lesson',
        subjectId: subjectEntry.id,
        subjectCode: subjectEntry.code || subjectEntry.id,
        subjectName: plain(subjectEntry.name || '').slice(0, 120),
        chapterId: String(chapter.id),
        chapterTitle: plain(chapter.title || chapterTitle).slice(0, 120),
        lessonId,
        title: plain(lesson.title).slice(0, 120),
        // Cùng dạng đường dẫn với navigation.js (tab bài giảng: /mon/{môn}/tai-lieu/{bài}).
        path: `/mon/${subjectIdEncoded}/tai-lieu/${encodeRouteSegment(lessonId)}`,
        readerContext: {
          subjectId: subjectEntry.id,
          chapterId: String(chapter.id),
          lessonId,
          returnPage: 'subject-detail'
        }
      },
      linkReason: ''
    };
  }
  return {
    link: {
      kind: 'subject',
      subjectId: subjectEntry.id,
      subjectCode: subjectEntry.code || subjectEntry.id,
      subjectName: plain(subjectEntry.name || '').slice(0, 120),
      chapterId: String(chapter.id),
      chapterTitle: plain(chapter.title || chapterTitle).slice(0, 120),
      title: plain(subjectEntry.name || subjectEntry.code || subjectEntry.id).slice(0, 120),
      path: `/mon/${subjectIdEncoded}`,
      subjectContext: { subjectId: subjectEntry.id, tab: 'study-space' }
    },
    linkReason: 'chapter-has-no-published-lesson'
  };
}

/* ─── Quy tắc xếp loại, độ chắc chắn, ưu tiên và xu hướng ──────────────────── */

function groupConfidence(attempts, exams) {
  if (exams < T.confidentExamsPerGroup || attempts < T.solidQuestionsPerGroup) return 'low';
  if (exams >= T.highExamsPerGroup && attempts >= T.highQuestionsPerGroup) return 'high';
  return 'medium';
}

function groupStatus(attempts, accuracy) {
  if (attempts < T.minQuestionsPerGroup) return 'insufficient';
  if (accuracy < T.weakAccuracy) return 'weak';
  if (accuracy < T.watchAccuracy) return 'watch';
  if (accuracy < T.strongAccuracy) return 'stable';
  return 'strong';
}

// Thứ tự ưu tiên ôn tập:
//   0. Nhóm yếu (đúng < 50%) đã đủ căn cứ (>= 2 lần làm, >= 10 câu)
//   1. Nhóm yếu mới có ít dữ liệu (chỉ là dấu hiệu, cần kiểm chứng)
//   2. Nhóm cần lưu ý (50%–70%) đã đủ căn cứ
//   3. Nhóm cần lưu ý mới có ít dữ liệu
// Trong cùng bậc: nhiều câu sai hơn → ưu tiên hơn; rồi tỷ lệ đúng thấp hơn;
// rồi số câu nhiều hơn; cuối cùng theo khóa nhóm để kết quả ổn định.
function priorityTier(group) {
  const weak = group.status === 'weak';
  const confident = group.confidence !== 'low';
  if (weak) return confident ? 0 : 1;
  return confident ? 2 : 3;
}

function recommendationReason(group) {
  const parts = [`Sai ${group.wrong}/${group.attempts} câu (${group.accuracyPct}% đúng) qua ${group.exams} bài`];
  if (group.confidence === 'low') {
    parts.push(group.exams < T.confidentExamsPerGroup
      ? 'mới có 1 lần làm nên cần thêm bài để xác nhận'
      : `dưới ${T.solidQuestionsPerGroup} câu nên cần thêm dữ liệu để xác nhận`);
  } else {
    parts.push(`đủ căn cứ ở mức ${group.confidence === 'high' ? 'cao' : 'trung bình'}`);
  }
  return parts.join('; ');
}

function computeTrend(sequence) {
  const n = sequence.length;
  if (n < T.minExamsForTrend) return null;
  const windowSize = Math.min(T.trendWindowExams, Math.floor(n / 2));
  if (windowSize < 1) return null;
  const earlier = sequence.slice(n - 2 * windowSize, n - windowSize);
  const recent = sequence.slice(n - windowSize);
  const averagePct = list => list.reduce((sum, record) => sum + (record.correct / record.total) * 100, 0) / list.length;
  const earlierAvg = averagePct(earlier);
  const recentAvg = averagePct(recent);
  const deltaPts = round1(recentAvg - earlierAvg);
  const status = deltaPts >= T.trendMinDeltaPts
    ? 'improving'
    : (deltaPts <= -T.trendMinDeltaPts ? 'declining' : 'stable');
  const confidence = n >= T.trendHighExams ? 'high' : (n >= T.trendMediumExams ? 'medium' : 'low');
  return {
    status,
    exams: n,
    comparedExams: windowSize,
    earlierAvgPct: round1(earlierAvg),
    recentAvgPct: round1(recentAvg),
    deltaPts,
    confidence,
    earlierDates: [earlier[0].date, earlier[earlier.length - 1].date],
    recentDates: [recent[0].date, recent[recent.length - 1].date]
  };
}

/* ─── Phân tích chính ──────────────────────────────────────────────────────── */

/**
 * Phân tích lịch sử học tập bằng quy tắc cục bộ.
 *
 * @param {object} input
 * @param {Array} [input.history] — lịch sử thô (DB.getHistory() hoặc dữ liệu giả)
 * @param {{uid?: string, email?: string}|null} [input.identity] — danh tính phiên hiện tại
 * @param {Object<string, {id: string, code?: string, name?: string, chapters?: Array}>} [input.catalog]
 *        — danh mục môn/chương/bài có thật để gắn gợi ý (tùy chọn)
 * @param {number} [input.now] — mốc thời gian tham chiếu (chỉ giữ để tương thích, hiện không dùng để cắt dữ liệu)
 * @returns {object}
 */
export function analyzeLearning({ history = [], identity = null, catalog = {}, now } = {}) {
  void now;
  const raw = Array.isArray(history) ? history : [];
  const filtered = filterHistoryForLearner(raw, identity);
  // Cùng quy tắc với filterHistoryForLearner: thiếu danh tính, uid rỗng hoặc
  // nhãn 'guest' đều là khách.
  const isGuest = !normalizeOwnerUid(identity?.uid);
  const catalogMap = catalog && typeof catalog === 'object' && !Array.isArray(catalog) ? catalog : {};

  const quality = {
    recordsProvided: raw.length,
    excludedByOwnership: raw.length - filtered.length,
    validExams: 0,
    duplicatesRemoved: 0,
    invalidRecords: 0,
    invalidReasons: {},
    invalidChapterEntries: 0,
    recordsWithoutChapterData: 0
  };

  const seenIds = new Set();
  const seenFingerprints = new Set();
  const records = [];
  for (const item of filtered) {
    const record = normalizeRecord(item, quality);
    if (!record) continue;
    if ((record.idKey && seenIds.has(record.idKey)) || seenFingerprints.has(record.fingerprint)) {
      quality.duplicatesRemoved += 1;
      continue;
    }
    if (record.idKey) seenIds.add(record.idKey);
    seenFingerprints.add(record.fingerprint);
    if (!record.chapters.length) quality.recordsWithoutChapterData += 1;
    records.push(record);
  }
  records.sort((a, b) => a.time - b.time);
  quality.validExams = records.length;

  // ── Tổng thể ──────────────────────────────────────────────────────────────
  const totalQuestions = records.reduce((sum, record) => sum + record.total, 0);
  const totalCorrect = records.reduce((sum, record) => sum + record.correct, 0);
  const overallAccuracy = totalQuestions ? totalCorrect / totalQuestions : null;
  let overallConfidence = 'none';
  if (records.length) {
    if (records.length < T.minOverallExams || totalQuestions < T.minOverallQuestions) overallConfidence = 'low';
    else if (records.length >= T.highOverallExams && totalQuestions >= T.highOverallQuestions) overallConfidence = 'high';
    else overallConfidence = 'medium';
  }
  let status = 'sufficient';
  let reason = '';
  if (!records.length) {
    status = 'insufficient';
    reason = isGuest ? 'guest-no-personal-history' : 'no-valid-exams';
  } else if (overallConfidence === 'low') {
    status = 'limited';
    reason = 'few-exams';
  }

  const overall = {
    exams: records.length,
    questions: totalQuestions,
    correct: totalCorrect,
    wrong: totalQuestions - totalCorrect,
    accuracy: overallAccuracy,
    accuracyPct: overallAccuracy === null ? null : pct1(overallAccuracy),
    confidence: overallConfidence
  };

  // ── Nhóm theo (môn, chương) từ chapterStats ───────────────────────────────
  const accumulators = new Map();
  records.forEach(record => {
    record.chapters.forEach(chapter => {
      const groupKey = `${record.subjectKey}||${chapter.key}`;
      let acc = accumulators.get(groupKey);
      if (!acc) {
        acc = {
          groupKey,
          subjectKey: record.subjectKey,
          chapterKey: chapter.key,
          correct: 0,
          attempts: 0,
          exams: 0,
          firstDate: record.date,
          lastDate: record.date
        };
        accumulators.set(groupKey, acc);
      }
      acc.correct += chapter.c;
      acc.attempts += chapter.t;
      acc.exams += 1;
      if (record.date < acc.firstDate) acc.firstDate = record.date;
      if (record.date > acc.lastDate) acc.lastDate = record.date;
    });
  });

  const groups = [...accumulators.values()].map(acc => {
    const accuracy = acc.correct / acc.attempts;
    const wrong = acc.attempts - acc.correct;
    const confidence = groupConfidence(acc.attempts, acc.exams);
    const groupStatusValue = groupStatus(acc.attempts, accuracy);
    const subjectEntry = acc.subjectKey ? catalogMap[acc.subjectKey] || null : null;
    const chapterNumber = /^\d+$/.test(acc.chapterKey) ? Number(acc.chapterKey) : null;
    const matchedChapter = findCatalogChapter(subjectEntry, acc.chapterKey);
    const chapterTitle = matchedChapter
      ? plain(matchedChapter.title).slice(0, 120)
      : (chapterNumber !== null ? `Chương ${chapterNumber}` : acc.chapterKey);
    const subjectLabel = subjectEntry?.code || subjectEntry?.id || acc.subjectKey || '';
    const { link, linkReason } = resolveGroupLink({
      subjectId: acc.subjectKey,
      subjectEntry,
      chapterKey: acc.chapterKey,
      chapterTitle
    });
    return {
      groupKey: acc.groupKey,
      subjectId: acc.subjectKey || null,
      subjectCode: subjectEntry?.code || acc.subjectKey || '',
      subjectName: plain(subjectEntry?.name || '').slice(0, 120),
      chapter: chapterNumber !== null ? chapterNumber : acc.chapterKey,
      chapterKey: acc.chapterKey,
      chapterTitle,
      label: subjectLabel ? `${subjectLabel} · ${chapterTitle}` : chapterTitle,
      attempts: acc.attempts,
      correct: acc.correct,
      wrong,
      accuracy,
      accuracyPct: pct1(accuracy),
      wrongRatePct: pct1(1 - accuracy),
      exams: acc.exams,
      status: groupStatusValue,
      confidence,
      tentative: confidence === 'low',
      needsReview: groupStatusValue === 'weak' || groupStatusValue === 'watch',
      link,
      linkStatus: link ? 'linked' : 'no-link',
      // Chương có thật nhưng chưa có bài phát hành vẫn giữ lý do để CERA nói rõ.
      linkReason: link && link.kind === 'lesson' ? '' : linkReason,
      linkReasonLabel: link && link.kind === 'lesson' ? '' : (LINK_REASON_LABELS[linkReason] || ''),
      evidence: {
        source: 'chapterStats',
        exams: acc.exams,
        questions: acc.attempts,
        correct: acc.correct,
        wrong,
        accuracyPct: pct1(accuracy),
        firstDate: acc.firstDate,
        lastDate: acc.lastDate
      }
    };
  });

  const candidates = groups
    .filter(group => group.needsReview)
    .sort((a, b) => priorityTier(a) - priorityTier(b)
      || b.wrong - a.wrong
      || a.accuracy - b.accuracy
      || b.attempts - a.attempts
      || a.groupKey.localeCompare(b.groupKey));
  const otherGroups = groups
    .filter(group => !group.needsReview)
    .sort((a, b) => b.attempts - a.attempts
      || a.accuracy - b.accuracy
      || a.groupKey.localeCompare(b.groupKey));
  const orderedGroups = [...candidates, ...otherGroups];

  const recommendations = candidates.slice(0, T.maxRecommendations).map((group, index) => ({
    rank: index + 1,
    groupKey: group.groupKey,
    subjectId: group.subjectId,
    subjectCode: group.subjectCode,
    subjectName: group.subjectName,
    chapter: group.chapter,
    chapterTitle: group.chapterTitle,
    label: group.label,
    attempts: group.attempts,
    correct: group.correct,
    wrong: group.wrong,
    accuracyPct: group.accuracyPct,
    exams: group.exams,
    status: group.status,
    confidence: group.confidence,
    tentative: group.tentative,
    reason: recommendationReason(group),
    link: group.link,
    linkStatus: group.linkStatus,
    linkReason: group.linkReason,
    linkReasonLabel: group.linkReasonLabel
  }));

  // ── Xu hướng theo thời gian ───────────────────────────────────────────────
  // Chỉ so sánh trong cùng một môn đã ghi rõ. Bài cũ không ghi môn có thể là
  // nhiều môn khác nhau nên không gộp chung để nhận định xu hướng.
  const bySubject = new Map();
  records.forEach(record => {
    if (!bySubject.has(record.subjectKey)) bySubject.set(record.subjectKey, []);
    bySubject.get(record.subjectKey).push(record);
  });
  const unknownSubjectRecords = records.filter(record => !record.subjectKey).length;
  const trends = [];
  bySubject.forEach((sequence, subjectKey) => {
    if (!subjectKey) return;
    const trend = computeTrend(sequence);
    if (!trend) return;
    const subjectEntry = catalogMap[subjectKey] || null;
    trends.push({
      ...trend,
      scopeKey: subjectKey,
      scopeLabel: `${subjectEntry?.code || subjectKey}${subjectEntry?.name ? ` · ${subjectEntry.name}` : ''}`,
      subjectKnown: true
    });
  });
  trends.sort((a, b) => b.exams - a.exams
    || String(b.recentDates?.[1] || '').localeCompare(String(a.recentDates?.[1] || '')));
  const maxComparableExams = Math.max(0, ...[...bySubject.entries()]
    .filter(([subjectKey]) => Boolean(subjectKey))
    .map(([, sequence]) => sequence.length));
  let trend;
  if (trends.length) {
    trend = { ...trends[0], requiredExams: T.minExamsForTrend, reason: '' };
  } else {
    let trendReason = 'chưa có bài làm hợp lệ';
    if (records.length) {
      trendReason = `cần ít nhất ${T.minExamsForTrend} lần làm bài trong cùng một môn để so sánh (hiện nhiều nhất là ${maxComparableExams} lần)`;
      if (unknownSubjectRecords) trendReason += '; các bài chưa ghi môn học không được gộp để so sánh';
    }
    trend = {
      status: 'insufficient-data',
      scopeKey: null,
      scopeLabel: '',
      exams: 0,
      comparedExams: 0,
      earlierAvgPct: null,
      recentAvgPct: null,
      deltaPts: null,
      confidence: 'none',
      requiredExams: T.minExamsForTrend,
      maxComparableExams,
      reason: trendReason
    };
  }

  // ── Giới hạn / điều chưa thể kết luận ─────────────────────────────────────
  const limitations = [
    'Chỉ phân tích theo chương từ chapterStats; lịch sử không lưu dữ liệu cấp từng câu hỏi hay khái niệm nên không kết luận theo câu hỏi/khái niệm.'
  ];
  if (records.length && trend.status === 'insufficient-data') {
    limitations.push(`Chưa đủ căn cứ kết luận xu hướng (${trend.reason}).`);
  }
  const lowGroups = orderedGroups.filter(group => group.status !== 'insufficient' && group.confidence === 'low');
  if (lowGroups.length) {
    limitations.push(`${lowGroups.length} nhóm mới có 1 lần làm hoặc dưới ${T.solidQuestionsPerGroup} câu: chỉ là dấu hiệu ban đầu, cần thêm bài để xác nhận.`);
  }
  const insufficientGroups = orderedGroups.filter(group => group.status === 'insufficient');
  if (insufficientGroups.length) {
    limitations.push(`${insufficientGroups.length} nhóm có dưới ${T.minQuestionsPerGroup} câu: chưa đủ căn cứ xếp loại.`);
  }
  if (unknownSubjectRecords) {
    limitations.push(`${unknownSubjectRecords} bài làm chưa ghi môn học nên chỉ gom theo số chương, không gắn được môn hay bài học cụ thể.`);
  }
  const unlinkedRecommendations = recommendations.filter(item => !item.link).length;
  if (unlinkedRecommendations) {
    limitations.push(`${unlinkedRecommendations} nhóm ưu tiên chưa gắn được bài học có thật trong hệ thống.`);
  }

  const scopeSubjects = [...bySubject.entries()].map(([subjectKey, sequence]) => ({
    subjectId: subjectKey || null,
    subjectCode: subjectKey ? (catalogMap[subjectKey]?.code || subjectKey) : '',
    subjectName: plain(catalogMap[subjectKey]?.name || '').slice(0, 120),
    exams: sequence.length
  }));

  return {
    analyzerVersion: 1,
    computedBy: 'local-rules', // không gọi AI/mạng
    status,
    reason,
    isGuest,
    thresholds: { ...T },
    scope: {
      examsAnalyzed: records.length,
      questionsAnalyzed: totalQuestions,
      dateFrom: records[0]?.date || null,
      dateTo: records[records.length - 1]?.date || null,
      granularity: 'chapter',
      hasQuestionLevelData: false,
      subjects: scopeSubjects
    },
    quality,
    overall,
    groups: orderedGroups,
    recommendations,
    trend,
    trends: trends.slice(0, 3),
    limitations
  };
}

/* ─── Dữ liệu gợi ý có cấu trúc cho giao diện chat ─────────────────────────── */

const SUGGESTION_STATUS_LABELS = { weak: 'Yếu', watch: 'Cần lưu ý' };
const SUGGESTION_CONFIDENCE_LABELS = { low: 'thấp', medium: 'trung bình', high: 'cao' };

function suggestionDataNote(item) {
  if (item.tentative || item.confidence === 'low') {
    return 'Mới ít dữ liệu — chỉ là dấu hiệu, cần thêm bài để xác nhận';
  }
  return item.confidence === 'high'
    ? 'Đủ căn cứ ở mức cao'
    : 'Đủ căn cứ ở mức trung bình';
}

function suggestionMaterialNote(link, linkReasonLabel) {
  if (!link) {
    return `Chưa có bài học liên kết trong hệ thống${linkReasonLabel ? ` (${linkReasonLabel})` : ''}. Bạn vẫn có thể ôn lại nhóm này qua phần ôn tập của môn nếu có.`;
  }
  if (link.kind === 'lesson') {
    return 'Học liệu cùng chương (bài đã phát hành đầu tiên của chương) — không khẳng định bài này xử lý chính xác lỗi khái niệm của bạn.';
  }
  return 'Chương có trong hệ thống nhưng chưa có bài giảng nào được phát hành — bạn có thể ôn theo chương/môn.';
}

/**
 * Chuẩn bị dữ liệu gợi ý ôn tập có cấu trúc từ kết quả analyzeLearning() để
 * giao diện chat hiển thị thẻ + nút mở học liệu. KHÔNG gọi AI/mạng, KHÔNG
 * chứa UID/email, KHÔNG tạo đường dẫn mới: chỉ chép lại liên kết analyzer đã
 * đối chiếu với danh mục học liệu thật.
 *
 * @param {object} analysis — kết quả analyzeLearning()
 * @returns {object|null}
 */
export function buildLearningSuggestions(analysis) {
  if (!analysis || typeof analysis !== 'object') return null;
  const scope = analysis.scope || {};
  const recommendations = Array.isArray(analysis.recommendations) ? analysis.recommendations : [];
  const items = recommendations.slice(0, T.maxRecommendations).map((item, index) => {
    const rawLink = item.link && typeof item.link === 'object' ? item.link : null;
    const link = rawLink ? {
      kind: rawLink.kind === 'lesson' ? 'lesson' : 'subject',
      subjectId: String(rawLink.subjectId || ''),
      subjectCode: String(rawLink.subjectCode || ''),
      subjectName: plain(rawLink.subjectName || '').slice(0, 120),
      chapterId: String(rawLink.chapterId || ''),
      chapterTitle: plain(rawLink.chapterTitle || '').slice(0, 120),
      lessonId: rawLink.kind === 'lesson' ? String(rawLink.lessonId || '') : '',
      title: plain(rawLink.title || '').slice(0, 120),
      path: String(rawLink.path || ''),
      readerContext: rawLink.kind === 'lesson' && rawLink.readerContext ? {
        subjectId: String(rawLink.readerContext.subjectId || ''),
        chapterId: String(rawLink.readerContext.chapterId || ''),
        lessonId: String(rawLink.readerContext.lessonId || ''),
        returnPage: 'subject-detail'
      } : null,
      subjectContext: rawLink.kind === 'subject' ? {
        subjectId: String(rawLink.subjectContext?.subjectId || rawLink.subjectId || ''),
        tab: 'study-space'
      } : null
    } : null;
    const linkReasonLabel = String(item.linkReasonLabel || '');
    return {
      rank: index + 1,
      groupKey: String(item.groupKey || ''),
      label: plain(item.label || '').slice(0, 200),
      subjectId: item.subjectId ? String(item.subjectId) : '',
      subjectCode: String(item.subjectCode || ''),
      subjectName: plain(item.subjectName || '').slice(0, 120),
      chapterTitle: plain(item.chapterTitle || '').slice(0, 120),
      correct: Number(item.correct) || 0,
      wrong: Number(item.wrong) || 0,
      attempts: Number(item.attempts) || 0,
      accuracyPct: Number(item.accuracyPct) || 0,
      exams: Number(item.exams) || 0,
      status: item.status === 'weak' ? 'weak' : 'watch',
      statusLabel: SUGGESTION_STATUS_LABELS[item.status] || 'Cần lưu ý',
      confidence: ['low', 'medium', 'high'].includes(item.confidence) ? item.confidence : 'low',
      confidenceLabel: SUGGESTION_CONFIDENCE_LABELS[item.confidence] || 'thấp',
      tentative: Boolean(item.tentative),
      dataNote: suggestionDataNote(item),
      reason: String(item.reason || ''),
      link,
      linkStatus: link ? 'linked' : 'no-link',
      // Bài giảng: không cần lý do. Liên kết cấp môn: giữ lý do để giao diện
      // giải thích đúng vì sao chương chưa có bài học để mở.
      linkReason: link && link.kind === 'lesson' ? '' : String(item.linkReason || ''),
      linkReasonLabel: link && link.kind === 'lesson' ? '' : linkReasonLabel,
      materialKind: link ? (link.kind === 'lesson' ? 'same-chapter-lesson' : 'same-chapter-subject') : 'none',
      materialNote: suggestionMaterialNote(link, linkReasonLabel)
    };
  });

  // Nguồn và giới hạn cố định, không lấy từ AI; không chứa dữ liệu định danh.
  const lowDataNote = analysis.status === 'limited'
    ? `Dữ liệu còn ít (${Number(scope.examsAnalyzed) || 0} bài, ${Number(scope.questionsAnalyzed) || 0} câu) — nhận xét chỉ mang tính sơ bộ, cần thêm bài để vững căn cứ.`
    : '';

  return {
    kind: 'cera-learning-suggestions',
    version: 1,
    status: analysis.status,
    reason: String(analysis.reason || ''),
    scope: {
      exams: Number(scope.examsAnalyzed) || 0,
      questions: Number(scope.questionsAnalyzed) || 0,
      dateFrom: scope.dateFrom || null,
      dateTo: scope.dateTo || null
    },
    lowDataNote,
    sourceNote: 'Phân tích theo quy tắc cục bộ từ lịch sử thi của chính tài khoản này (không gọi AI).',
    chapterOnlyNote: 'Chỉ phân tích theo chương; không kết luận theo từng câu hỏi hay khái niệm.',
    recommendations: items
  };
}

/* ─── Định dạng cho CERA ───────────────────────────────────────────────────── */

function formatDateLabel(iso) {
  const time = Date.parse(iso || '');
  if (!Number.isFinite(time)) return '';
  const date = new Date(time);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

const CONFIDENCE_LABELS = { low: 'thấp', medium: 'trung bình', high: 'cao', none: 'chưa có' };
const DATA_STATUS_LABELS = {
  insufficient: 'chưa đủ dữ liệu',
  limited: 'ít dữ liệu (chỉ nhận xét sơ bộ)',
  sufficient: 'đủ để nhận xét cơ bản'
};
const TREND_LABELS = {
  improving: 'có dấu hiệu tiến bộ',
  declining: 'có dấu hiệu giảm sút',
  stable: 'chưa thấy thay đổi rõ rệt (ổn định)'
};

function describeLink(link) {
  if (!link) return '';
  if (link.kind === 'lesson') {
    const titlePart = link.title === link.chapterTitle
      ? `"${link.title}"`
      : `"${link.chapterTitle} — ${link.title}"`;
    return `bài ${titlePart} (subjectId=${link.subjectId}, chapterId=${link.chapterId}, lessonId=${link.lessonId}, đường dẫn ${link.path})`;
  }
  return `chương "${link.chapterTitle}" của môn ${link.subjectCode || link.subjectId} (chưa có bài giảng đã phát hành, đường dẫn ${link.path})`;
}

/**
 * Chuyển kết quả phân tích thành chuỗi ngắn gọn, có căn cứ để đưa vào ngữ
 * cảnh CERA. Không chứa UID/email.
 * @param {object} analysis — kết quả analyzeLearning()
 * @returns {string}
 */
export function formatLearningAnalysisContext(analysis) {
  if (!analysis || typeof analysis !== 'object') return '';
  const lines = ['## Phân tích học tập cục bộ (từ lịch sử thi hợp lệ của chính người học, quy tắc cục bộ, không gọi AI)'];
  const quality = analysis.quality || {};

  if (analysis.status === 'insufficient') {
    lines.push('- Trạng thái: CHƯA ĐỦ DỮ LIỆU (0 bài làm hợp lệ của tài khoản hiện tại) → không kết luận điểm yếu hay tiến bộ.');
    if (analysis.isGuest) {
      lines.push('- Lý do: người học chưa đăng nhập nên không dùng lịch sử cá nhân nào (không dùng dữ liệu của người khác).');
    } else if (quality.invalidRecords || quality.duplicatesRemoved) {
      lines.push(`- Lý do: đã loại ${quality.invalidRecords || 0} bản ghi lỗi và ${quality.duplicatesRemoved || 0} bản ghi trùng, không còn bài hợp lệ.`);
    } else {
      lines.push('- Lý do: tài khoản này chưa có bài làm nào được ghi nhận trên thiết bị.');
    }
    lines.push('- Đề xuất: làm ít nhất 1 bài thi thử (hoặc ôn tập theo chương) rồi hỏi lại; hiện chưa thể kết luận.');
    lines.push('- Giới hạn: lịch sử chỉ có chapterStats cấp chương; không suy đoán theo câu hỏi hay khái niệm.');
    return lines.join('\n');
  }

  const scope = analysis.scope;
  const overall = analysis.overall;
  const thresholds = analysis.thresholds;
  lines.push(`- Phạm vi: ${scope.examsAnalyzed} bài hợp lệ (${formatDateLabel(scope.dateFrom)} → ${formatDateLabel(scope.dateTo)}), ${scope.questionsAnalyzed} câu; mức dữ liệu: ${DATA_STATUS_LABELS[analysis.status] || analysis.status}.`);
  lines.push(`- Tổng thể: đúng ${overall.correct}/${overall.questions} câu (${overall.accuracyPct}%), sai ${overall.wrong}; độ chắc chắn: ${CONFIDENCE_LABELS[overall.confidence] || overall.confidence}.`);

  const skipped = [];
  if (quality.duplicatesRemoved) skipped.push(`${quality.duplicatesRemoved} bản ghi trùng`);
  if (quality.invalidRecords) skipped.push(`${quality.invalidRecords} bản ghi lỗi`);
  if (quality.invalidChapterEntries) skipped.push(`${quality.invalidChapterEntries} mục chương lỗi`);
  if (skipped.length) lines.push(`- Đã bỏ qua: ${skipped.join(', ')}.`);

  if (analysis.recommendations.length) {
    lines.push(`- Ưu tiên ôn (tối đa ${thresholds.maxRecommendations}, xếp theo mức yếu → số câu sai → tỷ lệ đúng thấp):`);
    analysis.recommendations.forEach(item => {
      const stateLabel = item.status === 'weak' ? 'yếu' : 'cần lưu ý';
      const caveat = item.tentative ? '; mới ít dữ liệu, cần thêm bài để xác nhận' : '';
      const materialText = item.link
        ? `có liên kết: ${describeLink(item.link)}`
        : `CHƯA CÓ LIÊN KẾT bài học (${item.linkReasonLabel || item.linkReason})`;
      lines.push(`  ${item.rank}. ${item.label} — đúng ${item.correct}/${item.attempts} câu (${item.accuracyPct}%), sai ${item.wrong}, qua ${item.exams} bài; mức ${stateLabel}; chắc chắn ${CONFIDENCE_LABELS[item.confidence] || item.confidence}${caveat}; ${materialText}.`);
    });
  } else {
    lines.push('- Ưu tiên ôn: không có nhóm nào dưới 70% đúng với đủ số câu để xếp hạng.');
  }

  const recommendedKeys = new Set(analysis.recommendations.map(item => item.groupKey));
  const otherGroups = analysis.groups
    .filter(group => !recommendedKeys.has(group.groupKey))
    .slice(0, thresholds.maxOtherGroupsInContext);
  if (otherGroups.length) {
    const parts = otherGroups.map(group => {
      const detail = group.status === 'insufficient'
        ? `chưa đủ dữ liệu (mới ${group.attempts} câu)`
        : `đúng ${group.correct}/${group.attempts} câu (${group.accuracyPct}%), sai ${group.wrong}`;
      return `${group.label}: ${detail}, qua ${group.exams} bài, chắc chắn ${CONFIDENCE_LABELS[group.confidence] || group.confidence}`;
    });
    lines.push(`- Nhóm khác có dữ liệu: ${parts.join('; ')}.`);
  }

  if (analysis.trend.status === 'insufficient-data') {
    lines.push(`- Xu hướng: chưa kết luận (${analysis.trend.reason}).`);
  } else {
    const trend = analysis.trend;
    const sign = trend.deltaPts >= 0 ? '+' : '';
    lines.push(`- Xu hướng (${trend.scopeLabel}): ${trend.comparedExams} bài gần nhất TB ${trend.recentAvgPct}% so với ${trend.comparedExams} bài trước đó TB ${trend.earlierAvgPct}% (trên ${trend.exams} bài) → ${sign}${trend.deltaPts} điểm %: ${TREND_LABELS[trend.status] || trend.status}; chắc chắn ${CONFIDENCE_LABELS[trend.confidence] || trend.confidence}.`);
  }

  if (analysis.limitations.length) {
    lines.push(`- Chưa thể kết luận / giới hạn: ${analysis.limitations.join(' ')}`);
  }
  return lines.join('\n');
}

/**
 * Câu trả lời cục bộ ngắn gọn khi chưa đủ dữ liệu để phân tích (không gọi AI).
 * @param {object} analysis — kết quả analyzeLearning() với status 'insufficient'
 * @returns {string}
 */
export function formatLearningInsufficientReply(analysis) {
  const quality = analysis?.quality || {};
  if (analysis?.isGuest) {
    return 'Tớ chưa thể phân tích học tập cho bạn vì bạn đang ở chế độ khách nên không có lịch sử cá nhân nào được dùng (tớ không lấy dữ liệu của người khác). Bạn đăng nhập tài khoản của mình, làm thử ít nhất một bài thi thử hoặc ôn tập theo chương, rồi hỏi lại tớ nhé — khi đó tớ sẽ chỉ ra chương nên ôn dựa trên kết quả thật.';
  }
  const skipped = [];
  if (quality.invalidRecords) skipped.push(`${quality.invalidRecords} bản ghi lỗi`);
  if (quality.duplicatesRemoved) skipped.push(`${quality.duplicatesRemoved} bản ghi trùng`);
  const skippedText = skipped.length ? ` (đã bỏ qua ${skipped.join(' và ')} không hợp lệ)` : '';
  return `Tài khoản này chưa có bài làm hợp lệ nào để phân tích${skippedText}. Bạn làm thử ít nhất một bài thi thử hoặc ôn tập theo chương, rồi hỏi lại tớ để tớ chỉ ra phần nên ôn ưu tiên nhé.`;
}
