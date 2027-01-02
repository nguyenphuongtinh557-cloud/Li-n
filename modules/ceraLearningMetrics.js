/**
 * ceraLearningMetrics.js — Bộ đếm mức sử dụng tối thiểu của vòng học tập CERA.
 *
 * Module THUẦN: không đọc/ghi localStorage, không gọi mạng/AI, không thao tác DOM.
 * Chỉ giữ 3 tổng số đếm cố định, không lưu UID, email, nội dung chat hay câu hỏi.
 */

export const CERA_LEARNING_METRIC_EVENTS = Object.freeze([
  'suggestion_open_material',
  'suggestion_practice_start',
  'suggestion_practice_complete'
]);

const MAX_COUNT = 1_000_000_000;

function normalizeCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_COUNT, Math.floor(n));
}

function emptyCounts() {
  return {
    suggestion_open_material: 0,
    suggestion_practice_start: 0,
    suggestion_practice_complete: 0
  };
}

/** Chuẩn hóa dữ liệu bộ đếm thô thành cấu trúc an toàn, cố định. */
export function normalizeLearningMetrics(raw) {
  const counts = emptyCounts();
  if (raw && typeof raw === 'object' && raw.counts && typeof raw.counts === 'object') {
    CERA_LEARNING_METRIC_EVENTS.forEach(eventName => {
      counts[eventName] = normalizeCount(raw.counts[eventName]);
    });
  }
  return { version: 1, counts };
}

/**
 * Ghi nhận một sự kiện vào bộ đếm (không sửa đổi đối tượng đầu vào).
 * @returns {{ recorded: boolean, metrics: { version: number, counts: Record<string, number> } }}
 */
export function recordLearningMetric(metrics, eventName) {
  const next = normalizeLearningMetrics(metrics);
  if (!CERA_LEARNING_METRIC_EVENTS.includes(eventName)) {
    return { recorded: false, metrics: next };
  }
  next.counts[eventName] = normalizeCount(next.counts[eventName] + 1);
  return { recorded: true, metrics: next };
}
