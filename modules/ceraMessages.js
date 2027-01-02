/**
 * ceraMessages.js — Chuẩn hóa vai trò tin nhắn hội thoại cho CERA.
 *
 * Module thuần, không gọi API, không đọc/ghi dữ liệu và không thao tác DOM.
 * Ứng dụng lưu tin nhắn trợ lý với role 'bot' (app.js), trong khi các nhà cung
 * cấp AI và bộ nén lịch sử chỉ hiểu 'assistant'. Hàm ở đây quy đổi an toàn:
 *   - 'user'                     → 'user'
 *   - 'bot' | 'assistant' | 'model' → 'assistant'
 *   - role khác / thiếu         → bị loại bỏ (không đoán thành vai trò khác)
 * Nội dung tin nhắn được giữ nguyên.
 */

const ASSISTANT_ROLES = new Set(['bot', 'assistant', 'model']);

/**
 * @param {unknown} role
 * @returns {'user'|'assistant'|null}
 */
export function normalizeConversationRole(role) {
  const value = String(role ?? '').trim().toLowerCase();
  if (value === 'user') return 'user';
  if (ASSISTANT_ROLES.has(value)) return 'assistant';
  return null;
}

/**
 * Lọc + chuẩn hóa lịch sử hội thoại trước khi gửi cho dịch vụ AI.
 * Giữ nguyên nội dung và thứ tự các tin hợp lệ.
 *
 * @param {Array} history
 * @param {{ limit?: number }} [options] — limit: chỉ lấy tối đa N tin cuối (sau khi lọc)
 * @returns {Array<{role: 'user'|'assistant', content: string}>}
 */
export function normalizeConversationMessages(history, { limit } = {}) {
  if (!Array.isArray(history)) return [];
  const normalized = [];
  for (const item of history) {
    if (!item || typeof item !== 'object') continue;
    const role = normalizeConversationRole(item.role);
    if (!role) continue;
    normalized.push({ role, content: String(item.content ?? '') });
  }
  if (Number.isInteger(limit) && limit >= 0) return normalized.slice(-limit);
  return normalized;
}
