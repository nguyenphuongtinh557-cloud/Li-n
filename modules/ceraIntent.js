/**
 * ceraIntent.js — Bộ phân loại ý định thuần cho CERA.
 *
 * Hàm classifyCeraIntent() không gọi API, không đọc/ghi dữ liệu và không thao
 * tác DOM. Nó chỉ nhận văn bản + trạng thái cần thiết rồi trả về nhánh xử lý,
 * giữ đúng thứ tự ưu tiên của ceraChat() trước khi tách module:
 *   premium → verify_question → action → question_by_id → current_question → chat
 */

export const CERA_INTENTS = Object.freeze({
  PREMIUM: 'premium',
  VERIFY_QUESTION: 'verify_question',
  ACTION: 'action',
  QUESTION_BY_ID: 'question_by_id',
  CURRENT_QUESTION: 'current_question',
  CHAT: 'chat'
});

export const DEFAULT_PREMIUM_MODEL_ID = 'deepseek-r1';

// Người học báo câu hỏi sai/lỗi (chỉ xét khi đang có câu hỏi ôn, không phải màn xem lại bài thi).
export const REPORT_WRONG_PATTERN = /câu\s*(này|đó|trên|số\s*\d+|#?\d+)?\s*(bị\s*)?(sai|lỗi|nhầm|không\s*đúng|không\s*chính\s*xác)/;

// Yêu cầu thao tác văn bản / giải thích sâu.
export const ACTION_PATTERN = /(dịch|translate|nghĩa\s*là|nghĩa\s*của|tóm\s*tắt|sâu\s*hơn|ví\s*dụ|tại\s*sao|phân\s*tích|so\s*sánh|cho\s*biết|như\s*thế\s*nào|hướng\s*dẫn)/i;

// Hỏi câu hỏi theo ID ngắn (VD: "câu 15", "#15").
export const QUESTION_BY_ID_PATTERN = /^câu\s*(?:số\s*|#?)?(\d+)$/;

// Hỏi về câu đang hiển thị (VD: "câu này", "câu hiện tại").
export const CURRENT_QUESTION_KEYWORDS = Object.freeze(['câu này', 'câu trên', 'câu đó', 'câu hiện tại']);

/**
 * Phân loại ý định cho một lượt chat CERA.
 *
 * @param {string} userText — tin nhắn thô của người học
 * @param {object} [state]
 * @param {boolean} [state.isPremium] — UI đang chọn model Premium
 * @param {string} [state.premiumModelId] — mã model Premium UI gửi lên
 * @param {boolean} [state.hasCurrentQuestion] — có câu hỏi đang ôn (_currentContext)
 * @param {boolean} [state.isExamReview] — câu hỏi thuộc màn xem lại bài thi
 * @returns {{ intent: string, modelId?: string, questionId?: number }}
 */
export function classifyCeraIntent(userText, state = {}) {
  const raw = String(userText ?? '');
  const text = raw.trim().toLowerCase();
  const hasCurrentQuestion = Boolean(state.hasCurrentQuestion);
  const isExamReview = Boolean(state.isExamReview);

  if (state.isPremium || state.premiumModelId) {
    return {
      intent: CERA_INTENTS.PREMIUM,
      modelId: state.premiumModelId || DEFAULT_PREMIUM_MODEL_ID
    };
  }

  if (REPORT_WRONG_PATTERN.test(text) && hasCurrentQuestion && !isExamReview) {
    return { intent: CERA_INTENTS.VERIFY_QUESTION };
  }

  if (ACTION_PATTERN.test(raw)) {
    return { intent: CERA_INTENTS.ACTION };
  }

  const idMatch = text.match(QUESTION_BY_ID_PATTERN);
  if (idMatch) {
    return { intent: CERA_INTENTS.QUESTION_BY_ID, questionId: parseInt(idMatch[1], 10) };
  }

  if (hasCurrentQuestion && !isExamReview && CURRENT_QUESTION_KEYWORDS.some(keyword => text === keyword || text.includes(keyword))) {
    return { intent: CERA_INTENTS.CURRENT_QUESTION };
  }

  return { intent: CERA_INTENTS.CHAT };
}
