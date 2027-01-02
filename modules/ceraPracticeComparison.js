/**
 * ceraPracticeComparison.js — So sánh lần luyện chương hiện tại với lần làm trước
 * của chính người học trên cùng môn + cùng chương bằng quy tắc cục bộ.
 *
 * Module THUẦN: không gọi mạng/AI, không đọc/ghi localStorage, không thao tác DOM.
 * Kết quả chỉ mang tính tương đồng tương đối, không khẳng định nguyên nhân.
 */

function normalizeText(value) {
  return String(value ?? '').trim();
}

function normalizeSubjectId(value) {
  return normalizeText(value).toUpperCase();
}

function normalizeChapter(value) {
  if (value === null || value === undefined) return '';
  const text = normalizeText(value);
  if (!text || text === 'null' || text === 'undefined') return '';
  return text;
}

function finiteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function formatNumber(value) {
  const n = round1(value);
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}

function formatDelta(value) {
  const n = round1(value);
  if (n > 0) return `+${formatNumber(n)}`;
  if (n < 0) return `−${formatNumber(Math.abs(n))}`;
  return '0';
}

function totalOf(record) {
  const total = finiteNumber(record?.total, NaN);
  if (Number.isFinite(total) && total > 0) return total;
  const metaTotal = finiteNumber(record?.meta?.total, NaN);
  return Number.isFinite(metaTotal) && metaTotal > 0 ? metaTotal : 0;
}

function pctOf(record) {
  const pct = finiteNumber(record?.pct, NaN);
  if (Number.isFinite(pct)) return Math.max(0, Math.min(100, pct));
  const total = totalOf(record);
  const correct = finiteNumber(record?.correct, 0);
  return total > 0 ? Math.round(correct / total * 100) : 0;
}

function correctOf(record) {
  return Math.max(0, finiteNumber(record?.correct, 0));
}

/** Môn của một bản ghi kết quả (chỉ đọc trường môn, không suy đoán theo UI). */
export function getComparisonSubjectId(record) {
  if (!record || typeof record !== 'object') return '';
  const meta = record.meta && typeof record.meta === 'object' ? record.meta : {};
  const ceraPractice = meta.ceraPractice && typeof meta.ceraPractice === 'object' ? meta.ceraPractice : {};
  return normalizeSubjectId(meta.subjectId || meta.subjectCode || ceraPractice.subjectId || '');
}

function chapterOf(record) {
  const meta = record?.meta && typeof record.meta === 'object' ? record.meta : {};
  const ceraPractice = meta.ceraPractice && typeof meta.ceraPractice === 'object' ? meta.ceraPractice : {};
  if (ceraPractice.chapter !== undefined && ceraPractice.chapter !== null && normalizeChapter(ceraPractice.chapter)) {
    return normalizeChapter(ceraPractice.chapter);
  }
  const reviewChapter = meta.review && typeof meta.review === 'object' ? meta.review.chapter : undefined;
  return normalizeChapter(reviewChapter);
}

function hasChapterStatsFor(record, chapter) {
  const stats = record?.chapterStats;
  if (!stats || typeof stats !== 'object') return false;
  if (Object.prototype.hasOwnProperty.call(stats, chapter)) return true;
  return Object.keys(stats).some(key => normalizeChapter(key) === chapter);
}

function matchesPrevious(record, current, subjectId, chapter) {
  if (!record || typeof record !== 'object') return false;
  if (record === current) return false;
  if (getComparisonSubjectId(record) !== subjectId) return false;

  const currentOwner = normalizeText(current?.ownerUid);
  const prevOwner = normalizeText(record?.ownerUid);
  if (currentOwner !== prevOwner) return false;

  if (totalOf(record) !== totalOf(current)) return false;
  return chapterOf(record) === chapter || hasChapterStatsFor(record, chapter);
}

function dateValue(record) {
  const time = new Date(record?.date).getTime();
  return Number.isFinite(time) ? time : 0;
}

function diffLine(label, record) {
  const stats = record?.diffStats;
  if (!stats || typeof stats !== 'object') return '';
  const parts = [];
  [[1, 'Dễ'], [2, 'Trung bình'], [3, 'Khó']].forEach(([level, name]) => {
    const item = stats[level];
    if (!item || typeof item !== 'object') return;
    const total = finiteNumber(item.t, 0);
    if (total <= 0) return;
    parts.push(`${name} ${Math.max(0, finiteNumber(item.c, 0))}/${total}`);
  });
  return parts.length ? `${label}: ${parts.join(' · ')}` : '';
}

function questionIdSet(record) {
  if (!Array.isArray(record?.questionIds)) return null;
  return new Set(record.questionIds.map(id => normalizeText(id)).filter(Boolean));
}

function repeatNote(previous, current) {
  const prevIds = questionIdSet(previous);
  const curIds = questionIdSet(current);
  if (!prevIds || !curIds || !prevIds.size || !curIds.size) {
    return 'Không đủ danh sách câu hỏi ở cả hai lần để đối chiếu câu lặp.';
  }
  let repeated = 0;
  curIds.forEach(id => { if (prevIds.has(id)) repeated += 1; });
  if (repeated > 0) {
    return `Có ${repeated} câu đã xuất hiện ở cả lần trước và lần này; chênh lệch có thể bị ảnh hưởng bởi việc nhớ đáp án.`;
  }
  return 'Không thấy câu hỏi nào trùng giữa hai lần làm; hai lần có cùng phạm vi môn, chương và số câu.';
}

function baseLimits() {
  return [
    'So sánh chỉ dựa trên dữ liệu làm bài đã lưu của chính bạn; không dùng AI để suy đoán nguyên nhân.',
    'Kết quả này không đủ căn cứ để khẳng định CERA (hay một phương pháp học cụ thể) là nguyên nhân của thay đổi.',
    'Kết quả không tính đến thời gian làm bài, tâm trạng, mức tập trung hay điều kiện làm bài.',
    'Điểm phần trăm được làm tròn nên chênh lệch nhỏ có thể chỉ do làm tròn hoặc khác biệt ngẫu nhiên giữa các bộ câu.'
  ];
}

/**
 * So sánh lần làm hiện tại với lần làm trước gần nhất của cùng người học,
 * cùng môn, cùng chương và cùng số câu.
 */
export function compareChapterPracticeAttempts(params = {}) {
  const current = params.current && typeof params.current === 'object' ? params.current : null;
  const history = Array.isArray(params.history) ? params.history : [];
  const subjectId = normalizeSubjectId(params.subjectId) || getComparisonSubjectId(current);
  const chapter = normalizeChapter(params.chapter);
  const chapterTitle = normalizeText(params.chapterTitle) || (chapter ? `Chương ${chapter}` : '');

  if (!current || !subjectId || !chapter) {
    return { status: 'unavailable', chapterTitle, subjectId, display: null };
  }

  const currentPct = pctOf(current);
  const currentCorrect = correctOf(current);
  const currentTotal = totalOf(current);
  const currentLine = `Lần này: ${formatNumber(currentPct)}% đúng (${currentCorrect}/${currentTotal} câu)`;
  const currentDifficultyLine = diffLine('Độ khó lần này', current);

  const previousAttempts = history
    .filter(record => matchesPrevious(record, current, subjectId, chapter))
    .sort((a, b) => dateValue(b) - dateValue(a));
  const previous = previousAttempts[0] || null;

  if (!previous) {
    const limits = [
      ...baseLimits(),
      'Chưa có lần làm trước phù hợp (cùng môn, cùng chương và cùng số câu) nên chưa thể so sánh chênh lệch.'
    ];
    return {
      status: 'first-attempt',
      subjectId,
      chapter,
      chapterTitle,
      previousCount: 0,
      display: {
        title: 'So sánh với lần làm trước',
        badge: 'Chưa có lần trước để so sánh',
        tone: 'info',
        previousLine: 'Chưa có lần làm bài trước đó cho chương này.',
        previousDifficultyLine: '',
        currentLine,
        currentDifficultyLine,
        deltaLine: '',
        conclusion: 'Đây là lần đầu ghi nhận kết quả luyện tập chương này, nên chưa có căn cứ để so sánh với lần trước.',
        notes: [],
        limits
      }
    };
  }

  const prevPct = pctOf(previous);
  const prevCorrect = correctOf(previous);
  const prevTotal = totalOf(previous);
  const delta = round1(currentPct - prevPct);
  const prevLine = `Lần trước: ${formatNumber(prevPct)}% đúng (${prevCorrect}/${prevTotal} câu)`;

  let conclusion;
  if (delta > 0) {
    conclusion = `Lần này cao hơn lần trước ${formatNumber(delta)} điểm phần trăm. Đây chỉ là so sánh tương đối; không khẳng định nguyên nhân đến từ CERA hay bất kỳ yếu tố nào khác.`;
  } else if (delta < 0) {
    conclusion = `Lần này thấp hơn lần trước ${formatNumber(Math.abs(delta))} điểm phần trăm. Đây chỉ là so sánh tương đối; không khẳng định nguyên nhân đến từ CERA hay bất kỳ yếu tố nào khác.`;
  } else {
    conclusion = 'Hai lần có tỉ lệ đúng bằng nhau. Đây chỉ là so sánh tương đối; không khẳng định nguyên nhân đến từ CERA hay bất kỳ yếu tố nào khác.';
  }

  const limits = [
    ...baseLimits(),
    'Hai lần cùng môn, cùng chương và cùng số câu nên chỉ tương đồng tương đối về nội dung và độ khó.',
    `Có ${previousAttempts.length} lần làm trước phù hợp với cùng môn, cùng chương và cùng số câu; đang so với lần gần nhất.`
  ];

  return {
    status: 'comparable',
    subjectId,
    chapter,
    chapterTitle,
    previousCount: previousAttempts.length,
    previousDate: previous.date || null,
    delta,
    display: {
      title: 'So sánh với lần làm trước',
      badge: 'Đủ căn cứ so sánh tương đối',
      tone: 'ok',
      previousLine: prevLine,
      previousDifficultyLine: diffLine('Độ khó lần trước', previous),
      currentLine,
      currentDifficultyLine,
      deltaLine: `Chênh lệch % đúng: ${formatDelta(delta)}`,
      conclusion,
      notes: [repeatNote(previous, current)],
      limits
    }
  };
}
