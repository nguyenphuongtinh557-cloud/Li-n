/**
 * ceraChapterPractice.js — Xác minh mục tiêu "Luyện tập chương này" từ thẻ gợi ý CERA.
 *
 * Module THUẦN: không gọi mạng/AI, không đọc/ghi localStorage, không thao tác DOM.
 * Chỉ dùng ngân hàng câu hỏi thật được truyền vào; không tự sinh câu hỏi.
 */

export const CERA_CHAPTER_PRACTICE_MAX_QUESTIONS = 10;
const MIN_PRACTICE_QUESTIONS = 2;

function normalizeSubjectId(value) {
  return String(value ?? '').trim().toUpperCase();
}

function normalizeChapter(value) {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  if (!text || text === 'null' || text === 'undefined') return '';
  return text;
}

function questionSubjectId(question) {
  // Cùng quy ước với DB.getBankBySubject: câu tĩnh cũ không ghi subjectId thuộc FT4468.
  return normalizeSubjectId(question?.subjectId || 'FT4468');
}

/** Câu hỏi chỉ được dùng để luyện khi có đề bài, lựa chọn và đáp án đúng hợp lệ. */
export function isValidPracticeQuestion(question) {
  if (!question || typeof question !== 'object') return false;
  const stem = String(question.q ?? '').trim();
  if (!stem) return false;
  if (!Array.isArray(question.options) || question.options.length < 2) return false;
  const correct = Number(question.correct);
  if (!Number.isInteger(correct) || correct < 0 || correct >= question.options.length) return false;
  if (question.invalid === true || question._invalid === true) return false;
  return true;
}

/**
 * Xác minh thẻ gợi ý có đủ căn cứ để mở bài luyện đúng môn + đúng chương hay không.
 * @param {object} item — thẻ gợi ý từ ceraLearningAnalyzer
 * @param {{ bank?: Array, subjectIds?: Array }} [context]
 */
function chapterFromGroupKey(groupKey, subjectId) {
  const key = String(groupKey || '').trim();
  const sep = key.indexOf('||');
  if (sep < 0) return '';
  const keySubject = normalizeSubjectId(key.slice(0, sep));
  if (subjectId && keySubject && keySubject !== subjectId) return '';
  return normalizeChapter(key.slice(sep + 2));
}

function chapterFromTitle(title) {
  const match = String(title || '').match(/chương\s*(\d+)/i);
  return match ? match[1] : '';
}

function chapterValue(chapter) {
  return /^\d+$/.test(chapter) ? Number(chapter) : chapter;
}

export function resolveChapterPracticeTarget(item, context = {}) {
  const subjectId = normalizeSubjectId(item?.subjectId);
  const rawChapter = normalizeChapter(item?.chapter)
    || chapterFromGroupKey(item?.groupKey, subjectId)
    || chapterFromTitle(item?.chapterTitle || item?.label);
  const chapter = rawChapter ? chapterValue(rawChapter) : '';
  const chapterKey = rawChapter;
  const chapterTitle = String(item?.chapterTitle || item?.label || (chapterKey ? `Chương ${chapterKey}` : '')).trim();
  const fail = message => ({ ok: false, subjectId, chapter, chapterTitle, message });

  if (!item || typeof item !== 'object') {
    return fail('Không xác định được chương cần luyện từ gợi ý này.');
  }
  if (!subjectId) {
    return fail('Không xác định được môn học của chương cần luyện.');
  }
  if (!chapter) {
    return fail(`Chương "${chapterTitle || 'chưa rõ'}" không xác định được số chương nên chưa thể tạo bài luyện.`);
  }

  const subjectIds = Array.isArray(context.subjectIds)
    ? context.subjectIds.map(normalizeSubjectId).filter(Boolean)
    : [];
  if (subjectIds.length && !subjectIds.includes(subjectId)) {
    return fail(`Môn ${subjectId} hiện không còn trong danh mục môn học nên chưa thể tạo bài luyện cho "${chapterTitle}".`);
  }

  const bank = Array.isArray(context.bank) ? context.bank : [];
  const pool = bank.filter(question => isValidPracticeQuestion(question)
    && questionSubjectId(question) === subjectId
    && normalizeChapter(question.chapter) === chapterKey);

  if (pool.length < MIN_PRACTICE_QUESTIONS) {
    const detail = pool.length === 0
      ? `Chương "${chapterTitle}" (${subjectId}) chưa đủ câu hỏi phù hợp trong ngân hàng thật (0 câu hỏi phù hợp).`
      : `Chương "${chapterTitle}" (${subjectId}) chưa đủ câu hỏi phù hợp trong ngân hàng thật (chỉ có ${pool.length} câu).`;
    return fail(`${detail} Bạn vẫn có thể mở học liệu cùng chương nếu có.`);
  }

  const questionCount = Math.min(CERA_CHAPTER_PRACTICE_MAX_QUESTIONS, pool.length);
  return {
    ok: true,
    subjectId,
    chapter,
    chapterTitle: chapterTitle || `Chương ${chapterKey}`,
    groupKey: `${subjectId}||${chapterKey}`,
    poolSize: pool.length,
    questionCount,
    sourceNote: `Câu hỏi lấy từ ngân hàng thật của môn (${pool.length} câu phù hợp trong chương); hệ thống không tự tạo câu hỏi bằng AI.`
  };
}
