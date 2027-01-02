/**
 * ceraOwnership.js — Xác định chủ sở hữu dữ liệu học tập cá nhân cho CERA.
 *
 * Module thuần, không gọi API, không đọc/ghi localStorage, không thao tác DOM.
 * Danh tính được lấy từ phiên đang đăng nhập của ứng dụng
 * (AuthModule.user || NavController.currentUser), không lấy từ tham số do
 * client tự truyền.
 *
 * Lưu ý: UID gắn trong localStorage chỉ dùng để phân tách dữ liệu cục bộ trên
 * trình duyệt, KHÔNG phải cơ chế phân quyền bảo mật phía server.
 */

// Trường UID chuẩn cho bản ghi kết quả thi mới (khớp quy ước ownerUid của dự án).
export const EXAM_OWNER_UID_FIELD = 'ownerUid';

// Các trường có thể mang UID trên bản ghi lịch sử (bản mới dùng ownerUid).
const UID_FIELDS = ['ownerUid', 'uid', 'userId'];
// Các trường email chỉ dùng để đối chiếu tính nhất quán khi bản ghi đã có UID.
const EMAIL_FIELDS = ['ownerEmail', 'userEmail', 'email'];

function defaultScope() {
  return typeof window !== 'undefined' ? window : {};
}

function currentSessionUser(scope = defaultScope()) {
  const user = scope?.AuthModule?.user || scope?.NavController?.currentUser || null;
  return user && typeof user === 'object' ? user : null;
}

/**
 * Chuẩn hóa UID: giữ nguyên hoa/thường (UID phân biệt hoa thường), chỉ trim
 * khoảng trắng; loại giá trị rỗng và nhãn khách 'guest'.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeOwnerUid(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const uid = String(value).trim();
  if (!uid || uid.toLowerCase() === 'guest') return '';
  return uid;
}

/**
 * Chuẩn hóa email để đối chiếu: trim + chữ thường.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeOwnerEmail(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const email = String(value).trim().toLowerCase();
  if (!email || email === 'guest') return '';
  return email;
}

/**
 * Danh tính người học đang đăng nhập từ phiên ứng dụng hiện tại.
 * @param {object} [scope] — mặc định window
 * @returns {{uid: string, email: string} | null}
 */
export function getCeraLearnerIdentity(scope = defaultScope()) {
  const user = currentSessionUser(scope);
  if (!user) return null;
  const uid = normalizeOwnerUid(user.uid);
  const email = normalizeOwnerEmail(user.email);
  if (!uid && !email) return null;
  return { uid, email };
}

/**
 * UID của tài khoản đang đăng nhập tại thời điểm gọi; rỗng nếu là khách.
 * @param {object} [scope]
 * @returns {string}
 */
export function getSessionOwnerUid(scope = defaultScope()) {
  const user = currentSessionUser(scope);
  return user ? normalizeOwnerUid(user.uid) : '';
}

/**
 * Ghi nhận chủ phiên thi tại thời điểm bắt đầu: UID tài khoản đang đăng nhập,
 * hoặc '' nếu là khách / chưa xác định.
 * @param {object} [scope]
 * @returns {string}
 */
export function captureExamOwner(scope = defaultScope()) {
  return getSessionOwnerUid(scope);
}

/**
 * Đọc chủ phiên từ bản lưu qlcl_exam_session_v1 khi khôi phục sau khi tải lại
 * trang. Không suy ra từ tài khoản đang đăng nhập: phiên cũ thiếu ownerUid
 * được giữ là '' (không có chủ), không tự gán.
 * @param {object} savedSession
 * @returns {string}
 */
export function restoreExamSessionOwner(savedSession) {
  if (!savedSession || typeof savedSession !== 'object') return '';
  return normalizeOwnerUid(savedSession.ownerUid);
}

/**
 * Phân loại bản lưu phiên thi theo cấu trúc trường ownerUid:
 * - 'account': ownerUid là chuỗi UID hợp lệ (không rỗng, không phải 'guest').
 * - 'guest': ownerUid là chuỗi rỗng tường minh — định dạng saveExamSession()
 *   hiện tại ghi cho phiên bắt đầu khi chưa đăng nhập.
 * - 'legacy-unowned': không có trường ownerUid, hoặc giá trị không đúng định
 *   dạng mới ('guest', null, object, số, chuỗi khoảng trắng...). Đây là phiên
 *   cũ/không đủ căn cứ xác định chủ nên phải xử lý an toàn như chưa rõ chủ.
 *
 * Giới hạn: nếu bản lưu bị sửa thủ công để có ownerUid: '' thì không thể phân
 * biệt với phiên khách mới; mọi trường hợp thiếu trường hoặc sai kiểu đều bị
 * xếp vào 'legacy-unowned', không tự gán chủ.
 *
 * @param {object} savedSession
 * @returns {{kind: 'account'|'guest'|'legacy-unowned', ownerUid: string}}
 */
export function classifyExamSessionOwner(savedSession) {
  if (!savedSession || typeof savedSession !== 'object' || Array.isArray(savedSession)) {
    return { kind: 'legacy-unowned', ownerUid: '' };
  }
  if (!Object.prototype.hasOwnProperty.call(savedSession, 'ownerUid')) {
    return { kind: 'legacy-unowned', ownerUid: '' };
  }
  const raw = savedSession.ownerUid;
  if (typeof raw !== 'string') return { kind: 'legacy-unowned', ownerUid: '' };
  const uid = normalizeOwnerUid(raw);
  if (uid) return { kind: 'account', ownerUid: uid };
  if (raw === '') return { kind: 'guest', ownerUid: '' };
  return { kind: 'legacy-unowned', ownerUid: '' };
}

/**
 * Kiểm tra chủ phiên thi đã lưu có khớp danh tính hiện tại hay không, dùng
 * chung cho lúc khôi phục sau tải lại trang và lúc tài khoản đổi giữa phiên.
 *
 * - Phiên tài khoản ('account'): chỉ cho khôi phục khi chủ đã lưu trùng chính
 *   xác UID hiện tại (phân biệt hoa/thường). Khách hoặc tài khoản khác → không.
 * - Phiên khách mới ('guest', ownerUid: '' tường minh): chỉ khách được khôi
 *   phục; khi đang đăng nhập tài khoản → không (tránh mở/gán cho tài khoản).
 * - Phiên cũ/không rõ chủ ('legacy-unowned'): KHÔNG cho khôi phục cho bất kỳ ai,
 *   kể cả khách; bản lưu vẫn được giữ nguyên, không tự gán chủ.
 *
 * @param {object} savedSession — bản ghi qlcl_exam_session_v1 đã đọc từ localStorage
 * @param {object} [scope]
 * @returns {{allowed: boolean, reason: 'matched'|'guest'|'signed-out'|'account-mismatch'|'guest-session-signed-in'|'legacy-unowned', ownerUid: string, currentUid: string}}
 */
export function resolveExamSessionRestore(savedSession, scope = defaultScope()) {
  const classification = classifyExamSessionOwner(savedSession);
  const currentUid = getSessionOwnerUid(scope);

  if (classification.kind === 'account') {
    const ownerUid = classification.ownerUid;
    if (currentUid === ownerUid) {
      return { allowed: true, reason: 'matched', ownerUid, currentUid };
    }
    return {
      allowed: false,
      reason: currentUid ? 'account-mismatch' : 'signed-out',
      ownerUid,
      currentUid,
    };
  }

  if (classification.kind === 'guest') {
    if (!currentUid) {
      return { allowed: true, reason: 'guest', ownerUid: '', currentUid: '' };
    }
    return { allowed: false, reason: 'guest-session-signed-in', ownerUid: '', currentUid };
  }

  return { allowed: false, reason: 'legacy-unowned', ownerUid: '', currentUid };
}

/**
 * Chủ phiên đang thao tác (kể cả khách với ownerUid rỗng) có còn trùng danh
 * tính hiện tại không. Dùng để đóng/ẩn bài thi đang mở khi đổi tài khoản.
 *
 * @param {unknown} ownerUid
 * @param {object} [scope]
 * @returns {boolean}
 */
export function isExamSessionActorCurrent(ownerUid, scope = defaultScope()) {
  return normalizeOwnerUid(ownerUid) === getSessionOwnerUid(scope);
}

/**
 * Kiểm tra quyền sở hữu kết quả lúc nộp bài.
 * - Chỉ trả ownerUid khi chủ phiên đã ghi nhận VÀ trùng chính xác (phân biệt
 *   hoa/thường) với tài khoản đang đăng nhập lúc nộp.
 * - Phiên khách, phiên thiếu chủ, đăng xuất giữa chừng hoặc đổi sang tài khoản
 *   khác đều trả ownerUid rỗng (kết quả lưu không gắn chủ).
 *
 * @param {string} sessionOwnerUid — chủ đã ghi nhận khi bắt đầu/khôi phục phiên
 * @param {object} [scope]
 * @returns {{ownerUid: string, status: 'matched'|'guest'|'guest-session-signed-in'|'signed-out'|'account-changed'}}
 */
export function resolveExamResultOwnership(sessionOwnerUid, scope = defaultScope()) {
  const sessionUid = normalizeOwnerUid(sessionOwnerUid);
  const currentUid = getSessionOwnerUid(scope);
  if (!sessionUid) {
    return { ownerUid: '', status: currentUid ? 'guest-session-signed-in' : 'guest' };
  }
  if (!currentUid) return { ownerUid: '', status: 'signed-out' };
  if (sessionUid !== currentUid) return { ownerUid: '', status: 'account-changed' };
  return { ownerUid: sessionUid, status: 'matched' };
}

/**
 * Gắn chủ sở hữu cho kết quả thi dựa trên chủ phiên đã ghi nhận lúc bắt đầu
 * và tài khoản hiện tại lúc nộp. Không sửa object đầu vào.
 * - Chỉ gắn ownerUid khi chủ phiên trùng tài khoản hiện tại.
 * - Mọi trường hợp khác (khách, thiếu chủ, đổi tài khoản, đăng xuất): không gắn
 *   ownerUid (và xóa nếu đầu vào lỡ có).
 *
 * @param {object} result
 * @param {string} sessionOwnerUid
 * @param {object} [scope]
 * @returns {object}
 */
export function attachExamOwner(result, sessionOwnerUid, scope = defaultScope()) {
  const record = result && typeof result === 'object' && !Array.isArray(result) ? { ...result } : {};
  const { ownerUid } = resolveExamResultOwnership(sessionOwnerUid, scope);
  if (ownerUid) record[EXAM_OWNER_UID_FIELD] = ownerUid;
  else delete record[EXAM_OWNER_UID_FIELD];
  return record;
}

function uniqueNonEmpty(values) {
  return [...new Set(values.filter(Boolean))];
}

/**
 * Lọc lịch sử thi cho đúng người học đang đăng nhập.
 *
 * Quy tắc:
 * - Bắt buộc có danh tính phiên với UID hợp lệ; khách luôn nhận mảng rỗng.
 * - Bản ghi phải có UID (các trường ownerUid/uid/userId). Bản ghi chỉ có email
 *   bị loại vì cơ chế lưu hiện tại chỉ ghi UID cho bản ghi mới.
 * - UID so khớp chính xác, phân biệt hoa/thường.
 * - Nhiều UID khác nhau hoặc nhiều email khác nhau trong cùng bản ghi → mâu
 *   thuẫn, loại bỏ.
 * - Nếu bản ghi có email, email đó phải khớp email danh tính phiên (không phân
 *   biệt hoa/thường); lệch → mâu thuẫn, loại bỏ.
 *
 * @param {Array} history
 * @param {{uid?: string, email?: string} | null} identity
 * @returns {Array}
 */
export function filterHistoryForLearner(history, identity) {
  const sessionUid = normalizeOwnerUid(identity?.uid);
  if (!sessionUid || !Array.isArray(history)) return [];
  const sessionEmail = normalizeOwnerEmail(identity?.email);
  return history.filter(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const uids = uniqueNonEmpty(UID_FIELDS.map(field => normalizeOwnerUid(item[field])));
    if (uids.length !== 1 || uids[0] !== sessionUid) return false;
    const emails = uniqueNonEmpty(EMAIL_FIELDS.map(field => normalizeOwnerEmail(item[field])));
    if (emails.length > 1) return false;
    if (emails.length === 1 && (!sessionEmail || emails[0] !== sessionEmail)) return false;
    return true;
  });
}

/**
 * Lịch sử thi cá nhân của phiên hiện tại trên trình duyệt: áp dụng đúng quy
 * tắc filterHistoryForLearner (UID khớp chính xác, bỏ bản ghi vô chủ/mâu thuẫn;
 * khách nhận mảng rỗng). Dùng chung cho màn Lịch sử thi, thống kê cá nhân và
 * các khối tóm tắt lịch sử trong giao diện.
 *
 * @param {Array} history — toàn bộ lịch sử cục bộ (DB.getHistory())
 * @param {object} [scope]
 * @returns {Array}
 */
export function getPersonalExamHistory(history, scope = defaultScope()) {
  return filterHistoryForLearner(history, getCeraLearnerIdentity(scope));
}
