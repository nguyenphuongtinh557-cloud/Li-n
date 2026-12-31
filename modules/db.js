/**
 * db.js — Persistent Storage Engine
 * Quản lý toàn bộ dữ liệu qua localStorage + Gọi module Sync để đẩy lên GitHub
 */

import { pushToGitHub, pushUserRolesToServer, pushCustomSubjectsToServer, pushAnnouncementToServer, deleteAnnouncementFromServer, pushArticlesToServer, pushResourceToServer, deleteResourceFromServer, pushFeedbackToServer, updateFeedbackOnServer, deleteFeedbackFromServer, pushSubjectDetailsToServer, isLocalSubjectDetailsEditor, persistSubjectDetailsLocally } from './sync.js';
import { FT4488_SEED_QUESTIONS } from '../data/seed_questions_ft4488.js';
import { FT4498_SEED_QUESTIONS } from '../data/seed_questions_ft4498.js';
import { FT4457_QUESTIONS } from '../data/seed_questions_ft4457.js';
import { FT4460_SEED_QUESTIONS } from '../data/seed_questions_ft4460.js';
import { FT4494_SEED_QUESTIONS } from '../data/seed_questions_ft4494.js';
import { FT4483_QUESTIONS } from '../data/seed_questions_ft4483.js';

const KEYS = {
  BANK: 'qlcl_question_bank',
  SOURCES: 'qlcl_sources',
  HISTORY: 'qlcl_exam_history',
  SPACED_REVIEW: 'qlcl_spaced_review_v1',
  SETTINGS: 'qlcl_settings',
  SEED_LOADED: 'qlcl_seed_loaded_v7',
  ACTIVE_SUBJECT: 'qlcl_active_subject',
  CUSTOM_SUBJECTS: 'qlcl_custom_subjects',
  PREMIUM_EMAILS: 'qlcl_premium_emails',
  USER_REGISTRY: 'qlcl_user_registry',
  ANNOUNCEMENTS: 'qlcl_system_announcements',
  NOTIFICATION_READ_STATE: 'qlcl_notification_read_state',
  ARTICLES: 'qlcl_cms_articles',
  RESOURCES: 'qlcl_learning_resources',
  FEEDBACKS: 'qlcl_user_feedbacks',
  SUBJECT_DETAILS: 'qlcl_subject_details',
  STATIC_QUESTION_OVERRIDES: 'qlcl_static_question_overrides',
};

// Ngân hàng tĩnh: luôn có sẵn khi đọc, không chiếm quota localStorage.
// FT4457 dùng schema khác (subject/id chuỗi/chapter chữ) nên chuẩn hóa về dạng chung.
const FT4457_SEED_QUESTIONS = FT4457_QUESTIONS.map((q, index) => ({
  ...q,
  id: Number.isFinite(Number(q.id)) ? Number(q.id) : 920001 + index,
  subjectId: q.subjectId || q.subject || 'FT4457',
  chapter: q.chapter ?? 0,
  _seed: true,
  _static: true
}));

// FT4483 — bộ câu hỏi đã đối chiếu 39 PDF. Dùng dải ID mới để các bản chỉnh cũ không ghi đè.
const FT4483_SEED_QUESTIONS = FT4483_QUESTIONS.map((q, index) => ({
  ...q,
  id: 940001 + index,
  subjectId: q.subjectId || 'FT4483',
  chapter: q.chapter ?? 0,
  _seed: true,
  _static: true
}));

const STATIC_BANK = [
  ...FT4488_SEED_QUESTIONS,
  ...FT4498_SEED_QUESTIONS,
  ...FT4457_SEED_QUESTIONS,
  ...FT4460_SEED_QUESTIONS,
  ...FT4494_SEED_QUESTIONS,
  ...FT4483_SEED_QUESTIONS
].map(q => ({ ...q, _seed: true, _static: true }));
const STATIC_BANK_BY_ID = new Map(STATIC_BANK.map(q => [q.id, q]));
let subjectDetailsSessionCache = null;

function storeSubjectDetailsMap(map) {
  const serialized = JSON.stringify(map);
  try {
    localStorage.setItem(KEYS.SUBJECT_DETAILS, serialized);
    subjectDetailsSessionCache = null;
    return true;
  } catch (error) {
    subjectDetailsSessionCache = serialized;
    console.warn('[Subject details] Không lưu được bộ nhớ trình duyệt; dùng dữ liệu trong phiên hiện tại:', error);
    return false;
  }
}

function readStaticOverrides() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.STATIC_QUESTION_OVERRIDES) || '{}');
  } catch { return {}; }
}

// Thay kho FT4483 cũ một lần. Giữ nguyên lịch sử và ngân hàng các môn khác.
function migrateFt4483Bank() {
  const revision = 'qlcl_ft4483_reviewed_78_v1';
  try {
    if (localStorage.getItem(revision) === 'true') return true;
    const raw = localStorage.getItem(KEYS.BANK);
    const bank = JSON.parse(raw || '[]');
    if (!Array.isArray(bank)) return false;
    const remaining = bank.filter(q => q?.subjectId !== 'FT4483');
    if (remaining.length !== bank.length) {
      localStorage.setItem(KEYS.BANK, JSON.stringify(remaining));
    }
    localStorage.setItem(revision, 'true');
    return true;
  } catch {
    return false;
  }
}

function staticQuestionFieldsChanged(base, candidate) {
  return candidate.q !== base.q
    || candidate.correct !== base.correct
    || (candidate.exp || '') !== (base.exp || '')
    || (candidate.difficulty || 1) !== (base.difficulty || 1)
    || candidate.chapter !== base.chapter
    || JSON.stringify(candidate.options || []) !== JSON.stringify(base.options || []);
}

export function normalizeInteractiveBlock(block = {}, index = 0) {
  const type = ['heading', 'text', 'lessonDocument', 'image', 'imageCaption', 'twoColumn', 'callout', 'list', 'table', 'quiz', 'video', 'resource', 'legacyHtml'].includes(block.type) ? block.type : 'text';
  return { id: block.id || `block_${Date.now()}_${index}`, type, content: block.content ?? '', settings: (block.settings && typeof block.settings === 'object') ? block.settings : {}, order: Number.isFinite(block.order) ? block.order : index };
}

export function normalizeInteractiveLesson(lesson = {}, index = 0) {
  const blocks = Array.isArray(lesson.blocks) ? lesson.blocks.map(normalizeInteractiveBlock) : [];
  const rawAi = lesson.aiSummary && typeof lesson.aiSummary === 'object' ? lesson.aiSummary : {};
  const aiSummary = { enabled: rawAi.enabled === true, contentHash: String(rawAi.contentHash || ''), status: ['ready','stale','empty','none'].includes(rawAi.status) ? rawAi.status : 'none', cache: rawAi.cache && typeof rawAi.cache === 'object' ? rawAi.cache : {}, updatedAt: rawAi.updatedAt || null };
  let content = String(lesson.content || '');
  if (content && blocks.some(block => String(block.content || '') === content)) content = '';
  return { ...lesson, id: lesson.id || `les_${Date.now()}_${index}`, title: String(lesson.title || 'Bài học mới'), description: String(lesson.description || ''), duration: String(lesson.duration || '10:00'), status: lesson.status === 'published' ? 'published' : 'draft', blocks, order: Number.isFinite(lesson.order) ? lesson.order : index, updatedAt: lesson.updatedAt || new Date().toISOString(), content, aiSummary };
}

export function normalizeIntroCanvasItem(item = {}, index = 0) {
  const type = ['text', 'image', 'video'].includes(item.type) ? item.type : 'text';
  const clamp = (value, fallback, min, max) => Math.min(max, Math.max(min, Number.isFinite(Number(value)) ? Number(value) : fallback));
  return { id: item.id || `intro_${Date.now()}_${index}`, type, content: String(item.content || ''), src: String(item.src || ''), alt: String(item.alt || ''), x: clamp(item.x, 8, 0, 92), y: clamp(item.y, 8 + index * 12, 0, 92), width: clamp(item.width, type === 'text' ? 42 : 36, 12, 100), height: clamp(item.height, type === 'text' ? 18 : 28, 8, 100), zIndex: clamp(item.zIndex, index + 1, 1, 99), settings: (item.settings && typeof item.settings === 'object') ? item.settings : {} };
}

export function normalizeInteractiveSubjectDetails(details = {}) {
  const chapters = Array.isArray(details.chapters) ? details.chapters.map((chapter, chapterIndex) => ({ ...chapter, id: chapter.id || `chap_${Date.now()}_${chapterIndex}`, title: String(chapter.title || `Chương ${chapterIndex + 1}`), order: Number.isFinite(chapter.order) ? chapter.order : chapterIndex, lessons: (Array.isArray(chapter.lessons) ? chapter.lessons : []).map(normalizeInteractiveLesson) })) : [];
  const introCanvas = Array.isArray(details.introCanvas) ? details.introCanvas.map(normalizeIntroCanvasItem) : [];
  const introCanvasHeight = Math.min(2400, Math.max(360, Number(details.introCanvasHeight) || 620));
  return { ...details, chapters, introCanvas, introCanvasHeight, updatedAt: details.updatedAt || new Date().toISOString() };
}

function hydrateLessonContent(lesson = {}) {
  if (!lesson.content && Array.isArray(lesson.blocks)) {
    lesson.content = lesson.blocks.map(block => String(block?.content || '')).filter(Boolean).join('');
  }
  return lesson;
}

function hydrateSubjectDetailsContent(details = {}) {
  (details.chapters || []).forEach(chapter => (chapter.lessons || []).forEach(hydrateLessonContent));
  return details;
}

export const DB = {
  isLocalSubjectDetailsEditor() {
    return isLocalSubjectDetailsEditor();
  },

  /** Danh sách Email Premium */
  getPremiumEmails() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.PREMIUM_EMAILS) || '[]');
    } catch { return []; }
  },

  async setPremiumEmails(emails = [], skipSync = false) {
    const premiumEmails = [...new Set((Array.isArray(emails) ? emails : []).map(email => String(email || '').trim().toLowerCase()).filter(Boolean))];
    const users = this.getAllRegisteredUsers();
    localStorage.setItem(KEYS.PREMIUM_EMAILS, JSON.stringify(premiumEmails));
    const synced = skipSync ? true : await pushUserRolesToServer({ premiumEmails, users, updatedAt: new Date().toISOString() });
    return { users, premiumEmails, synced: Boolean(synced) };
  },

  async grantPremium(email) {
    if (!email) return { users: this.getAllRegisteredUsers(), premiumEmails: this.getPremiumEmails(), synced: false };
    const cleanEmail = email.trim().toLowerCase();
    const premiumEmails = this.getPremiumEmails();
    if (!premiumEmails.includes(cleanEmail)) premiumEmails.push(cleanEmail);
    return await this.setPremiumEmails(premiumEmails);
  },

  async revokePremium(email) {
    if (!email) return { users: this.getAllRegisteredUsers(), premiumEmails: this.getPremiumEmails(), synced: false };
    const cleanEmail = email.trim().toLowerCase();
    return await this.setPremiumEmails(this.getPremiumEmails().filter(item => String(item || '').toLowerCase() !== cleanEmail));
  },

  /** Danh sách Học Viên Registered */
  getAllRegisteredUsers() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.USER_REGISTRY) || '[]');
    } catch { return []; }
  },

  mergeUserRolesFromServer(serverRoles = {}) {
    const byEmail = new Map();
    const addUser = (rawUser = {}) => {
      const email = String(rawUser.email || '').trim().toLowerCase();
      if (!email) return;
      const current = byEmail.get(email);
      const candidate = { ...rawUser, email };
      const currentTime = Date.parse(current?.lastLogin || '') || 0;
      const candidateTime = Date.parse(candidate.lastLogin || '') || 0;
      if (!current || candidateTime >= currentTime) {
        byEmail.set(email, { ...current, ...candidate, firstSeen: current?.firstSeen || candidate.firstSeen || candidate.lastLogin || new Date().toISOString() });
      } else {
        byEmail.set(email, { ...candidate, ...current, firstSeen: current.firstSeen || candidate.firstSeen });
      }
    };
    this.getAllRegisteredUsers().forEach(addUser);
    (Array.isArray(serverRoles.users) ? serverRoles.users : []).forEach(addUser);
    const users = [...byEmail.values()].sort((a, b) => (Date.parse(b.lastLogin || '') || 0) - (Date.parse(a.lastLogin || '') || 0));
    const premiumFromRoles = users.filter(u => u.role === 'PREMIUM').map(u => u.email);
    const newbieFromRoles = new Set(users.filter(u => u.role === 'NEWBIE').map(u => u.email));
    const rawPremium = [...this.getPremiumEmails(), ...(Array.isArray(serverRoles.premiumEmails) ? serverRoles.premiumEmails : []), ...premiumFromRoles]
      .map(email => String(email || '').trim().toLowerCase())
      .filter(Boolean);
    const premiumEmails = [...new Set(rawPremium)].filter(email => !newbieFromRoles.has(email) || premiumFromRoles.includes(email));
    localStorage.setItem(KEYS.USER_REGISTRY, JSON.stringify(users));
    localStorage.setItem(KEYS.PREMIUM_EMAILS, JSON.stringify(premiumEmails));
    return { users, premiumEmails };
  },

  async saveUserToRegistry(user, skipSync = false) {
    if (!user || !user.email) return { users: this.getAllRegisteredUsers(), premiumEmails: this.getPremiumEmails(), synced: false };
    const list = this.getAllRegisteredUsers();
    const cleanEmail = user.email.trim().toLowerCase();
    const idx = list.findIndex(item => String(item.email || '').trim().toLowerCase() === cleanEmail);
    const now = new Date().toISOString();
    const userData = { name: user.name || user.displayName || cleanEmail.split('@')[0], email: cleanEmail, avatar: user.avatar || user.photoURL, lastLogin: now, provider: user.provider || 'google.com' };
    if (idx >= 0) list[idx] = { ...list[idx], ...userData, firstSeen: list[idx].firstSeen || now };
    else list.push({ ...userData, firstSeen: now });
    try {
      localStorage.setItem(KEYS.USER_REGISTRY, JSON.stringify(list));
    } catch (error) {
      console.warn('[DB] Không thể lưu danh sách học viên (bộ nhớ trình duyệt đầy):', error);
      return { users: list, premiumEmails: this.getPremiumEmails(), synced: false };
    }
    const premiumEmails = this.getPremiumEmails();
    const synced = skipSync ? true : await pushUserRolesToServer({ premiumEmails, users: list, updatedAt: now });
    return { users: list, premiumEmails, synced: Boolean(synced) };
  },

  /** Thông báo Hệ Thống */
  getAnnouncements() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.ANNOUNCEMENTS) || '[]');
    } catch { return []; }
  },

  getNotificationReadState(userId) {
    try {
      const state = JSON.parse(localStorage.getItem(KEYS.NOTIFICATION_READ_STATE) || '{}');
      return state[userId || 'guest'] || {};
    } catch { return {}; }
  },

  setAnnouncementRead(userId, announcementId, isRead = true) {
    try {
      const state = JSON.parse(localStorage.getItem(KEYS.NOTIFICATION_READ_STATE) || '{}');
      const key = userId || 'guest';
      const userState = state[key] || {};
      if (isRead) userState[announcementId] = new Date().toISOString();
      else delete userState[announcementId];
      state[key] = userState;
      localStorage.setItem(KEYS.NOTIFICATION_READ_STATE, JSON.stringify(state));
      return userState;
    } catch { return {}; }
  },

  getVisibleAnnouncements(user) {
    const role = (user?.role || 'NEWBIE').toUpperCase();
    return this.getAnnouncements().filter(a => {
      const scope = a.scope || 'all';
      const email = (user?.email || '').trim().toLowerCase();
      return scope === 'all' || (scope === 'user' && email && email === String(a.recipientEmail || '').trim().toLowerCase()) || (scope === 'premium' && (role === 'PREMIUM' || role === 'ADMIN')) || (scope === 'newbie' && role === 'NEWBIE');
    });
  },

  mergeAnnouncementsFromServer(remoteAnnouncements = [], deletedIds = []) {
    const tombstones = new Set(Array.isArray(deletedIds) ? deletedIds : []);
    const merged = new Map();
    const add = (announcement = {}) => {
      if (!announcement.id || announcement.deletedAt) return;
      const current = merged.get(announcement.id);
      const currentTime = Date.parse(current?.createdAt || '') || 0;
      const incomingTime = Date.parse(announcement.createdAt || '') || 0;
      if (!current || incomingTime >= currentTime) merged.set(announcement.id, announcement);
    };
    this.getAnnouncements().forEach(item => { if (!tombstones.has(item.id)) add(item); });
    (Array.isArray(remoteAnnouncements) ? remoteAnnouncements : []).forEach(add);
    const list = [...merged.values()].sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    localStorage.setItem(KEYS.ANNOUNCEMENTS, JSON.stringify(list));
    return list;
  },

  async createPremiumRoleAnnouncement(email, eventType) {
    const recipientEmail = String(email || '').trim().toLowerCase();
    if (!recipientEmail || !['premium_granted', 'premium_revoked'].includes(eventType)) {
      return { item: null, list: this.getAnnouncements(), synced: false };
    }

    const isGranted = eventType === 'premium_granted';
    return await this.addAnnouncement({
      scope: 'user',
      recipientEmail,
      type: isGranted ? 'success' : 'alert',
      category: 'Quyền tài khoản',
      title: isGranted ? 'Quyền Premium của bạn đã được kích hoạt' : 'Quyền Premium của bạn đã kết thúc',
      content: isGranted
        ? '<p><strong>Chúc mừng!</strong> Tài khoản của bạn đã được cấp quyền <strong>Premium</strong>.</p><p>Bạn có thể sử dụng các tính năng và AI Models dành cho thành viên Premium ngay bây giờ.</p>'
        : '<p>Quyền <strong>Premium</strong> của tài khoản bạn đã kết thúc.</p><p>Tài khoản hiện đã trở về cấp <strong>Newbie</strong>. Nếu cần hỗ trợ, vui lòng liên hệ quản trị viên.</p>',
      excerpt: isGranted
        ? 'Quyền Premium đã được kích hoạt cho tài khoản của bạn.'
        : 'Quyền Premium của tài khoản bạn đã kết thúc.',
      author: 'Ban Quản trị FTECA 24'
    });
  },

  async addAnnouncement(announcement, skipSync = false) {
    const list = this.getAnnouncements();
    const recipientEmail = String(announcement.recipientEmail || '').trim().toLowerCase();
    const item = {
      id: 'ANN_' + Date.now(), title: announcement.title || 'Thông báo hệ thống', content: announcement.content || '',
      type: announcement.type || 'info', category: announcement.category || announcement.type || 'info', scope: announcement.scope || 'all',
      excerpt: announcement.excerpt || String(announcement.content || '').replace(/<[^>]*>/g, '').slice(0, 180),
      links: Array.isArray(announcement.links) ? announcement.links : [], attachment: announcement.attachment || null, recipientEmail,
      createdAt: new Date().toISOString(), author: announcement.author || 'Admin'
    };
    if (skipSync) {
      list.unshift(item);
      localStorage.setItem(KEYS.ANNOUNCEMENTS, JSON.stringify(list));
      return { item, list, synced: true };
    }

    const result = await pushAnnouncementToServer(item);
    if (result.ok && result.payload?.announcement) {
      const saved = result.payload.announcement;
      const next = this.getAnnouncements().filter(a => a.id !== saved.id);
      next.unshift(saved);
      localStorage.setItem(KEYS.ANNOUNCEMENTS, JSON.stringify(next));
      return { item: saved, list: next, synced: true };
    }

    // Giữ bản nháp trên máy để admin không mất nội dung khi mất mạng.
    list.unshift(item);
    localStorage.setItem(KEYS.ANNOUNCEMENTS, JSON.stringify(list));
    return { item, list, synced: false };
  },

  async deleteAnnouncement(id) {
    const list = this.getAnnouncements().filter(a => a.id !== id);
    localStorage.setItem(KEYS.ANNOUNCEMENTS, JSON.stringify(list));
    const result = await deleteAnnouncementFromServer(id);
    return { list, synced: result.ok };
  },

  // ─── CMS Articles (Bài Viết Giới Thiệu Ngành) ──────────────────────────────
  getArticles() {
    try {
      const stored = JSON.parse(localStorage.getItem(KEYS.ARTICLES) || '[]');
      console.log('[DB] getArticles() returning:', stored.length, 'articles from localStorage');
      return stored;
    } catch (e) {
      console.warn('[DB] getArticles() error:', e);
      return [];
    }
  },

  saveArticle(article, skipSync = false) {
    const list = this.getArticles();
    if (!article.id) {
      article.id = 'ART_' + Date.now();
      article.createdAt = new Date().toISOString();
    }
    article.updatedAt = new Date().toISOString();
    const idx = list.findIndex(a => a.id === article.id);
    if (idx >= 0) list[idx] = article;
    else list.unshift(article);
    localStorage.setItem(KEYS.ARTICLES, JSON.stringify(list));
    if (!skipSync) pushArticlesToServer(list);
    return article;
  },

  deleteArticle(id, skipSync = false) {
    const list = this.getArticles().filter(a => a.id !== id);
    localStorage.setItem(KEYS.ARTICLES, JSON.stringify(list));
    if (!skipSync) pushArticlesToServer(list);
  },

  // ─── Learning Resources (Tài Nguyên Học Tập theo Môn) ──────────────────────
  getResources(subjectId = null) {
    try {
      const all = JSON.parse(localStorage.getItem(KEYS.RESOURCES) || '[]').filter(r => !r.deletedAt);
      return subjectId ? all.filter(r => r.subjectId === subjectId) : all;
    } catch { return []; }
  },

  mergeResourcesFromServer(remoteResources = [], deletedIds = []) {
    const tombstones = new Set(Array.isArray(deletedIds) ? deletedIds : []);
    const merged = new Map();
    const add = (resource = {}) => {
      if (!resource.id || resource.deletedAt || tombstones.has(resource.id)) return;
      const current = merged.get(resource.id);
      const currentTime = Date.parse(current?.updatedAt || current?.createdAt || '') || 0;
      const resourceTime = Date.parse(resource.updatedAt || resource.createdAt || '') || 0;
      if (!current || resourceTime >= currentTime) merged.set(resource.id, resource);
    };
    this.getResources().forEach(item => { if (!tombstones.has(item.id)) add(item); });
    (Array.isArray(remoteResources) ? remoteResources : []).forEach(add);
    const list = [...merged.values()].sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    localStorage.setItem(KEYS.RESOURCES, JSON.stringify(list));
    return list;
  },

  _storeResource(resource) {
    const list = this.getResources();
    const idx = list.findIndex(r => r.id === resource.id);
    if (idx >= 0) list[idx] = resource;
    else list.unshift(resource);
    try {
      localStorage.setItem(KEYS.RESOURCES, JSON.stringify(list));
    } catch (error) {
      throw Object.assign(new Error('resource-storage-quota'), { cause: error });
    }
  },

  async saveResource(resource, skipSync = false) {
    const now = new Date().toISOString();
    const item = { ...resource };
    if (!item.id) {
      item.id = 'RES_' + Date.now();
      item.createdAt = now;
    }
    item.updatedAt = now;

    if (!skipSync) {
      const result = await pushResourceToServer(item);
      if (result.ok && result.payload?.resource) {
        const saved = result.payload.resource;
        this._storeResource(saved);
        return { resource: saved, synced: true };
      }
      this._storeResource(item);
      return { resource: item, synced: false, reason: result.payload?.reason || 'cloud-unavailable' };
    }

    this._storeResource(item);
    return { resource: item, synced: true };
  },

  async deleteResource(id, skipSync = false) {
    const list = this.getResources().filter(r => r.id !== id);
    localStorage.setItem(KEYS.RESOURCES, JSON.stringify(list));
    if (skipSync) return { list, synced: true };
    const result = await deleteResourceFromServer(id);
    return { list, synced: result.ok };
  },

  // ─── User Feedbacks (Phản Hồi Học Viên) ────────────────────────────────────
  getFeedbacks() {
    try { return JSON.parse(localStorage.getItem(KEYS.FEEDBACKS) || '[]').filter(ticket => !ticket.deletedAt); } catch { return []; }
  },

  mergeFeedbacksFromServer(remoteFeedbacks = []) {
    const merged = new Map();
    const add = (ticket = {}) => {
      if (!ticket.id || ticket.deletedAt) return;
      const current = merged.get(ticket.id);
      const currentTime = Date.parse(current?.updatedAt || current?.createdAt || '') || 0;
      const ticketTime = Date.parse(ticket.updatedAt || ticket.createdAt || '') || 0;
      if (!current || ticketTime >= currentTime) merged.set(ticket.id, ticket);
    };
    this.getFeedbacks().forEach(add);
    (Array.isArray(remoteFeedbacks) ? remoteFeedbacks : []).forEach(add);
    const list = [...merged.values()].sort((a, b) => (Date.parse(b.updatedAt || b.createdAt || '') || 0) - (Date.parse(a.updatedAt || a.createdAt || '') || 0));
    localStorage.setItem(KEYS.FEEDBACKS, JSON.stringify(list));
    return list;
  },

  async submitFeedback(feedback, skipSync = false) {
    const now = new Date().toISOString();
    const item = { id: 'FB_' + Date.now(), ticketCode: 'TK-' + Date.now().toString().slice(-6), type: feedback.type || 'bug', priority: feedback.priority || 'normal', title: feedback.title || 'Báo cáo lỗi', content: feedback.content || '', page: feedback.page || '', device: feedback.device || '', userName: feedback.userName || 'Ẩn danh', userEmail: feedback.userEmail || '', status: 'submitted', adminResponse: '', createdAt: now, updatedAt: now, history: [{ status: 'submitted', message: 'Đã gửi báo cáo đến quản trị viên.', at: now, actor: feedback.userName || 'Người dùng' }] };

    if (!skipSync) {
      const result = await pushFeedbackToServer({
        type: item.type, priority: item.priority, title: item.title, content: item.content,
        page: item.page, device: item.device, userName: item.userName
      });
      if (result.ok && result.payload?.feedback) {
        const saved = result.payload.feedback;
        const next = this.getFeedbacks().filter(ticket => ticket.id !== saved.id);
        next.unshift(saved);
        localStorage.setItem(KEYS.FEEDBACKS, JSON.stringify(next));
        return { item: saved, list: next, synced: true };
      }
    }

    // Giữ ticket trên máy để học viên không mất nội dung khi API lỗi.
    const list = this.getFeedbacks();
    list.unshift(item);
    localStorage.setItem(KEYS.FEEDBACKS, JSON.stringify(list));
    return { item, list, synced: Boolean(skipSync) };
  },

  async updateFeedback(id, patch = {}) {
    const now = new Date().toISOString(); let updated = null;
    const list = this.getFeedbacks().map(f => {
      if (f.id !== id) return f;
      const history = [...(f.history || []), ...(patch.historyEntry ? [{ ...patch.historyEntry, at: now }] : [])];
      updated = { ...f, ...patch, history, updatedAt: now }; delete updated.historyEntry; return updated;
    });
    localStorage.setItem(KEYS.FEEDBACKS, JSON.stringify(list));

    const result = await updateFeedbackOnServer(id, { status: patch.status, adminResponse: patch.adminResponse });
    if (result.ok && result.payload?.feedback) {
      const saved = result.payload.feedback;
      const next = this.getFeedbacks().map(ticket => ticket.id === saved.id ? saved : ticket);
      localStorage.setItem(KEYS.FEEDBACKS, JSON.stringify(next));
      return { item: saved, list: next, synced: true, announcement: result.payload.announcement || null };
    }
    return { item: updated, list, synced: false };
  },

  markFeedbackStatus(id, status) {
    return this.updateFeedback(id, { status, historyEntry: { status, message: 'Cập nhật trạng thái ticket.', actor: 'Admin' } });
  },

  async deleteFeedback(id) {
    const list = this.getFeedbacks().filter(f => f.id !== id);
    localStorage.setItem(KEYS.FEEDBACKS, JSON.stringify(list));
    const result = await deleteFeedbackFromServer(id);
    return { list, synced: result.ok };
  },

  /** Lấy danh sách Môn học tùy chỉnh do người dùng tạo */
  getCustomSubjects() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.CUSTOM_SUBJECTS) || '[]');
    } catch { return []; }
  },

  /** Thêm Môn học tùy chỉnh mới */
  addCustomSubject(subject) {
    const list = this.getCustomSubjects();
    if (!subject.id) subject.id = 'SUB_' + Date.now();
    if (!subject.code) subject.code = subject.id;
    if (!subject.blockId) subject.blockId = 'CS_NGANH';
    if (!subject.credits) subject.credits = 3;
    if (!subject.semester) subject.semester = 1;
    subject.isCustom = true;

    const existingIdx = list.findIndex(s => s.id === subject.id || s.code === subject.code);
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...subject };
    } else {
      list.push(subject);
    }
    localStorage.setItem(KEYS.CUSTOM_SUBJECTS, JSON.stringify(list));
    return subject;
  },

  /** Xóa Môn học tùy chỉnh */
  deleteCustomSubject(id) {
    const list = this.getCustomSubjects().filter(s => s.id !== id && s.code !== id);
    localStorage.setItem(KEYS.CUSTOM_SUBJECTS, JSON.stringify(list));
  },

  /** Lấy toàn bộ bản đồ thông tin chi tiết môn học */
  getAllSubjectDetailsMap() {
    try {
      return JSON.parse(subjectDetailsSessionCache ?? (localStorage.getItem(KEYS.SUBJECT_DETAILS) || '{}'));
    } catch { return {}; }
  },

  /** Lấy thông tin chi tiết cấu trúc trang môn học theo subjectId */
  getSubjectDetails(subjectId) {
    if (!subjectId) return null;
    const map = this.getAllSubjectDetailsMap();
    if (map[subjectId]) {
      return hydrateSubjectDetailsContent(map[subjectId]);
    }

    // Preset cho GE4150 & GE4166 (Quân sự chung / Quốc phòng)
    if (subjectId === 'GE4150' || subjectId === 'GE4166') {
      const subName = subjectId === 'GE4166' ? 'Quân sự chung' : 'Công tác Quốc phòng, An ninh';
      return {
        subjectId: subjectId,
        code: subjectId,
        name: subName,
        status: 'published',
        banner: '',
        shortDesc: 'Khám phá kiến thức quốc phòng, an ninh và kỹ năng cần thiết; lựa chọn các danh mục bên dưới để bắt đầu ôn luyện hiệu quả.',
        credits: subjectId === 'GE4166' ? 2 : 3,
        semester: subjectId === 'GE4166' ? 3 : 1,
        program: 'Đại học Công nghệ - ĐH Đà Nẵng',
        intro: 'Môn học Công tác Quốc phòng, An ninh cung cấp cho sinh viên những kiến thức cơ bản về đường lối, quan điểm của Đảng, chính sách, pháp luật của Nhà nước về quốc phòng, an ninh; các vấn đề bảo vệ Tổ quốc trong tình hình mới; đồng thời rèn luyện ý thức trách nhiệm, kỹ năng nhận biết và xử lý các tình huống liên quan đến quốc phòng, an ninh.',
        cards: {
          objectives: {
            title: 'Mục tiêu môn học',
            content: 'Trang bị kiến thức, nâng cao nhận thức về quốc phòng, an ninh cho sinh viên.'
          },
          mainContent: {
            title: 'Nội dung chính',
            content: 'Đường lối, chính sách QP-AN, pháp luật, biên giới, an ninh mạng, phòng chống tội phạm...'
          },
          targetAudience: {
            title: 'Đối tượng học',
            content: 'Sinh viên các ngành đào tạo tại Đại học Công nghệ - ĐH Đà Nẵng.'
          },
          learningFormat: {
            title: 'Hình thức học',
            content: 'Kết hợp lý thuyết, thảo luận, thực hành, đi thực tế (nếu có).'
          }
        },
        instructor: {
          name: 'Đang cập nhật tên giảng viên',
          role: 'Giảng viên phụ trách',
          avatar: '',
          email: ''
        },
        chapters: [
          {
            id: 'chap_' + subjectId.toLowerCase() + '_1',
            title: 'Chương 1. Đường lối, quan điểm của Đảng...',
            lessons: [
              { id: 'les_1_1', title: '1.1. Khái quát chung', content: 'Tổng quan về đường lối quốc phòng, an ninh của Đảng và Nhà nước Việt Nam qua các thời kỳ.' },
              { id: 'les_1_2', title: '1.2. Quan điểm của Đảng về quốc phòng...', content: 'Phân tích quan điểm chỉ đạo của Đảng về xây dựng lực lượng vũ trang và thế trận quốc phòng.' },
              { id: 'les_1_3', title: '1.3. Nhiệm vụ bảo vệ Tổ quốc trong tình hình mới', content: 'Các mục tiêu, giải pháp nâng cao tiềm lực quốc phòng trong thời kỳ hội nhập.' }
            ]
          },
          {
            id: 'chap_' + subjectId.toLowerCase() + '_2',
            title: 'Chương 2. Pháp luật về quốc phòng, an ninh',
            lessons: [
              { id: 'les_2_1', title: '2.1. Hệ thống văn bản pháp luật', content: 'Giới thiệu Luật Quốc phòng, Luật An ninh mạng và các nghị định liên quan.' },
              { id: 'les_2_2', title: '2.2. Quyền và nghĩa vụ công dân', content: 'Quy định pháp luật về trách nhiệm bảo vệ Tổ quốc của thế hệ trẻ và sinh viên.' }
            ]
          },
          {
            id: 'chap_' + subjectId.toLowerCase() + '_3',
            title: 'Chương 3. Xây dựng nền quốc phòng toàn dân',
            lessons: [
              { id: 'les_3_1', title: '3.1. Lực lượng quốc phòng', content: 'Cơ cấu tổ chức lực lượng vũ trang nhân dân và dân quân tự vệ.' },
              { id: 'les_3_2', title: '3.2. Thế trận quốc phòng toàn dân', content: 'Kết hợp phát triển kinh tế - xã hội với tăng cường quốc phòng - an ninh.' }
            ]
          },
          {
            id: 'chap_' + subjectId.toLowerCase() + '_4',
            title: 'Chương 4. Bảo đảm an ninh quốc gia',
            lessons: [
              { id: 'les_4_1', title: '4.1. An ninh chính trị, trật tự an toàn xã hội', content: 'Nhận diện và phòng chống chiến lược diễn biến hòa bình.' },
              { id: 'les_4_2', title: '4.2. Phòng chống tội phạm và tệ nạn xã hội', content: 'Các biện pháp nâng cao ý thức chấp hành pháp luật của sinh viên.' }
            ]
          }
        ]
      };
    }

    // Default template cho môn khác
    return {
      subjectId,
      code: subjectId,
      name: '',
      status: 'published',
      banner: '',
      shortDesc: '',
      credits: 3,
      semester: 1,
      program: 'Chương trình Đào tạo Đại học',
      intro: '',
      cards: {
        objectives: { title: 'Mục tiêu môn học', content: '' },
        mainContent: { title: 'Nội dung chính', content: '' },
        targetAudience: { title: 'Đối tượng học', content: '' },
        learningFormat: { title: 'Hình thức học', content: '' }
      },
      instructor: {
        name: '',
        role: 'Giảng viên phụ trách',
        avatar: '',
        email: ''
      },
      chapters: []
    };
  },

  /** Lưu thiết lập trang môn học */
  async saveSubjectDetails(subjectId, detailsData, skipSync = false, idToken = '') {
    if (!subjectId || !detailsData) return { ok: false, reason: 'invalid-subject-details' };
    const map = this.getAllSubjectDetailsMap();
    const normalized = normalizeInteractiveSubjectDetails(detailsData);
    normalized.updatedAt = new Date().toISOString();
    map[subjectId] = normalized;
    const storedLocally = storeSubjectDetailsMap(map);
    const localMode = isLocalSubjectDetailsEditor();
    const localResult = localMode ? await persistSubjectDetailsLocally(subjectId, normalized) : { ok: true, skipped: true };
    const syncResult = localMode
      ? localResult
      : skipSync
        ? { ok: storedLocally, skipped: true, ...(!storedLocally ? { reason: 'browser-storage-unavailable' } : {}) }
        : await pushSubjectDetailsToServer(subjectId, normalized, idToken);
    return {
      ok: Boolean(syncResult?.ok),
      localOnly: localMode || !syncResult?.ok,
      localFileSaved: localMode && Boolean(localResult?.ok),
      cloudSynced: !localMode && !skipSync && Boolean(syncResult?.ok),
      sync: syncResult,
      details: normalized
    };
  },

  /** Trộn dữ liệu chi tiết môn học từ Server Cloud */
  mergeSubjectDetailsFromServer(remoteMap = {}) {
    if (!remoteMap || typeof remoteMap !== 'object') return;
    const localMap = this.getAllSubjectDetailsMap();
    const merged = { ...localMap, ...remoteMap };
    Object.keys(merged).forEach(subjectId => { merged[subjectId] = normalizeInteractiveSubjectDetails(merged[subjectId]); });
    storeSubjectDetailsMap(merged);
    return merged;
  },

  /** Lấy môn học đang chọn (Mặc định 'FT4468') */
  getActiveSubject() {
    return localStorage.getItem(KEYS.ACTIVE_SUBJECT) || 'FT4468';
  },

  /** Đặt môn học đang chọn */
  setActiveSubject(subjectId) {
    if (subjectId) {
      localStorage.setItem(KEYS.ACTIVE_SUBJECT, subjectId);
    }
  },

  /** Lấy ngân hàng câu hỏi (Tự động gán subjectId mặc định FT4468 nếu chưa có) */
  getBank() {
    const ft4483Migrated = migrateFt4483Bank();
    let stored = [];
    try {
      const bank = JSON.parse(localStorage.getItem(KEYS.BANK) || '[]');
      stored = bank
        .filter(q => ft4483Migrated || q?.subjectId !== 'FT4483')
        .map(q => ({
          ...q,
          subjectId: q.subjectId || 'FT4468'
        }));
    } catch { stored = []; }

    const overrides = readStaticOverrides();
    const staticBank = STATIC_BANK.map(q => {
      const override = overrides[q.id];
      return override
        ? { ...q, ...override, options: [...(override.options || q.options)], _seed: true, _static: true }
        : { ...q, options: [...q.options] };
    });
    return [...stored, ...staticBank];
  },

  /** Lấy ngân hàng câu hỏi theo môn học */
  getBankBySubject(subjectId) {
    const targetSub = subjectId || this.getActiveSubject();
    return this.getBank().filter(q => (q.subjectId || 'FT4468') === targetSub);
  },

  /**
   * Chuyển các câu cộng đồng cũ (tệp remote không có subjectId) từng bị gán
   * nhầm sang môn đang mở về FT4468. Chỉ đụng tới câu khớp đúng nội dung.
   */
  retagLegacyCommunityQuestions(remoteQuestions = []) {
    const legacyStems = new Set(
      remoteQuestions.filter(q => q && !q.subjectId).map(q => _hashQ(q.q))
    );
    if (legacyStems.size === 0) return 0;

    let changed = 0;
    const next = this.getBank().map(q => {
      if (q._static || !q.subjectId || q.subjectId === 'FT4468') return q;
      if (!legacyStems.has(_hashQ(q.q))) return q;
      changed += 1;
      return { ...q, subjectId: 'FT4468' };
    });

    if (changed > 0) this.setBank(next);
    return changed;
  },

  /** Lưu toàn bộ ngân hàng (câu tĩnh FT4488 tách riêng, chỉ lưu phần chỉnh sửa) */
  setBank(questions) {
    const stored = [];
    const overrides = readStaticOverrides();
    let overridesChanged = false;

    questions.forEach(q => {
      if (!q) return;
      if (q._static) {
        const base = STATIC_BANK_BY_ID.get(q.id);
        if (!base) return;
        if (staticQuestionFieldsChanged(base, q)) {
          const next = {
            q: q.q,
            options: q.options,
            correct: q.correct,
            exp: q.exp,
            difficulty: q.difficulty,
            chapter: q.chapter
          };
          if (!overrides[q.id] || JSON.stringify(overrides[q.id]) !== JSON.stringify(next)) {
            overrides[q.id] = next;
            overridesChanged = true;
          }
        } else if (overrides[q.id]) {
          delete overrides[q.id];
          overridesChanged = true;
        }
        return;
      }
      stored.push(q);
    });

    // Chỉ báo thành công khi mọi phần cần lưu đã được ghi.
    const writes = [
      ...(overridesChanged ? [[KEYS.STATIC_QUESTION_OVERRIDES, JSON.stringify(overrides)]] : []),
      [KEYS.BANK, JSON.stringify(stored)]
    ];
    const completed = [];
    try {
      for (const [key, value] of writes) {
        const previous = localStorage.getItem(key);
        if (previous === value) continue;
        localStorage.setItem(key, value);
        completed.push([key, previous]);
      }
    } catch (cause) {
      // Khôi phục các mục đã ghi nếu lần ghi kế tiếp thất bại.
      for (const [key, previous] of completed.reverse()) {
        try {
          if (previous === null) localStorage.removeItem(key);
          else localStorage.setItem(key, previous);
        } catch (rollbackError) {
          console.error('[DB] Không thể khôi phục dữ liệu lưu cục bộ', rollbackError);
        }
      }
      const quota = cause?.name === 'QuotaExceededError' || cause?.code === 22 || cause?.code === 1014;
      throw Object.assign(new Error(quota
        ? 'Bộ nhớ trình duyệt đã đầy. Câu hỏi chưa được lưu; hãy giải phóng dung lượng rồi thử lại.'
        : 'Không lưu được ngân hàng câu hỏi vào trình duyệt. Vui lòng thử lại.'), {
        code: quota ? 'QUESTION_BANK_STORAGE_FULL' : 'QUESTION_BANK_STORAGE_ERROR',
        cause
      });
    }
  },

  /**
   * Thêm câu hỏi mới, tự động loại trùng lặp
   * @param {Array} newQuestions - mảng câu hỏi mới
   * @param {object} options - tuỳ chọn (VD: skipSync)
   * @returns {number} số câu thực sự được thêm
   */
  addQuestions(newQuestions, options = {}) {
    const existing = this.getBank();
    const seenKeys = new Set(existing.map(q => _hashQ(q.q)));
    const activeSub = this.getActiveSubject();
    const toAdd = newQuestions.filter(q => !seenKeys.has(_hashQ(q.q)));

    if (toAdd.length === 0) return 0;

    // Gán ID và Subject cho câu mới
    let maxId = existing.reduce((m, q) => Math.max(m, q.id || 0), 0);
    toAdd.forEach(q => {
      q.id = ++maxId;
      q.subjectId = q.subjectId || activeSub;
      if (!q.difficulty) q.difficulty = 1; // default easy
    });

    const merged = [...existing, ...toAdd];
    this.setBank(merged);

    // Tự động đồng bộ lên GitHub (nếu không phải là do pull về)
    if (!options.skipSync) {
      // Chỉ push những câu do user tự thêm (không có _seed=true)
      const userQuestions = merged.filter(q => !q._seed);
      if (userQuestions.length > 0) {
        pushToGitHub(userQuestions, this.getSources());
      }
    }

    return toAdd.length;
  },

  /** Xoá một câu hỏi theo ID */
  deleteQuestion(id) {
    const bank = this.getBank().filter(q => q.id !== id);
    this.setBank(bank);
  },

  /** Cập nhật một câu hỏi */
  updateQuestion(id, updates) {
    const bank = this.getBank().map(q => q.id === id ? { ...q, ...updates } : q);
    this.setBank(bank);
  },

  /** Lấy tất cả nguồn tài liệu */
  getSources() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.SOURCES) || '[]');
    } catch { return []; }
  },

  /**
   * Thêm nguồn tài liệu
   * @param {object} source - { title, content, addedAt }
   * @param {object} options - tuỳ chọn (VD: skipSync)
   */
  addSource(source, options = {}) {
    const sources = this.getSources();
    source.id = Date.now();
    source.addedAt = new Date().toISOString();
    sources.unshift(source); // mới nhất lên đầu
    localStorage.setItem(KEYS.SOURCES, JSON.stringify(sources));

    // Đồng bộ file lên GitHub
    if (!options.skipSync) {
      const existingBank = this.getBank();
      const userQuestions = existingBank.filter(q => !q._seed);
      pushToGitHub(userQuestions, sources);
    }

    return source;
  },

  /** Xoá nguồn */
  deleteSource(id) {
    const sources = this.getSources().filter(s => s.id !== id);
    localStorage.setItem(KEYS.SOURCES, JSON.stringify(sources));
  },

  /** Lấy lịch sử thi */
  getHistory() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.HISTORY) || '[]');
    } catch { return []; }
  },

  /**
   * Lưu kết quả thi
   * @param {object} result
   */
  saveResult(result) {
    const history = this.getHistory();
    result.id = Date.now();
    result.date = new Date().toISOString();
    history.unshift(result);
    // Giữ tối đa 50 kết quả
    localStorage.setItem(KEYS.HISTORY, JSON.stringify(history.slice(0, 50)));
  },

  getSpacedReviewMap() {
    try {
      const map = JSON.parse(localStorage.getItem(KEYS.SPACED_REVIEW) || '{}');
      return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    } catch {
      return {};
    }
  },

  addQuestionsToSpacedReview(userId, questions, now = Date.now()) {
    const ownerId = String(userId || 'guest');
    const map = this.getSpacedReviewMap();
    let added = 0;

    (Array.isArray(questions) ? questions : []).forEach(question => {
      if (!question?.q || !Array.isArray(question.options)) return;
      const subjectId = String(question.subjectId || 'FT4468');
      const questionKey = _spacedReviewQuestionKey(question);
      const storageKey = JSON.stringify([ownerId, subjectId, questionKey]);
      const fingerprint = _spacedReviewFingerprint(question);
      const existing = map[storageKey];
      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          map[storageKey] = {
            ...existing,
            questionId: question.id === undefined || question.id === null ? '' : String(question.id),
            fingerprint,
            stage: 0,
            dueAt: new Date(now).toISOString(),
            reviewedAt: null,
          };
          added++;
        }
        return;
      }

      map[storageKey] = {
        userId: ownerId,
        subjectId,
        questionId: question.id === undefined || question.id === null ? '' : String(question.id),
        questionKey,
        fingerprint,
        stage: 0,
        dueAt: new Date(now).toISOString(),
        createdAt: new Date(now).toISOString(),
        reviewedAt: null,
      };
      added++;
    });

    if (added) localStorage.setItem(KEYS.SPACED_REVIEW, JSON.stringify(map));
    return added;
  },

  getDueSpacedReviewItems(userId, subjectId = null, now = Date.now()) {
    const ownerId = String(userId || 'guest');
    const map = this.getSpacedReviewMap();
    const bank = this.getBank();
    const dueItems = [];
    let changed = false;

    Object.entries(map).forEach(([storageKey, item]) => {
      if (!item || item.userId !== ownerId) return;
      const question = bank.find(candidate =>
        String(candidate.subjectId || 'FT4468') === String(item.subjectId) &&
        (item.questionId
          ? String(candidate.id) === item.questionId
          : _spacedReviewQuestionKey(candidate) === item.questionKey) &&
        (!item.fingerprint || _spacedReviewFingerprint(candidate) === item.fingerprint)
      );

      if (!question) {
        delete map[storageKey];
        changed = true;
        return;
      }

      if (subjectId && subjectId !== 'ALL' && String(item.subjectId) !== String(subjectId)) return;

      const dueTime = Date.parse(item.dueAt);
      if (!Number.isFinite(dueTime) || dueTime <= now) {
        dueItems.push({ ...item, storageKey, question });
      }
    });

    if (changed) localStorage.setItem(KEYS.SPACED_REVIEW, JSON.stringify(map));
    return dueItems.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  },

  recordSpacedReviewAnswer(userId, storageKey, isCorrect, now = Date.now()) {
    const ownerId = String(userId || 'guest');
    const map = this.getSpacedReviewMap();
    const item = map[storageKey];
    if (!item || item.userId !== ownerId) return null;

    const intervals = [1, 3, 7];
    const stage = Math.max(0, Math.min(Number(item.stage) || 0, intervals.length - 1));
    const intervalDays = isCorrect ? intervals[stage] : intervals[0];
    item.stage = isCorrect ? Math.min(stage + 1, intervals.length) : 0;
    item.dueAt = new Date(now + intervalDays * 24 * 60 * 60 * 1000).toISOString();
    item.reviewedAt = new Date(now).toISOString();
    map[storageKey] = item;
    localStorage.setItem(KEYS.SPACED_REVIEW, JSON.stringify(map));
    return { ...item, intervalDays };
  },

  /** Lấy settings */
  getSettings() {
    const defaults = {
      apiKey: '',
      theme: 'light',
      diffRatio: { easy: 0.4, medium: 0.4, hard: 0.2 }, // Default: Trung bình
      defaultExamCount: 50,
    };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(KEYS.SETTINGS) || '{}') };
    } catch { return defaults; }
  },

  /** Lưu settings */
  saveSettings(settings) {
    const current = this.getSettings();
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify({ ...current, ...settings }));
  },

  /** Kiểm tra seed đã load chưa */
  isSeedLoaded() {
    return localStorage.getItem(KEYS.SEED_LOADED) === 'true';
  },

  /** Đánh dấu seed đã load */
  markSeedLoaded() {
    localStorage.setItem(KEYS.SEED_LOADED, 'true');
  },

  /** Thống kê nhanh ngân hàng (theo môn học) */
  getBankStats(subjectId) {
    const bank = subjectId === 'ALL' ? this.getBank() : this.getBankBySubject(subjectId);
    const byChapter = {};
    const byDiff = { 1: 0, 2: 0, 3: 0 };
    bank.forEach(q => {
      byChapter[q.chapter] = (byChapter[q.chapter] || 0) + 1;
      byDiff[q.difficulty || 1]++;
    });
    return { total: bank.length, byChapter, byDiff };
  },

  /** Xóa toàn bộ dữ liệu (factory reset) */
  clearAll() {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
  },

  // ─── USER NOTES & PROGRESS MANAGEMENT ─────────────────────────────────────
  getUserNotesMap() {
    try {
      return JSON.parse(localStorage.getItem('qlcl_user_notes') || '{}');
    } catch { return {}; }
  },

  normalizeUserNoteContext(context) {
    if (typeof context === 'string') return { legacyId: context, subjectId: 'legacy', lessonId: context };
    const value = context || {};
    return {
      subjectId: String(value.subjectId || 'general'),
      lessonId: value.lessonId ? String(value.lessonId) : '',
      resourceId: value.resourceId ? String(value.resourceId) : '',
      legacyId: value.legacyId ? String(value.legacyId) : ''
    };
  },

  getUserNoteKey(userId, context) {
    const normalized = this.normalizeUserNoteContext(context);
    const target = normalized.resourceId ? `resource:${normalized.resourceId}` : (normalized.lessonId ? `lesson:${normalized.lessonId}` : 'overview');
    return `${userId || 'guest'}::${normalized.subjectId}::${target}`;
  },

  normalizeUserNoteRecord(note = {}) {
    return {
      text: typeof note.text === 'string' ? note.text : '',
      highlights: Array.isArray(note.highlights) ? note.highlights : [],
      annotations: Array.isArray(note.annotations) ? note.annotations : [],
      updatedAt: note.updatedAt || null,
      version: Number.isFinite(Number(note.version)) ? Number(note.version) : 1
    };
  },

  getUserNote(userId, context) {
    const map = this.getUserNotesMap();
    const normalized = this.normalizeUserNoteContext(context);
    const key = this.getUserNoteKey(userId, normalized);
    const legacyKey = `${userId || 'guest'}_${normalized.legacyId || normalized.lessonId || normalized.resourceId}`;
    let raw = map[key];
    if (!raw && map[legacyKey]) {
      raw = map[legacyKey];
      map[key] = this.normalizeUserNoteRecord(raw);
      delete map[legacyKey];
      localStorage.setItem('qlcl_user_notes', JSON.stringify(map));
    }
    const note = this.normalizeUserNoteRecord(raw);
    if (raw && JSON.stringify(raw) !== JSON.stringify(note)) {
      map[key] = note;
      localStorage.setItem('qlcl_user_notes', JSON.stringify(map));
    }
    return note;
  },

  saveUserNote(userId, context, value) {
    const map = this.getUserNotesMap();
    const key = this.getUserNoteKey(userId, context);
    const previous = this.normalizeUserNoteRecord(map[key]);
    const patch = typeof value === 'string' ? { text: value } : (value || {});
    const note = this.normalizeUserNoteRecord({ ...previous, ...patch, updatedAt: new Date().toISOString(), version: previous.version + 1 });
    map[key] = note;
    localStorage.setItem('qlcl_user_notes', JSON.stringify(map));
    return note;
  },

  getLessonProgressMap() {
    try {
      return JSON.parse(localStorage.getItem('qlcl_lesson_progress') || '{}');
    } catch { return {}; }
  },

  getLessonProgress(userId, subjectId) {
    const map = this.getLessonProgressMap();
    const key = `${userId || 'guest'}_${subjectId}`;
    return map[key] || { completedLessons: [], lastLessonId: null };
  },

  saveLessonProgress(userId, subjectId, lessonId, isCompleted = true) {
    const map = this.getLessonProgressMap();
    const key = `${userId || 'guest'}_${subjectId}`;
    const current = map[key] || { completedLessons: [], lastLessonId: null };
    current.lastLessonId = lessonId;
    if (isCompleted && !current.completedLessons.includes(lessonId)) {
      current.completedLessons.push(lessonId);
    }
    map[key] = current;
    localStorage.setItem('qlcl_lesson_progress', JSON.stringify(map));
  },

  getSharedNotesMap() {
    try {
      return JSON.parse(localStorage.getItem('qlcl_shared_notes_keys') || '{}');
    } catch { return {}; }
  },

  createSharedNoteKey(noteContent, lessonTitle, authorName, options = {}) {
    const map = this.getSharedNotesMap();
    const randPart1 = Math.random().toString(36).substring(2, 6).toUpperCase();
    const randPart2 = Math.random().toString(36).substring(2, 6).toUpperCase();
    const key = `FTECA-${randPart1}-${randPart2}`;

    map[key] = {
      key,
      noteContent,
      lessonTitle: lessonTitle || 'Bài giảng',
      authorName: authorName || 'Sinh viên',
      permission: options.permission || 'view', // 'view' | 'edit'
      expiresAt: options.expiresAt || null,
      createdAt: new Date().toISOString()
    };

    localStorage.setItem('qlcl_shared_notes_keys', JSON.stringify(map));
    return key;
  },

  getSharedNoteByKey(key) {
    if (!key) return null;
    const cleanKey = key.trim().toUpperCase();
    const map = this.getSharedNotesMap();
    const item = map[cleanKey];
    if (!item) return null;
    if (item.expiresAt && new Date(item.expiresAt) < new Date()) {
      return { error: 'Key đã hết hạn truy cập!' };
    }
    return item;
  },
};

/** Tạo hash đơn giản từ text câu hỏi (loại trùng) */
function _hashQ(text) {
  return (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function _spacedReviewQuestionKey(question) {
  if (question.id !== undefined && question.id !== null && String(question.id).trim()) {
    return `id:${String(question.id)}`;
  }
  return `text:${_spacedReviewFingerprint(question)}`;
}

function _spacedReviewFingerprint(question = {}) {
  const options = Array.isArray(question.options) ? question.options.map(_hashQ).sort() : [];
  const correctOption = Number.isInteger(question.correct) ? _hashQ(question.options?.[question.correct]) : '';
  const content = [_hashQ(question.q), correctOption, ...options].join('\u001f');
  let hash = 2166136261;
  for (let index = 0; index < content.length; index++) {
    hash ^= content.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
