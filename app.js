/**
 * app.js — Main Application Controller
 * Điều phối toàn bộ logic của ứng dụng
 */

import { DB } from './modules/db.js';
import { AIPool } from './modules/aiPool.js?v=20261206-fastchat2';
import { QuestionGenerator, resolveQuestionGenerationStatus } from './modules/questionGeneratorCore.js?v=20261203-guestai1';
import { DocumentExtractor } from './modules/documentExtractor.js';
import { AIQuestionHistory } from './modules/aiQuestionHistory.js';
import { ExamEngine, ExamTimer } from './modules/exam.js';
import { ceraChat, ceraAnalyzeImage, verifyAndFixQuestion, setCurrentQuestion, setCurrentReading, formulateCeraReply } from './modules/cera.js?v=20270104-mobile-cera-off';
import { planCeraNavigation, runCeraNavigation, rememberSubjectMentions } from './modules/ceraNav.js?v=20261229-support';
import { rememberCeraSubject, resolveLearningLinkTarget } from './modules/ceraContext.js?v=20261225-learn4';
import { attachExamOwner, captureExamOwner, restoreExamSessionOwner, resolveExamResultOwnership, resolveExamSessionRestore, getPersonalExamHistory, getCeraLearnerIdentity, getSessionOwnerUid } from './modules/ceraOwnership.js';
import { resolveChapterPracticeTarget, isValidPracticeQuestion } from './modules/ceraChapterPractice.js';
import { compareChapterPracticeAttempts, getComparisonSubjectId } from './modules/ceraPracticeComparison.js';
import { recordLearningMetric, normalizeLearningMetrics } from './modules/ceraLearningMetrics.js';
import { searchSubjectKnowledge } from './modules/knowledgeBase.js?v=20261206-rag2';
import { renderMathIn, containsMath, DEFAULT_DELIMITERS } from './modules/mathRender.js?v=20261225-formula1';
import { pullFromGitHub, pullAdminEdits, fetchWebContent, pullResourcesFromServer, pullArticlesFromServer, pullAnnouncementsFromServer, pullUserRolesFromServer, pullFeedbacksFromServer, pullSubjectDetailsFromServer } from './modules/sync.js';
import { initAdminAuth } from './modules/admin.js?v=20261112-chapter-review3';
import { SUBJECTS_REGISTRY, KNOWLEDGE_BLOCKS, getAllSubjects, getSubjectById, getSubjectsByBlock } from './modules/subjects.js?v=20261110-ft4498';
import { NavController } from './modules/navigation.js?v=20270104-reader-account';
import { AuthModule, getUserRole, getActiveAdminEmails } from './modules/auth.js?v=20261111-authotp1';
import './modules/authModal.js?v=20261228-authui3';
import { ArticlesModule } from './modules/articles.js?v=20261031-news1';
import { readSummary, writeSummary, clearSessionCache, summaryIsComplete, summaryIsStale } from './modules/firestoreSummary.js';
import { renderMindmap, renderStructuredMindmap, initMindmapControls } from './modules/mindmap.js';
import { updateUserRoleInFirestore } from './modules/firestoreUsers.js?v=20261109-role2';
import { renderMarkdownTables } from './modules/markdownTables.js';
import { mountRichTextEditor, prepareRichTextDocument, readSummaryText, runSummaryEditorTableCommand, runSummaryEditorTool, sanitizeRichTextHtml } from './modules/richTextEditor.js';
import { sanitizeDisplayHtml } from './modules/sanitizeHtml.js';
import { initStudyToolbarSelects, refreshStudyToolbarSelects } from './modules/studyToolbarSelect.js?v=20261104-exam-select-menu';
import { QuizShares, QuizSharePage } from './modules/quizShare.js?v=20261110-ft4498';
import { createSummaryDocumentVersion, readSummaryDocumentHistory } from './modules/summaryDocumentHistory.js';
import { updateThemeMorphIcons } from './vendor/themeMorphIcon.js';
import { exportSummaryHtmlToDocx } from './vendor/summaryDocx.js';
import { animateStudySpaceHeroAccents, mountStudySpaceAssistantButton } from './vendor/studySpaceAssistantAnimation.js';
import { initSecurity } from './modules/security.js?v=20261104-security';

initSecurity();

const _lazyAssets = new Map();

function loadExternalScript(src, globalName) {
  if (globalName && window[globalName]) return Promise.resolve(window[globalName]);
  if (_lazyAssets.has(src)) return _lazyAssets.get(src);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      if (globalName && !window[globalName]) {
        reject(new Error(`Thư viện không tạo được ${globalName}`));
        return;
      }
      resolve(globalName ? window[globalName] : true);
    };
    script.onerror = () => reject(new Error(`Không thể tải thư viện: ${src}`));
    document.head.appendChild(script);
  });
  _lazyAssets.set(src, promise);
  return promise;
}

async function ensurePdfJs() {
  const pdfjs = await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'pdfjsLib');
  if (pdfjs?.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  return pdfjs;
}
window.ensurePdfJs = window.ensurePdfJs || ensurePdfJs;

function ensureMammoth() {
  return loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js', 'mammoth');
}
window.ensureMammoth = window.ensureMammoth || ensureMammoth;

async function importSummaryStudyDocx(file) {
  if (!file || !/\.docx$/i.test(file.name)) throw new Error('Vui lòng chọn tệp .docx.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Tệp DOCX vượt quá giới hạn 20 MB.');
  await ensureMammoth();
  const result = await window.mammoth.convertToHtml(
    { arrayBuffer: await file.arrayBuffer() },
    { includeDefaultStyleMap: true, styleMap: ["u => u", "strike => s"] }
  );
  const html = sanitizeRichTextHtml(result.value);
  if (!html.trim()) throw new Error('Không tìm thấy nội dung văn bản trong tệp DOCX.');
  return { html, warnings: result.messages.filter(message => message.type === 'warning') };
}

function ensureTinyMCE() {
  return loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/tinymce/6.8.2/tinymce.min.js', 'tinymce');
}

window.ensureAdminDashboard = window.ensureAdminDashboard || (() => import('./modules/adminDashboard.js?v=20261109-role2'));
let _seedQuestionsPromise = null;
async function ensureStudySeed() {
  if (DB.isSeedLoaded()) return 0;
  if (!_seedQuestionsPromise) {
    _seedQuestionsPromise = import('./data/seed_questions.js').then(({ SEED_QUESTIONS }) => {
      const added = DB.addQuestions(SEED_QUESTIONS.map(q => ({ ...q, subjectId: 'FT4468' })), { skipSync: true });
      DB.markSeedLoaded();
      return added;
    }).catch(error => {
      _seedQuestionsPromise = null; // cho phép thử lại lần tải sau
      throw error;
    });
  }
  return _seedQuestionsPromise;
}
window.ensureStudySeed = window.ensureStudySeed || ensureStudySeed;

async function shareUrl(url, title) {
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
    } else {
      await navigator.clipboard.writeText(url);
      showToast('Đã sao chép liên kết chia sẻ.', 'success');
    }
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.error('[Share] Không thể chia sẻ liên kết:', error);
      showToast('Không thể chia sẻ liên kết trên trình duyệt này.', 'error');
    }
  }
}

/* ════════════════════════════════════════════════════
   APP STATE
════════════════════════════════════════════════════ */
const State = {
  currentTab: 'exam-tab',
  exam: {
    mode: 'exam',
    questions: [],
    userAnswers: {},
    flagged: {},
    currentIndex: 0,
    timer: null,
    result: null,
    meta: null,
    ownerUid: '',
  },
  practice: {
    selectedDifficulty: 0,
    selectedChapter: 0,
    returnToReview: false,
    spacedReviewSession: null,
    examChapterSession: null,
    wrongSession: null,
  },
  bank: {
    page: 1,
    pageSize: 15,
    filterSubject: '',
    filterChapter: 0,
    filterDiff: 0,
    searchText: '',
    markedOnly: false,
  },
  source: {
    generating: false,
    pendingQuestions: [],
    pendingMeta: null,
    pendingHistoryId: null,
    extractionMetadata: null,
    historySaveTimer: null,
  },
};

const CHAPTERS = {
  1: 'Chương 1: Tổng Quan CL & ATTP',
  2: 'Chương 2: Hệ Thống QLCL',
  3: 'Chương 3: Điều Kiện Tiên Quyết',
  4: 'Chương 4: HACCP & ISO 22000',
  5: 'Chương 5: Luật ATTP Việt Nam',
};

const SUBJECT_CHAPTER_LABELS = {
  FT4460: { 1: 'Cân bằng vật chất' },
  FT4488: {
    1: 'Chương 1: Nguyên liệu rau quả',
    2: 'Chương 2: Thu hoạch rau quả',
    3: 'Chương 3: Các phương pháp bảo quản rau quả',
    4: 'Chương 4: Chế biến rau quả',
  },
  FT4498: {
    5: 'Chương 5: Tài liệu bổ sung — Pectin, xử lý nhiệt và thành tế bào thực vật',
  },
};

function getChapterLabel(chapter, subjectId) {
  if (!chapter) return '';
  if (subjectId) {
    const subjectChapters = SUBJECT_CHAPTER_LABELS[subjectId];
    if (subjectChapters && subjectChapters[chapter]) return subjectChapters[chapter];
    // Ưu tiên tên chương thật của môn học (cấu trúc môn) để khớp với danh sách chương ở trang ôn tập.
    try {
      const details = DB.getSubjectDetails(subjectId);
      const list = Array.isArray(details?.chapters) ? details.chapters : [];
      const match = list.find((item, index) => {
        const order = Number(item?.order);
        return (Number.isFinite(order) ? order + 1 : index + 1) === Number(chapter);
      });
      const title = String(match?.title || match?.name || '').trim();
      if (title) return `Chương ${chapter}: ${normalizeExamChapterName(title, chapter)}`;
    } catch { /* bỏ qua, dùng nhãn dự phòng bên dưới */ }
  }
  // CHAPTERS là bộ nhãn của môn FT4468 (QLCL); môn khác không có cấu trúc chương thì chỉ hiển thị số chương.
  if ((subjectId === 'FT4468' || !subjectId) && CHAPTERS[chapter]) return CHAPTERS[chapter];
  return `Chương ${chapter}`;
}

/* ════════════════════════════════════════════════════
   INITIALIZATION
════════════════════════════════════════════════════ */
let subjectDetailsLoadState = 'loading';
let readerResourcesLoadState = 'loading';

function refreshStudyReaderAfterSync() {
  NavController.flushPendingReaderRoute();
  if (NavController.activePage === 'study-reader' && _studyReaderContext) renderStudyReader(_studyReaderContext);
}

async function syncPublicResources() {
  readerResourcesLoadState = 'loading';
  try {
    const feed = await pullResourcesFromServer();
    if (!feed.ok) throw new Error('Không thể tải tài nguyên học tập.');
    const merged = DB.mergeResourcesFromServer(feed.resources, feed.deletedIds);
    readerResourcesLoadState = 'ready';
    refreshStudyReaderAfterSync();
    refreshStudySpaceIfActive();
    if (document.getElementById('resources-tab')?.classList.contains('active')) {
      if (typeof renderResources === 'function') renderResources();
    }
    const adminEmail = String(NavController.currentUser?.email || '').toLowerCase();
    const isAdmin = adminEmail && getActiveAdminEmails().includes(adminEmail);
    const migrationKey = 'qlcl_resources_cloud_migrated_v1';
    let alreadyMigrated = true;
    try { alreadyMigrated = Boolean(localStorage.getItem(migrationKey)); } catch { /* ignore */ }
    if (isAdmin && !alreadyMigrated) {
      const serverIds = new Set(feed.resources.map(item => item.id));
      const tombstones = new Set(feed.deletedIds);
      const localOnly = merged.filter(item => item.id && !serverIds.has(item.id) && !tombstones.has(item.id));
      for (const item of localOnly) {
        try { await DB.saveResource(item); } catch { /* giữ bản local nếu Cloud từ chối */ }
      }
      try { localStorage.setItem(migrationKey, new Date().toISOString()); } catch { /* ignore */ }
      if (localOnly.length) console.log(`[Resources] Đã gửi ${localOnly.length} tài nguyên cũ lên Cloud.`);
    }
  } catch (error) {
    readerResourcesLoadState = 'error';
    console.warn('[Resources] Không thể kéo resources từ server:', error);
    refreshStudyReaderAfterSync();
  }
}

async function syncPublicSubjectDetails() {
  subjectDetailsLoadState = 'loading';
  if (NavController.activePage === 'study-reader') renderStudyReaderContent();
  try {
    const remoteSubjectDetails = await pullSubjectDetailsFromServer();
    DB.mergeSubjectDetailsFromServer(remoteSubjectDetails);
    subjectDetailsLoadState = 'ready';
    studySpaceContentIndexCache = null;
    refreshExamPicker();
    refreshChapterReviewSetup();
    if (NavController.activePage === 'study-space') window.renderStudySpace?.();
    if (NavController.activePage === 'subject-detail') {
      const route = NavController.getSharedRoute();
      if (route.subject) NavController.openSubjectDetail(route.subject, 'study-space', { tab: route.tab });
    }
  } catch (error) {
    subjectDetailsLoadState = 'error';
    console.warn('[Subject details] Không thể tải cấu hình môn học từ server:', error);
  }
  refreshStudyReaderAfterSync();
}

async function init() {
  const initialRoute = NavController.getSharedRoute();
  if (['ontap', 'aigen', 'history'].includes(initialRoute.page)) {
    void ensureStudySeed().then(() => refreshChapterReviewSetup()).catch(error => {
      console.error('[Study] Không thể tải ngân hàng câu hỏi:', error);
      window.showToast?.('Không thể tải ngân hàng câu hỏi. Vui lòng thử lại.', 'error');
    });
  }

  // Dữ liệu không bắt buộc cho route đầu tiên được đồng bộ nền, không chặn
  // việc hiển thị deep-link hoặc trang chủ.
  async function syncNonCriticalData() {
  // Kéo dữ liệu cộng đồng từ GitHub
  pullFromGitHub(DB).then(res => {
    if (res.questions > 0 || res.sources > 0 || res.retagged > 0) {
      updateBankCount();
      refreshExamPicker();
      if (document.getElementById('bank-tab')?.classList.contains('active')) {
        renderBankList();
      }
      if (document.getElementById('review-tab')?.classList.contains('active')) {
        refreshChapterReviewSetup();
      }
    }
  }).catch(error => {
    console.warn('[Community] Không thể đồng bộ dữ liệu cộng đồng:', error);
  });

  // Kéo bài viết (CMS Articles) từ server về (sync toàn bộ, bao gồm cả xóa)
  try {
    const serverArticles = await pullArticlesFromServer();
    if (serverArticles && Array.isArray(serverArticles)) {
      const localArticles = DB.getArticles();
      const serverIds = new Set(serverArticles.map(a => a.id));
      const localIds = new Set(localArticles.map(a => a.id));
      
      // Thêm articles mới từ server
      const newArticles = serverArticles.filter(a => !localIds.has(a.id));
      if (newArticles.length > 0) {
        newArticles.forEach(a => DB.saveArticle(a, true)); // skipSync = true
        console.log(`[Articles] ✅ Đã kéo ${newArticles.length} bài viết mới từ server`);
      }
      
      // Update articles đã tồn tại (nếu có thay đổi)
      const existingArticles = serverArticles.filter(a => localIds.has(a.id));
      if (existingArticles.length > 0) {
        existingArticles.forEach(a => DB.saveArticle(a, true)); // skipSync = true
      }
      
      // Xóa articles local nếu không còn trên server (Admin đã xóa)
      const deletedArticles = localArticles.filter(a => !serverIds.has(a.id));
      if (deletedArticles.length > 0) {
        deletedArticles.forEach(a => DB.deleteArticle(a.id, true)); // skipSync = true
        console.log(`[Articles] 🗑️ Đã xóa ${deletedArticles.length} bài viết không còn trên server`);
      }
      
      // Re-render articles view nếu có
      if (window.ArticlesModule && window.ArticlesModule.renderArticlesView) {
        window.ArticlesModule.renderArticlesView();
      }
    }
  } catch (e) {
    console.warn('[Articles] Không thể kéo articles từ server:', e);
  }
  refreshStudySpaceIfActive();

  // Kéo thông báo hệ thống mới nhất; nếu server chưa có file, giữ/tạo 2 thư trải nghiệm cục bộ.
  const demoAnnouncements = [
    { id: 'DEMO_WELCOME_2026', title: 'Chào mừng bạn đến với FTECA 24', content: '<p><strong>Xin chào sinh viên,</strong></p><p>Chúng tôi rất vui khi bạn đã có mặt tại FTECA 24. Hãy bắt đầu khám phá tài liệu, ngân hàng câu hỏi và các khu vực ôn tập phù hợp với mình.</p><p>Chúc bạn học tập hiệu quả!</p><p><strong>Ban Quản trị FTECA 24</strong></p>', type: 'success', category: 'Thông báo hệ thống', scope: 'all', excerpt: 'Cùng bắt đầu hành trình học tập và ôn luyện trên FTECA 24.', createdAt: '2026-09-02T05:00:00.000Z', author: 'Admin' },
    { id: 'DEMO_MATERIALS_2026', title: 'Tài liệu học tập mới đã sẵn sàng', content: '<p><strong>Thông báo mới,</strong></p><p>Một số tài liệu và nội dung ôn tập đã được cập nhật. Bạn có thể truy cập khu vực Ôn tập & kiểm tra để xem các nội dung phù hợp.</p><p>Nếu cần hỗ trợ, hãy gửi phản hồi cho đội ngũ quản trị.</p>', type: 'update', category: 'Cập nhật học tập', scope: 'all', excerpt: 'Khám phá các tài liệu và nội dung ôn tập vừa được cập nhật.', createdAt: '2026-09-01T08:30:00.000Z', author: 'Admin' }
  ];
  try {
    const feed = await pullAnnouncementsFromServer();
    if (feed.ok && (feed.announcements.length || feed.deletedIds.length)) {
      DB.mergeAnnouncementsFromServer(feed.announcements, feed.deletedIds);
    } else if (!DB.getAnnouncements().length) {
      localStorage.setItem('qlcl_system_announcements', JSON.stringify(demoAnnouncements));
    }
  } catch (e) {
    console.warn('[Announcements] Không thể kéo thông báo từ server, dùng thư trải nghiệm cục bộ:', e);
    if (!DB.getAnnouncements().length) localStorage.setItem('qlcl_system_announcements', JSON.stringify(demoAnnouncements));
  }
  if (window.renderNotificationCenter) window.renderNotificationCenter();
  }

  // Apply saved theme (auto: light from 06:00 to 17:00, dark otherwise)
  const settings = DB.getSettings();
  applyTheme(settings.theme);
  window.setInterval(syncAutoTheme, 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncAutoTheme();
  });

  updateBankCount();
  initSubjectSelector();
  initBankDropdowns();
  initStudyToolbarSelects();
  document.getElementById('generate-count')?.addEventListener('change', syncStudyToolbar);
  await NavController.init();
  await NavController.restoreSharedRoute();
  void syncPublicSubjectDetails();
  void syncPublicResources();
  initAuthOwnershipWatch();
  restoreExamSession();
  window.setTimeout(() => {
    void syncNonCriticalData().catch(error => {
      console.warn('[Startup] Đồng bộ dữ liệu nền thất bại:', error);
    });
    void Promise.resolve(window.refreshUserRolesFromServer?.()).catch(error => {
      console.warn('[Roles] Đồng bộ nền thất bại:', error);
    });
    void Promise.resolve(window.refreshAnnouncementsFromServer?.()).catch(error => {
      console.warn('[Announcements] Đồng bộ nền thất bại:', error);
    });
  }, 1200);
  setTimeout(() => updateHomeStats(), 150);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    void window.refreshUserRolesFromServer?.();
    void window.refreshAnnouncementsFromServer?.();
  });

  // Kéo bản vá của admin từ server về và patch lên DB local
  // (Patch được ưu tiên hơn seed, giúp Admin sửa câu hỏi mà không cần đụng tới code)
  window.setTimeout(async () => {
  try {
    const adminEdits = await pullAdminEdits();
    if (adminEdits.length > 0) {
      const bank = DB.getBank();
      let patched = 0;
      adminEdits.forEach(edit => {
        const idx = bank.findIndex(q => q.id === edit.id);
        if (idx !== -1) {
          bank[idx] = { ...bank[idx], ...edit };
          patched++;
        }
      });
      if (patched > 0) {
        DB.setBank(bank);
        console.log(`[Admin] ✅ Đã áp dụng ${patched} bản vá từ Admin Panel`);
      }
    }
  } catch (e) {
    console.warn('[Admin] Không thể kéo admin edits:', e);
  }
  }, 1800);

  // Kích hoạt mascot + tính năng Kéo-Thả cho Chatbot FTECA 24
  initCeraMascot();
  initCeraTypingMascot();
  initDraggableCera();

  // Kích hoạt bộ lắng nghe click ẩn 5 lần cho quyền Admin
  initAdminAuth();
}

/* ════════════════════════════════════════════════════
   TAB NAVIGATION
════════════════════════════════════════════════════ */
function switchTab(tabId) {
  if (State.practice.examChapterSession && tabId !== 'exam-tab') {
    returnFromExamChapterPractice();
  }

  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-pill-btn').forEach(btn => btn.classList.remove('active'));

  const el = document.getElementById(tabId);
  if (el) el.classList.add('active');

  const navMap = {
    'exam-tab': 'nav-exam',
    'bank-tab': 'nav-bank',
    'source-tab': 'nav-source',
    'history-tab': 'nav-history',
  };
  const navEl = document.getElementById(navMap[tabId]);
  if (navEl) navEl.classList.add('active');

  // Đồng bộ highlight Sidebar
  document.querySelectorAll('.sidebar-nav-item').forEach(item => item.classList.remove('active'));
  let snavId = 'snav-study-space';
  if (tabId === 'source-tab') snavId = 'snav-aigen';
  if (tabId === 'history-tab') snavId = 'snav-history';
  const snavEl = document.getElementById(snavId);
  if (snavEl) snavEl.classList.add('active');

  State.currentTab = tabId;
  syncStudyToolbar();
  if (NavController?.activePage === 'ontap') {
    NavController.syncTabUrl(tabId);
  }

  if (tabId === 'bank-tab') renderBankTab();
  if (tabId === 'source-tab') renderSourceTab();
  if (tabId === 'history-tab') { renderHistoryTab(); renderSpacedReviewOverview(); }
  if (tabId === 'share-tab') void QuizShares.renderOwnerTab();
  if (tabId === 'review-tab') refreshChapterReviewSetup();
  if (tabId === 'exam-tab' || tabId === 'review-tab') {
    // Thẻ làm bài/kết quả dùng chung ở cấp trang: chỉ đổi thẻ bắt đầu khi không có phiên đang chạy.
    const sessionShown = !document.getElementById('exam-active-card')?.classList.contains('hidden')
      || !document.getElementById('exam-result-card')?.classList.contains('hidden');
    if (!sessionShown) {
      const startId = tabId === 'exam-tab' ? 'exam-start-card' : 'review-start-card';
      const otherStartId = tabId === 'exam-tab' ? 'review-start-card' : 'exam-start-card';
      document.getElementById(otherStartId)?.classList.add('hidden');
      document.getElementById(startId)?.classList.remove('hidden');
    }
  }
}

function onStudyModeChange(tabId) {
  if (tabId === 'review-tab') tabId = 'exam-tab';
  if (NavController.activePage === 'ontap') {
    switchTab(tabId);
    return;
  }
  NavController.navigateToPage('ontap', tabId);
}

/* ════════════════════════════════════════════════════
   EXAM MODE
════════════════════════════════════════════════════ */
function initiateExam() {
  if (document.getElementById('cera-send-btn')?.disabled) {
    showToast('Vui lòng chờ Cera trả lời xong trước khi bắt đầu thi thử.', 'warning');
    return;
  }

  const count = parseInt(document.getElementById('exam-question-count').value) || 50;
  const chFilter = parseInt(document.getElementById('exam-chapter-filter')?.value || 0);
  const settings = DB.getSettings();

  const result = ExamEngine.buildBalancedPaper(count, settings.diffRatio, chFilter, State.practice.selectedDifficulty);

  if (!result || result.questions.length === 0) {
    showToast('Ngân hàng câu hỏi chưa đủ! Vui lòng thêm câu hỏi trước.', 'error');
    return;
  }

  const duration = result.questions.length * 60; // 1 phút/câu
  clearExamSessionNotice();
  State.exam.mode = 'exam';
  State.exam.questions = result.questions;
  State.exam.userAnswers = {};
  State.exam.flagged = {};
  State.exam.currentIndex = 0;
  State.exam.meta = result.meta;
  State.exam.result = null;
  State.exam.ownerUid = captureExamOwner();
  resetResultViewState();

  // Update duration display
  document.getElementById('exam-duration-text').textContent = result.questions.length + ' phút';

  // Update difficulty ratio display
  const m = result.meta;
  updateDifficultyBar('exam-diff-bar', m.ratioActual);

  hide('exam-start-card');
  hide('exam-result-card');
  show('exam-active-card');

  renderExamQuestion();
  renderPalette();

  const pauseBtn = document.getElementById('btn-pause');
  if (pauseBtn) {
    pauseBtn.classList.remove('is-paused');
    pauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i> Tạm dừng';
  }

  startExamTimer(duration);
  saveExamSession();
}

/* ════════════════════════════════════════════════════
   EXAM PICKER — danh sách chương cho trang Thi thử (desktop)
════════════════════════════════════════════════════ */
const EXAM_PICK_ICONS = ['fa-layer-group', 'fa-book-open', 'fa-droplet', 'fa-cubes', 'fa-dna', 'fa-flask', 'fa-atom', 'fa-leaf', 'fa-temperature-half', 'fa-microscope'];

function normalizeExamChapterName(rawTitle, chapterNumber) {
  let title = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const prefixed = title.match(/^(?:chương|chuong|ch\.?)\s*\d+\s*[:\-–—.]\s*(.+)$/i);
  if (prefixed && prefixed[1]) title = prefixed[1].trim();
  else title = title.replace(/^(?:chương|chuong|ch\.?)\s*\d+\s*[:\-–—.]?\s*/i, '').trim();
  if (!title) return `Chương ${chapterNumber}`;
  // Tiêu đề viết hoa toàn bộ (dữ liệu môn học nhập tay) → đưa về dạng câu cho dễ đọc.
  const letters = title.replace(/[^A-Za-zÀ-ỹ]/g, '');
  const hasAccent = /[À-ỹ]/.test(title);
  const words = title.split(' ').filter(Boolean);
  if (letters && letters === letters.toUpperCase() && letters !== letters.toLowerCase() && (hasAccent || words.length >= 4)) {
    title = title.toLocaleLowerCase('vi');
    title = title.charAt(0).toLocaleUpperCase('vi') + title.slice(1);
  }
  return title;
}

function getExamPickerChapters(subjectId) {
  const stats = DB.getBankStats(subjectId);
  const byChapter = stats.byChapter || {};
  let details = null;
  try { details = DB.getSubjectDetails(subjectId); } catch { details = null; }
  const detailChapters = Array.isArray(details?.chapters) ? details.chapters : [];
  const fallbackTitle = (num) => {
    const mapped = SUBJECT_CHAPTER_LABELS[subjectId]?.[num];
    if (mapped) return mapped;
    if (subjectId === 'FT4468' && CHAPTERS[num]) return CHAPTERS[num];
    return `Chương ${num}`;
  };
  const map = new Map();
  detailChapters.forEach((chapter, index) => {
    const rawOrder = Number(chapter?.order);
    const num = Number.isFinite(rawOrder) ? rawOrder + 1 : index + 1;
    if (!Number.isFinite(num) || num < 1 || map.has(num)) return;
    map.set(num, {
      chapter: num,
      title: String(chapter?.title || chapter?.name || '').trim() || fallbackTitle(num),
      count: 0
    });
  });
  Object.keys(byChapter).forEach(key => {
    const num = Number(key);
    if (!Number.isFinite(num) || num < 1) return;
    const count = Number(byChapter[key]) || 0;
    if (map.has(num)) map.get(num).count = count;
    else map.set(num, { chapter: num, title: fallbackTitle(num), count });
  });
  return {
    total: stats.total || 0,
    chapters: [...map.values()].sort((a, b) => a.chapter - b.chapter)
  };
}

function bindExamPicker(list) {
  if (!list || list.dataset.bound) return;
  list.dataset.bound = '1';
  const select = (btn) => {
    if (!btn || btn.disabled) return;
    const hidden = document.getElementById('exam-chapter-filter');
    if (hidden) hidden.value = btn.dataset.chapter || '0';
list.querySelectorAll('.ontap-pick-item').forEach(item => {
      const on = item === btn;
      item.classList.toggle('is-selected', on);
      item.setAttribute('aria-checked', String(on));
    });
  };
  list.addEventListener('click', (event) => {
    const btn = event.target.closest?.('.ontap-pick-item');
    if (btn) select(btn);
  });
  list.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const items = [...list.querySelectorAll('.ontap-pick-item')];
    const current = items.indexOf(document.activeElement);
    if (current < 0) return;
    event.preventDefault();
    let next = current;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (current + 1) % items.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (current - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    items[next]?.focus();
    select(items[next]);
  });
}

// Parallax rất nhẹ theo con trỏ trên hero thi thử: mây/trời, mặt trời, toà nhà, cây dịch lệch nhau tạo chiều sâu.
function mountOntapHeroMotion() {
  const hero = document.querySelector('#exam-start-card .exam-start-hero');
  if (!hero || hero.dataset.otParallax === '1') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  hero.dataset.otParallax = '1';
  let raf = 0, tx = 0, ty = 0;
  const apply = () => {
    raf = 0;
    hero.style.setProperty('--ot-px', `${tx.toFixed(1)}px`);
    hero.style.setProperty('--ot-py', `${ty.toFixed(1)}px`);
    // Góc nhìn 3D: xoay nhẹ theo con trỏ (công trình vững, mây trời uyển chuyển, mặt trời biến thiên ánh sáng)
    const set = (sel, prop, v) => { const el = hero.querySelector(sel); if (el) el.style[prop] = v; };
    const x = tx, y = ty; // ±7 / ±5
    const ry = x * 0.22;   // xoay ngang (deg) theo con trỏ
    const rx = -y * 0.18;  // xoay dọc (deg)

    set('.ontap-sky-glow', 'transform', `translate3d(${(x * -.18).toFixed(1)}px, ${(y * -.12).toFixed(1)}px, 0)`);
    // Mây: uyển chuyển, trôi nhiều hơn một chút
    hero.querySelectorAll('.ontap-clouds-photo').forEach(el => {
      el.style.transform = `translate3d(${(x * -1.15).toFixed(1)}px, ${(y * -.55).toFixed(1)}px, 0) scale(1.03)`;
    });
    // Mặt trời: gần như đứng yên, chỉ đổi cường độ ánh sáng nhẹ
    set('.ontap-sun', 'transform', `translate3d(${(x * -.12).toFixed(1)}px, ${(y * -.08).toFixed(1)}px, 0)`);
    set('.ontap-dawn-halo', 'transform', `translate3d(${(x * -.12).toFixed(1)}px, ${(y * -.08).toFixed(1)}px, 0)`);
    set('.ontap-dusk-moon', 'transform', `translate3d(${(x * -.12).toFixed(1)}px, ${(y * -.08).toFixed(1)}px, 0)`);
    const sun = hero.querySelector('.ontap-sun');
    if (sun) {
      sun.style.setProperty('--ot-sun-brightness', String((1 + (x / 7) * .025).toFixed(3)));
    }
    // Công trình: vững chắc, đổi góc nhìn 3D (xoay) hơn là trượt
    const buildingTransform = `perspective(1200px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) translate3d(${(x * 0.18).toFixed(1)}px, ${(y * 0.08).toFixed(1)}px, 0)`;
    hero.querySelectorAll('.ontap-building, .ontap-window-lights, .ontap-letter-lights, .ontap-sign-glow, .ontap-sign-spill').forEach(el => {
      el.style.transform = buildingTransform;
    });
    // Cây: thực vật mềm hơn một chút nhưng vẫn bám gốc
    set('.ontap-tree-left', 'transform', `perspective(900px) rotateY(${(ry * 1.15).toFixed(2)}deg) rotateX(${(rx * 0.9).toFixed(2)}deg) translate3d(${(x * 0.35).toFixed(1)}px, ${(y * 0.12).toFixed(1)}px, 0) scaleX(-1)`);
    set('.ontap-tree-front', 'transform', `perspective(900px) rotateY(${(ry * 1.25).toFixed(2)}deg) rotateX(${(rx * 0.9).toFixed(2)}deg) translate3d(${(x * 0.45).toFixed(1)}px, ${(y * 0.16).toFixed(1)}px, 0)`);
  };
  hero.addEventListener('pointermove', event => {
    const rect = hero.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    tx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2)) * 7;
    ty = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2)) * 5;
    hero.classList.add('is-parallax');
    if (!raf) raf = requestAnimationFrame(apply);
  });
  hero.addEventListener('pointerleave', () => {
    hero.classList.remove('is-parallax');
    tx = 0; ty = 0;
    if (!raf) raf = requestAnimationFrame(apply);
  });
}

function refreshExamPicker(resetSelection = false) {
  mountOntapHeroMotion();
const list = document.getElementById('ontap-exam-chapters');
  const hidden = document.getElementById('exam-chapter-filter');
  if (!list) return;
  const subjectId = DB.getActiveSubject();
  const { total, chapters } = getExamPickerChapters(subjectId);
  let selected = resetSelection ? 0 : (parseInt(hidden?.value || '0', 10) || 0);
  if (selected && !chapters.some(chapter => chapter.chapter === selected && chapter.count > 0)) selected = 0;
  if (hidden) hidden.value = String(selected);

  const entries = [
    { chapter: 0, kicker: 'Tổng hợp', name: 'Tất cả chương', count: total, icon: EXAM_PICK_ICONS[0], disabled: false },
    ...chapters.map((chapter, index) => ({
      chapter: chapter.chapter,
      kicker: `Chương ${chapter.chapter}`,
      name: normalizeExamChapterName(chapter.title, chapter.chapter),
      count: chapter.count,
      icon: EXAM_PICK_ICONS[(index + 1) % EXAM_PICK_ICONS.length],
      disabled: chapter.count <= 0
    }))
  ];

list.replaceChildren(...entries.map(entry => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = entry.chapter === selected;
    btn.className = 'ontap-pick-item' + (isSelected ? ' is-selected' : '') + (entry.disabled ? ' is-empty' : '');
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isSelected));
    btn.dataset.chapter = String(entry.chapter);
    btn.disabled = entry.disabled;
    btn.title = entry.disabled
      ? 'Chương này chưa có câu hỏi trong ngân hàng'
      : `${entry.kicker}: ${entry.name} (${entry.count} câu)`;

    const icon = document.createElement('span');
    icon.className = 'ontap-pick-icon tone-' + (entry.chapter === 0 ? 0 : ((entry.chapter - 1) % 5) + 1);
    const iconGlyph = document.createElement('i');
    iconGlyph.className = 'fa-solid ' + entry.icon;
    iconGlyph.setAttribute('aria-hidden', 'true');
    icon.appendChild(iconGlyph);

    const text = document.createElement('span');
    text.className = 'ontap-pick-text';
    const kicker = document.createElement('span');
    kicker.className = 'ontap-pick-kicker';
    kicker.textContent = entry.kicker;
    const name = document.createElement('span');
    name.className = 'ontap-pick-name';
    name.textContent = entry.name;
    text.append(kicker, name);

    const count = document.createElement('span');
    count.className = 'ontap-pick-count';
    count.textContent = `${entry.count} câu`;

    const radio = document.createElement('span');
    radio.className = 'ontap-pick-radio';
    radio.setAttribute('aria-hidden', 'true');

    btn.append(icon, text, count, radio);
    return btn;
  }));
  bindExamPicker(list);
}

/* ════════════════════════════════════════════════════
   CHAPTER REVIEW MODE (Ôn tập chương)
════════════════════════════════════════════════════ */
const CHAPTER_REVIEW_DEFAULT_COUNT = '30';

function getChapterReviewBank() {
  const subjectId = DB.getActiveSubject();
  return subjectId === 'ALL' ? DB.getBank() : DB.getBankBySubject(subjectId);
}

function getChapterReviewConfig() {
  return {
    chapter: parseInt(document.getElementById('review-chapter-select')?.value || '0', 10) || 0,
    difficulty: parseInt(document.getElementById('review-difficulty-select')?.value || '0', 10) || 0,
    countRaw: document.getElementById('review-question-count')?.value || CHAPTER_REVIEW_DEFAULT_COUNT,
  };
}

function getChapterReviewPool(config = getChapterReviewConfig()) {
  if (!config.chapter) return [];
  return getChapterReviewBank().filter(q =>
    Number(q.chapter) === config.chapter &&
    (!config.difficulty || (q.difficulty || 1) === config.difficulty)
  );
}

function ensureReviewBarHandles(bar) {
  ['easy', 'medium'].forEach(level => {
    const segment = bar.querySelector(`.diff-bar-${level}`);
    if (segment && !segment.querySelector('.diff-bar-handle')) {
      const handle = document.createElement('div');
      handle.className = 'diff-bar-handle';
      segment.appendChild(handle);
    }
  });
}

function paintReviewBar(easy, medium, hard) {
  const bar = document.getElementById('review-diff-bar');
  if (!bar) return;
  const segments = {
    easy: bar.querySelector('.diff-bar-easy'),
    medium: bar.querySelector('.diff-bar-medium'),
    hard: bar.querySelector('.diff-bar-hard'),
  };
  if (segments.easy) segments.easy.style.flex = easy;
  if (segments.medium) segments.medium.style.flex = medium;
  if (segments.hard) segments.hard.style.flex = hard;
  const easyPct = document.getElementById('review-diff-easy-pct');
  const mediumPct = document.getElementById('review-diff-medium-pct');
  const hardPct = document.getElementById('review-diff-hard-pct');
  if (easyPct) easyPct.textContent = easy;
  if (mediumPct) mediumPct.textContent = medium;
  if (hardPct) hardPct.textContent = hard;
}

function applyChapterReviewRatio(easy, medium, hard) {
  const bar = document.getElementById('review-diff-bar');
  if (!bar) return;
  bar.classList.remove('is-locked');
  ensureReviewBarHandles(bar);
  paintReviewBar(easy, medium, hard);
  // Tỉ lệ dùng chung với Thi thử: đồng bộ luôn thanh bên kia.
  updateDifficultyUI(easy, medium, hard);
}

function updateChapterReviewDifficultyUI() {
  const { difficulty } = getChapterReviewConfig();
  const bar = document.getElementById('review-diff-bar');
  if (!bar) return;
  if (difficulty) {
    bar.classList.add('is-locked');
    bar.querySelectorAll('.diff-bar-handle').forEach(handle => handle.remove());
    const preset = { 1: [100, 0, 0], 2: [0, 100, 0], 3: [0, 0, 100] }[difficulty] || [100, 0, 0];
    paintReviewBar(...preset);
    return;
  }
  const ratio = DB.getSettings().diffRatio || { easy: 0.5, medium: 0.3, hard: 0.2 };
  applyChapterReviewRatio(
    Math.round(ratio.easy * 100),
    Math.round(ratio.medium * 100),
    Math.round(ratio.hard * 100)
  );
}

function updateChapterReviewSummary() {
  const config = getChapterReviewConfig();
  const pool = getChapterReviewPool(config);
  const planned = config.countRaw === 'all'
    ? pool.length
    : Math.min(Number(config.countRaw) || 0, pool.length);
  const durationEl = document.getElementById('review-duration-footer');
  const countEl = document.getElementById('review-count-footer');
  const noteEl = document.getElementById('review-pool-note');
  if (durationEl) durationEl.textContent = `${planned} phút làm bài`;
  if (countEl) countEl.textContent = `${planned} câu hỏi`;
  if (noteEl) {
    noteEl.textContent = pool.length
      ? `Ngân hàng chương này có ${pool.length} câu phù hợp bộ lọc`
      : 'Chương này chưa có câu phù hợp bộ lọc';
  }
}

function onChapterReviewConfigChange() {
  updateChapterReviewSummary();
  updateChapterReviewDifficultyUI();
}

function refreshChapterReviewSetup() {
  const chapterSelect = document.getElementById('review-chapter-select');
  if (!chapterSelect) return;

  const subjectId = DB.getActiveSubject();
  const chapters = [...new Set(
    getChapterReviewBank()
      .map(q => Number(q.chapter))
      .filter(ch => Number.isFinite(ch) && ch > 0)
  )].sort((a, b) => a - b);

  const previous = Number(chapterSelect.value) || 0;
  const target = chapters.includes(previous) ? previous : (chapters[0] || 0);
  if (!chapters.length) {
    const placeholder = document.createElement('option');
    placeholder.value = '0';
    placeholder.textContent = 'Chưa có chương trong ngân hàng';
    chapterSelect.replaceChildren(placeholder);
  } else {
    chapterSelect.replaceChildren(...chapters.map(ch => {
      const option = document.createElement('option');
      option.value = String(ch);
      option.textContent = getChapterLabel(ch, subjectId) || `Chương ${ch}`;
      return option;
    }));
    chapterSelect.value = String(target);
  }
  refreshStudyToolbarSelects();
  updateChapterReviewSummary();
  updateChapterReviewDifficultyUI();
  refreshExamPicker();
}

function buildChapterReviewQuestions(config) {
  const subjectId = DB.getActiveSubject();
  const pool = getChapterReviewPool(config);
  if (!pool.length) return [];

  if (config.difficulty) {
    const size = config.countRaw === 'all' ? pool.length : (Number(config.countRaw) || 0);
    return ExamEngine.buildPracticePaper(size, config.chapter, { subjectId, difficulty: config.difficulty });
  }
  if (config.countRaw === 'all') {
    return ExamEngine.buildPracticePaper(pool.length, config.chapter, { subjectId });
  }
  const result = ExamEngine.buildBalancedPaper(Number(config.countRaw) || 0, DB.getSettings().diffRatio, config.chapter, 0);
  return result?.questions || [];
}

function initiateChapterReview() {
  if (document.getElementById('cera-send-btn')?.disabled) {
    showToast('Vui lòng chờ Cera trả lời xong trước khi bắt đầu ôn tập.', 'warning');
    return;
  }

  const config = getChapterReviewConfig();
  if (!config.chapter) {
    showToast('Ngân hàng chưa có chương nào để ôn tập.', 'warning');
    return;
  }
  const questions = buildChapterReviewQuestions(config);
  if (!questions.length) {
    showToast('Không có câu hỏi phù hợp bộ lọc đã chọn.', 'warning');
    return;
  }

  const diffCounts = { 1: 0, 2: 0, 3: 0 };
  questions.forEach(q => { diffCounts[q.difficulty || 1] += 1; });
  const pctOf = value => Math.round(value / questions.length * 100);

  clearExamSessionNotice();
  State.exam.mode = 'chapter-review';
  State.exam.questions = questions;
  State.exam.userAnswers = {};
  State.exam.flagged = {};
  State.exam.currentIndex = 0;
  State.exam.ownerUid = captureExamOwner();
  State.exam.meta = {
    total: questions.length,
    easy: diffCounts[1],
    medium: diffCounts[2],
    hard: diffCounts[3],
    ratioActual: { easy: pctOf(diffCounts[1]), medium: pctOf(diffCounts[2]), hard: pctOf(diffCounts[3]) },
    review: { chapter: config.chapter, difficulty: config.difficulty, count: config.countRaw },
  };
  State.exam.result = null;
  resetResultViewState();
  updateDifficultyBar('exam-diff-bar', State.exam.meta.ratioActual);

  hide('review-start-card');
  hide('exam-start-card');
  hide('exam-result-card');
  show('exam-active-card');

  renderExamQuestion();
  renderPalette();

  const pauseBtn = document.getElementById('btn-pause');
  if (pauseBtn) {
    pauseBtn.classList.remove('is-paused');
    pauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i> Tạm dừng';
  }

  startExamTimer(questions.length * 60);
  saveExamSession();
}

/* ─── Exam session persistence ───
   Reload/đóng tab giữa bài không còn mất toàn bộ bài đang làm: câu hỏi, đáp
   án đã chọn, cờ đánh dấu, vị trí và thời gian còn lại được lưu localStorage. */
const EXAM_SESSION_KEY = 'qlcl_exam_session_v1';
const EXAM_SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
let _examPersistTick = 0;

function saveExamSession() {
  if (State.exam.mode === 'wrong-practice') return;
  const { mode, questions, userAnswers, flagged, currentIndex, meta, timer, result, ownerUid } = State.exam;
  if (!questions.length || result) { clearExamSession(); return; }
  try {
    localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify({
      mode, questions, userAnswers, flagged, currentIndex, meta,
      ownerUid: ownerUid || '',
      total: timer?.total || questions.length * 60,
      left: timer ? timer.left : questions.length * 60,
      paused: !!timer?.paused,
      savedAt: Date.now(),
    }));
  } catch { /* localStorage đầy/bị chặn: bài thi vẫn chạy trong bộ nhớ */ }
}

function clearExamSession() {
  try { localStorage.removeItem(EXAM_SESSION_KEY); } catch { /* ignore */ }
}

function startExamTimer(total, initialLeft = total) {
  if (State.exam.timer) State.exam.timer.stop();
  State.exam.timer = new ExamTimer(total,
    (left) => {
      document.getElementById('exam-timer-text').textContent = State.exam.timer.format(left);
      document.getElementById('exam-timer-display')?.classList.toggle('urgent', State.exam.timer.isUrgent);
      if (++_examPersistTick >= 10) { _examPersistTick = 0; saveExamSession(); }
    },
    () => {
      showToast('Hết thời gian! Hệ thống tự động nộp bài.', 'warning');
      finishExam();
    }
  );
  State.exam.timer.left = Math.min(total, Math.max(0, initialLeft));
  State.exam.timer.start();
  document.getElementById('exam-timer-text').textContent = State.exam.timer.format();
}

function examSessionBlockedMessage(access) {
  if (access.reason === 'legacy-unowned') {
    return 'Bài thi cũ đang lưu không rõ chủ sở hữu nên không được tự động mở. Bản lưu vẫn được giữ nguyên trên thiết bị.';
  }
  if (access.reason === 'guest-session-signed-in') {
    return 'Bài thi đang lưu được bắt đầu ở chế độ khách nên không thể mở khi đang đăng nhập. Bản lưu vẫn được giữ trên thiết bị; hãy đăng xuất để tiếp tục hoặc bắt đầu phiên mới.';
  }
  return 'Có bài thi đang lưu thuộc tài khoản khác. Bài thi vẫn được giữ trên thiết bị; hãy đăng nhập đúng tài khoản đã bắt đầu bài thi để tiếp tục.';
}

const EXAM_SESSION_NOTICE_CLASS = 'exam-session-notice';

function clearExamSessionNotice() {
  document.querySelectorAll(`.${EXAM_SESSION_NOTICE_CLASS}`).forEach(el => el.remove());
}

// Thông báo ngắn, bền trong thẻ bắt đầu thi/ôn tập kèm nút bắt đầu phiên mới.
// Chỉ gọi cho phiên cũ không rõ chủ; bản lưu cũ không bị xóa cho tới khi người
// dùng chủ động bắt đầu phiên mới.
function showExamSessionNotice(message) {
  clearExamSessionNotice();
  if (!message) return;
  const entries = [
    { cardId: 'exam-start-card', label: 'Bắt đầu phiên thi mới', start: initiateExam },
    { cardId: 'review-start-card', label: 'Bắt đầu phiên ôn mới', start: initiateChapterReview }
  ];
  entries.forEach(({ cardId, label, start }) => {
    const card = document.getElementById(cardId);
    if (!card) return;
    const box = document.createElement('div');
    box.className = EXAM_SESSION_NOTICE_CLASS;
    box.setAttribute('role', 'status');
    box.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 14px;margin:0 0 16px;padding:12px 14px;border-radius:12px;border:1px solid #f0c36d;background:#fff8e8;color:#6b4700;font-size:0.92rem;line-height:1.45;';
    const text = document.createElement('span');
    text.textContent = message;
    text.style.cssText = 'flex:1 1 260px;';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-primary';
    button.textContent = label;
    button.style.cssText = 'flex:0 0 auto;white-space:nowrap;';
    button.addEventListener('click', () => start());
    box.append(text, button);
    card.prepend(box);
  });
}

function restoreExamSession() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(EXAM_SESSION_KEY) || 'null'); } catch { saved = null; }
  if (!saved || !Array.isArray(saved.questions) || !saved.questions.length) {
    clearExamSessionNotice();
    clearExamSession();
    return 'none';
  }
  if (!saved.savedAt || Date.now() - saved.savedAt > EXAM_SESSION_MAX_AGE_MS) {
    clearExamSessionNotice();
    clearExamSession();
    return 'none';
  }

  // Chỉ khôi phục khi chủ phiên đã lưu trùng đúng tài khoản hiện tại, hoặc
  // phiên khách mới (ownerUid: '' tường minh) với khách. Phiên cũ không rõ chủ
  // không tự mở cho bất kỳ ai; bản lưu được giữ nguyên trong localStorage.
  const access = resolveExamSessionRestore(saved);
  if (!access.allowed) {
    const message = examSessionBlockedMessage(access);
    showToast(message, 'warning', 6500);
    if (access.reason === 'legacy-unowned') showExamSessionNotice(message);
    else clearExamSessionNotice();
    return 'blocked';
  }
  clearExamSessionNotice();

  const total = Math.max(1, Number(saved.total) || saved.questions.length * 60);
  const elapsed = saved.paused ? 0 : Math.max(0, Math.floor((Date.now() - saved.savedAt) / 1000));
  const left = Math.min(total, Math.max(0, (Number(saved.left) || total) - elapsed));
  if (left <= 0) { clearExamSessionNotice(); clearExamSession(); return 'none'; }

  State.exam.mode = saved.mode === 'chapter-review' ? 'chapter-review' : 'exam';
  State.exam.questions = saved.questions;
  State.exam.userAnswers = saved.userAnswers && typeof saved.userAnswers === 'object' ? saved.userAnswers : {};
  State.exam.flagged = saved.flagged && typeof saved.flagged === 'object' ? saved.flagged : {};
  State.exam.currentIndex = Math.min(Math.max(0, Number(saved.currentIndex) || 0), saved.questions.length - 1);
  State.exam.meta = saved.meta || null;
  State.exam.result = null;
  // Giữ đúng chủ đã ghi trong phiên (phiên khách/phiên cũ: rỗng, không tự gán).
  State.exam.ownerUid = access.ownerUid;

  hide('exam-start-card');
  hide('review-start-card');
  hide('exam-result-card');
  show('exam-active-card');
  const durationText = document.getElementById('exam-duration-text');
  if (durationText) durationText.textContent = `${saved.questions.length} phút`;
  if (State.exam.meta?.ratioActual) updateDifficultyBar('exam-diff-bar', State.exam.meta.ratioActual);
  startExamTimer(total, left);
  if (saved.paused) {
    State.exam.timer.paused = true;
    const btn = document.getElementById('btn-pause');
    if (btn) {
      btn.classList.add('is-paused');
      btn.innerHTML = '<i class="fa-solid fa-play"></i> Tiếp tục';
    }
  }
  renderExamQuestion();
  return 'restored';
}

/* ─── Đổi tài khoản khi đang mở bài thi/kết quả ───
   Không để tài khoản mới nhìn thấy nội dung bài thi hoặc kết quả của tài khoản
   trước. Bài đang làm (nếu có) được lưu lại kèm chủ cũ trước khi đóng giao diện;
   sau đó chỉ khôi phục nếu bản lưu khớp danh tính mới. */
function saveAndResetExamForActorChange() {
  const { questions, result, mode, ownerUid } = State.exam;
  const hasActiveExam = Array.isArray(questions) && questions.length > 0 && !result && mode !== 'wrong-practice';
  const hadView = hasActiveExam || Boolean(result) || mode === 'wrong-practice' || Boolean(State.practice.examChapterSession);
  if (hasActiveExam) saveExamSession();

  State.exam.timer?.stop();
  State.exam.timer = null;
  State.exam.mode = 'exam';
  State.exam.questions = [];
  State.exam.userAnswers = {};
  State.exam.flagged = {};
  State.exam.currentIndex = 0;
  State.exam.result = null;
  State.exam.meta = null;
  State.exam.ownerUid = '';
  State.practice.wrongSession = null;
  State.practice.examChapterSession = null;

  document.getElementById('exam-active-card')?.classList.remove('is-practice');
  hide('exam-active-card');
  hide('exam-result-card');
  hide('exam-chapter-practice-container');
  if (State.currentTab === 'review-tab') {
    hide('exam-start-card');
    show('review-start-card');
  } else {
    hide('review-start-card');
    show('exam-start-card');
  }
  resetResultViewState();
  setCurrentQuestion(null);
  return hadView;
}

function refreshPersonalDataViews() {
  if (document.getElementById('history-list')) renderHistoryTab();
  if (document.getElementById('ai-study-tasks')) renderStudyTasks();
  void renderSpacedReviewOverview();
  const profileModal = document.getElementById('profile-center-modal');
  if (profileModal) {
    if (AuthModule.user || NavController.currentUser) {
      const activeSection = document.querySelector('.profile-nav-item.active')?.dataset.profileSection || 'profile';
      NavController.renderProfileCenterContent?.(activeSection);
    } else {
      NavController.closeProfileCenter?.();
    }
  }
}

let _lastKnownExamActorUid = null;
function initAuthOwnershipWatch() {
  _lastKnownExamActorUid = getSessionOwnerUid();
  AuthModule.onAuthStateChanged(() => {
    const nextUid = getSessionOwnerUid();
    if (nextUid === _lastKnownExamActorUid) return;
    _lastKnownExamActorUid = nextUid;

    // Đổi danh tính (đăng nhập/đăng xuất/chuyển tài khoản): dọn sạch hội thoại,
    // lịch sử trong bộ nhớ, thẻ gợi ý và phản hồi đang chờ của phiên trước.
    resetCeraConversationForIdentityChange();

    const hadVisibleView = saveAndResetExamForActorChange();
    refreshPersonalDataViews();
    const outcome = restoreExamSession();
    if (hadVisibleView && outcome === 'none') {
      showToast('Tài khoản đã thay đổi. Nội dung bài thi hoặc kết quả đang xem đã được đóng để bảo vệ dữ liệu cá nhân.', 'warning', 6000);
    }
  });
}

function renderExamQuestion() {
  const { questions, userAnswers, flagged, currentIndex } = State.exam;
  const q = questions[currentIndex];
  const isPractice = State.exam.mode === 'wrong-practice';

  document.getElementById('exam-active-card')?.classList.toggle('is-practice', isPractice);

  setCurrentQuestion(q);
  updateCeraContextUI(q);

  document.getElementById('q-chapter-badge').textContent = getChapterLabel(q.chapter, q.subjectId);
  document.getElementById('q-diff-badge').textContent = getDiffLabel(q.difficulty);
  document.getElementById('q-diff-badge').className = 'badge badge-' + getDiffClass(q.difficulty);
  document.getElementById('q-title').textContent = `Câu ${currentIndex + 1}: ${q.q}`;
  document.getElementById('q-progress-text').textContent = `Câu ${currentIndex + 1} / ${questions.length}`;

  const activeSubject = DB.getActiveSubject();
  const subjectCodeEl = document.getElementById('exam-subject-code');
  if (subjectCodeEl) {
    subjectCodeEl.textContent = isPractice
      ? 'Luyện câu sai'
      : (activeSubject === 'ALL'
        ? 'Tổng hợp'
        : (getSubjectById(activeSubject)?.code || activeSubject));
  }

  const flagBtn = document.getElementById('btn-flag');
  if (flagged[currentIndex]) {
    flagBtn.className = 'exam-flag-btn is-flagged';
    flagBtn.innerHTML = '<i class="fa-solid fa-bookmark"></i> Đã đánh dấu';
  } else {
    flagBtn.className = 'exam-flag-btn';
    flagBtn.innerHTML = '<i class="fa-regular fa-bookmark"></i> Đánh dấu';
  }

  const container = document.getElementById('q-options-container');
  container.innerHTML = '';
  const labels = ['A', 'B', 'C', 'D'];
  const hasAnswered = isPractice && Object.prototype.hasOwnProperty.call(userAnswers, currentIndex);

  q.options.forEach((optText, optIdx) => {
    const isSelected = userAnswers[currentIndex] === optIdx;
    const btn = document.createElement('button');
    btn.type = 'button';
    let cls = 'option-btn';
    if (hasAnswered) {
      btn.disabled = true;
      if (optIdx === q.correct) cls += ' correct';
      else if (isSelected) cls += ' wrong';
      else cls += ' is-locked';
    } else if (isSelected) {
      cls += ' selected';
    }
    btn.className = cls;
    btn.onclick = () => selectExamOption(optIdx);
    btn.innerHTML = `<span class="option-label">${labels[optIdx]}</span><span>${escapeHtml(optText)}</span>`;
    container.appendChild(btn);
  });

  renderPracticeExplanation(q, hasAnswered ? userAnswers[currentIndex] : null);

  document.getElementById('btn-prev-q').disabled = currentIndex === 0;
  document.getElementById('btn-next-q').disabled = currentIndex === questions.length - 1;
renderPalette();
}

function renderPracticeExplanation(question, selectedOption) {
  const panel = document.getElementById('q-practice-explanation');
  if (!panel) return;

  if (!Number.isInteger(selectedOption)) {
    panel.classList.add('hidden');
    panel.innerHTML = '';
    return;
  }

  const labels = ['A', 'B', 'C', 'D'];
  const isCorrect = selectedOption === question.correct;
  const correctLabel = labels[question.correct] || '?';
  panel.innerHTML = `
    <span class="qpe-verdict ${isCorrect ? 'is-correct' : 'is-wrong'}">${isCorrect ? 'Chính xác!' : `Chưa đúng · Đáp án đúng: ${correctLabel}`}</span>
    <p class="qpe-exp"><strong>Giải thích:</strong> ${escapeHtml(question.exp || 'Chưa có lời giải cho câu hỏi này.')}</p>`;

  const ceraBtn = document.createElement('button');
  ceraBtn.type = 'button';
  ceraBtn.className = 'btn btn-primary btn-sm';
  ceraBtn.classList.add('cera-entry');
  ceraBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Hỏi Cera về câu này';
  ceraBtn.addEventListener('click', () => openCeraForExamQuestion({
    ...question,
    userAns: selectedOption,
    chapterName: getChapterLabel(question.chapter, question.subjectId),
    isExamReview: true,
  }));
  panel.appendChild(ceraBtn);
  panel.classList.remove('hidden');
}

function selectExamOption(optIdx) {
  const isPractice = State.exam.mode === 'wrong-practice';
  const idx = State.exam.currentIndex;
  if (isPractice && Object.prototype.hasOwnProperty.call(State.exam.userAnswers, idx)) return;

  State.exam.userAnswers[idx] = optIdx;
  renderExamQuestion();
  examFxPickOption(optIdx);
  examFxCountPop();

  if (isPractice) {
    const answered = Object.keys(State.exam.userAnswers).length;
    if (answered === State.exam.questions.length) {
      showToast('Đã luyện xong tất cả câu sai. Bấm "Quay lại kết quả" để xem lại.', 'success');
    }
    return;
  }

  saveExamSession();
}

function toggleFlagCurrentQuestion() {
  const idx = State.exam.currentIndex;
  State.exam.flagged[idx] = !State.exam.flagged[idx];
  const isFlagged = !!State.exam.flagged[idx];
  renderExamQuestion();
  saveExamSession();
  examFxFlagPulse(isFlagged);
}

function navExamQuestion(dir) {
  const newIdx = State.exam.currentIndex + dir;
  if (newIdx >= 0 && newIdx < State.exam.questions.length) {
    State.exam.currentIndex = newIdx;
    renderExamQuestion();
    saveExamSession();
    examFxQuestionIn(dir);
  }
}

let paletteExpanded = false;

function togglePaletteExpanded() {
  paletteExpanded = !paletteExpanded;
  const grid = document.getElementById('palette-grid');
  const moreBtn = document.getElementById('palette-more-btn');
  grid?.classList.toggle('is-expanded', paletteExpanded);
  if (moreBtn) {
    const label = moreBtn.querySelector('span');
    const icon = moreBtn.querySelector('i');
    if (label) label.textContent = paletteExpanded ? 'Thu gọn danh sách' : 'Xem thêm câu hỏi';
    if (icon) icon.className = paletteExpanded ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
  }
  if (paletteExpanded) examFxExpandPalette();
}

function renderPalette() {
  const { questions, userAnswers, flagged, currentIndex } = State.exam;
  const isPractice = State.exam.mode === 'wrong-practice';
  const grid = document.getElementById('palette-grid');
  if (!grid) return;
  grid.innerHTML = '';

  const answered = Object.keys(userAnswers).length;
  document.getElementById('palette-summary').textContent = `Đã làm: ${answered}/${questions.length}`;

  const moreBtn = document.getElementById('palette-more-btn');
  if (moreBtn) moreBtn.classList.toggle('hidden', questions.length <= 30);

  // Cập nhật thanh tiến trình (progress bar)
  const progressPct = questions.length ? (answered / questions.length) * 100 : 0;
  const pb = document.getElementById('exam-progress-bar');
  if (pb) pb.style.width = progressPct + '%';
  syncExamProgressUI();

  questions.forEach((_, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = idx + 1;
    btn.onclick = () => {
      const prevIdx = State.exam.currentIndex;
      State.exam.currentIndex = idx;
      renderExamQuestion();
      if (idx !== prevIdx) examFxQuestionIn(idx > prevIdx ? 1 : -1);
    };

    let cls = 'palette-btn';
    if (userAnswers.hasOwnProperty(idx)) {
      cls += ' answered';
      if (isPractice) cls += userAnswers[idx] === questions[idx].correct ? ' is-correct' : ' is-wrong';
    }
    if (flagged[idx]) cls += ' flagged';
    if (currentIndex === idx) cls += ' current';
    btn.className = cls;
    grid.appendChild(btn);
  });
}

function syncExamProgressUI() {
  const { questions, userAnswers, flagged, currentIndex } = State.exam;
  const total = questions.length || 0;
  const answered = Object.keys(userAnswers).length;
  const pct = total ? Math.round(answered / total * 100) : 0;

  const progressText = document.getElementById('q-progress-text-mobile');
  if (progressText) progressText.textContent = `Câu ${currentIndex + 1} / ${total}`;

  const position = document.getElementById('q-position-mobile');
  if (position) position.textContent = `${currentIndex + 1} / ${total}`;

  const pctEl = document.getElementById('exam-progress-pct-mobile');
  if (pctEl) pctEl.textContent = `${pct}%`;

  const bar = document.getElementById('exam-progress-bar-mobile');
  if (bar) bar.style.width = `${pct}%`;

  const flagBtn = document.getElementById('btn-flag-mobile');
  if (flagBtn) {
    const isFlagged = !!flagged[currentIndex];
    flagBtn.classList.toggle('is-flagged', isFlagged);
    flagBtn.setAttribute('aria-pressed', String(isFlagged));
    flagBtn.innerHTML = `<i class="fa-${isFlagged ? 'solid' : 'regular'} fa-bookmark" aria-hidden="true"></i>`;
  }
}

/* ── Exam micro-interactions ── */
let _examFxLayer = null;

function examFxLayerEl() {
  if (!_examFxLayer) {
    _examFxLayer = document.createElement('div');
    _examFxLayer.className = 'exam-fx-layer';
    _examFxLayer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(_examFxLayer);
  }
  return _examFxLayer;
}

function examFxColors(kind) {
  const host = document.querySelector('#exam-active-card:not(.hidden), #sq-exam:not(.hidden)') || document.documentElement;
  const css = getComputedStyle(host);
  const green = css.getPropertyValue('--exam-green').trim() || '#124ea3';
  const gold = css.getPropertyValue('--exam-flag').trim() || '#e8b229';
  const mint = css.getPropertyValue('--exam-fx-accent').trim() || '#2d74d6';
  return kind === 'flag' ? [gold, gold, '#f6c453', green] : [green, green, mint, gold];
}

function examFxBurst(x, y, kind = 'pick') {
  const layer = examFxLayerEl();
  const colors = examFxColors(kind);
  const count = kind === 'flag' ? 9 : kind === 'palette' ? 7 : 10;
  const nodes = [];

  const ring = document.createElement('span');
  ring.className = 'exam-fx-ring';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  if (kind === 'flag') ring.style.borderColor = colors[0];
  layer.appendChild(ring);
  nodes.push(ring);

  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement('span');
    spark.className = 'exam-fx-spark' + (i % 3 === 0 ? ' is-star' : '');
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const dist = (i % 3 === 0 ? 34 : 24) + Math.random() * 28;
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.setProperty('--fx-x', `${Math.cos(angle) * dist}px`);
    spark.style.setProperty('--fx-y', `${Math.sin(angle) * dist - 16}px`);
    spark.style.setProperty('--fx-r', `${Math.random() * 160 - 80}deg`);
    spark.style.setProperty('--fx-s', (0.55 + Math.random() * 0.65).toFixed(2));
    spark.style.setProperty('--fx-color', colors[i % colors.length]);
    spark.style.animationDelay = `${Math.round(Math.random() * 60)}ms`;
    layer.appendChild(spark);
    nodes.push(spark);
  }

  window.setTimeout(() => nodes.forEach((node) => node.remove()), 1100);
}

function examFxPickOption(optIdx) {
  const btn = document.querySelectorAll('#q-options-container .option-btn')[optIdx];
  if (!btn) return;
  btn.classList.add('fx-pick');
  window.setTimeout(() => btn.classList.remove('fx-pick'), 800);
}

function examFxFlagPulse(isFlagged) {
  const btn = document.getElementById('btn-flag');
  if (!btn) return;
  btn.classList.remove('fx-flag-toggle', 'fx-flag-off');
  void btn.offsetWidth;
  btn.classList.add(isFlagged ? 'fx-flag-toggle' : 'fx-flag-off');
  window.setTimeout(() => btn.classList.remove('fx-flag-toggle', 'fx-flag-off'), 650);
}

function examFxCountPop() {
  const el = document.getElementById('palette-summary');
  if (!el) return;
  el.classList.remove('fx-count-pop');
  void el.offsetWidth;
  el.classList.add('fx-count-pop');
  window.setTimeout(() => el.classList.remove('fx-count-pop'), 500);
}

function examFxQuestionIn(dir) {
  const cls = dir >= 0 ? 'fx-q-in-next' : 'fx-q-in-prev';
  [document.getElementById('q-title'), document.getElementById('q-options-container')].forEach((el) => {
    if (!el) return;
    el.classList.remove('fx-q-in-next', 'fx-q-in-prev');
    void el.offsetWidth;
    el.classList.add(cls);
    window.setTimeout(() => el.classList.remove(cls), 400);
  });
}

function examFxExpandPalette() {
  const grid = document.getElementById('palette-grid');
  if (!grid) return;
  grid.querySelectorAll('.palette-btn:nth-child(n+31)').forEach((cell, i) => {
    cell.style.animationDelay = `${i * 14}ms`;
    cell.classList.add('fx-cell-in');
    window.setTimeout(() => {
      cell.classList.remove('fx-cell-in');
      cell.style.animationDelay = '';
    }, 340 + i * 14);
  });
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const option = target.closest('.exam-options .option-btn');
  if (option) {
    const badge = option.querySelector('.option-label') || option;
    const rect = badge.getBoundingClientRect();
    examFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 'pick');
    return;
  }

  const cell = target.closest('.palette-btn');
  if (cell) {
    const rect = cell.getBoundingClientRect();
    examFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 'palette');
    return;
  }

  if (target.closest('#btn-flag')) {
    const idx = State.exam.currentIndex;
    if (!State.exam.flagged[idx]) {
      const icon = target.closest('#btn-flag').querySelector('i') || target.closest('#btn-flag');
      const rect = icon.getBoundingClientRect();
      examFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 'flag');
    }
  }
}, true);

function confirmSubmitExam() {
  const total = State.exam.questions.length;
  const answered = Object.keys(State.exam.userAnswers).length;
  const remaining = total - answered;
  const text = remaining > 0
    ? `Bạn còn ${remaining} câu chưa trả lời. Xác nhận nộp bài?`
    : `Bạn đã hoàn thành tất cả ${total} câu. Xác nhận nộp bài?`;

  document.getElementById('modal-submit-text').textContent = text;
  openModal('modal-confirm-submit');
}

let _spacedReviewGuestId = null;
function getSpacedReviewUserId() {
  const user = AuthModule.user || NavController.currentUser || {};
  if (user.uid) return String(user.uid);
  if (user.email) return String(user.email).trim().toLowerCase();

  if (_spacedReviewGuestId) return _spacedReviewGuestId;
  const guestStorageKey = 'qlcl_spaced_review_guest_id';
  try {
    _spacedReviewGuestId = sessionStorage.getItem(guestStorageKey);
  } catch { /* Dùng ID trong bộ nhớ nếu trình duyệt chặn sessionStorage. */ }
  if (!_spacedReviewGuestId) {
    const randomId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    _spacedReviewGuestId = `guest:${randomId}`;
    try { sessionStorage.setItem(guestStorageKey, _spacedReviewGuestId); } catch { /* ID vẫn ổn định trong tab hiện tại. */ }
  }
  return _spacedReviewGuestId;
}

function queueExamReviewQuestions(result) {
  const missed = result.questionResults
    .filter(question => !question.isCorrect)
    .map(questionResult => {
      const question = State.exam.questions[questionResult.idx] || questionResult;
      return { ...question, subjectId: question.subjectId || DB.getActiveSubject() };
    });

  if (!missed.length) return { missed: 0, added: 0 };

  try {
    return {
      missed: missed.length,
      added: DB.addQuestionsToSpacedReview(getSpacedReviewUserId(), missed),
    };
  } catch (error) {
    console.warn('[Spaced Review] Không thể lưu hàng đợi ôn tập:', error);
    showToast('Không thể lưu câu cần ôn trên thiết bị này.', 'warning');
    return { missed: missed.length, added: 0 };
  }
}

/* ════════════════════════════════════════════════════
   EXAM RESULT EXPERIENCE
════════════════════════════════════════════════════ */
let _resultFilter = 'all';
let _resultSort = 'order';
let _resultOpen = new Set();
let _resultPaletteExpanded = false;
let _resultJumpIdx = null;
let _resultReviewExpanded = false;
let _resultReviewRowCount = 0;

function getResultState(pct) {
  if (pct >= 80) return 'high';
  if (pct >= 50) return 'mid';
  return 'low';
}

function getResultCounts(result) {
  let correct = 0;
  let wrong = 0;
  let empty = 0;
  result.questionResults.forEach(qr => {
    if (qr.isCorrect) correct += 1;
    else if (Number.isInteger(qr.userAns)) wrong += 1;
    else empty += 1;
  });
  return { correct, wrong, empty, answered: correct + wrong };
}

function resetResultViewState() {
  _resultFilter = 'all';
  _resultSort = 'order';
  _resultOpen = new Set();
  _resultPaletteExpanded = false;
  _resultJumpIdx = null;
  _resultReviewExpanded = false;
  _resultReviewRowCount = 0;

  const sort = document.getElementById('result-sort');
  if (sort) sort.value = 'order';

  const grid = document.getElementById('result-palette-grid');
  grid?.classList.remove('is-expanded');

  const more = document.getElementById('result-palette-more');
  if (more) {
    more.classList.remove('hidden');
    const label = more.querySelector('span');
    const icon = more.querySelector('i');
    if (label) label.textContent = 'Xem thêm chi tiết';
    if (icon) icon.className = 'fa-solid fa-chevron-down';
  }
}

function getResultFilteredRows() {
  const result = State.exam.result;
  if (!result) return [];

  const rows = result.questionResults.filter(qr => {
    switch (_resultFilter) {
      case 'correct': return qr.isCorrect;
      case 'wrong': return Number.isInteger(qr.userAns) && !qr.isCorrect;
      case 'empty': return !Number.isInteger(qr.userAns);
      case 'flagged': return !!State.exam.flagged[qr.idx];
      default: return true;
    }
  });

  const statusRank = qr => qr.isCorrect ? 2 : (Number.isInteger(qr.userAns) ? 0 : 1);
  return rows.slice().sort((a, b) => {
    if (_resultSort === 'wrong-first') return statusRank(a) - statusRank(b) || a.idx - b.idx;
    if (_resultSort === 'difficulty') return (b.difficulty || 1) - (a.difficulty || 1) || a.idx - b.idx;
    if (_resultSort === 'chapter') return (a.chapter || 0) - (b.chapter || 0) || a.idx - b.idx;
    return a.idx - b.idx;
  });
}

function renderResultFilterCounts() {
  const result = State.exam.result;
  if (!result) return;

  const counts = getResultCounts(result);
  const flagged = result.questionResults.filter(qr => State.exam.flagged[qr.idx]).length;
  const setCount = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  setCount('result-count-all', result.total);
  setCount('result-count-correct', counts.correct);
  setCount('result-count-wrong', counts.wrong);
  setCount('result-count-empty', counts.empty);
  setCount('result-count-flagged', flagged);

  document.querySelectorAll('.er-filter').forEach(button => {
    const active = button.dataset.filter === _resultFilter;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function updateResultToggleAllLabel() {
  const button = document.getElementById('result-toggle-all');
  if (!button) return;
  const cards = Array.from(document.querySelectorAll('#review-questions-list details.er-q'));
  const allOpen = cards.length > 0 && cards.every(card => card.open);
  button.textContent = allOpen ? 'Thu gọn tất cả' : 'Mở tất cả';
}

let _resultRingRaf = 0;
function animateResultRing(pct) {
  const ring = document.getElementById('result-score-ring');
  const valueEl = document.getElementById('result-score-val');
  if (!ring || !valueEl) return;

  cancelAnimationFrame(_resultRingRaf);
  ring.classList.remove('is-filling');

  const duration = 1100;
  const start = performance.now();
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  valueEl.textContent = '0%';
  void ring.offsetWidth;
  ring.classList.add('is-filling');

  const step = now => {
    const t = Math.min(1, (now - start) / duration);
    valueEl.textContent = `${Math.round(easeOut(t) * pct)}%`;
    if (t < 1) _resultRingRaf = requestAnimationFrame(step);
  };
  _resultRingRaf = requestAnimationFrame(step);
}

function examFxResultBurst(state) {
  if (state === 'low') return;
  const ring = document.getElementById('result-score-ring');
  if (!ring) return;

  window.setTimeout(() => {
    const rect = ring.getBoundingClientRect();
    examFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, state === 'high' ? 'pick' : 'flag');
  }, 900);
}

// Ghi môn của đề vào meta kết quả để CERA sau này gắn được chương/bài học thật.
// Chỉ ghi khi mọi câu trong đề thuộc đúng một môn; đề gộp nhiều môn ('ALL')
// hoặc thiếu dữ liệu môn thì để trống, không suy đoán theo môn đang chọn.
function buildExamResultMeta() {
  const base = State.exam.meta && typeof State.exam.meta === 'object' && !Array.isArray(State.exam.meta)
    ? { ...State.exam.meta }
    : {};
  if (base.subjectId || base.subjectCode) return base;
  const subjectIds = [...new Set((State.exam.questions || [])
    .map(question => String(question?.subjectId || '').trim())
    .filter(Boolean))];
  if (subjectIds.length !== 1 || subjectIds[0].toUpperCase() === 'ALL') return base;
  return { ...base, subjectId: subjectIds[0], subjectCode: subjectIds[0] };
}

function finishExam() {
  State.exam.timer?.stop();
  closeModal('modal-confirm-submit');

  const { questions, userAnswers, timer } = State.exam;
  const result = ExamEngine.gradeExam(
    questions, userAnswers,
    timer?.total || 0, timer?.left || 0
  );

  State.exam.result = result;

  // Chủ sở hữu lấy từ chủ phiên đã ghi nhận lúc bắt đầu/khôi phục phiên thi
  // và chỉ được gắn khi trùng tài khoản đang đăng nhập lúc nộp. Đổi tài khoản,
  // đăng xuất giữa chừng hoặc phiên khách đều lưu kết quả không gắn chủ.
  const ownership = resolveExamResultOwnership(State.exam.ownerUid);
  const record = attachExamOwner({
    score: result.score10,
    correct: result.correctCount,
    total: result.total,
    pct: result.pct,
    timeSpent: result.timeSpent,
    isPassed: result.isPassed,
    chapterStats: result.chapterStats,
    diffStats: result.diffStats,
    // Lưu id câu đã làm để các lần sau nhận diện được câu lặp lại.
    questionIds: collectExamQuestionIds(questions),
    meta: buildExamResultMeta(),
  }, State.exam.ownerUid);
  // Lịch sử cá nhân trước khi lưu (đã lọc đúng chủ sở hữu) dùng làm "lần làm trước";
  // bản ghi mới do saveResult gắn id/date.
  const historyBeforeSave = getPersonalHistory();
  DB.saveResult(record);
  if (ownership.status === 'account-changed') {
    showToast('Kết quả đã được lưu nhưng không gắn với tài khoản hiện tại vì phiên thi bắt đầu dưới tài khoản khác. Đăng nhập đúng tài khoản đã bắt đầu bài thi để CERA dùng kết quả này.', 'warning', 6500);
  } else if (ownership.status === 'guest-session-signed-in') {
    showToast('Kết quả đã được lưu nhưng không gắn với tài khoản vừa đăng nhập vì phiên thi bắt đầu ở chế độ khách hoặc thiếu thông tin chủ phiên. CERA sẽ không dùng kết quả này cho tài khoản hiện tại.', 'warning', 6500);
  } else if (ownership.status === 'signed-out') {
    showToast('Kết quả đã được lưu trên thiết bị nhưng không gắn với tài khoản nào vì bạn đã đăng xuất trong lúc làm bài. Đăng nhập lại đúng tài khoản đã bắt đầu bài thi nếu muốn CERA dùng kết quả này.', 'warning', 6500);
  }
  clearExamSession();

  const reviewQueue = queueExamReviewQuestions(result);
  if (reviewQueue.added > 0) {
    showToast(`Đã thêm ${reviewQueue.added} câu vào danh sách Câu cần ôn hôm nay.`, 'success');
  } else if (reviewQueue.missed > 0) {
    showToast('Các câu sai/bỏ trống đã có trong lịch ôn; lịch hiện tại được giữ nguyên.', 'info');
  }

  // Vòng học tập CERA: nếu bài vừa làm được bắt đầu từ thẻ gợi ý thì so sánh với
  // lần làm trước của chính người học trên cùng môn + chương, bằng quy tắc cục bộ
  // (không dùng AI tính điểm hay kết luận nguyên nhân).
  let practiceComparison = null;
  const ceraPractice = State.exam.meta && typeof State.exam.meta === 'object' ? State.exam.meta.ceraPractice : null;
  if (ceraPractice && ceraPractice.fromSuggestion) {
    if (getComparisonSubjectId(record) === ceraPractice.subjectId) {
      practiceComparison = compareChapterPracticeAttempts({
        current: record,
        history: historyBeforeSave,
        identity: getCeraLearnerIdentity(),
        subjectId: ceraPractice.subjectId,
        chapter: ceraPractice.chapter,
        chapterTitle: ceraPractice.chapterTitle,
      });
    }
    recordCeraLearningEvent('suggestion_practice_complete');
  }

  hide('exam-active-card');
  show('exam-result-card');
  renderExamResult(result, practiceComparison);
}

function endExamResult() {
  if (State.practice.examChapterSession) returnFromExamChapterPractice();
  exitWrongPractice();
  hide('exam-chapter-practice-container');
  State.practice.returnToReview = false;
  const wasChapterReview = State.exam.mode === 'chapter-review';
  State.exam.mode = 'exam';
  NavController.navigateToPage('ontap', wasChapterReview ? 'review-tab' : 'exam-tab');
}

function renderExamResult(result, practiceComparison = null) {
  const card = document.getElementById('exam-result-card');
  if (!card || !result) return;

  resetResultViewState();
  renderCeraPracticeComparison(practiceComparison);

  const state = getResultState(result.pct);
  const counts = getResultCounts(result);
  const pctOf = value => result.total ? Math.round(value / result.total * 100) : 0;

  card.dataset.state = state;
  show('exam-result-summary');
  show('result-sidebar');
  show('exam-review-container');

  const ring = document.getElementById('result-score-ring');
  ring.style.setProperty('--er-ring-pct', `${result.pct}%`);
  ring.setAttribute('aria-label', `${result.pct}% câu đúng, ${result.correctCount} trên ${result.total} câu`);
  document.getElementById('result-score-label').textContent = `Tổng điểm ${result.correctCount}/${result.total}`;
  animateResultRing(result.pct);

  const verdict = document.getElementById('result-verdict');
  verdict.textContent = `Điểm ${result.score10}/10 · ${result.isPassed ? 'Đạt' : 'Chưa đạt'}`;
  verdict.classList.toggle('is-fail', !result.isPassed);

  document.getElementById('res-correct').textContent = counts.correct;
  document.getElementById('res-correct-pct').textContent = `(${pctOf(counts.correct)}%)`;
  document.getElementById('res-wrong').textContent = counts.wrong;
  document.getElementById('res-wrong-pct').textContent = `(${pctOf(counts.wrong)}%)`;
  document.getElementById('res-empty').textContent = counts.empty;
  document.getElementById('res-empty-pct').textContent = `(${pctOf(counts.empty)}%)`;

  const mobileStats = {
    'res-correct-m': counts.correct,
    'res-correct-pct-m': `(${pctOf(counts.correct)}%)`,
    'res-wrong-m': counts.wrong,
    'res-wrong-pct-m': `(${pctOf(counts.wrong)}%)`,
    'res-empty-m': counts.empty,
    'res-empty-pct-m': `(${pctOf(counts.empty)}%)`,
  };
  Object.entries(mobileStats).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  });

  document.getElementById('btn-practice-wrong').classList.toggle('hidden', counts.wrong + counts.empty === 0);
  document.getElementById('result-details-count').textContent =
    `${result.total} câu · ${counts.correct} đúng · ${counts.wrong} sai · ${counts.empty} chưa làm`;

  // Chapter breakdown
  const barsEl = document.getElementById('res-chapter-bars');
  barsEl.innerHTML = '';
  const chColors = ['', '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'];
  Object.entries(result.chapterStats).forEach(([ch, st]) => {
    if (!st.t) return;
    const chapterSubjects = new Set(
      State.exam.questions
        .filter(question => String(question.chapter) === String(ch))
        .map(question => question.subjectId || 'FT4468')
    );
    const chapterLabel = getChapterLabel(ch, chapterSubjects.size === 1 ? [...chapterSubjects][0] : null);
    const chPct = Math.round(st.c / st.t * 100);
    const row = document.createElement('div');
    row.className = 'chapter-bar-row';
    row.innerHTML = `
      <div class="chapter-bar-label">
        <span><span class="ch-dot ch-${ch}" style="display:inline-block;margin-right:6px;"></span>${chapterLabel}</span>
        <span class="font-bold" style="color:${chPct >= 50 ? 'var(--success)' : 'var(--danger)'}">${st.c}/${st.t} (${chPct}%)</span>
      </div>
      <div class="chapter-bar-track">
        <div class="chapter-bar-fill" style="width:${chPct}%;background:${chColors[ch] || '#6366f1'}"></div>
      </div>`;

    const wrongBySubject = new Map();
    result.questionResults.forEach(questionResult => {
      if (String(questionResult.chapter) !== String(ch) || questionResult.isCorrect) return;
      const examQuestion = State.exam.questions[questionResult.idx] || questionResult;
      const subjectId = String(examQuestion.subjectId || DB.getActiveSubject());
      const current = wrongBySubject.get(subjectId) || 0;
      wrongBySubject.set(subjectId, current + 1);
    });

    if (wrongBySubject.size) {
      const actions = document.createElement('div');
      actions.className = 'flex gap-2 flex-wrap';
      actions.style.marginTop = '8px';
      wrongBySubject.forEach((wrongCount, subjectId) => {
        const subject = getSubjectById(subjectId);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-secondary btn-sm';
        button.textContent = wrongBySubject.size > 1 && subject?.name
          ? `Luyện chương này · ${subject.name}`
          : 'Luyện chương này';
        button.title = `${subject?.name || subjectId}: ${wrongCount} câu sai hoặc bỏ trống`;
        button.addEventListener('click', () => startExamChapterPractice(Number(ch), subjectId));
        actions.appendChild(button);
      });
      row.appendChild(actions);
    }

    barsEl.appendChild(row);
  });

  // Difficulty breakdown
  const diffEl = document.getElementById('res-diff-stats');
  if (diffEl) {
    diffEl.innerHTML = [1, 2, 3].map(diff => {
      const st = result.diffStats[diff] || { c: 0, t: 0 };
      const pct = st.t ? Math.round(st.c / st.t * 100) : 0;
      return `<div class="er-diff-row">
        <span class="er-diff-name">${getDiffLabel(diff)}</span>
        <span class="er-diff-track"><span style="width:${pct}%;background:var(--diff-${getDiffClass(diff)})"></span></span>
        <span class="er-diff-value">${st.c}/${st.t} · ${pct}%</span>
      </div>`;
    }).join('');
  }

  // Mistake analysis
  const feedbackSection = document.getElementById('exam-feedback-section');
  const feedbackContent = document.getElementById('exam-feedback-content');
  if (feedbackSection && feedbackContent) {
    feedbackSection.classList.remove('hidden');
    const wrongQuestions = result.questionResults.filter(qr => !qr.isCorrect);

    if (wrongQuestions.length === 0) {
      feedbackContent.innerHTML = `<div style="color:var(--success);font-weight:600;"><i class="fa-solid fa-medal"></i> Tuyệt vời! Bạn không sai câu nào. Kiến thức của bạn rất vững.</div>`;
    } else {
      const hints = _generateMistakeHints(wrongQuestions);
      let html = `<p style="margin-bottom:10px;">Bạn còn ${wrongQuestions.length} câu sai hoặc chưa trả lời. Ưu tiên ôn lại:</p><ul>`;
      hints.forEach(hint => { html += `<li>${hint}</li>`; });
      html += '</ul>';
      feedbackContent.innerHTML = html;
    }
  }

  renderExamReviewList(true);
  renderResultPalette();
  examFxResultBurst(state);
}

function startExamChapterPractice(chapterId, subjectId) {
  const result = State.exam.result;
  if (!result) return;

  const examQuestions = State.exam.questions.filter(question =>
    String(question.chapter) === String(chapterId) &&
    String(question.subjectId || DB.getActiveSubject()) === String(subjectId)
  );
  if (!examQuestions.length) {
    showToast('Không còn câu thi thuộc môn và chương này để xác định phạm vi ôn.', 'warning');
    return;
  }

  const questions = ExamEngine.buildPracticePaper(10, chapterId, {
    subjectId,
    excludeQuestions: examQuestions,
  });
  if (!questions.length) {
    const subject = getSubjectById(subjectId);
    showToast(`Không có câu hợp lệ trong ${getChapterLabel(chapterId, subjectId)} · ${subject?.name || subjectId}.`, 'info');
    return;
  }

  const review = document.getElementById('exam-review-container');
  State.practice.examChapterSession = {
    chapterId,
    subjectId,
    questions,
    returnToReview: Boolean(review && !review.classList.contains('hidden')),
  };
  hide('exam-result-summary');
  hide('exam-review-container');
  hide('result-sidebar');
  show('exam-chapter-practice-container');

  const subject = getSubjectById(subjectId);
  document.getElementById('exam-chapter-practice-title').textContent =
    `${subject?.name || subjectId} · ${getChapterLabel(chapterId, subjectId)}`;
  document.getElementById('exam-chapter-practice-count').textContent = `Lượt luyện ngắn · ${questions.length} câu`;
  renderPracticeQuestions(
    questions,
    document.getElementById('exam-chapter-practice-list'),
    'exam-chapter-practice',
    (question, selectedOption, card) => showChapterPracticeCeraAction(question, selectedOption, subjectId, card)
  );
  document.getElementById('exam-chapter-practice-container').scrollIntoView({ behavior: 'smooth' });
}

function showChapterPracticeCeraAction(question, selectedOption, subjectId, card) {
  const subject = getSubjectById(subjectId);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-primary btn-sm';
  button.style.marginTop = '10px';
  button.classList.add('cera-entry');
  button.textContent = 'Hỏi Cera về câu này';
  button.addEventListener('click', () => openCeraForExamQuestion({
    ...question,
    subjectId,
    subjectName: subject?.name || subjectId,
    chapterName: getChapterLabel(question.chapter, subjectId),
    userAns: selectedOption,
    isExamReview: true,
  }));
  card.appendChild(button);
}

function returnFromExamChapterPractice() {
  const session = State.practice.examChapterSession;
  if (!session) return;

  hide('exam-chapter-practice-container');
  show('exam-result-summary');
  show('result-sidebar');
  if (session.returnToReview) show('exam-review-container');
  State.practice.examChapterSession = null;
  document.getElementById('exam-result-card')?.scrollIntoView({ behavior: 'smooth' });
}

function closeChapterPracticeForScopeChange(nextSubjectId) {
  const session = State.practice.examChapterSession;
  if (!session || String(nextSubjectId) === String(session.subjectId)) return;
  returnFromExamChapterPractice();
  showToast('Đã đóng lượt luyện vì môn học được thay đổi. Kết quả thi vẫn được giữ.', 'info');
}

function toggleReviewDetails() {
  const container = document.getElementById('exam-review-container');
  if (!container) return;

  container.classList.remove('hidden');
  const first = container.querySelector('details.er-q');
  if (first && !container.querySelector('details.er-q[open]')) {
    first.open = true;
    _resultOpen.add(Number(first.dataset.idx));
  }

  container.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (first) {
    first.classList.remove('is-jump');
    void first.offsetWidth;
    first.classList.add('is-jump');
    window.setTimeout(() => first.classList.remove('is-jump'), 1600);
  }
}

function setResultFilter(filter) {
  _resultFilter = filter;
  _resultOpen = new Set();
  _resultReviewExpanded = false;
  renderExamReviewList(true);
}

function setResultSort(sort) {
  _resultSort = sort;
  renderExamReviewList(false);
}

function toggleAllResultDetails() {
  const cards = Array.from(document.querySelectorAll('#review-questions-list details.er-q'));
  if (!cards.length) return;

  const shouldOpen = cards.some(card => !card.open);
  cards.forEach(card => {
    card.open = shouldOpen;
    const idx = Number(card.dataset.idx);
    if (shouldOpen) _resultOpen.add(idx);
    else _resultOpen.delete(idx);
  });
  updateResultToggleAllLabel();
}

function jumpToResultQuestion(idx) {
  if (!State.exam.result) return;

  _resultFilter = 'all';
  _resultSort = 'order';
  _resultOpen = new Set([idx]);
  _resultJumpIdx = idx;

  const sortSelect = document.getElementById('result-sort');
  if (sortSelect) sortSelect.value = 'order';

  renderExamReviewList(false);
  renderResultPalette();

  const grid = document.getElementById('result-palette-grid');
  grid?.querySelectorAll('.er-cell.is-jumped').forEach(cell => cell.classList.remove('is-jumped'));
  grid?.querySelector(`.er-cell[data-idx="${idx}"]`)?.classList.add('is-jumped');

  const target = document.querySelector(`#review-questions-list .er-q[data-idx="${idx}"]`);
  if (target) {
    window.requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
}

function toggleResultPalette() {
  _resultPaletteExpanded = !_resultPaletteExpanded;
  const grid = document.getElementById('result-palette-grid');
  grid?.classList.toggle('is-expanded', _resultPaletteExpanded);

  const more = document.getElementById('result-palette-more');
  if (more) {
    const label = more.querySelector('span');
    const icon = more.querySelector('i');
    if (label) label.textContent = _resultPaletteExpanded ? 'Thu gọn danh sách' : 'Xem thêm chi tiết';
    if (icon) icon.className = _resultPaletteExpanded ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
  }

  if (_resultPaletteExpanded && grid) {
    grid.querySelectorAll('.er-cell:nth-child(n+26)').forEach((cell, index) => {
      cell.style.animationDelay = `${index * 12}ms`;
      cell.classList.add('fx-cell-in');
      window.setTimeout(() => {
        cell.classList.remove('fx-cell-in');
        cell.style.animationDelay = '';
      }, 360 + index * 12);
    });
  }
}

function renderResultPalette() {
  const result = State.exam.result;
  const grid = document.getElementById('result-palette-grid');
  if (!result || !grid) return;

  const counts = getResultCounts(result);
  const flagged = result.questionResults.filter(qr => State.exam.flagged[qr.idx]).length;
  document.getElementById('result-palette-summary').textContent = `Đã làm: ${counts.answered}/${result.total}`;
  document.getElementById('result-palette-correct').textContent = counts.correct;
  document.getElementById('result-palette-wrong').textContent = counts.wrong;
  document.getElementById('result-palette-empty').textContent = counts.empty;
  document.getElementById('result-palette-flagged').textContent = flagged;

  grid.innerHTML = '';
  result.questionResults.forEach(qr => {
    const answered = Number.isInteger(qr.userAns);
    const isFlagged = !!State.exam.flagged[qr.idx];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.idx = String(qr.idx);
    btn.className = 'er-cell ' + (qr.isCorrect ? 'is-correct' : answered ? 'is-wrong' : 'is-empty') + (isFlagged ? ' is-flagged' : '');
    btn.textContent = qr.idx + 1;
    btn.setAttribute('aria-label', `Câu ${qr.idx + 1}: ${qr.isCorrect ? 'đúng' : answered ? 'sai' : 'chưa làm'}${isFlagged ? ', đã đánh dấu' : ''}`);
    btn.addEventListener('click', () => {
      const rect = btn.getBoundingClientRect();
      examFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 'palette');
      jumpToResultQuestion(qr.idx);
    });
    grid.appendChild(btn);
  });

  grid.classList.remove('is-expanded');
  const needsMore = grid.scrollHeight > grid.clientHeight + 1;
  grid.classList.toggle('is-expanded', _resultPaletteExpanded);

  const more = document.getElementById('result-palette-more');
  if (more) more.classList.toggle('hidden', !needsMore);
}

function renderExamReviewList(openFirst = false) {
  const result = State.exam.result;
  const list = document.getElementById('review-questions-list');
  if (!list || !result) return;

  list.innerHTML = '';
  list.classList.remove('hidden');

  const rows = getResultFilteredRows();
  const isCompactViewport = window.matchMedia?.('(max-width: 900px)').matches;
  if (openFirst && rows.length && _resultOpen.size === 0 && !isCompactViewport) {
    _resultOpen.add(rows[0].idx);
  }

  const labels = ['A', 'B', 'C', 'D'];
  const emptyState = document.getElementById('result-filter-empty');

  rows.forEach(qr => {
    const answered = Number.isInteger(qr.userAns);
    const status = qr.isCorrect
      ? { cls: 'is-correct', icon: 'fa-check', label: 'Đúng' }
      : answered
        ? { cls: 'is-wrong', icon: 'fa-xmark', label: 'Sai' }
        : { cls: 'is-empty', icon: 'fa-minus', label: 'Chưa làm' };
    const flagged = !!State.exam.flagged[qr.idx];

    const optsHtml = qr.options.map((opt, oi) => {
      const isCorrect = oi === qr.correct;
      const isWrongPick = answered && oi === qr.userAns && !isCorrect;
      const cls = isCorrect ? 'er-opt is-correct' : isWrongPick ? 'er-opt is-wrong' : 'er-opt';
      const icon = isCorrect
        ? '<i class="fa-solid fa-circle-check er-opt-icon"></i>'
        : isWrongPick
          ? '<i class="fa-solid fa-circle-xmark er-opt-icon"></i>'
          : '';
      return `<div class="${cls}"><span class="er-opt-label">${labels[oi] || oi + 1}</span><span>${escapeHtml(opt)}</span>${icon}</div>`;
    }).join('');

    const answerNote = answered
      ? `Bạn đã chọn ${labels[qr.userAns] || qr.userAns + 1}. ${escapeHtml(qr.options[qr.userAns] || '')}`
      : 'Bạn chưa trả lời câu này.';

    const card = document.createElement('details');
    card.className = `er-q ${status.cls}`;
    card.dataset.idx = String(qr.idx);
    if (_resultOpen.has(qr.idx)) card.open = true;

    card.innerHTML = `
      <summary>
        <span class="er-q-no" data-qno="${qr.idx + 1}">Câu ${qr.idx + 1}</span>
        <span class="er-q-status ${status.cls}"><i class="fa-solid ${status.icon}"></i> ${status.label}</span>
        <span class="er-q-meta">${escapeHtml(getChapterLabel(qr.chapter, State.exam.questions[qr.idx]?.subjectId) || 'Chưa xác định')} · ${getDiffLabel(qr.difficulty)}</span>
        ${flagged ? '<i class="fa-solid fa-bookmark er-q-flag" title="Đã đánh dấu"></i>' : ''}
        <i class="fa-solid fa-chevron-down er-q-chevron"></i>
      </summary>
      <div class="er-q-body">
        <div>
          <p class="er-q-text">${escapeHtml(qr.q)}</p>
          <div class="er-q-opts">${optsHtml}</div>
        </div>
        <aside class="er-q-exp">
          <div class="er-q-exp-head"><i class="fa-solid fa-lightbulb"></i> Giải thích đáp án</div>
          <p>${escapeHtml(qr.exp || 'Chưa có lời giải cho câu hỏi này.')}</p>
          <p class="er-q-answer-note">${answerNote}</p>
          <div class="er-q-actions" data-actions></div>
        </aside>
      </div>`;

    if (!qr.isCorrect) {
      const actions = card.querySelector('[data-actions]');
      const sourceQuestion = State.exam.questions[qr.idx] || qr;
      const activeSubjectId = DB.getActiveSubject();
      const subjectId = sourceQuestion.subjectId || (activeSubjectId !== 'ALL' ? activeSubjectId : null);
      const subject = getSubjectById(subjectId);
      const questionContext = {
        ...sourceQuestion,
        ...qr,
        subjectId,
        subjectName: subject?.name || subjectId || 'Chưa xác định',
        chapterName: getChapterLabel(qr.chapter, subjectId) || 'Chưa xác định',
        isExamReview: true,
      };

      const ceraButton = document.createElement('button');
      ceraButton.type = 'button';
      ceraButton.className = 'btn btn-primary btn-sm';
      ceraButton.classList.add('cera-entry');
      ceraButton.textContent = 'Hỏi Cera';
      ceraButton.addEventListener('click', () => openCeraForExamQuestion(questionContext));
      actions.appendChild(ceraButton);

      const sourceButton = document.createElement('button');
      sourceButton.type = 'button';
      sourceButton.className = 'btn btn-secondary btn-sm';
      sourceButton.textContent = 'Tìm tài liệu';
      const sourceStatus = document.createElement('div');
      sourceStatus.className = 'er-q-source';
      sourceStatus.setAttribute('aria-live', 'polite');
      sourceButton.addEventListener('click', () => findExamReviewSources(questionContext, sourceButton, sourceStatus));
      actions.append(sourceButton, sourceStatus);
    }

    card.addEventListener('toggle', () => {
      if (card.open) _resultOpen.add(qr.idx);
      else _resultOpen.delete(qr.idx);
      updateResultToggleAllLabel();
    });

    list.appendChild(card);
  });

  if (!rows.length) list.classList.add('hidden');
  if (emptyState) emptyState.classList.toggle('hidden', rows.length > 0);

  renderResultFilterCounts();
  updateResultToggleAllLabel();
  updateResultReviewMore(rows.length);

  const sortSelect = document.getElementById('result-sort');
  if (sortSelect) sortSelect.value = _resultSort;

  if (_resultJumpIdx !== null) {
    const target = list.querySelector(`.er-q[data-idx="${_resultJumpIdx}"]`);
    _resultJumpIdx = null;
    if (target) {
      target.classList.add('is-jump');
      window.setTimeout(() => target.classList.remove('is-jump'), 1600);
    }
  }
}

const RESULT_REVIEW_PREVIEW = 10;

function updateResultReviewMore(rowCount) {
  _resultReviewRowCount = rowCount;
  const list = document.getElementById('review-questions-list');
  const btn = document.getElementById('result-review-more');
  if (!list || !btn) return;

  const needsMore = rowCount > RESULT_REVIEW_PREVIEW;
  btn.classList.toggle('hidden', !needsMore);
  list.classList.toggle('is-collapsed', needsMore && !_resultReviewExpanded);

  const label = btn.querySelector('span');
  if (label) label.textContent = _resultReviewExpanded ? 'Thu gọn danh sách' : 'Xem thêm câu hỏi';
  const icon = btn.querySelector('i');
  if (icon) icon.className = _resultReviewExpanded ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
}

function toggleResultReviewExpanded() {
  _resultReviewExpanded = !_resultReviewExpanded;
  updateResultReviewMore(_resultReviewRowCount);
}

function openCeraForExamQuestion(question) {
  if (isCeraMobileDisabled()) return;
  const panel = document.getElementById('cera-panel');
  const input = document.getElementById('cera-input');
  if (!panel || !input || typeof setCurrentQuestion !== 'function') {
    showToast('Chưa thể mở Cera cho câu hỏi này.', 'error');
    return;
  }

  _ceraReviewContext = question;
  setCurrentQuestion(question);
  const opened = panel.classList.contains('is-open') || toggleCeraChat();
  if (!panel.classList.contains('is-open')) {
    _ceraReviewContext = null;
    setCurrentQuestion(null);
    if (opened !== false) showToast('Không thể mở Cera lúc này. Vui lòng thử lại sau.', 'error');
    return;
  }

  updateCeraContextUI(question);
  const labels = ['A', 'B', 'C', 'D'];
  const correctLabel = labels[question.correct] || 'đáp án đúng';
  const selectedLabel = Number.isInteger(question.userAns) ? labels[question.userAns] : null;
  input.value = `Giải thích giúp mình câu này, vì sao đáp án ${correctLabel} đúng${selectedLabel ? ` và vì sao lựa chọn ${selectedLabel} của mình chưa đúng` : '. Mình đã bỏ trống câu này'}.`;
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  input.focus();
}

function findExamReviewSources(question, button, status) {
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = 'Đang tìm tài liệu...';
  status.textContent = 'Đang tìm trong tài liệu đã xuất bản...';

  window.setTimeout(() => {
    try {
      const query = [question.q, question.options?.[question.correct], question.exp].filter(Boolean).join(' ');
      const sources = searchSubjectKnowledge(query, question.subjectId, 20)
        .filter(source => source.score >= 3)
        .sort((a, b) => Number(b.kind === 'lesson') - Number(a.kind === 'lesson') || b.score - a.score)
        .slice(0, 3);

      status.replaceChildren();
      if (!sources.length) {
        status.textContent = 'Chưa tìm thấy nguồn đủ sát trong môn học này. Lời giải câu hỏi vẫn được giữ ở trên.';
        button.textContent = 'Tìm lại tài liệu';
        button.disabled = false;
        return;
      }

      const heading = document.createElement('p');
      heading.textContent = 'Nguồn có từ khóa liên quan; hãy đối chiếu tiêu đề và trích đoạn:';
      status.appendChild(heading);
      sources.forEach(source => {
        const item = document.createElement('div');
        item.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid var(--border);';
        const title = document.createElement('strong');
        const kindLabel = source.kind === 'lesson' ? 'Bài học' : source.kind === 'chapter' ? 'Gợi ý chương' : 'Tài liệu tham khảo';
        title.textContent = `${kindLabel}: ${source.title}`;
        const excerpt = document.createElement('p');
        excerpt.textContent = source.excerpt;
        excerpt.style.cssText = 'margin:4px 0 8px;color:var(--text-secondary);';
        item.append(title, excerpt);

        if (source.kind === 'lesson' && source.readerContext?.subjectId && source.readerContext?.lessonId) {
          const link = document.createElement('button');
          link.type = 'button';
          link.className = 'btn btn-secondary btn-sm';
          link.textContent = 'Mở bài học';
          link.addEventListener('click', () => NavController.openStudyReader(source.readerContext));
          item.appendChild(link);
        } else if (source.kind === 'chapter') {
          const note = document.createElement('p');
          note.textContent = 'Mới khớp mô tả chung của chương; chưa xác định được bài học cụ thể.';
          note.style.cssText = 'margin:0;color:var(--text-muted);';
          item.appendChild(note);
        }
        status.appendChild(item);
      });
      button.remove();
    } catch (error) {
      console.error('[Exam Review] Không thể tìm tài liệu liên quan:', error);
      status.textContent = 'Chưa thể tìm tài liệu lúc này. Lời giải câu hỏi vẫn được giữ ở trên.';
      button.textContent = 'Thử tìm lại';
      button.disabled = false;
    }
  }, 0);
}

/* ════════════════════════════════════════════════════
   PRACTICE MODE
════════════════════════════════════════════════════ */
function startWrongQuestionPractice() {
  const result = State.exam.result;
  if (!result) return;

  const savedQuestions = State.exam.questions;
  const questions = result.questionResults
    .filter(question => !question.isCorrect)
    .map(question => ({ ...(savedQuestions[question.idx] || {}), ...question }));
  if (!questions.length) return;

  State.practice.wrongSession = {
    savedExam: {
      mode: State.exam.mode,
      questions: savedQuestions,
      userAnswers: State.exam.userAnswers,
      flagged: State.exam.flagged,
      currentIndex: State.exam.currentIndex,
      meta: State.exam.meta,
      result,
      ownerUid: State.exam.ownerUid || '',
    },
  };

  State.exam.mode = 'wrong-practice';
  State.exam.questions = questions;
  State.exam.userAnswers = {};
  State.exam.flagged = {};
  State.exam.currentIndex = 0;
  State.exam.timer = null;
  State.exam.result = null;
  State.exam.ownerUid = captureExamOwner();

  paletteExpanded = false;
  hide('exam-result-card');
  show('exam-active-card');
  renderExamQuestion();
  document.getElementById('exam-active-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function exitWrongPractice() {
  const session = State.practice.wrongSession;
  if (!session) return false;
  const { savedExam } = session;
  State.practice.wrongSession = null;

  State.exam.mode = savedExam.mode;
  State.exam.questions = savedExam.questions;
  State.exam.userAnswers = savedExam.userAnswers;
  State.exam.flagged = savedExam.flagged;
  State.exam.currentIndex = savedExam.currentIndex;
  State.exam.meta = savedExam.meta;
  State.exam.result = savedExam.result;
  State.exam.timer = null;
  State.exam.ownerUid = savedExam.ownerUid || '';

  document.getElementById('exam-active-card')?.classList.remove('is-practice');
  hide('exam-active-card');
  show('exam-result-card');
  document.getElementById('exam-result-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

function returnToExamResult() {
  if (exitWrongPractice()) return;
  show('exam-result-summary');
  show('result-sidebar');
  if (State.practice.returnToReview) show('exam-review-container');
  State.practice.returnToReview = false;
  document.getElementById('exam-result-card')?.scrollIntoView({ behavior: 'smooth' });
}

function renderPracticeQuestions(questions, wrapper, idPrefix, onAnswered = null) {
  if (!wrapper) return;
  wrapper.replaceChildren();
  const labels = ['A', 'B', 'C', 'D'];

  questions.forEach((question, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.marginBottom = '16px';
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <span class="badge badge-primary">${escapeHtml(getChapterLabel(question.chapter, question.subjectId))}</span>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="badge badge-${getDiffClass(question.difficulty)}">${getDiffLabel(question.difficulty)}</span>
          <span class="text-xs text-muted">Câu ${idx + 1}/${questions.length}</span>
        </div>
      </div>
      <h3 style="font-weight:600;font-size:14px;margin-bottom:14px;line-height:1.6;">${escapeHtml(question.q || '')}</h3>
      <div id="${idPrefix}-opts-${idx}" class="space-y-3"></div>
      <div id="${idPrefix}-exp-${idx}" class="hidden" style="margin-top:12px;padding:12px;background:var(--primary-light);border-radius:var(--radius-md);border-left:3px solid var(--primary);font-size:12px;color:var(--text-primary);">
        <strong style="color:var(--primary);">Giải thích:</strong> ${escapeHtml(question.exp || 'Chưa có lời giải cho câu hỏi này.')}
      </div>`;

    const options = card.querySelector(`#${idPrefix}-opts-${idx}`);
    question.options.forEach((option, optionIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'option-btn';
      const label = document.createElement('span');
      label.className = 'option-label';
      label.textContent = labels[optionIndex];
      const text = document.createElement('span');
      text.textContent = option;
      button.append(label, text);
      button.addEventListener('click', () => {
        checkPracticeAnswer(idx, optionIndex, question.correct, idPrefix);
        onAnswered?.(question, optionIndex, card);
      });
      options.appendChild(button);
    });

    wrapper.appendChild(card);
  });
}

function checkPracticeAnswer(qIdx, selectedOpt, correctOpt, idPrefix = 'prac') {
  const container = document.getElementById(`${idPrefix}-opts-${qIdx}`);
  if (!container) return;
  if (container.dataset.answered === 'true') return;
  container.dataset.answered = 'true';
  const buttons = container.querySelectorAll('.option-btn');

  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    btn.classList.add('disabled');
    if (idx === correctOpt) btn.classList.add('correct');
    else if (idx === selectedOpt && selectedOpt !== correctOpt) btn.classList.add('wrong');
    else btn.style.opacity = '0.5';
  });

  document.getElementById(`${idPrefix}-exp-${qIdx}`)?.classList.remove('hidden');
}

async function renderSpacedReviewOverview() {
  const section = document.getElementById('spaced-review-section');
  if (!section) return;

  let dueItems = [];

  try {
    await window.ensureStudySeed?.();
    const userId = getSpacedReviewUserId();
    const activeSubject = DB.getActiveSubject();
    const subjectFilter = activeSubject === 'ALL' ? null : activeSubject;
    const session = State.practice.spacedReviewSession;
    if (session && (session.userId !== userId || session.subjectFilter !== subjectFilter)) {
      State.practice.spacedReviewSession = null;
    }
    const currentSession = State.practice.spacedReviewSession;
    dueItems = DB.getDueSpacedReviewItems(userId, subjectFilter);

    section.classList.toggle('hidden', !currentSession && dueItems.length === 0);
    document.getElementById('spaced-review-due-count').textContent = String(currentSession?.items.length || dueItems.length);
    if (currentSession) {
      hide('spaced-review-start');
      show('spaced-review-session');
      updateSpacedReviewProgress(currentSession);
    } else {
      show('spaced-review-start');
      hide('spaced-review-session');
    }
  } catch (error) {
    console.warn('[Spaced Review] Không thể đọc danh sách ôn tập:', error);
    showToast('Không thể tải ngân hàng câu hỏi để kiểm tra lịch ôn.', 'warning');
  }
}

async function startSpacedReviewSession() {
  const startButton = document.getElementById('spaced-review-start');
  if (startButton?.disabled) return;
  if (startButton) startButton.disabled = true;

  let items = [];
  let userId = '';

  try {
    await window.ensureStudySeed?.();
    userId = getSpacedReviewUserId();
    const activeSubject = DB.getActiveSubject();
    const subjectFilter = activeSubject === 'ALL' ? null : activeSubject;
    items = DB.getDueSpacedReviewItems(userId, subjectFilter);
  } catch (error) {
    console.warn('[Spaced Review] Không thể mở phiên ôn tập:', error);
    showToast('Không thể tải câu cần ôn trên thiết bị này.', 'error');
    return;
  } finally {
    if (startButton) startButton.disabled = false;
  }

  if (!items.length) {
    renderSpacedReviewOverview();
    showToast('Hiện không có câu nào đến hạn ôn.', 'info');
    return;
  }

  State.practice.spacedReviewSession = {
    userId,
    subjectFilter: DB.getActiveSubject() === 'ALL' ? null : DB.getActiveSubject(),
    items: items.map(item => ({ ...item, answered: false, isCorrect: null })),
  };
  renderSpacedReviewOverview();
  renderSpacedReviewQuestions();
  document.getElementById('spaced-review-session')?.scrollIntoView({ behavior: 'smooth' });
}

function renderSpacedReviewQuestions() {
  const wrapper = document.getElementById('spaced-review-question-list');
  const session = State.practice.spacedReviewSession;
  if (!wrapper || !session) return;
  wrapper.replaceChildren();

  const labels = ['A', 'B', 'C', 'D'];
  session.items.forEach((item, index) => {
    const question = item.question;
    const card = document.createElement('article');
    card.className = 'hs-review-q';

    const heading = document.createElement('div');
    heading.className = 'hs-review-q-head';
    const chapter = document.createElement('span');
    chapter.className = 'hs-review-q-tag';
    chapter.textContent = _historyShortChapter(question.chapter);
    const subject = getSubjectById(item.subjectId);
    const subjectLabel = document.createElement('span');
    subjectLabel.className = 'hs-review-q-meta';
    subjectLabel.textContent = subject ? `${subject.code} · ${subject.name}` : item.subjectId;
    const count = document.createElement('span');
    count.className = 'hs-review-q-meta';
    count.textContent = `Câu ${index + 1}/${session.items.length}`;
    heading.append(chapter, subjectLabel, count);

    const title = document.createElement('h3');
    title.className = 'hs-review-q-title';
    title.textContent = question.q || '';

    const options = document.createElement('div');
    options.className = 'exam-options hs-review-q-opts';
    const feedback = document.createElement('p');
    feedback.className = 'hidden hs-review-q-feedback';
    const explanation = document.createElement('div');
    explanation.className = 'hidden hs-review-q-exp';
    const explanationLabel = document.createElement('strong');
    explanationLabel.textContent = 'Giải thích: ';
    explanation.append(explanationLabel, document.createTextNode(question.exp || 'Chưa có lời giải cho câu hỏi này.'));

    question.options.forEach((option, optionIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'option-btn';
      const label = document.createElement('span');
      label.className = 'option-label';
      label.textContent = labels[optionIndex];
      const text = document.createElement('span');
      text.textContent = option;
      button.append(label, text);
      button.addEventListener('click', () => answerSpacedReviewQuestion(item, optionIndex, card));
      options.appendChild(button);
    });

    card.append(heading, title, options, feedback, explanation);
    wrapper.appendChild(card);
  });
}

function updateSpacedReviewProgress(session) {
  const done = session.items.filter(item => item.answered).length;
  document.getElementById('spaced-review-session-total').textContent = String(session.items.length);
  document.getElementById('spaced-review-session-done').textContent = String(done);
  document.getElementById('spaced-review-session-remaining').textContent = String(session.items.length - done);
}

function answerSpacedReviewQuestion(item, selectedOption, card) {
  const session = State.practice.spacedReviewSession;
  if (!session || item.answered) return;
  if (session.userId !== getSpacedReviewUserId()) {
    leaveSpacedReviewSession();
    showToast('Tài khoản đã thay đổi. Hãy mở lại danh sách ôn của tài khoản hiện tại.', 'info');
    return;
  }

  const isCorrect = selectedOption === item.question.correct;
  let schedule;
  try {
    schedule = DB.recordSpacedReviewAnswer(session.userId, item.storageKey, isCorrect);
  } catch (error) {
    console.warn('[Spaced Review] Không thể cập nhật lịch ôn:', error);
    showToast('Không thể lưu lượt ôn. Hãy thử lại lựa chọn.', 'error');
    return;
  }
  if (!schedule) return;

  item.answered = true;
  item.isCorrect = isCorrect;
  card.querySelectorAll('.option-btn').forEach((button, index) => {
    button.disabled = true;
    button.classList.add('disabled');
    if (index === item.question.correct) button.classList.add('correct');
    else if (index === selectedOption) button.classList.add('wrong');
  });

  const feedback = card.querySelector('.hs-review-q-feedback');
  feedback.textContent = isCorrect
    ? `Chính xác. Câu này được hẹn ôn lại sau ${schedule.intervalDays} ngày.`
    : `Chưa chính xác. Câu này sẽ quay lại sau ${schedule.intervalDays} ngày.`;
  feedback.classList.add(isCorrect ? 'is-good' : 'is-bad');
  feedback.classList.remove('hidden');
  card.querySelector('.hs-review-q-exp')?.classList.remove('hidden');
  const subject = getSubjectById(item.subjectId);
  const ceraButton = document.createElement('button');
  ceraButton.type = 'button';
  ceraButton.className = 'hs-btn-ghost';
  ceraButton.classList.add('cera-entry');
  ceraButton.textContent = 'Hỏi Cera về câu này';
  ceraButton.addEventListener('click', () => openCeraForExamQuestion({
    ...item.question,
    subjectId: item.subjectId,
    subjectName: subject?.name || item.subjectId,
    chapterName: getChapterLabel(item.question.chapter, item.subjectId),
    userAns: selectedOption,
    isExamReview: true,
  }));
  card.appendChild(ceraButton);
  updateSpacedReviewProgress(session);
}

function leaveSpacedReviewSession() {
  State.practice.spacedReviewSession = null;
  renderSpacedReviewOverview();
}

/* ════════════════════════════════════════════════════
   QUESTION BANK TAB
════════════════════════════════════════════════════ */
function renderBankTab() {
  State.bank.page = 1;
  renderBankList();
}

function renderBankList() {
  const { page, pageSize, filterSubject, filterChapter, filterDiff, searchText } = State.bank;
  const labels = ['A', 'B', 'C', 'D'];
  syncBankDropdownLabels();
  syncBankMarkedButton();

  // Mặc định xem toàn bộ ngân hàng. Câu hỏi nạp trước thời điểm có đa học phần
  // không mang subjectId nên từng bị ẩn khỏi mọi môn trừ FT4468; bộ lọc môn
  // trong tab này cho phép thu hẹp khi cần.
  let bank = filterSubject ? DB.getBankBySubject(filterSubject) : DB.getBank();

  // Filters
  if (filterChapter > 0) bank = bank.filter(q => q.chapter === filterChapter);
  if (filterDiff > 0) bank = bank.filter(q => (q.difficulty || 1) === filterDiff);
  if (searchText) {
    const kw = searchText.toLowerCase();
    bank = bank.filter(q => q.q.toLowerCase().includes(kw) || (q.exp || '').toLowerCase().includes(kw));
  }
  if (State.bank.markedOnly) {
    const markedIds = getBankMarkedIds();
    bank = bank.filter(q => markedIds.has(String(q.id)));
  }

  const total = bank.length;
  const totalPages = Math.ceil(total / pageSize) || 1;
  if (State.bank.page < 1) State.bank.page = 1;
  if (State.bank.page > totalPages) State.bank.page = totalPages;

  const start = (State.bank.page - 1) * pageSize;
  const items = bank.slice(start, start + pageSize);

  const scopeTotal = filterSubject ? DB.getBankBySubject(filterSubject).length : DB.getBank().length;
  const scopeLabel = filterSubject
    ? `Môn ${getSubjectById(filterSubject)?.code || filterSubject}: ${scopeTotal} câu`
    : `Tổng ngân hàng: ${scopeTotal} câu`;
  const countEl = document.getElementById('bank-count-text');
  countEl.classList.toggle('is-scoped', Boolean(filterSubject));
  countEl.innerHTML = `Hiển thị ${items.length}/${total} câu<span class="bank-count-scope"> · ${escapeHtml(scopeLabel)}</span>`;
  document.getElementById('bank-page-info').textContent = `Trang ${State.bank.page}/${totalPages}`;
  document.getElementById('bank-prev-btn').disabled = State.bank.page <= 1;
  document.getElementById('bank-next-btn').disabled = State.bank.page >= totalPages;

  const container = document.getElementById('bank-list-container');
  if (!items.length) {
    container.innerHTML = State.bank.markedOnly
      ? `<div class="empty-state">
      <div class="empty-state-icon"><i class="fa-regular fa-bookmark" aria-hidden="true"></i></div>
      <div class="empty-state-title">Chưa có câu hỏi nào được đánh dấu</div>
      <div class="empty-state-desc">Bấm biểu tượng dấu trang trên mỗi câu hỏi để lưu lại và ôn nhanh</div>
    </div>`
      : `<div class="empty-state">
      <div class="empty-state-icon">🔍</div>
      <div class="empty-state-title">Không tìm thấy câu hỏi</div>
      <div class="empty-state-desc">Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm</div>
    </div>`;
    return;
  }

  container.innerHTML = '';
  const markedIds = getBankMarkedIds();
  items.forEach(q => {
    const card = document.createElement('div');
    card.className = 'bank-question-card is-open';

    const highlight = (text) => {
      const raw = String(text ?? '');
      if (!searchText) return escapeHtml(raw);
      // Escape regex metacharacters in the search term and HTML-escape the
      // content itself: question/explanation text is untrusted (imported or
      // community-synced) and used to be injected raw into innerHTML.
      const pattern = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!pattern) return escapeHtml(raw);
      return raw.split(new RegExp(`(${pattern})`, 'gi'))
        .map((part, index) => index % 2 ? `<mark class="highlight">${escapeHtml(part)}</mark>` : escapeHtml(part))
        .join('');
    };

    const subjectCode = filterSubject ? '' : (getSubjectById(q.subjectId)?.code || q.subjectId || '');
    const chapterName = getChapterLabel(q.chapter, q.subjectId);
    const marked = markedIds.has(String(q.id));
    card.innerHTML = `
      <div class="bank-card-head" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div class="bank-card-badges" style="display:flex;gap:8px;align-items:center;">
          <span class="ch-dot ch-${q.chapter}"></span>
          <span class="badge badge-primary bank-card-id">#${escapeHtml(q.id)} · Ch.${escapeHtml(q.chapter)}</span>
          <span class="badge badge-${getDiffClass(q.difficulty)}">${getDiffLabel(q.difficulty)}</span>
        </div>
        <span class="text-xs text-muted bank-card-meta"><span class="bank-card-subject">${subjectCode ? escapeHtml(subjectCode) : ''}</span><span class="bank-card-chapter">${subjectCode && chapterName ? ' · ' : ''}${chapterName}</span></span>
        <button type="button" class="bank-card-flag${marked ? ' is-marked' : ''}" data-qid="${escapeHtml(String(q.id))}" aria-pressed="${marked}" aria-label="${marked ? 'Bỏ đánh dấu câu hỏi' : 'Đánh dấu câu hỏi'}" onclick="toggleBankQuestionMark(this)">
          <i class="fa-${marked ? 'solid' : 'regular'} fa-bookmark" aria-hidden="true"></i>
        </button>
        <button type="button" class="bank-card-toggle" aria-expanded="true" aria-label="Ẩn đáp án" onclick="toggleBankCard(this)">
          <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
        </button>
      </div>
      <p class="bank-question-text">${highlight(q.q)}</p>
      <div class="bank-reveal">
        <div class="bank-answer-grid">
          ${q.options.map((opt, oi) => `
            <div class="bank-answer-item ${oi === q.correct ? 'correct' : ''}">
              <span class="bank-answer-letter" aria-hidden="true">${labels[oi]}</span>
              <span class="bank-answer-text">${escapeHtml(opt)}</span>
              ${oi === q.correct ? '<i class="fa-solid fa-circle-check bank-answer-check" aria-hidden="true"></i>' : ''}
            </div>`).join('')}
        </div>
        <div class="bank-explanation">
          <i class="fa-solid fa-lightbulb bank-exp-icon" aria-hidden="true"></i>
          <div class="bank-exp-body">
            <strong>Giải thích:</strong> <span>${highlight(q.exp || '')}</span>
          </div>
        </div>
      </div>`;

    container.appendChild(card);
  });
}

function toggleBankCard(btn) {
  const card = btn.closest('.bank-question-card');
  if (!card) return;
  const open = card.classList.toggle('is-open');
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', open ? 'Ẩn đáp án' : 'Hiện đáp án');
}

const BANK_MARKED_STORAGE_KEY = 'qlcl_bank_marked';

function getBankMarkedIds() {
  try {
    const map = JSON.parse(localStorage.getItem(BANK_MARKED_STORAGE_KEY) || '{}');
    const ids = map[getSpacedReviewUserId()];
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveBankMarkedIds(ids) {
  try {
    const map = JSON.parse(localStorage.getItem(BANK_MARKED_STORAGE_KEY) || '{}');
    map[getSpacedReviewUserId()] = [...ids];
    localStorage.setItem(BANK_MARKED_STORAGE_KEY, JSON.stringify(map));
  } catch (error) {
    console.warn('[Bank] Không lưu được đánh dấu câu hỏi:', error);
  }
}

function syncBankMarkedButton() {
  const btn = document.getElementById('bank-marked-btn');
  if (!btn) return;
  btn.classList.toggle('is-active', State.bank.markedOnly);
  btn.setAttribute('aria-pressed', String(State.bank.markedOnly));
  const icon = btn.querySelector('i');
  if (icon) icon.className = `fa-${State.bank.markedOnly ? 'solid' : 'regular'} fa-bookmark`;
}

function toggleBankMarkedFilter() {
  State.bank.markedOnly = !State.bank.markedOnly;
  State.bank.page = 1;
  renderBankList();
}

function toggleBankQuestionMark(btn) {
  const id = String(btn?.dataset.qid || '');
  if (!id) return;
  const ids = getBankMarkedIds();
  if (ids.has(id)) ids.delete(id);
  else ids.add(id);
  saveBankMarkedIds(ids);
  const marked = ids.has(id);
  btn.classList.toggle('is-marked', marked);
  btn.setAttribute('aria-pressed', String(marked));
  btn.setAttribute('aria-label', marked ? 'Bỏ đánh dấu câu hỏi' : 'Đánh dấu câu hỏi');
  btn.innerHTML = `<i class="fa-${marked ? 'solid' : 'regular'} fa-bookmark" aria-hidden="true"></i>`;
  if (State.bank.markedOnly) renderBankList();
}

function changeBankPage(dir) {
  State.bank.page += dir;
  renderBankList();
}

function onBankFilter() {
  State.bank.filterSubject = document.getElementById('bank-filter-subject')?.value || '';
  State.bank.filterChapter = parseInt(document.getElementById('bank-filter-chapter').value);
  State.bank.filterDiff = parseInt(document.getElementById('bank-filter-diff').value);
  State.bank.searchText = document.getElementById('bank-search-input').value.trim().toLowerCase();
  State.bank.page = 1;
  renderBankList();
}

/* ─── Dropdown tùy biến cho bộ lọc ngân hàng (mọi kích thước màn hình) ─── */
const BANK_DD_SELECT_IDS = ['bank-filter-subject', 'bank-filter-chapter', 'bank-filter-diff'];
let bankOpenDropdown = null;

function isBankFilterDefault(select) {
  return select.value === '' || select.value === '0';
}

function syncBankDropdownLabel(select) {
  if (!select) return;
  const pill = select.closest('.bank-filter-pill');
  const trigger = pill?.querySelector('.bank-dd-trigger');
  if (!trigger) return;
  const selected = select.selectedOptions[0];
  const text = selected ? selected.textContent.trim() : '';
  const label = trigger.querySelector('.bank-dd-label');
  if (label && label.textContent !== text) label.textContent = text;
  pill.classList.toggle('is-filtered', !isBankFilterDefault(select));
}

function syncBankDropdownLabels() {
  BANK_DD_SELECT_IDS.forEach(id => syncBankDropdownLabel(document.getElementById(id)));
}

function makeBankDropdownOption(select, opt) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'bank-dd-option';
  btn.setAttribute('role', 'option');
  btn.dataset.value = opt.value;
  const selected = opt.value === select.value;
  btn.setAttribute('aria-selected', String(selected));
  if (selected) btn.classList.add('is-selected');

  if (select.id === 'bank-filter-diff') {
    const dot = document.createElement('span');
    dot.className = `bank-dd-dot diff-${opt.value}`;
    dot.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot);
  }

  const label = document.createElement('span');
  label.className = 'bank-dd-option-label';
  label.textContent = opt.textContent.trim();
  btn.appendChild(label);

  const check = document.createElement('i');
  check.className = 'fa-solid fa-check bank-dd-check';
  check.setAttribute('aria-hidden', 'true');
  btn.appendChild(check);

  btn.addEventListener('click', () => {
    closeBankDropdown();
    if (select.value !== opt.value) {
      select.value = opt.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    syncBankDropdownLabel(select);
    select.closest('.bank-filter-pill')?.querySelector('.bank-dd-trigger')?.focus({ preventScroll: true });
  });
  return btn;
}

function buildBankDropdownMenu(select) {
  const menu = document.createElement('div');
  menu.className = 'bank-dd-menu';
  menu.setAttribute('role', 'listbox');
  menu.id = `bank-dd-menu-${select.id}`;

  const searchable = select.id === 'bank-filter-subject' && select.options.length >= 8;
  let searchInput = null;

  if (searchable) {
    const bar = document.createElement('div');
    bar.className = 'bank-dd-searchbar';
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-magnifying-glass';
    icon.setAttribute('aria-hidden', 'true');
    searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'bank-dd-search';
    searchInput.placeholder = 'Tìm môn học theo tên hoặc mã…';
    searchInput.setAttribute('aria-label', 'Tìm môn học');
    searchInput.autocomplete = 'off';
    bar.append(icon, searchInput);
    menu.appendChild(bar);
  }

  const list = document.createElement('div');
  list.className = 'bank-dd-list';
  const groups = [];

  Array.from(select.children).forEach(node => {
    if (node.tagName === 'OPTGROUP') {
      const head = document.createElement('div');
      head.className = 'bank-dd-group';
      head.textContent = node.label;
      list.appendChild(head);
      const group = { head, options: [] };
      Array.from(node.children).forEach(opt => {
        const option = makeBankDropdownOption(select, opt);
        option.dataset.searchText = normalizeStudySpaceValue(opt.textContent);
        group.options.push(option);
        list.appendChild(option);
      });
      groups.push(group);
    } else if (node.tagName === 'OPTION') {
      const option = makeBankDropdownOption(select, node);
      option.dataset.searchText = normalizeStudySpaceValue(node.textContent);
      list.appendChild(option);
    }
  });

  const empty = document.createElement('div');
  empty.className = 'bank-dd-empty';
  empty.textContent = 'Không có môn học nào khớp.';
  empty.hidden = true;
  list.appendChild(empty);
  menu.appendChild(list);

  if (searchInput) {
    const applyFilter = () => {
      const needle = normalizeStudySpaceValue(searchInput.value);
      let visible = 0;
      list.querySelectorAll('.bank-dd-option').forEach(option => {
        const hit = !needle || option.dataset.searchText.includes(needle);
        option.hidden = !hit;
        if (hit) visible += 1;
      });
      groups.forEach(group => {
        group.head.hidden = !group.options.some(option => !option.hidden);
      });
      empty.hidden = visible > 0;
      menu.scrollTop = 0;
    };
    searchInput.addEventListener('input', applyFilter);
    searchInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        list.querySelector('.bank-dd-option:not([hidden])')?.click();
      }
    });
  }

  return { menu, searchInput };
}

function positionBankDropdown(menu, trigger, select) {
  const margin = 10;
  const pill = trigger.closest('.bank-filter-pill');
  const rect = (pill && pill.getBoundingClientRect().width ? pill : trigger).getBoundingClientRect();
  const minWidth = select?.id === 'bank-filter-subject' ? 300 : 248;
  const width = Math.min(Math.max(rect.width, minWidth), window.innerWidth - margin * 2);
  menu.style.width = `${width}px`;
  menu.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))}px`;
  menu.style.top = '0px';

  const menuHeight = menu.offsetHeight;
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const top = (menuHeight + 8 > spaceBelow && spaceAbove > spaceBelow)
    ? Math.max(margin, rect.top - menuHeight - 8)
    : rect.bottom + 8;
  menu.style.top = `${top}px`;
}

function openBankDropdown(select, trigger) {
  closeBankDropdown();
  syncBankDropdownLabel(select);
  const { menu, searchInput } = buildBankDropdownMenu(select);
  document.body.appendChild(menu);
  trigger.classList.add('is-open');
  trigger.setAttribute('aria-expanded', 'true');
  trigger.setAttribute('aria-controls', menu.id);
  positionBankDropdown(menu, trigger, select);
  bankOpenDropdown = { select, trigger, menu };
  requestAnimationFrame(() => menu.classList.add('is-open'));
  if (searchInput && window.matchMedia('(min-width: 901px)').matches) {
    searchInput.focus({ preventScroll: true });
  } else {
    menu.querySelector('.bank-dd-option.is-selected')?.focus({ preventScroll: true });
  }
}

function closeBankDropdown(restoreFocus = false) {
  if (!bankOpenDropdown) return;
  const { trigger, menu } = bankOpenDropdown;
  trigger?.classList.remove('is-open');
  trigger?.setAttribute('aria-expanded', 'false');
  menu.remove();
  bankOpenDropdown = null;
  if (restoreFocus) trigger?.focus({ preventScroll: true });
}

function initBankDropdowns() {
  BANK_DD_SELECT_IDS.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;
    const trigger = select.closest('.bank-filter-pill')?.querySelector('.bank-dd-trigger');
    if (trigger && !trigger.dataset.bound) {
      trigger.dataset.bound = '1';
      trigger.addEventListener('click', () => {
        if (bankOpenDropdown?.trigger === trigger) {
          closeBankDropdown(true);
          return;
        }
        openBankDropdown(select, trigger);
      });
    }
    if (!select.dataset.ddBound) {
      select.dataset.ddBound = '1';
      select.addEventListener('change', () => syncBankDropdownLabel(select));
    }
    syncBankDropdownLabel(select);
  });
}

document.addEventListener('keydown', event => {
  if (!bankOpenDropdown) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeBankDropdown(true);
    return;
  }
  if (event.key === 'Tab') {
    closeBankDropdown();
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const options = Array.from(bankOpenDropdown.menu.querySelectorAll('.bank-dd-option'))
      .filter(option => !option.hidden);
    const current = options.indexOf(document.activeElement);
    const next = event.key === 'ArrowDown'
      ? Math.min(options.length - 1, current + 1)
      : Math.max(0, current - 1);
    options[next]?.focus({ preventScroll: true });
  }
});

document.addEventListener('pointerdown', event => {
  if (!bankOpenDropdown) return;
  if (bankOpenDropdown.menu.contains(event.target) || bankOpenDropdown.trigger.contains(event.target)) return;
  closeBankDropdown();
}, true);

window.addEventListener('scroll', event => {
  if (!bankOpenDropdown) return;
  if (bankOpenDropdown.menu.contains(event.target)) return;
  closeBankDropdown();
}, true);
window.addEventListener('resize', () => closeBankDropdown());

/* ════════════════════════════════════════════════════
   SOURCE & AI GENERATION TAB
════════════════════════════════════════════════════ */
function renderSourceTab() {
  const sources = DB.getSources();
  const list = document.getElementById('source-list');
  const activeSubjectId = DB.getActiveSubject();
  const stats = DB.getBankStats(activeSubjectId);

  // Stats elements might not exist in new UI (removed hero/stats)
  const bankCountEl = document.getElementById('source-bank-count');
  const aiCountEl = document.getElementById('source-ai-count');
  
  if (bankCountEl) {
    bankCountEl.textContent = stats.total;
  }
  if (aiCountEl) {
    aiCountEl.textContent = DB.getBankBySubject(activeSubjectId)
      .filter(q => q.source === 'ai_generated' || q.source === 'local_generated').length;
  }

  renderAIQuestionHistory();
  renderStudyTasks();

  if (!list) return; // Guard clause

  if (!sources.length) {
    list.innerHTML = `<div class="empty-state">
      <div class="empty-state-icon">📄</div>
      <div class="empty-state-title">Chưa có nguồn tài liệu</div>
      <div class="empty-state-desc">Thêm tài liệu để hệ thống tự sinh câu hỏi</div>
    </div>`;
  } else {
    list.innerHTML = sources.map(s => `
      <div class="source-item">
        <div style="width:36px;height:36px;border-radius:var(--radius-md);background:var(--primary-light);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:18px;">📄</div>
        <div style="flex:1;min-width:0;">
          <p style="font-weight:600;font-size:13px;">${escapeHtml(s.title || 'Nguồn không tên')}</p>
          <p class="text-xs text-muted">${s.questionsGenerated || 0} câu đã sinh · ${_formatDate(s.addedAt)}</p>
          <p class="text-xs text-secondary" style="margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;">
            ${escapeHtml((s.content || '').slice(0, 80))}...
          </p>
        </div>
        <button onclick="deleteSource(${Number(s.id)})" class="btn btn-ghost btn-sm" style="color:var(--danger);flex-shrink:0;">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>`).join('');
  }
}

/* ─── Màn hình chờ sinh câu hỏi (Lottie + tiến trình) ─── */
let generationLottieAnim = null;
let generationLottiePromise = null;
let generationStep = 2;

function loadGenerationLottie() {
  if (generationLottiePromise) return generationLottiePromise;
  generationLottiePromise = new Promise(resolve => {
    const start = () => {
      const container = document.getElementById('ai-generating-lottie');
      if (!window.lottie || !container) return resolve(null);
      try {
        generationLottieAnim = window.lottie.loadAnimation({
          container,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          path: 'assets/isometric-ai-animation.json',
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
        });
        generationLottieAnim.addEventListener('DOMLoaded', () => {
          const screen = document.getElementById('ai-generating-screen');
          if (screen && !screen.classList.contains('hidden')) generationLottieAnim.play();
        });
      } catch (err) {
        console.warn('[AI Generation] Không tải được animation:', err);
        return resolve(null);
      }
      resolve(generationLottieAnim);
    };
    if (window.lottie) return start();
    const script = document.querySelector('script[src="assets/lottie_light.min.js"]');
    if (!script) return resolve(null);
    script.addEventListener('load', start, { once: true });
    script.addEventListener('error', () => resolve(null), { once: true });
  });
  return generationLottiePromise;
}

function playGenerationLottie() {
  loadGenerationLottie().then(anim => {
    anim?.play();
  });
}

function updateGenerationStepper(activeStep) {
  const steps = Array.from(document.querySelectorAll('#ai-generating-steps .ai-gen-step'));
  if (!steps.length) return;
  steps.forEach((el, index) => {
    const stepNo = index + 1;
    el.classList.toggle('is-done', stepNo < activeStep);
    el.classList.toggle('is-active', stepNo === activeStep);
  });
  const fill = document.querySelector('#ai-generating-steps .ai-gen-steps-fill');
  if (fill) {
    const ratio = Math.max(0, Math.min(1, (activeStep - 1) / (steps.length - 1)));
    fill.style.width = `${ratio * 100}%`;
  }
}

function setGenerationStep(step) {
  if (step <= generationStep) return;
  generationStep = step;
  updateGenerationStepper(step);
}

function generationStepFromProgress(progress) {
  const stage = String(progress?.stage || '');
  const percent = Number(progress?.percentage) || 0;
  if (stage === 'validating' || stage === 'deduplicating' || stage === 'complete' || percent >= 85) return 4;
  if (stage === 'generating' || stage === 'skipping') return 3;
  return 2;
}

function showGenerationScreen() {
  const screen = document.getElementById('ai-generating-screen');
  if (!screen) return;
  generationStep = 2;
  updateGenerationStepper(2);
  screen.classList.remove('hidden');
  document.body.classList.add('ai-generating-lock');
  playGenerationLottie();
}

function hideGenerationScreen() {
  document.getElementById('ai-generating-screen')?.classList.add('hidden');
  document.body.classList.remove('ai-generating-lock');
  generationLottieAnim?.pause();
}

function markGenerationComplete() {
  generationStep = 5;
  updateGenerationStepper(5);
}

async function handleGenerateQuestions() {
  if (State.source.generating) return;

  const titleEl = document.getElementById('source-title');
  const contentEl = document.getElementById('source-content');
  const countEl = document.getElementById('generate-count');
  const modelTierEl = document.getElementById('generate-model-tier');

  const title = titleEl.value.trim() || 'Tài liệu ' + new Date().toLocaleDateString('vi');
  const content = contentEl.value.trim();
  const count = parseInt(countEl.value) || 10;
  const modelTier = modelTierEl?.value || 'standard';

  // Get selected difficulty levels from UI
  const selectedDifficulties = Array.from(document.querySelectorAll('.ai-difficulty.active'))
    .map(btn => btn.dataset.level)
    .filter(Boolean);
  
  // Validate: must have at least one difficulty selected
  if (selectedDifficulties.length === 0) {
    showToast('Vui lòng chọn ít nhất một mức độ khó', 'error');
    return;
  }
  
  // P0 Fix #2: Determine difficulty parameter based on selection
  let difficulty;
  if (selectedDifficulties.length === 1) {
    difficulty = selectedDifficulties[0]; // 'easy', 'medium', or 'hard'
  } else if (selectedDifficulties.length === 2) {
    // Two levels selected: pass as array for proper allocation
    difficulty = selectedDifficulties;
  } else {
    // All three levels selected: use mixed mode
    difficulty = 'mixed';
  }
  
  console.log('[AI Generation] Selected difficulties:', selectedDifficulties, '→ Final difficulty:', difficulty);

  if (!content || content.length < SOURCE_CONTENT_MIN_CHARS) {
    showToast('Vui lòng nhập nội dung tài liệu (ít nhất 50 ký tự)', 'error');
    return;
  }

  // AI generation is open to signed-out users too; attach token when available.
  const firebaseToken = await AuthModule.getIdToken();

  State.source.generating = true;
  const generateBtn = document.getElementById('btn-generate');

  showGenerationScreen();
  generateBtn.disabled = true;
  generateBtn.innerHTML = '<span class="spinner"></span> Đang sinh câu hỏi...';

  try {
    const subjectId = DB.getActiveSubject();
    const subjectName = getAllSubjects().find(subject => subject.id === subjectId)?.name || subjectId;
    const generation = await QuestionGenerator.generate(content, {
      targetCount: count,
      mode: modelTier === 'standard' ? 'multi-layer' : 'premium',
      premiumModel: modelTier,
      subjectId,
      subjectName,
      difficulty,
      useProxy: true,
      firebaseToken
    }, progress => {
      setGenerationStep(generationStepFromProgress(progress));
    });
    const questions = generation.questions || [];
    const status = resolveQuestionGenerationStatus(generation, count);
    const isPartialResult = status === 'partial';

    // P0 Fix #3: Handle partial results and failed chunks
    if (status === 'failed' || !questions.length) {
      hideGenerationScreen();
      const invalidCount = generation.stats?.invalidQuestions || 0;
      const failedChunks = generation.failedChunks?.length || 0;
      let errorMsg = 'Không thể sinh câu hỏi. ';
      
      if (failedChunks > 0) {
        const failedErrors = generation.failedChunks.map(c => `Đoạn ${c.chunkIndex + 1}: ${c.error}`).join('; ');
        errorMsg += `${failedChunks} đoạn bị lỗi. ${failedErrors}`;
      } else if (invalidCount) {
        errorMsg += `AI chưa tạo được câu hợp lệ (${invalidCount} câu bị loại). Hãy thử model hoặc tài liệu khác.`;
      } else {
        errorMsg += 'Kiểm tra cấu hình AI và thử lại.';
      }
      
      showToast(errorMsg, 'error');
      return;
    }

    // Cho người dùng thấy bước "Hoàn tất" trước khi mở bảng duyệt câu hỏi
    markGenerationComplete();
    await new Promise(resolve => setTimeout(resolve, 650));
    hideGenerationScreen();

    // P0 Fix #3: Warn if partial result
    let hasWarning = false;
    if (isPartialResult) {
      const shortfall = generation.stats?.shortfall || 0;
      const failedChunks = generation.failedChunks?.length || 0;
      let warningMsg = `Chỉ sinh được ${questions.length}/${count} câu. `;
      
      if (failedChunks > 0) {
        const failedDetails = generation.failedChunks.slice(0, 2).map(c => 
          `Đoạn ${c.chunkIndex + 1}: ${c.error}`
        ).join('; ');
        warningMsg += `${failedChunks} đoạn bị lỗi (${failedDetails}${failedChunks > 2 ? '...' : ''}). `;
      }
      
      console.warn('[AI Generation] Partial result:', generation.stats, generation.failedChunks);
      hasWarning = true;
    }
    
    // P0 Fix #3: Show layer errors from multi-layer mode
    if (generation.chunkResults) {
      const chunksWithLayerErrors = generation.chunkResults.filter(c => 
        c.ok && c.layerErrors && c.layerErrors.length > 0
      );
      
      if (chunksWithLayerErrors.length > 0) {
        const totalLayerErrors = chunksWithLayerErrors.reduce((sum, c) => 
          sum + (c.layerErrors?.length || 0), 0
        );
        
        if (totalLayerErrors > 0 && !hasWarning) {
          const layerErrorMsg = `Một số tầng AI gặp lỗi (${totalLayerErrors} lỗi). Kết quả có thể thiếu câu ở mức khó nhất định.`;
          console.warn('[AI Generation] Layer errors:', chunksWithLayerErrors);
          showToast(layerErrorMsg, 'warning');
          hasWarning = true;
        }
      }
    }

    // Lưu tạm vào bộ nhớ chờ biên tập (KHÔNG lưu tự động ngay vào DB)
    State.source.pendingQuestions = questions.map(q => ({
      ...q,
      source: 'ai_generated',
    }));
    State.source.pendingMeta = { title, content };
    State.source.pendingHistoryId = null;

    const extraction = State.source.extractionMetadata || {
      type: 'text', extractionMethod: 'manual', contentPreview: content.slice(0, 200)
    };
    
    // P0 Fix #4: Save enhanced stats including provider/model info
    const historyResult = await AIQuestionHistory.create({
      source: {
        ...extraction,
        title,
        contentPreview: extraction.contentPreview || content.slice(0, 200)
      },
      generationConfig: {
        targetCount: count,
        modelTier,
        subjectId,
        subjectName,
        difficulty,
        selectedDifficulties: Array.isArray(difficulty) ? difficulty : 
                              difficulty === 'mixed' ? ['easy', 'medium', 'hard'] : 
                              [difficulty]
      },
      questions: State.source.pendingQuestions,
      stats: {
        ...(generation.stats || {}),
        savedToBank: 0,
        userEdits: 0,
        isPartialResult: isPartialResult,
        chunkResults: generation.chunkResults || [],
        failedChunks: generation.failedChunks || []
      }
    });
    if (historyResult.ok) {
      State.source.pendingHistoryId = historyResult.id;
      if (historyResult.warning || historyResult.source === 'local') {
        showToast('Bộ câu đã được tạo nhưng lịch sử chỉ lưu trên thiết bị này; chưa đồng bộ vào tài khoản.', 'warning');
      }
    } else {
      showToast('Không lưu được lượt sinh vào lịch sử tài khoản. Các câu vẫn đang mở để bạn duyệt; hãy kiểm tra kết nối rồi thử lưu lại.', 'warning');
    }

    // Clear form
    titleEl.value = '';
    contentEl.value = '';
    State.source.extractionMetadata = null;
    syncSourceConfigVisibility();

    // P0 Fix #3: Show appropriate message for partial/full results with details
    if (isPartialResult) {
      const shortfall = generation.stats?.shortfall || 0;
      const failedChunks = generation.failedChunks?.length || 0;
      let warningMsg = `Chỉ sinh được ${questions.length}/${count} câu (thiếu ${shortfall}). `;
      
      if (failedChunks > 0) {
        const failedDetails = generation.failedChunks.slice(0, 2).map(c => 
          `Đoạn ${c.chunkIndex + 1}: ${c.error}`
        ).join('; ');
        warningMsg += `${failedChunks} đoạn bị lỗi (${failedDetails}${failedChunks > 2 ? '...' : ''}). `;
      }
      
      // Add layer error details if present
      const chunksWithLayerErrors = generation.chunkResults?.filter(c => 
        c.ok && c.layerErrors && c.layerErrors.length > 0
      ) || [];
      
      if (chunksWithLayerErrors.length > 0) {
        const layerErrorSummary = chunksWithLayerErrors[0].layerErrors
          .map(e => `${e.level}(${e.provider})`)
          .join(', ');
        warningMsg += `Một số tầng lỗi: ${layerErrorSummary}. `;
      }
      
      showToast(warningMsg, 'warning');
    } else if (hasWarning) {
      showToast(`AI đã sinh ${questions.length}/${count} câu nhưng có cảnh báo. Hãy xem lại nội dung trước khi lưu.`, 'warning');
    } else {
      showToast(`AI đã sinh ${questions.length}/${count} câu. Hãy xem lại nội dung trước khi lưu.`, 'info');
    }
    
    renderAIQuestionHistory();

    // Mở Modal Thẩm Định & Biên Tập Đề Thi AI
    openReviewGeneratedModal();

  } catch (err) {
    console.error(err);
    showToast('Lỗi khi sinh câu hỏi: ' + (err.message || 'Unknown error'), 'error');
  } finally {
    State.source.generating = false;
    hideGenerationScreen();
    generateBtn.disabled = false;
    generateBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Sinh Câu Hỏi AI';
  }
}

/* ════════════════════════════════════════════════════
   AI QUESTION REVIEW & EDIT MODAL CONTROLLER
════════════════════════════════════════════════════ */

function openReviewGeneratedModal() {
  const modal = document.getElementById('modal-review-generated-questions');
  if (!modal) return;

  // 1. Populate Subject Selector dropdown with all subjects (standard + custom)
  populateReviewSaveSubjectDropdown();

  // 2. Render questions cards
  renderReviewQuestionsList();

  // 3. Open modal at the first question
  modal.classList.add('open');
  const body = document.getElementById('review-questions-container');
  if (body) body.scrollTop = 0;
}

function closeReviewGeneratedModal() {
  queuePendingAIHistorySave();
  const modal = document.getElementById('modal-review-generated-questions');
  if (modal) modal.classList.remove('open');
}

function populateReviewSaveSubjectDropdown() {
  const select = document.getElementById('review-save-subject-select');
  if (!select) return;

  const activeSubId = DB.getActiveSubject();
  const allSubjects = getAllSubjects(); // contains standard + custom subjects

  let html = allSubjects.map(s => {
    const isSelected = s.id === activeSubId ? 'selected' : '';
    const tag = s.isCustom ? ' (Tùy chỉnh)' : '';
    return `<option value="${s.id}" ${isSelected}>${s.code} - ${s.name}${tag}</option>`;
  }).join('');

  html += `<option value="CREATE_NEW" style="font-weight:bold;color:var(--primary);">Tạo môn học / thư mục mới...</option>`;
  select.innerHTML = html;

  // Reset custom input box
  handleToggleCustomSubjectInput(select.value);
}

function handleToggleCustomSubjectInput(val) {
  const wrap = document.getElementById('custom-subject-inputs-wrap');
  if (!wrap) return;

  if (val === 'CREATE_NEW') {
    wrap.classList.remove('hidden');
    document.getElementById('new-subject-name-input')?.focus();
  } else {
    wrap.classList.add('hidden');
  }
}

function renderReviewQuestionsList() {
  const container = document.getElementById('review-questions-container');
  const badge = document.getElementById('review-total-badge');
  const questions = State.source.pendingQuestions || [];

  if (badge) badge.textContent = `${questions.length} câu`;

  if (!container) return;

  if (questions.length === 0) {
    container.innerHTML = `
      <div class="text-center" style="padding: 32px 16px; color: var(--text-muted);">
        <div style="font-size: 30px; margin-bottom: 8px;">📭</div>
        <div style="margin-bottom: 12px;">Chưa có câu hỏi nào.</div>
        <button class="btn btn-primary btn-sm" onclick="addPendingQuestion()">
          <i class="fa-solid fa-plus"></i> Thêm câu
        </button>
      </div>
    `;
    return;
  }

  const labels = ['A', 'B', 'C', 'D'];

  container.innerHTML = questions.map((q, idx) => {
    const opts = q.options || ['', '', '', ''];
    const correctIdx = typeof q.correct === 'number' ? q.correct : 0;
    const diff = q.difficulty || 1;
    const chapter = q.chapter || 1;

    return `
      <div class="review-q-card" data-idx="${idx}">
        <div class="review-q-header">
          <span class="review-q-index">Câu ${idx + 1}</span>
          <div class="review-q-tools">
            <select class="review-mini-select" aria-label="Độ khó câu ${idx + 1}" onchange="updatePendingQuestion(${idx}, 'difficulty', parseInt(this.value))">
              <option value="1" ${diff === 1 ? 'selected' : ''}>Dễ</option>
              <option value="2" ${diff === 2 ? 'selected' : ''}>Trung bình</option>
              <option value="3" ${diff === 3 ? 'selected' : ''}>Khó</option>
            </select>
            <select class="review-mini-select" aria-label="Chương của câu ${idx + 1}" onchange="updatePendingQuestion(${idx}, 'chapter', parseInt(this.value))">
              <option value="1" ${chapter === 1 ? 'selected' : ''}>Chương 1</option>
              <option value="2" ${chapter === 2 ? 'selected' : ''}>Chương 2</option>
              <option value="3" ${chapter === 3 ? 'selected' : ''}>Chương 3</option>
              <option value="4" ${chapter === 4 ? 'selected' : ''}>Chương 4</option>
              <option value="5" ${chapter === 5 ? 'selected' : ''}>Chương 5</option>
            </select>
            <button class="review-delete-btn" onclick="deletePendingQuestion(${idx})" title="Xóa câu này" aria-label="Xóa câu ${idx + 1}">
              <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <textarea class="review-q-text" rows="2" placeholder="Nội dung câu hỏi..." onchange="updatePendingQuestion(${idx}, 'q', this.value)">${escapeHtml(q.q || '')}</textarea>

        <div class="review-option-grid">
          ${opts.map((optText, oIdx) => `
            <div class="review-option-item ${oIdx === correctIdx ? 'correct' : ''}" id="opt-item-${idx}-${oIdx}">
              <input type="radio" id="opt-radio-${idx}-${oIdx}" name="correct-q-${idx}" value="${oIdx}" ${oIdx === correctIdx ? 'checked' : ''} onchange="updatePendingQuestion(${idx}, 'correct', ${oIdx})">
              <label class="review-option-letter" for="opt-radio-${idx}-${oIdx}">${labels[oIdx]}</label>
              <input type="text" value="${escapeHtml(optText || '')}" placeholder="Phương án ${labels[oIdx]}" onchange="updatePendingOption(${idx}, ${oIdx}, this.value)">
            </div>
          `).join('')}
        </div>

        <input type="text" class="review-q-expl" placeholder="Giải thích đáp án (không bắt buộc)" value="${escapeHtml(q.exp || '')}" onchange="updatePendingQuestion(${idx}, 'exp', this.value)">
      </div>
    `;
  }).join('');
}

function updatePendingQuestion(idx, field, val) {
  if (!State.source.pendingQuestions[idx]) return;
  State.source.pendingQuestions[idx][field] = val;

  if (field === 'correct') {
    for (let oIdx = 0; oIdx < 4; oIdx++) {
      const item = document.getElementById(`opt-item-${idx}-${oIdx}`);
      if (item) item.classList.toggle('correct', oIdx === val);
    }
  }
  queuePendingAIHistorySave();
}

function formatAIHistoryMoment(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return `${time} ${date.toLocaleDateString('vi-VN')}`;
}

function aiHistoryFileKind(item) {
  const type = String(item.source?.type || '').toLowerCase();
  const title = String(item.source?.title || '');
  if (type.includes('pdf') || /\.pdf$/i.test(title)) return 'pdf';
  if (type.includes('doc') || /\.docx?$/i.test(title)) return 'doc';
  return 'text';
}

function aiHistoryItemHtml(item) {
  const id = escapeHtml(item.id || '');
  const title = escapeHtml(item.source?.title || 'Tài liệu không tên');
  const count = Array.isArray(item.questions) ? item.questions.length : 0;
  const moment = formatAIHistoryMoment(item.createdAt);
  const kind = aiHistoryFileKind(item);
  const icon = { pdf: 'fa-file-pdf', doc: 'fa-file-word', text: 'fa-file-lines' }[kind];
  const meta = [`${count} câu`, moment].filter(Boolean).join(' · ') + (item._localOnly ? ' · Local' : '');

  return `<div class="ai-history-item" role="button" tabindex="0" onclick="openAIQuestionHistory('${id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openAIQuestionHistory('${id}');}">
    <span class="ai-history-file ai-file-${kind}" aria-hidden="true"><i class="fa-solid ${icon}"></i></span>
    <span class="ai-history-main">
      <span class="ai-history-title">${title}</span>
      <span class="ai-history-meta">${escapeHtml(meta)}</span>
    </span>
    <button type="button" class="ai-history-delete" onclick="event.stopPropagation(); deleteAIQuestionHistory('${id}')" title="Xóa lượt sinh" aria-label="Xóa lượt sinh">
      <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
    </button>
    <i class="fa-solid fa-chevron-right ai-history-chevron" aria-hidden="true"></i>
  </div>`;
}

let _studyTaskIndex = 0;

function getStudyTasks() {
  const subjectId = DB.getActiveSubject();
  const subjectName = getAllSubjects().find(subject => subject.id === subjectId)?.name || subjectId;
  const bankCount = DB.getBankBySubject(subjectId)?.length || 0;
  const examCount = getPersonalHistory().length;

  return [
    {
      icon: 'fa-solid fa-rotate-right',
      title: 'Tiếp tục ôn tập',
      meta: `${subjectName} · ${bankCount} câu`,
      action: "NavController.navigateToPage('ontap', 'exam-tab')"
    },
    {
      icon: 'fa-solid fa-chart-simple',
      title: 'Xem lại lịch sử thi',
      meta: examCount ? `${examCount} lượt đã lưu` : 'Chưa có lượt thi nào',
      action: "NavController.navigateToPage('ontap', 'history-tab')"
    },
    {
      icon: 'fa-solid fa-wand-magic-sparkles',
      title: 'Tạo câu hỏi từ tài liệu',
      meta: 'AI sinh câu · PDF, DOCX',
      action: "document.getElementById('file-upload-dropzone')?.scrollIntoView({behavior:'smooth',block:'center'})"
    }
  ];
}

function renderStudyTasks() {
  const host = document.getElementById('ai-study-tasks');
  if (!host) return;

  const tasks = getStudyTasks();
  if (_studyTaskIndex >= tasks.length) _studyTaskIndex = 0;
  const active = tasks[_studyTaskIndex];
  const dots = tasks.length > 1
    ? `<div class="ai-task-dots">${tasks.map((task, index) => `<button type="button" class="ai-task-dot${index === _studyTaskIndex ? ' active' : ''}" onclick="selectStudyTask(${index})" aria-label="${escapeAttr(task.title)}" aria-pressed="${index === _studyTaskIndex}"></button>`).join('')}</div>`
    : '';

  host.innerHTML = `
    <button type="button" class="ai-task-item" onclick="${active.action}">
      <span class="ai-task-icon"><i class="${active.icon}" aria-hidden="true"></i></span>
      <span class="ai-task-main">
        <strong>${escapeHtml(active.title)}</strong>
        <span>${escapeHtml(active.meta)}</span>
      </span>
      <span class="ai-task-go"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>
    </button>
    ${dots}
  `;
}

function selectStudyTask(index) {
  _studyTaskIndex = Number(index) || 0;
  renderStudyTasks();
}
window.selectStudyTask = selectStudyTask;

async function renderAIQuestionHistory() {
  const list = document.getElementById('ai-question-history-list');
  if (!list) return;

  // Check both AuthModule.user and NavController.currentUser
  // Wait a bit if neither is available (auth might be loading)
  let user = AuthModule.user || NavController?.currentUser;
  if (!user || !user.email) {
    // Retry after 500ms in case auth is still loading
    await new Promise(resolve => setTimeout(resolve, 500));
    user = AuthModule.user || NavController?.currentUser;
  }
  
  if (!user || !user.email) {
    list.innerHTML = '<div class="ai-history-empty"><i class="fa-solid fa-user-lock"></i><p>Đăng nhập để xem lịch sử câu hỏi AI gắn với tài khoản của bạn.</p></div>';
    return;
  }

  list.innerHTML = '<div class="ai-history-empty"><i class="fa-solid fa-clock"></i><p>Đang tải lịch sử...</p></div>';
  const result = await AIQuestionHistory.list({ limit: 10, forceRefresh: true });
  if (!result.ok) {
    list.innerHTML = `<div class="ai-history-empty"><i class="fa-solid fa-triangle-exclamation"></i><p>Không tải được lịch sử: ${escapeHtml(result.message || result.error || 'Lỗi không xác định')}</p></div>`;
    return;
  }

  if (!result.items.length) {
    list.innerHTML = '<div class="ai-history-empty"><i class="fa-solid fa-inbox"></i><p>Chưa có lượt sinh câu hỏi</p><span style="font-size:12px;color:var(--text-muted);margin-top:4px;">Các bộ câu hỏi bạn tạo sẽ xuất hiện tại đây.</span></div>';
    return;
  }

  list.innerHTML = result.items.slice(0, 3).map(aiHistoryItemHtml).join('');

  if (result.warning) {
    list.insertAdjacentHTML('afterbegin', `<div style="padding:12px;background:#fef3c7;border:1px solid #fbbf24;border-radius:8px;font-size:12px;color:#92400e;margin-bottom:12px;"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(result.warning)}</div>`);
  }
}

async function openAIQuestionHistory(id) {
  const result = await AIQuestionHistory.get(id);
  if (!result.ok) {
    showToast('Không mở được lượt sinh: ' + (result.message || result.error || ''), 'error');
    return;
  }

  const item = result.item;
  State.source.pendingQuestions = (item.questions || []).map(question => ({ ...question, options: [...(question.options || [])] }));
  State.source.pendingMeta = {
    title: item.source?.title || 'Tài liệu không tên',
    content: item.source?.contentPreview || ''
  };
  State.source.pendingHistoryId = item.id;
  populateReviewSaveSubjectDropdown();
  const subjectSelect = document.getElementById('review-save-subject-select');
  if (subjectSelect && item.generationConfig?.subjectId) subjectSelect.value = item.generationConfig.subjectId;
  renderReviewQuestionsList();
  document.getElementById('modal-review-generated-questions')?.classList.add('open');
}

async function deleteAIQuestionHistory(id) {
  if (!confirm('Xóa lượt sinh này khỏi lịch sử cá nhân?')) return;
  const result = await AIQuestionHistory.delete(id);
  if (!result.ok) {
    showToast('Không xóa được lượt sinh: ' + (result.message || result.error || ''), 'error');
    return;
  }
  await renderAIQuestionHistory();
  showToast(result.warning ? 'Đã xóa bản lưu trên thiết bị này; máy chủ chưa đồng bộ được.' : 'Đã xóa lượt sinh khỏi lịch sử.', result.warning ? 'warning' : 'info');
}

// Expose AI Question History functions to window
window.renderAIQuestionHistory = renderAIQuestionHistory;
window.openAIQuestionHistory = openAIQuestionHistory;
window.deleteAIQuestionHistory = deleteAIQuestionHistory;

// View all history (expand to show more)
async function viewAllAIQuestionHistory() {
  const list = document.getElementById('ai-question-history-list');
  if (!list) return;

  const user = AuthModule.user || NavController?.currentUser;
  if (!user || !user.email) {
    showToast('Vui lòng đăng nhập để xem lịch sử đầy đủ', 'warning');
    return;
  }

  list.innerHTML = '<div class="ai-history-empty"><i class="fa-solid fa-clock"></i><p>Đang tải toàn bộ lịch sử...</p></div>';
  
  const result = await AIQuestionHistory.list({ limit: 100, forceRefresh: true });
  if (!result.ok) {
    list.innerHTML = `<div class="ai-history-empty"><i class="fa-solid fa-triangle-exclamation"></i><p>Không tải được lịch sử: ${escapeHtml(result.message || result.error || 'Lỗi không xác định')}</p></div>`;
    return;
  }

  if (!result.items.length) {
    list.innerHTML = '<div class="ai-history-empty"><i class="fa-solid fa-inbox"></i><p>Chưa có lượt sinh câu hỏi</p></div>';
    return;
  }

  list.innerHTML = result.items.map(aiHistoryItemHtml).join('');

  if (result.warning) {
    list.insertAdjacentHTML('afterbegin', `<div style="padding:12px;background:#fef3c7;border:1px solid #fbbf24;border-radius:8px;font-size:12px;color:#92400e;margin-bottom:12px;"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(result.warning)}</div>`);
  }
  
  showToast(`Đã tải ${result.items.length} lượt sinh từ lịch sử`, 'info');
}
window.viewAllAIQuestionHistory = viewAllAIQuestionHistory;

/* ═════════════ Profile Center — Kho lưu trữ ═════════════ */

const PROFILE_STORAGE_AI_LIMIT = 30;

function storageItemParam(value) {
  return escapeHtml(String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
}

function storageSummaryItemHtml(entry, index) {
  const title = escapeHtml(entry.title || 'Bản rút gọn không tên');
  const isDocx = String(entry.title || '').toLowerCase().endsWith('.docx');
  const kind = isDocx ? 'doc' : 'pdf';
  const icon = isDocx ? 'fa-file-word' : 'fa-file-pdf';
  const modeLabel = { quick: 'Nhanh', study: 'Chi tiết' }[entry.mode] || 'Rút gọn';
  const savedAt = entry.savedAt ? new Date(entry.savedAt).toLocaleDateString('vi-VN') : '';
  const meta = [`${modeLabel} · ${savedAt || 'Gần đây'}`, entry.shareUrl ? 'Đã chia sẻ' : ''].filter(Boolean).join(' · ');

  return `<div class="ai-history-item" role="button" tabindex="0" onclick="openStorageSummary(${index})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openStorageSummary(${index});}">
    <span class="ai-history-file ai-file-${kind}" aria-hidden="true"><i class="fa-solid ${icon}"></i></span>
    <span class="ai-history-main">
      <span class="ai-history-title">${title}</span>
      <span class="ai-history-meta"><i class="fa-regular fa-calendar storage-meta-icon" aria-hidden="true"></i>${escapeHtml(meta)}</span>
    </span>
    <button type="button" class="ai-history-delete" onclick="event.stopPropagation(); deleteStorageSummary('${storageItemParam(entry.summaryId)}')" title="Xóa file rút gọn" aria-label="Xóa file rút gọn">
      <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
    </button>
    <i class="fa-solid fa-chevron-right ai-history-chevron" aria-hidden="true"></i>
  </div>`;
}

function storageAiItemHtml(item) {
  const count = Array.isArray(item.questions) ? item.questions.length : 0;
  const statusLabel = { saved: 'Đã lưu', draft: 'Nháp' }[item.status] || '';
  const date = new Date(item.createdAt);
  const day = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN');
  const meta = [`${count} câu`, day, statusLabel].filter(Boolean).join(' · ') + (item._localOnly ? ' · Local' : '');
  const id = storageItemParam(item.id);

  return `<div class="ai-history-item" role="button" tabindex="0" onclick="openStorageAIExam('${id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openStorageAIExam('${id}');}">
    <span class="ai-history-file ai-file-text" aria-hidden="true"><i class="fa-solid fa-wand-magic-sparkles"></i></span>
    <span class="ai-history-main">
      <span class="ai-history-title">${escapeHtml(item.source?.title || 'Tài liệu không tên')}</span>
      <span class="ai-history-meta">${escapeHtml(meta)}</span>
    </span>
    <button type="button" class="ai-history-delete" onclick="event.stopPropagation(); deleteStorageAIExam('${id}')" title="Xóa đề đã tạo" aria-label="Xóa đề đã tạo">
      <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
    </button>
    <i class="fa-solid fa-chevron-right ai-history-chevron" aria-hidden="true"></i>
  </div>`;
}

function storageGroupHost(content, id) {
  return content.querySelector(`#${id}`) || document.getElementById(id);
}

function storageGroupEmpty(message, { hint = '', art = '', ctaLabel = '', ctaAction = '' } = {}) {
  return `<div class="ai-history-empty storage-empty">
    ${art ? `<img class="storage-empty-art" src="${art}" alt="" aria-hidden="true">` : '<i class="fa-solid fa-inbox" aria-hidden="true"></i>'}
    <p>${message}</p>
    ${hint ? `<span class="storage-empty-hint">${hint}</span>` : ''}
    ${ctaLabel ? `<button type="button" class="storage-empty-cta" onclick="${ctaAction}"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> ${ctaLabel}</button>` : ''}
  </div>`;
}

function renderProfileStorageSummaries(content = document) {
  const body = storageGroupHost(content, 'profile-storage-summaries');
  if (!body) return;
  const history = readCurriculumSummaryHistory();
  const count = storageGroupHost(content, 'profile-storage-summaries-count');
  if (count) count.textContent = history.length ? `${history.length} file` : '';
  body.innerHTML = history.length
    ? history.map(storageSummaryItemHtml).join('')
    : storageGroupEmpty('Chưa có file rút gọn', { hint: 'Bản tóm tắt bạn tạo ở mục Tóm tắt giáo trình sẽ được lưu tại đây.' });
}

async function renderProfileStorageAI(content = document) {
  const body = storageGroupHost(content, 'profile-storage-ai');
  if (!body) return;
  const count = storageGroupHost(content, 'profile-storage-ai-count');

  const user = AuthModule.user || NavController?.currentUser;
  if (!user || !user.email) {
    if (count) count.textContent = '';
    body.innerHTML = storageGroupEmpty('Đăng nhập để xem đề đã tạo bằng AI');
    return;
  }

  body.innerHTML = '<div class="ai-history-empty"><i class="fa-solid fa-clock"></i><p>Đang tải Kho lưu trữ...</p></div>';
  const result = await AIQuestionHistory.list({ limit: PROFILE_STORAGE_AI_LIMIT });
  if (!result.ok) {
    if (count) count.textContent = '';
    body.innerHTML = storageGroupEmpty(`Không tải được đề AI: ${escapeHtml(result.message || result.error || 'Lỗi không xác định')}`);
    return;
  }
  if (count) count.textContent = result.items.length ? `${result.items.length} đề` : '';
  body.innerHTML = result.items.length
    ? result.items.map(storageAiItemHtml).join('')
    : storageGroupEmpty('Chưa có đề nào tạo bằng AI', {
      hint: 'Bộ câu hỏi bạn sinh từ tài liệu sẽ xuất hiện tại đây.',
      art: 'assets/storage-ai-doc.webp',
      ctaLabel: 'Tạo đề từ tài liệu',
      ctaAction: "NavController.closeProfileCenter(); NavController.navigateToPage('aigen')"
    });
}

function renderProfileStorageSection(content = document) {
  renderProfileStorageSummaries(content);
  return renderProfileStorageAI(content);
}

function openStorageSummary(index) {
  const history = readCurriculumSummaryHistory();
  const entry = history[Number(index)];
  if (!entry) return showToast('File rút gọn này không còn trong Kho lưu trữ.', 'warning');
  NavController.closeProfileCenter();
  NavController.navigateToPage('curriculum-summary');
  csLoadHistoryEntry(Number(index));
}

async function deleteStorageSummary(summaryId) {
  await csDeleteHistoryEntry(summaryId);
  renderProfileStorageSummaries();
}

function openStorageAIExam(id) {
  NavController.closeProfileCenter();
  return openAIQuestionHistory(id);
}

async function deleteStorageAIExam(id) {
  await deleteAIQuestionHistory(id);
  renderProfileStorageSection();
}

window.renderProfileStorageSection = renderProfileStorageSection;
window.openStorageSummary = openStorageSummary;
window.deleteStorageSummary = deleteStorageSummary;
window.openStorageAIExam = openStorageAIExam;
window.deleteStorageAIExam = deleteStorageAIExam;

function queuePendingAIHistorySave() {
  const historyId = State.source.pendingHistoryId;
  if (!historyId) return;
  clearTimeout(State.source.historySaveTimer);
  State.source.historySaveTimer = setTimeout(async () => {
    const result = await AIQuestionHistory.update(historyId, {
      questions: State.source.pendingQuestions,
      status: 'draft'
    });
    if (!result.ok) showToast('Chưa đồng bộ được chỉnh sửa vào lịch sử cá nhân.', 'warning');
  }, 700);
}

function updatePendingOption(idx, optionIdx, val) {
  if (!State.source.pendingQuestions[idx]) return;
  if (!Array.isArray(State.source.pendingQuestions[idx].options)) {
    State.source.pendingQuestions[idx].options = ['', '', '', ''];
  }
  State.source.pendingQuestions[idx].options[optionIdx] = val;
  queuePendingAIHistorySave();
}

function addPendingQuestion() {
  if (!Array.isArray(State.source.pendingQuestions)) {
    State.source.pendingQuestions = [];
  }
  State.source.pendingQuestions.push({
    q: '',
    options: ['', '', '', ''],
    correct: 0,
    difficulty: 1,
    chapter: 1,
    exp: '',
    source: 'ai_generated',
  });
  renderReviewQuestionsList();
  queuePendingAIHistorySave();

  // Scroll to bottom of list
  const container = document.getElementById('review-questions-container');
  if (container) container.scrollTop = container.scrollHeight;
}

function deletePendingQuestion(idx) {
  if (!State.source.pendingQuestions) return;
  State.source.pendingQuestions.splice(idx, 1);
  renderReviewQuestionsList();
  queuePendingAIHistorySave();
}

async function saveReviewedQuestions() {
  const questions = State.source.pendingQuestions || [];
  if (!questions.length) {
    showToast('Danh sách câu hỏi trống!', 'error');
    return;
  }

  // 1. Xác định môn học lưu
  const selectSub = document.getElementById('review-save-subject-select');
  let targetSubjectId = selectSub ? selectSub.value : DB.getActiveSubject();

  if (targetSubjectId === 'CREATE_NEW') {
    const nameInput = document.getElementById('new-subject-name-input');
    const codeInput = document.getElementById('new-subject-code-input');
    const newName = nameInput ? nameInput.value.trim() : '';
    const newCode = codeInput ? codeInput.value.trim().toUpperCase() : '';

    if (!newName || !newCode) {
      showToast('Vui lòng nhập Tên và Mã cho môn học / thư mục mới!', 'error');
      return;
    }

    // Khởi tạo môn học tùy chỉnh mới
    const createdSub = DB.addCustomSubject({
      id: newCode,
      code: newCode,
      name: newName,
      credits: 3,
      semester: 1,
      blockId: 'CS_NGANH'
    });

    targetSubjectId = createdSub.id;
    showToast(`✓ Đã tạo môn học mới: "${newCode} - ${newName}"!`, 'info');
  }

  // 2. Kiểm tra tính hợp lệ
  const validQuestions = questions.filter(q => q && q.q && q.q.trim() && Array.isArray(q.options) && q.options.length === 4);
  if (!validQuestions.length) {
    showToast('Vui lòng kiểm tra lại! Cần ít nhất 1 câu hỏi có nội dung hợp lệ.', 'error');
    return;
  }

  // 3. Gán targetSubjectId & flag
  const finalQuestions = validQuestions.map(q => ({
    ...q,
    subjectId: targetSubjectId,
    source: 'ai_generated',
    _seed: false
  }));

  // 4. Lưu vào DB với subjectId đã chọn (chỉ lưu máy này, không đẩy lên kho chung)
  DB.setActiveSubject(targetSubjectId);
  let addedCount;
  try {
    addedCount = DB.addQuestions(finalQuestions, { skipSync: true });
  } catch (error) {
    showToast(error.message || 'Không lưu được câu hỏi.', 'error');
    return;
  }

  // Lưu nguồn nếu có
  if (State.source.pendingMeta) {
    DB.addSource({
      ...State.source.pendingMeta,
      subjectId: targetSubjectId,
      questionsGenerated: addedCount
    }, { skipSync: true });
  }

  if (State.source.pendingHistoryId) {
    const prior = await AIQuestionHistory.get(State.source.pendingHistoryId);
    const stats = {
      ...(prior.item?.stats || {}),
      savedToBank: (prior.item?.stats?.savedToBank || 0) + addedCount
    };
    const historyUpdate = await AIQuestionHistory.update(State.source.pendingHistoryId, {
      questions: finalQuestions,
      status: addedCount > 0 ? 'saved_to_bank' : 'reviewed',
      stats
    });
    if (!historyUpdate.ok || historyUpdate.warning) {
      showToast('Câu hỏi đã lưu vào ngân hàng, nhưng lịch sử cá nhân chưa đồng bộ đầy đủ.', 'warning');
    }
  }

  // Cập nhật lại dropdown môn học toàn ứng dụng
  initSubjectSelector();
  updateSubjectBanner(targetSubjectId);
  updateBankCount();

  closeReviewGeneratedModal();

  showToast(`🎉 Đã lưu ${addedCount} câu hỏi vào môn [${targetSubjectId}] thành công!`, 'success');

  // Reset state
  State.source.pendingQuestions = [];
  State.source.pendingMeta = null;
  State.source.pendingHistoryId = null;
  clearTimeout(State.source.historySaveTimer);
  renderAIQuestionHistory();

  // Chuyển thẳng tới tab Ngân hàng đề của môn đó
  NavController.navigateToPage('ontap', 'bank-tab');
}

function deleteSource(id) {
  DB.deleteSource(id);
  renderSourceTab();
  showToast('Đã xóa nguồn tài liệu', 'info');
}

/* ════════════════════════════════════════════════════
   FILE UPLOAD & PARSING (PDF/Word)
════════════════════════════════════════════════════ */
const SOURCE_CONTENT_MIN_CHARS = 50;

function syncSourceConfigVisibility() {
  const config = document.getElementById('ai-gen-config');
  if (!config) return;

  const content = document.getElementById('source-content')?.value.trim() || '';
  const ready = content.length >= SOURCE_CONTENT_MIN_CHARS;
  const wasHidden = config.classList.contains('hidden');
  if (ready === !wasHidden) return;

  config.classList.toggle('hidden', !ready);
  config.classList.remove('is-revealed');
  if (ready) {
    void config.offsetWidth;
    config.classList.add('is-revealed');
  }
}

async function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const progressEl = document.getElementById('file-extract-progress');
  const contentEl = document.getElementById('source-content');
  const titleEl = document.getElementById('source-title');
  
  if (progressEl) progressEl.classList.remove('hidden');
  
  try {
    // Đặt tên tài liệu theo tên file
    if (titleEl && !titleEl.value) {
      titleEl.value = file.name.replace(/\.[^/.]+$/, "");
    }

    const extraction = await DocumentExtractor.extractFromFile(file, {
      onProgress: progress => {
        const label = progress?.message || 'Đang đọc file...';
        const status = progressEl?.querySelector('.ai-upload-progress-text');
        if (status) status.textContent = label;
      }
    });
    const extractedText = extraction.text || '';
    State.source.extractionMetadata = {
      ...extraction.metadata,
      warnings: extraction.warnings || [],
      contentPreview: extraction.contentPreview || extractedText.slice(0, 200)
    };

    if (contentEl) {
      contentEl.value = extractedText;
      const blockingWarning = (extraction.warnings || []).find(warning => warning.severity === 'error');
      if (blockingWarning) {
        showToast(`Đã trích ${extractedText.length} ký tự, nhưng cần kiểm tra: ${blockingWarning.message}`, 'warning');
      } else {
        showToast(`Trích xuất thành công ${extractedText.length} ký tự từ file!`, 'success');
      }
      
      // Render file to compact list
      renderUploadedFile(file, extraction);
      syncSourceConfigVisibility();
    }
  } catch (error) {
    console.error(error);
    showToast('Lỗi khi đọc file: ' + error.message, 'error');
  } finally {
    if (progressEl) progressEl.classList.add('hidden');
    event.target.value = ''; // Reset input
  }
}

function renderUploadedFile(file, extraction) {
  const listEl = document.getElementById('source-list-compact');
  if (!listEl) return;
  
  const fileId = `file_${Date.now()}`;
  const fileType = file.name.split('.').pop().toUpperCase();
  const pageCount = Number(extraction?.metadata?.totalPages) || 0;
  const fileSize = file.size >= 1024 * 1024
    ? (file.size / (1024 * 1024)).toFixed(1) + ' MB'
    : (file.size / 1024).toFixed(1) + ' KB';
  const fileDetail = pageCount ? `${pageCount} trang` : fileSize;

  const fileHtml = `
    <div class="ai-file-item" id="${fileId}">
      <div class="ai-file-tile" aria-hidden="true">${escapeHtml(fileType)}</div>
      <div class="ai-file-info">
        <div class="ai-file-name">${escapeHtml(file.name)}</div>
        <div class="ai-file-meta">
          <span>${escapeHtml(fileType)} · ${escapeHtml(fileDetail)} · Đã tải lên</span>
          <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
        </div>
      </div>
      <div class="ai-file-actions">
        <button type="button" class="ai-file-action" onclick="document.getElementById('source-file-upload').click()">
          <i class="fa-solid fa-rotate" aria-hidden="true"></i>
          Đổi file
        </button>
        <button type="button" class="ai-file-action ai-file-action-danger" onclick="removeUploadedFile('${fileId}')">
          <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
          Xóa
        </button>
      </div>
    </div>
  `;
  
  listEl.innerHTML = fileHtml;
  document.querySelector('.ai-gen-main')?.classList.add('ai-has-file');
}

function removeUploadedFile(fileId) {
  const fileEl = document.getElementById(fileId);
  if (fileEl) fileEl.remove();
  document.querySelector('.ai-gen-main')?.classList.remove('ai-has-file');
  
  // Clear content
  const contentEl = document.getElementById('source-content');
  const titleEl = document.getElementById('source-title');
  if (contentEl) contentEl.value = '';
  if (titleEl) titleEl.value = '';
  
  State.source.extractionMetadata = null;
  syncSourceConfigVisibility();
  showToast('Đã xóa tài liệu đã tải', 'info');
}
window.removeUploadedFile = removeUploadedFile;


async function extractTextFromPDF(file) {
  await ensurePdfJs();
  
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let text = '';
  
  // Rút trích text từ từng trang (giới hạn 50 trang để tránh lag)
  const numPages = Math.min(pdf.numPages, 50);
  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map(item => item.str);
    text += strings.join(' ') + '\n\n';
  }
  
  return text.trim();
}

async function extractTextFromWord(file) {
  await ensureMammoth();
  
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: arrayBuffer });
  return result.value.trim();
}

/* ════════════════════════════════════════════════════
   HISTORY TAB
════════════════════════════════════════════════════ */
/* ════════════════════════════════════════════════════
   HISTORY TAB — progress dashboard
════════════════════════════════════════════════════ */
const HISTORY_TOPIC_ICONS = {
  1: 'fa-shield-halved', 2: 'fa-virus', 3: 'fa-flask-vial', 4: 'fa-certificate', 5: 'fa-scale-balanced',
};
let _historyRange = 7;
let _historySort = 'newest';
let _historyTopicsOpen = false;
let _historyOpenRows = new Set();
let _historyListLimit = 8;

function _historyDayKey(value) {
  const d = new Date(value);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function _historyShortChapter(ch) {
  return String(CHAPTERS[ch] || `Chương ${ch ?? ''}`).replace(/^Chương\s*\d+:\s*/, '');
}

function _historyBand(pct) {
  return pct < 40 ? 'bad' : pct < 60 ? 'poor' : pct < 75 ? 'fair' : 'good';
}

function _historyClock(sec) {
  const m = Math.max(1, Math.round((sec || 0) / 60));
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} giờ ${rest} phút` : `${h} giờ`;
}

function _historyPct(list) {
  return list.length ? Math.round(list.reduce((sum, r) => sum + (r.pct || 0), 0) / list.length) : 0;
}

function _historySince(days) {
  const cut = new Date();
  cut.setHours(0, 0, 0, 0);
  cut.setDate(cut.getDate() - (days - 1));
  return cut;
}

// Lịch sử dùng cho mọi màn/thống kê cá nhân: lọc theo đúng chủ sở hữu của
// phiên hiện tại (khách không nhận lịch sử của tài khoản nào).
function getPersonalHistory() {
  return getPersonalExamHistory(DB.getHistory() || []);
}

function getHistoryStats(history) {
  const inWindow = (from, to) => history.filter(r => {
    const t = new Date(r.date).getTime();
    return t >= from.getTime() && t < to.getTime();
  });
  const thisWeek = inWindow(_historySince(7), new Date(Date.now() + 864e5));
  const lastWeek = inWindow(_historySince(14), _historySince(7));

  const days = new Set(history.map(r => _historyDayKey(r.date)));
  let streak = 0;
  const cursor = new Date();
  if (!days.has(_historyDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(_historyDayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const avgPct = _historyPct(history);
  const trend = thisWeek.length && lastWeek.length ? _historyPct(thisWeek) - _historyPct(lastWeek) : null;

  return {
    total: history.length,
    weekDelta: thisWeek.length - lastWeek.length,
    avgPct,
    totalTime: history.reduce((sum, r) => sum + (r.timeSpent || 0), 0),
    avgTime: history.length ? history.reduce((sum, r) => sum + (r.timeSpent || 0), 0) / history.length : 0,
    streak,
    trend,
  };
}

function renderHistoryTab() {
  const history = getPersonalHistory();
  const listEl = document.getElementById('history-list');
  if (!listEl) return;

  if (!history.length) {
    const identity = getCeraLearnerIdentity();
    const isGuest = !identity?.uid;
    document.getElementById('hs-stats').innerHTML = '';
    document.getElementById('hs-chart').innerHTML = '';
    document.getElementById('hs-topics').innerHTML = '';
    listEl.innerHTML = isGuest
      ? `<div class="empty-state">
      <div class="empty-state-icon">📊</div>
      <div class="empty-state-title">Đăng nhập để xem lịch sử thi</div>
      <div class="empty-state-desc">Lịch sử làm bài cá nhân được tách riêng theo tài khoản trên thiết bị này.</div>
    </div>`
      : `<div class="empty-state">
      <div class="empty-state-icon">📊</div>
      <div class="empty-state-title">Chưa có lịch sử thi</div>
      <div class="empty-state-desc">Hoàn thành bài thi để xem lịch sử</div>
    </div>`;
    return;
  }

  renderHistoryStats(history);
  renderHistoryChart(history);
  renderHistoryTopics(history);
  renderHistoryList(history);
}

function renderHistoryStats(history) {
  const st = getHistoryStats(history);
  const series = getHistorySeries(history, _historyRange).filter(p => p.count);
  const spark = series.length > 1 ? _historySparkline(series) : '';
  const deltaChip = (value, suffix) => {
    if (!value) return `<span class="hs-chip is-flat">Không đổi</span>`;
    const up = value > 0;
    return `<span class="hs-chip ${up ? 'is-up' : 'is-down'}"><i class="fa-solid ${up ? 'fa-arrow-up' : 'fa-arrow-down'}" aria-hidden="true"></i> ${up ? '+' : '−'}${Math.abs(value)}${suffix}</span>`;
  };

  document.getElementById('hs-stats').innerHTML = `
    <article class="hs-stat">
      <span class="hs-stat-icon is-blue"><i class="fa-regular fa-clipboard" aria-hidden="true"></i></span>
      <div class="hs-stat-body">
        <span class="hs-stat-label">Tổng số lần làm bài</span>
        <span class="hs-stat-value">${st.total}${deltaChip(st.weekDelta, ' lần')}</span>
        <span class="hs-stat-note">So với 7 ngày trước</span>
      </div>
    </article>
    <article class="hs-stat">
      <span class="hs-stat-icon is-green"><i class="fa-solid fa-bullseye" aria-hidden="true"></i></span>
      <div class="hs-stat-body">
        <span class="hs-stat-label">Độ chính xác trung bình</span>
        <span class="hs-stat-value">${st.avgPct}%</span>
        <span class="hs-meter"><i style="width:${st.avgPct}%"></i></span>
      </div>
    </article>
    <article class="hs-stat">
      <span class="hs-stat-icon is-blue"><i class="fa-regular fa-clock" aria-hidden="true"></i></span>
      <div class="hs-stat-body">
        <span class="hs-stat-label">Tổng thời gian ôn tập</span>
        <span class="hs-stat-value">${_historyClock(st.totalTime)}</span>
        <span class="hs-stat-note">Trung bình ${_historyClock(st.avgTime)}/lần</span>
      </div>
    </article>
    <article class="hs-stat">
      <span class="hs-stat-icon is-amber"><i class="fa-solid fa-fire" aria-hidden="true"></i></span>
      <div class="hs-stat-body">
        <span class="hs-stat-label">Chuỗi ôn tập hiện tại</span>
        <span class="hs-stat-value">${st.streak} ngày</span>
        <span class="hs-stat-note">${st.streak ? 'Giữ vững phong độ!' : 'Làm một bài hôm nay để bắt đầu chuỗi.'}</span>
      </div>
    </article>
    <article class="hs-stat">
      <span class="hs-stat-icon is-green"><i class="fa-solid fa-arrow-trend-up" aria-hidden="true"></i></span>
      <div class="hs-stat-body">
        <span class="hs-stat-label">Xu hướng tiến bộ</span>
        <span class="hs-stat-value">${st.trend === null ? '—' : `${st.trend > 0 ? '↑' : st.trend < 0 ? '↓' : '→'} ${st.trend > 0 ? '+' : st.trend < 0 ? '−' : ''}${Math.abs(st.trend)}%`}</span>
        <span class="hs-stat-note">So với tuần trước</span>
      </div>
      ${spark ? `<span class="hs-spark">${spark}</span>` : ''}
    </article>`;
}

function _historySparkline(series) {
  const w = 96, h = 34;
  const max = Math.max(...series.map(p => p.pct), 1);
  const min = Math.min(...series.map(p => p.pct), 0);
  const span = Math.max(max - min, 1);
  const pts = series.map((p, i) => {
    const x = series.length === 1 ? w / 2 : (i * w) / (series.length - 1);
    const y = h - 4 - ((p.pct - min) / span) * (h - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function getHistorySeries(history, days) {
  const from = _historySince(days);
  const buckets = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(from);
    d.setDate(from.getDate() + i);
    const key = _historyDayKey(d);
    const rows = history.filter(r => _historyDayKey(r.date) === key);
    buckets.push({
      key,
      label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      pct: _historyPct(rows),
      count: rows.length,
    });
  }
  return buckets;
}

function renderHistoryChart(history) {
  const el = document.getElementById('hs-chart');
  const buckets = getHistorySeries(history, _historyRange);
  const points = buckets.filter(b => b.count);
  if (!points.length) {
    el.innerHTML = `<p class="hs-chart-empty">Chưa có lần làm bài nào trong ${_historyRange} ngày gần đây.</p>`;
    return;
  }

  const W = 760, H = 250, L = 40, R = 16, T = 18, B = 30;
  const plotW = W - L - R, plotH = H - T - B;
  const xAt = i => buckets.length === 1 ? L + plotW / 2 : L + (i * plotW) / (buckets.length - 1);
  const yAt = pct => T + plotH - (pct / 100) * plotH;
  const baseline = T + plotH;
  const coords = points.map(p => ({ ...p, x: xAt(buckets.indexOf(p)), y: yAt(p.pct) }));
  const line = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${coords[0].x.toFixed(1)},${baseline} ${line} ${coords[coords.length - 1].x.toFixed(1)},${baseline}`;
  const labelStep = Math.max(1, Math.ceil(buckets.length / 7));
  const last = coords[coords.length - 1];

  el.innerHTML = `
  <svg class="hs-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Điểm trung bình theo ngày trong ${_historyRange} ngày gần đây">
    <defs>
      <linearGradient id="hs-area" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--hs-green)" stop-opacity=".26"/>
        <stop offset="100%" stop-color="var(--hs-green)" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${[0, 50, 100].map(v => `<g>
      <line class="hs-grid" x1="${L}" y1="${yAt(v)}" x2="${W - R}" y2="${yAt(v)}"/>
      <text class="hs-axis" x="${L - 8}" y="${yAt(v) + 4}" text-anchor="end">${v}%</text>
    </g>`).join('')}
    ${buckets.map((b, i) => i % labelStep === 0 || i === buckets.length - 1
      ? `<text class="hs-axis" x="${xAt(i)}" y="${H - 8}" text-anchor="middle">${b.label}</text>` : '').join('')}
    <line class="hs-guide" x1="${last.x}" y1="${T}" x2="${last.x}" y2="${baseline}"/>
    ${coords.length > 1 ? `<polygon class="hs-area" points="${area}"/><polyline class="hs-line" points="${line}"/>` : ''}
    ${coords.map(c => `<g class="hs-pt">
      <circle class="hs-dot" cx="${c.x}" cy="${c.y}" r="${c === last ? 5.5 : 4}"/>
      <g class="hs-tip" transform="translate(${Math.min(Math.max(c.x, L + 42), W - R - 42) - 42}, ${Math.max(c.y - 46, 4)})">
        <rect width="84" height="38" rx="9"/>
        <text class="hs-tip-pct" x="42" y="17" text-anchor="middle">${c.pct}%</text>
        <text class="hs-tip-day" x="42" y="30" text-anchor="middle">${c.label} · ${c.count} bài</text>
      </g>
    </g>`).join('')}
  </svg>
  <p class="hs-chart-note">Điểm trung bình các lần làm bài trong ngày · ${points.length}/${buckets.length} ngày có dữ liệu</p>`;
}

function renderHistoryTopics(history) {
  const el = document.getElementById('hs-topics');
  const merged = {};
  history.forEach(r => Object.entries(r.chapterStats || {}).forEach(([ch, st]) => {
    if (!st?.t) return;
    merged[ch] = merged[ch] || { c: 0, t: 0, runs: 0 };
    merged[ch].c += st.c;
    merged[ch].t += st.t;
    merged[ch].runs++;
  }));

  const rows = Object.entries(merged)
    .map(([ch, st]) => ({ ch, ...st, pct: Math.round(st.c / st.t * 100) }))
    .sort((a, b) => a.pct - b.pct);
  if (!rows.length) {
    el.innerHTML = `<p class="hs-chart-empty">Chưa đủ dữ liệu để chấm theo chủ đề.</p>`;
    return;
  }

  const shown = _historyTopicsOpen ? rows : rows.slice(0, 4);
  el.innerHTML = shown.map(row => `
    <div class="hs-topic is-${_historyBand(row.pct)}">
      <span class="hs-topic-icon"><i class="fa-solid ${HISTORY_TOPIC_ICONS[row.ch] || 'fa-bookmark'}" aria-hidden="true"></i></span>
      <div class="hs-topic-body">
        <div class="hs-topic-line">
          <span class="hs-topic-name">${_historyShortChapter(row.ch)}</span>
          <span class="hs-topic-pct">${row.pct}%</span>
        </div>
        <span class="hs-topic-track"><i style="width:${row.pct}%"></i></span>
        <span class="hs-topic-meta">${row.c}/${row.t} câu đúng · ${row.runs} lần làm</span>
      </div>
    </div>`).join('');

  const link = document.querySelector('.hs-topics-card .hs-link');
  if (link) {
    link.innerHTML = rows.length > 4
      ? `${_historyTopicsOpen ? 'Thu gọn' : 'Xem chi tiết'} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>`
      : '';
  }
}

function getHistoryAdvice(entry, prev) {
  const pct = entry.pct || 0;
  const chapters = Object.entries(entry.chapterStats || {})
    .filter(([, st]) => st?.t)
    .map(([ch, st]) => ({ ch, pct: Math.round(st.c / st.t * 100) }))
    .sort((a, b) => a.pct - b.pct);
  const weak = chapters.filter(c => c.pct < 50);
  const perQuestion = entry.timeSpent && entry.total ? entry.timeSpent / entry.total : 0;
  const delta = prev ? pct - (prev.pct || 0) : null;

  if (pct === 0) {
    return perQuestion < 20
      ? { tone: 'warn', title: 'Tốc độ tốt nhưng độ chính xác thấp', text: 'Bạn hoàn thành nhanh nhưng chưa trả lời đúng câu nào. Hãy đọc kỹ lại lý thuyết trước.' }
      : { tone: 'warn', title: 'Cần xây lại nền tảng', text: 'Chưa có câu trả lời chính xác. Bắt đầu từ chương dễ nhất và tăng dần độ khó.' };
  }
  if (delta !== null && delta > 0) {
    return { tone: 'good', title: 'Tiến bộ hơn lần trước!', text: `Bạn đã trả lời đúng nhiều hơn ${Math.abs(delta)}% so với lần trước. Cứ duy trì nhịp này.` };
  }
  if (weak.length) {
    return { tone: 'warn', title: `Cần ôn lại phần ${_historyShortChapter(weak[0].ch)}`, text: `Bạn còn yếu ở các câu hỏi về ${weak.slice(0, 2).map(w => _historyShortChapter(w.ch)).join(' và ')}. Hãy xem lại phần này.` };
  }
  if (pct < 70) {
    return { tone: 'info', title: 'Đã nắm được ý chính', text: 'Tiếp tục luyện các câu trung bình và khó để kéo điểm lên nhóm 7–8.' };
  }
  return { tone: 'good', title: 'Kiến thức đã khá vững', text: 'Đề tới bạn giữ được độ chính xác cao. Thử tăng số câu hoặc giảm thời gian làm bài.' };
}

function renderHistoryList(history) {
  const listEl = document.getElementById('history-list');
  const chronological = [...history].sort((a, b) => new Date(a.date) - new Date(b.date));
  const prevOf = new Map();
  chronological.forEach((row, i) => prevOf.set(row.id, chronological[i - 1] || null));

  const rows = [...history];
  if (_historySort === 'best') rows.sort((a, b) => (b.pct || 0) - (a.pct || 0));
  else if (_historySort === 'worst') rows.sort((a, b) => (a.pct || 0) - (b.pct || 0));
  else rows.sort((a, b) => new Date(b.date) - new Date(a.date));
  const newestId = [...history].sort((a, b) => new Date(b.date) - new Date(a.date))[0]?.id;

  listEl.innerHTML = rows.slice(0, _historyListLimit).map(entry => {
    const d = new Date(entry.date);
    const prev = prevOf.get(entry.id);
    const pct = entry.pct || 0;
    const delta = prev ? pct - (prev.pct || 0) : null;
    const advice = getHistoryAdvice(entry, prev);
    const chapters = Object.entries(entry.chapterStats || {})
      .filter(([, st]) => st?.t)
      .map(([ch, st]) => ({ ch, pct: Math.round(st.c / st.t * 100) }))
      .sort((a, b) => a.pct - b.pct);
    const chips = chapters.slice(0, 2);
    const isOpen = _historyOpenRows.has(entry.id);
    const diffLabels = { 1: 'Dễ', 2: 'Trung bình', 3: 'Khó' };

    return `
    <article class="hs-row${entry.id === newestId ? ' is-latest' : ''}${isOpen ? ' is-open' : ''}">
      <div class="hs-row-when">
        ${entry.id === newestId ? '<span class="hs-tag">Mới nhất</span>' : ''}
        <span class="hs-when-date"><i class="fa-regular fa-calendar" aria-hidden="true"></i> ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}</span>
        <span class="hs-when-time">${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</span>
        <span class="hs-when-dur"><i class="fa-regular fa-clock" aria-hidden="true"></i> ${_historyClock(entry.timeSpent)}</span>
      </div>

      <div class="hs-row-score">
        <span class="hs-ring is-${pct >= 50 ? 'good' : 'bad'}" style="--hs-pct:${pct}%"><b>${pct}%</b></span>
        <span class="hs-points"><strong class="${entry.isPassed ? 'is-good' : 'is-bad'}">${entry.score}/10</strong><span>${entry.correct}/${entry.total} câu đúng</span></span>
        <span class="hs-badge ${entry.isPassed ? 'is-pass' : 'is-fail'}">${entry.isPassed ? 'Đạt' : 'Chưa đạt'}</span>
        <span class="hs-delta ${delta === null ? 'is-flat' : delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : 'is-flat'}">
          <i class="fa-solid ${delta === null || delta === 0 ? 'fa-arrow-right' : delta > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}" aria-hidden="true"></i>
          <span><b>${delta === null ? 'Lần đầu' : delta === 0 ? 'Không đổi' : `${delta > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(delta)}%`}</b><em>So với lần trước</em></span>
        </span>
      </div>

      <button type="button" class="hs-coach is-${advice.tone}" aria-expanded="${isOpen}" onclick="toggleHistoryDetail(${entry.id})">
        <i class="hs-coach-icon ${advice.tone === 'good' ? 'fa-solid fa-arrow-trend-up' : advice.tone === 'info' ? 'fa-regular fa-circle-check' : 'fa-solid fa-lightbulb'}" aria-hidden="true"></i>
        <span class="hs-coach-copy">
          <strong>${advice.title}</strong>
          <span class="hs-coach-text">${advice.text}</span>
          ${chips.length ? `<span class="hs-coach-chips">${chips.map(c => `<i class="is-${_historyBand(c.pct)}">${_historyShortChapter(c.ch)}</i>`).join('')}${chapters.length > 2 ? `<i class="is-more">+${chapters.length - 2}</i>` : ''}</span>` : ''}
        </span>
        <i class="hs-coach-caret fa-solid fa-chevron-right" aria-hidden="true"></i>
      </button>

      ${isOpen ? `<div class="hs-detail">
        <div class="hs-detail-block">
          <h4>Theo chủ đề</h4>
          ${chapters.map(c => `<div class="hs-detail-row"><span>${_historyShortChapter(c.ch)}</span><span class="hs-detail-track"><i class="is-${_historyBand(c.pct)}" style="width:${c.pct}%"></i></span><b>${c.pct}%</b></div>`).join('') || '<p class="hs-chart-empty">Không có dữ liệu chủ đề.</p>'}
        </div>
        <div class="hs-detail-block">
          <h4>Theo độ khó</h4>
          ${[1, 2, 3].map(k => {
            const st = (entry.diffStats || {})[k];
            if (!st?.t) return '';
            const p = Math.round(st.c / st.t * 100);
            return `<div class="hs-detail-row"><span>${diffLabels[k]}</span><span class="hs-detail-track"><i class="is-${_historyBand(p)}" style="width:${p}%"></i></span><b>${st.c}/${st.t}</b></div>`;
          }).join('') || '<p class="hs-chart-empty">Không có dữ liệu độ khó.</p>'}
        </div>
        <div class="hs-detail-block">
          <h4>Cấu trúc đề</h4>
          <p class="hs-detail-text">${entry.total} câu · ${entry.meta?.ratioActual
            ? `Dễ ${entry.meta.ratioActual.easy}% · TB ${entry.meta.ratioActual.medium}% · Khó ${entry.meta.ratioActual.hard}%`
            : 'Không ghi nhận tỉ lệ độ khó'} · thời gian ${_historyClock(entry.timeSpent)}</p>
        </div>
      </div>` : ''}
    </article>`;
  }).join('') + (rows.length > _historyListLimit
    ? `<button type="button" class="hs-more" onclick="showMoreHistory()">Xem thêm ${Math.min(8, rows.length - _historyListLimit)} lần làm bài</button>`
    : '');
}

function showMoreHistory() {
  _historyListLimit += 8;
  renderHistoryList(getPersonalHistory());
}

function toggleHistoryDetail(id) {
  if (_historyOpenRows.has(id)) _historyOpenRows.delete(id);
  else _historyOpenRows.add(id);
  renderHistoryList(getPersonalHistory());
}

function setHistoryRange(value) {
  _historyRange = Number(value) || 7;
  const history = getPersonalHistory();
  if (!history.length) return;
  renderHistoryChart(history);
  renderHistoryStats(history);
}

function setHistorySort(value) {
  _historySort = value || 'newest';
  renderHistoryList(getPersonalHistory());
}

function toggleHistoryTopics() {
  _historyTopicsOpen = !_historyTopicsOpen;
  renderHistoryTopics(getPersonalHistory());
}


/* ════════════════════════════════════════════════════
   SETTINGS
════════════════════════════════════════════════════ */
function openSettings() {
  const settings = DB.getSettings();
  const panel = document.getElementById('settings-panel');
  const overlay = document.getElementById('settings-overlay');

  // Populate settings
  const apiInput = document.getElementById('settings-api-key');
  if (apiInput) apiInput.value = settings.apiKey || '';

  const themeToggle = document.getElementById('settings-theme');
  if (themeToggle) themeToggle.checked = document.documentElement.getAttribute('data-theme') === 'dark';

  panel.classList.add('open');
  overlay.classList.add('open');
}

function closeSettings() {
  document.getElementById('settings-panel').classList.remove('open');
  document.getElementById('settings-overlay').classList.remove('open');
}

function saveSettings() {
  const apiKey = document.getElementById('settings-api-key')?.value.trim() || '';
  const isDark = document.getElementById('settings-theme')?.checked || false;

  DB.saveSettings({ apiKey, theme: isDark ? 'dark' : 'light' });
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  updateThemeButton(isDark ? 'dark' : 'light');

  closeSettings();
  showToast('Đã lưu cài đặt!', 'success');
}

const AUTO_THEME_LIGHT_START = 6;
const AUTO_THEME_LIGHT_END = 17;

function resolveThemeChoice(choice, now = new Date()) {
  if (choice === 'dark' || choice === 'light') return choice;
  const hour = now.getHours();
  return hour >= AUTO_THEME_LIGHT_START && hour < AUTO_THEME_LIGHT_END ? 'light' : 'dark';
}

function applyTheme(choice) {
  const appliedTheme = resolveThemeChoice(choice);
  document.documentElement.setAttribute('data-theme', appliedTheme);
  updateThemeButton(appliedTheme);
  return appliedTheme;
}

function applyThemeChoice(choice, options = {}) {
  const normalized = ['light', 'dark', 'auto'].includes(choice) ? choice : 'light';
  if (options.persist !== false) DB.saveSettings({ theme: normalized });
  return applyTheme(normalized);
}

function syncAutoTheme() {
  if (DB.getSettings().theme !== 'auto') return;
  if (document.documentElement.getAttribute('data-theme') !== resolveThemeChoice('auto')) {
    applyTheme('auto');
  }
}

function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const newTheme = isDark ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', newTheme);
  DB.saveSettings({ theme: newTheme });
  updateThemeButton(newTheme);
}

function updateThemeButton(theme) {
  updateThemeMorphIcons(theme, { animate: document.documentElement.hasAttribute('data-theme') });
}

function togglePauseExam() {
  if (!State.exam.timer) return;
  const isPaused = State.exam.timer.togglePause();
  saveExamSession();
  const btn = document.getElementById('btn-pause');
  if (btn) {
    btn.classList.toggle('is-paused', isPaused);
    btn.innerHTML = isPaused
      ? '<i class="fa-solid fa-play"></i> Tiếp tục'
      : '<i class="fa-solid fa-pause"></i> Tạm dừng';
  }
}

/* ════════════════════════════════════════════════════
   MODALS
════════════════════════════════════════════════════ */
function openModal(id) {
  document.getElementById(id)?.classList.add('open');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

/* ════════════════════════════════════════════════════
   TOAST SYSTEM
════════════════════════════════════════════════════ */
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  const icons = { success: '✓', error: '✕', info: 'ℹ', warning: '⚠' };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ'}</span><span>${message}</span>`;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/* ════════════════════════════════════════════════════
   HELPERS
════════════════════════════════════════════════════ */

/* ─── Subject Selector ─── */
const EXAM_COUNT_LABELS = {
  '50': ['50 câu (Tiêu chuẩn)', '50 câu'],
  '60': ['60 câu', '60 câu'],
  '40': ['40 câu', '40 câu'],
  '30': ['30 câu', '30 câu']
};

function syncExamCountLabels() {
  const select = document.getElementById('exam-question-count');
  if (!select) return;
  const short = window.matchMedia('(max-width: 900px)').matches;
  Array.from(select.options).forEach(opt => {
    const labels = EXAM_COUNT_LABELS[opt.value];
    if (!labels) return;
    const next = short ? labels[1] : labels[0];
    if (opt.textContent !== next) opt.textContent = next;
  });
}

function applyBankSubjectScope(subjectId) {
  const select = document.getElementById('bank-filter-subject');
  if (!select || !subjectId) return;
  const hasOption = Array.from(select.options).some(option => option.value === subjectId);
  if (!hasOption) return;
  State.bank.filterSubject = subjectId;
  State.bank.page = 1;
  select.value = subjectId;
}

function applySubjectSelection(subjectId) {
  closeChapterPracticeForScopeChange(subjectId);
  DB.setActiveSubject(subjectId);
  State.bank.filterSubject = subjectId;
  const bankSubjectSelect = document.getElementById('bank-filter-subject');
  if (bankSubjectSelect) bankSubjectSelect.value = subjectId;
  updateSubjectBanner(subjectId);
  updateBankCount();
  // Re-render active tab if needed
  if (State.currentTab === 'bank-tab') renderBankList();
  if (State.currentTab === 'history-tab') void renderSpacedReviewOverview();
  refreshChapterReviewSetup();
  refreshExamPicker(true);
  NavController.syncTabUrl(State.currentTab || 'exam-tab', { replace: true });
}

function initSubjectSelector() {
  const select = document.getElementById('global-subject-select');
  if (!select) return;

  // Build grouped options by block
  const blockOrder = ['CS_NGANH', 'DC_CHUNG', 'DC_TUCHON', 'GDQP'];
  const blockLabels = {
    CS_NGANH: '🧪 Cơ sở ngành',
    DC_CHUNG: '📚 Đại cương bắt buộc',
    DC_TUCHON: '💡 Đại cương tự chọn',
    GDQP: '🎖️ Quốc phòng & An ninh'
  };

  select.innerHTML = '';
  const bankSubjectSelect = document.getElementById('bank-filter-subject');
  if (bankSubjectSelect) {
    bankSubjectSelect.innerHTML = '<option value="">Tất cả môn học</option>';
  }
  for (const blockId of blockOrder) {
    const subjects = getSubjectsByBlock(blockId);
    if (subjects.length === 0) continue;
    const group = document.createElement('optgroup');
    group.label = blockLabels[blockId] || blockId;
    subjects.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.code} · ${s.name}`;
      group.appendChild(opt);
    });
    select.appendChild(group);
    if (bankSubjectSelect) {
      const bankGroup = document.createElement('optgroup');
      bankGroup.label = group.label;
      subjects.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `${s.code} · ${s.name}`;
        bankGroup.appendChild(opt);
      });
      bankSubjectSelect.appendChild(bankGroup);
    }
  }
  if (bankSubjectSelect) bankSubjectSelect.value = State.bank.filterSubject || '';

  // Restore saved subject
  const saved = DB.getActiveSubject();
  if (saved) select.value = saved;

  // Mobile exam-setup picker mirrors the toolbar dropdown
  const mobileSelect = document.getElementById('exam-subject-select-mobile');
  if (mobileSelect) {
    mobileSelect.innerHTML = select.innerHTML;
    if (saved) mobileSelect.value = saved;
    if (!mobileSelect.dataset.bound) {
      mobileSelect.dataset.bound = '1';
      mobileSelect.addEventListener('change', () => {
        if (mobileSelect.value) applySubjectSelection(mobileSelect.value);
      });
    }
  }

  // Mobile chapter-review picker mirrors the toolbar dropdown
  const reviewMobileSelect = document.getElementById('review-subject-select-mobile');
  if (reviewMobileSelect) {
    reviewMobileSelect.innerHTML = select.innerHTML;
    if (saved) reviewMobileSelect.value = saved;
    if (!reviewMobileSelect.dataset.bound) {
      reviewMobileSelect.dataset.bound = '1';
      reviewMobileSelect.addEventListener('change', () => {
        if (reviewMobileSelect.value) applySubjectSelection(reviewMobileSelect.value);
      });
    }
  }

  // On change
  select.addEventListener('change', () => {
    if (select.value) applySubjectSelection(select.value);
  });

  syncExamCountLabels();
  if (!window.__examCountLabelQuery) {
    window.__examCountLabelQuery = window.matchMedia('(max-width: 900px)');
    window.__examCountLabelQuery.addEventListener?.('change', syncExamCountLabels);
  }

  // Init banner
  updateSubjectBanner(saved);
  syncStudyToolbar();
  syncBankDropdownLabels();
  refreshExamPicker();
}

function syncStudyToolbar() {
  const modeSelect = document.getElementById('study-mode-select');
  const difficultySelect = document.getElementById('study-difficulty-select');
  const countSelect = document.getElementById('study-count-select');
  const countControl = countSelect?.closest('.study-toolbar-control');
  const difficultyControl = difficultySelect?.closest('.study-toolbar-control');
  const bankDifficulty = document.getElementById('bank-filter-diff');

  if (modeSelect) modeSelect.value = State.currentTab;
  const isChapterReview = State.currentTab === 'review-tab';
  countControl?.classList.toggle('hidden', isChapterReview);
  difficultyControl?.classList.toggle('hidden', isChapterReview);
  if (difficultySelect) difficultySelect.value = State.practice.selectedDifficulty ? String(State.practice.selectedDifficulty) : 'custom';
  if (bankDifficulty) {
    bankDifficulty.value = String(State.practice.selectedDifficulty);
    State.bank.filterDiff = State.practice.selectedDifficulty;
  }
  if (countSelect && countControl) {
    const isExam = State.currentTab === 'exam-tab';
    const isSource = State.currentTab === 'source-tab';
    const counts = isSource
      ? [['10', '10 câu'], ['20', '20 câu'], ['30', '30 câu'], ['50', '50 câu']]
      : [['50', '50 câu'], ['60', '60 câu'], ['40', '40 câu'], ['30', '30 câu']];
    const currentCount = isSource
      ? (document.getElementById('generate-count')?.value || '50')
      : (document.getElementById('exam-question-count')?.value || '50');

    countSelect.replaceChildren(...counts.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    countSelect.value = currentCount;
    countControl.classList.toggle('is-disabled', !(isExam || isSource));
    countSelect.disabled = !(isExam || isSource);
  }

  refreshStudyToolbarSelects();
}

function onStudyToolbarCountChange(value) {
  if (State.currentTab === 'source-tab') {
    const generateCount = document.getElementById('generate-count');
    if (generateCount) generateCount.value = value;
    return;
  }
  const examCount = document.getElementById('exam-question-count');
  if (examCount) examCount.value = value;
  if (typeof updateExamDuration === 'function') updateExamDuration();
}

function onStudyToolbarDifficultyChange(value) {
  // Nếu chọn preset (easy/medium/hard), cập nhật diffRatio
  if (value === 'custom' || value === '1' || value === '2' || value === '3') {
    const settings = DB.getSettings();
    
    // Map preset to difficulty ratio
    const presets = {
      'custom': null, // Giữ nguyên tỷ lệ hiện tại (user tự kéo)
      '1': { easy: 0.6, medium: 0.3, hard: 0.1 },    // Dễ: 60% dễ, 30% TB, 10% khó
      '2': { easy: 0.4, medium: 0.4, hard: 0.2 },    // TB: 40% dễ, 40% TB, 20% khó
      '3': { easy: 0.2, medium: 0.3, hard: 0.5 }     // Khó: 20% dễ, 30% TB, 50% khó
    };
    
    if (value !== 'custom' && presets[value]) {
      settings.diffRatio = presets[value];
      DB.saveSettings(settings);
      
      // Cập nhật UI
      const easy = Math.round(presets[value].easy * 100);
      const medium = Math.round(presets[value].medium * 100);
      const hard = Math.round(presets[value].hard * 100);
      updateDifficultyUI(easy, medium, hard);
    }
  }
  
  State.practice.selectedDifficulty = value === 'custom' ? 0 : Number(value);
  const bankDifficulty = document.getElementById('bank-filter-diff');
  if (bankDifficulty) bankDifficulty.value = String(State.practice.selectedDifficulty);
  State.bank.filterDiff = State.practice.selectedDifficulty;
  if (State.currentTab === 'bank-tab') onBankFilter();
}

function updateSubjectBanner(subjectId) {
  const subject = getSubjectById(subjectId);
  const codeEl = document.getElementById('active-subject-code');
  const nameEl = document.getElementById('active-subject-name');
  const creditsEl = document.getElementById('active-subject-credits');
  if (codeEl) codeEl.textContent = subject.code;
  if (nameEl) nameEl.textContent = subject.name;
  if (creditsEl) creditsEl.textContent = `(${subject.credits} Tín chỉ)`;
  // Đổi môn đang chọn (dropdown, route, CERA) thì bộ nhớ môn của CERA đi theo.
  rememberCeraSubject(subjectId);

  // Sync global select in case banner was changed from block filter
  const select = document.getElementById('global-subject-select');
  if (select && select.value !== subjectId) select.value = subjectId;
  const mobileSelect = document.getElementById('exam-subject-select-mobile');
  if (mobileSelect && mobileSelect.value !== subjectId) mobileSelect.value = subjectId;
  const reviewMobileSelect = document.getElementById('review-subject-select-mobile');
  if (reviewMobileSelect && reviewMobileSelect.value !== subjectId) reviewMobileSelect.value = subjectId;
  refreshStudyToolbarSelects();
  refreshExamPicker(true);
}

function onBlockFilterChange(blockId) {
  // Filter the global subject dropdown by the chosen block
  const select = document.getElementById('global-subject-select');
  if (!select) return;
  const subjects = getSubjectsByBlock(blockId);
  if (subjects.length === 0) return;
  // Select first subject of the block and apply
  const firstId = subjects[0].id;
  select.value = firstId;
  closeChapterPracticeForScopeChange(firstId);
  DB.setActiveSubject(firstId);
  updateSubjectBanner(firstId);
  updateBankCount();
  if (State.currentTab === 'bank-tab') renderBankList();
  if (State.currentTab === 'history-tab') void renderSpacedReviewOverview();
}

function updateBankCount() {
  const activeSubjectId = DB.getActiveSubject();
  const stats = DB.getBankStats(activeSubjectId);
  const el = document.getElementById('header-bank-count');
  if (el) el.textContent = stats.total;
}

function updateDifficultyBar(id, ratioActual) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = `
    <div class="diff-bar-easy" style="flex:${ratioActual.easy};" title="Dễ: ${ratioActual.easy}%"></div>
    <div class="diff-bar-medium" style="flex:${ratioActual.medium};" title="Trung bình: ${ratioActual.medium}%"></div>
    <div class="diff-bar-hard" style="flex:${ratioActual.hard};" title="Khó: ${ratioActual.hard}%"></div>`;
}

/**
 * Kéo thanh màu để điều chỉnh độ khó (chuột, cảm ứng, bút stylus)
 */
function initDraggableDifficultyBar(barId = 'exam-start-diff-bar', onRatio = null) {
  const bar = document.getElementById(barId);
  if (!bar) return;
  const emitRatio = onRatio || updateDifficultyUI;

  const readRatio = () => ({
    easy: parseFloat(bar.querySelector('.diff-bar-easy').style.flex) || 50,
    medium: parseFloat(bar.querySelector('.diff-bar-medium').style.flex) || 30,
    hard: parseFloat(bar.querySelector('.diff-bar-hard').style.flex) || 20
  });

  const applyRatio = (clientX) => {
    const barRect = bar.getBoundingClientRect();
    if (!barRect.width) return;
    const percentage = Math.max(0, Math.min(100, ((clientX - barRect.left) / barRect.width) * 100));
    const { easy, medium, hard } = readRatio();

    let newEasy = easy, newMedium = medium, newHard = hard;

    if (dragTarget.dataset.difficulty === 'easy') {
      newEasy = Math.max(10, Math.min(80, percentage));
      const scale = (100 - newEasy) / (medium + hard);
      newMedium = Math.round(medium * scale);
      newHard = 100 - newEasy - newMedium;
    } else if (dragTarget.dataset.difficulty === 'medium') {
      newMedium = Math.max(10, Math.min(80, percentage - easy));
      newHard = 100 - easy - newMedium;
      if (newHard < 10) {
        newHard = 10;
        newMedium = 100 - easy - newHard;
      }
    }

    emitRatio(Math.round(newEasy), Math.round(newMedium), Math.round(newHard));
  };

  // Trên điện thoại ngón tay khó bám đúng nút 18px: chạm đâu cũng kéo nút biên gần nhất
  const nearestSegment = (clientX, barRect) => {
    const { easy, medium } = readRatio();
    const easyEdge = barRect.left + (easy / 100) * barRect.width;
    const mediumEdge = barRect.left + ((easy + medium) / 100) * barRect.width;
    return Math.abs(clientX - easyEdge) <= Math.abs(clientX - mediumEdge)
      ? bar.querySelector('.diff-bar-easy')
      : bar.querySelector('.diff-bar-medium');
  };

  // Ngưỡng px: phân biệt "kéo ngang" với "chạm/vuốt dọc để cuộn trang"
  const DRAG_SLOP = 4;
  const SCROLL_SLOP = 10;
  let pending = null;
  let dragTarget = null;
  let activePointerId = null;

  bar.addEventListener('pointerdown', (event) => {
    const barRect = bar.getBoundingClientRect();
    if (!barRect.width) return;
    const handle = event.target.closest('.diff-bar-handle');
    const target = handle ? handle.parentElement : nearestSegment(event.clientX, barRect);
    if (!target) return;
    pending = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, target };
    if (bar.setPointerCapture) bar.setPointerCapture(event.pointerId);
  });

  bar.addEventListener('pointermove', (event) => {
    if (!pending || event.pointerId !== pending.pointerId) return;
    const dx = event.clientX - pending.startX;
    const dy = event.clientY - pending.startY;

    if (!dragTarget) {
      if (Math.abs(dy) > SCROLL_SLOP && Math.abs(dy) > Math.abs(dx)) {
        pending = null;
        return;
      }
      if (Math.abs(dx) < DRAG_SLOP) return;
      dragTarget = pending.target;
      activePointerId = pending.pointerId;
      bar.classList.add('is-dragging');
    }
    applyRatio(event.clientX);
  });

  const stopDrag = (event) => {
    if (event && event.pointerId !== (activePointerId || pending?.pointerId)) return;
    const wasDragging = Boolean(dragTarget);
    pending = null;
    dragTarget = null;
    activePointerId = null;
    bar.classList.remove('is-dragging');
    if (!wasDragging) return;

    const { easy, medium, hard } = readRatio();
    const settings = DB.getSettings();
    settings.diffRatio = {
      easy: easy / 100,
      medium: medium / 100,
      hard: hard / 100
    };
    DB.saveSettings(settings);

    // Chuyển dropdown về "Tùy chọn" khi user kéo tay
    const diffSelect = document.getElementById('study-difficulty-select');
    if (diffSelect) diffSelect.value = 'custom';
  };

  bar.addEventListener('pointerup', stopDrag);
  bar.addEventListener('pointercancel', stopDrag);
}

function updateDifficultyUI(easy, medium, hard) {
  const bar = document.getElementById('exam-start-diff-bar');
  if (!bar) return;
  
  bar.querySelector('.diff-bar-easy').style.flex = easy;
  bar.querySelector('.diff-bar-medium').style.flex = medium;
  bar.querySelector('.diff-bar-hard').style.flex = hard;
  
  document.getElementById('diff-easy-pct').textContent = easy;
  document.getElementById('diff-medium-pct').textContent = medium;
  document.getElementById('diff-hard-pct').textContent = hard;
}

/**
 * Load difficulty ratio từ settings vào UI
 */
function loadDifficultyRatioUI() {
  const settings = DB.getSettings();
  const ratio = settings.diffRatio || { easy: 0.5, medium: 0.3, hard: 0.2 };
  
  const easy = Math.round(ratio.easy * 100);
  const medium = Math.round(ratio.medium * 100);
  const hard = Math.round(ratio.hard * 100);
  
  updateDifficultyUI(easy, medium, hard);
}

// Init khi trang load
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    loadDifficultyRatioUI();
    initDraggableDifficultyBar();
    initDraggableDifficultyBar('review-diff-bar', applyChapterReviewRatio);
  });
}

function getDiffLabel(diff) {
  return { 1: 'Dễ', 2: 'Trung Bình', 3: 'Khó' }[diff] || 'Dễ';
}

function getDiffClass(diff) {
  return { 1: 'easy', 2: 'medium', 3: 'hard' }[diff] || 'easy';
}

function show(el) {
  const e = typeof el === 'string' ? document.getElementById(el) : el;
  if (e) e.classList.remove('hidden');
}

function hide(el) {
  const e = typeof el === 'string' ? document.getElementById(el) : el;
  if (e) e.classList.add('hidden');
}

function _formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  } catch { return iso; }
}

/** 
 * Sinh gợi ý ôn tập dựa trên các câu hỏi làm sai (Rule-based)
 */
function _generateMistakeHints(wrongQuestions) {
  const chapterMistakes = {};
  const keywords = {
    'HACCP': 'Hệ thống HACCP (Các nguyên tắc, các bước triển khai)',
    'ISO': 'Hệ thống tiêu chuẩn ISO 9001 và ISO 22000',
    'GMP': 'Thực hành sản xuất tốt GMP (Thiết kế nhà xưởng, điều kiện sản xuất)',
    'SSOP': 'Quy trình vệ sinh tiêu chuẩn SSOP',
    'Luật': 'Luật An toàn Thực phẩm và Nghị định 15/2018/NĐ-CP',
    'Nghị định': 'Các Nghị định quản lý ATTP, ghi nhãn và xử phạt vi phạm',
    'Nấm mốc': 'Độc tố nấm mốc (Mycotoxin, Aflatoxin)',
    'Vi khuẩn': 'Mối nguy sinh học (Các loại vi khuẩn gây ngộ độc)',
    'Dị ứng': 'Mối nguy dị ứng thực phẩm (Allergen)',
    'Hóa học': 'Mối nguy hóa học (Phụ gia cấm, dư lượng hóa chất)',
    'Vật lý': 'Mối nguy vật lý và biện pháp kiểm soát (Máy dò kim loại)'
  };
  
  const hintsSet = new Set();
  
  wrongQuestions.forEach(q => {
    // Đếm lỗi theo chương
    chapterMistakes[q.chapter] = (chapterMistakes[q.chapter] || 0) + 1;
    
    // Tìm keyword trong câu hỏi và giải thích
    const textToSearch = (q.q + " " + (q.exp || '')).toLowerCase();
    
    for (const [kw, hint] of Object.entries(keywords)) {
      if (textToSearch.includes(kw.toLowerCase())) {
        hintsSet.add(hint);
      }
    }
  });
  
  const results = [];
  const hintSubjectId = DB.getActiveSubject();
  
  // Gợi ý theo chương (nếu sai > 2 câu trong 1 chương)
  for (const [ch, count] of Object.entries(chapterMistakes)) {
    if (count >= 2) {
      results.push(`<strong>Chương ${escapeHtml(ch)}:</strong> Bạn đã sai ${count} câu. Cần ôn tập lại toàn bộ kiến thức nền tảng của ${getChapterLabel(ch, hintSubjectId === 'ALL' ? null : hintSubjectId)}.`);
    }
  }
  
  // Gợi ý theo chủ đề chuyên sâu
  if (hintsSet.size > 0) {
    let kwStr = Array.from(hintsSet).map(h => `<span style="color:var(--primary);font-weight:600;">${h}</span>`).join('; ');
    results.push(`<strong>Chủ đề chuyên sâu cần đọc lại:</strong> ${kwStr}.`);
  }
  
  // Fallback nếu không bắt được rule nào
  if (results.length === 0) {
    results.push('Hãy xem lại chi tiết giải thích của từng câu sai ở bên dưới để khắc phục.');
  }
  
  return results;
}

/* ════════════════════════════════════════════════════
   CERA CHATBOT UI CONTROLLER
════════════════════════════════════════════════════ */
let _ceraHistory = [];
let _ceraReviewContext = null;
let _ceraChatSession = 0;
let _ceraActiveChat = null;

function isCeraChatSessionActive(session) {
  return session === _ceraChatSession;
}

function invalidateCeraActiveChat() {
  _ceraChatSession += 1;
  const active = _ceraActiveChat;
  _ceraActiveChat = null;
  setCeraWorkingMascot(false, { immediate: true });
  if (!active) return _ceraChatSession;
  try { active.clearStatusTimers?.(); } catch { /* noop */ }
  try {
    if (active.controller && !active.controller.signal.aborted) active.controller.abort();
  } catch { /* noop */ }
  try { active.typingMacro?.destroy?.(); } catch { /* noop */ }
  try { active.typingMsg?.remove?.(); } catch { /* noop */ }
  const sendBtn = active.sendBtn || document.getElementById('cera-send-btn');
  if (sendBtn) sendBtn.disabled = false;
  const statusText = active.statusText || document.getElementById('cera-status-text');
  if (statusText) statusText.innerHTML = '<span class="cera-dot"></span>Sẵn sàng hỗ trợ bạn';
  return _ceraChatSession;
}

function resetCeraChatView({ notice = '' } = {}) {
  _ceraHistory = [];
  const msgContainer = document.getElementById('cera-messages');
  if (msgContainer) {
    const message = notice || 'Hế lô cậu! Tớ là <strong>FTECA</strong> — bạn đồng hành Ngành Công nghệ Thực phẩm đây! ✨ Cần tám chuyện hay hỏi bài gì cứ nhắn tớ nha~ 🪷';
    msgContainer.innerHTML = `
      <div class="cera-msg cera-msg-bot">
        <div class="cera-msg-avatar"><span class="cera-mascot-badge" role="img" aria-label="FTECA"></span></div>
        <div class="cera-msg-bubble">
          <p>${message}</p>
        </div>
      </div>`;
  }
}

function isCeraMobileDisabled() {
  return window.matchMedia('(max-width: 860px)').matches;
}

window.matchMedia('(max-width: 860px)').addEventListener('change', event => {
  if (!event.matches) return;
  const panel = document.getElementById('cera-panel');
  if (panel?.classList.contains('is-open')) {
    invalidateCeraActiveChat();
    toggleCeraChat();
  }
  closeCeraWelcome();
});

function toggleCeraChat() {
  if (isCeraMobileDisabled() && !document.getElementById('cera-panel')?.classList.contains('is-open')) return false;
  const panel = document.getElementById('cera-panel');
  const fab = document.getElementById('cera-fab');
  const badge = document.getElementById('cera-badge');
  if (!panel || !fab) return false;

  // Nếu người dùng vừa thực hiện hành động Kéo-Thả (Drag) FAB thì không toggle mở panel
  if (fab.dataset.dragged === 'true') return false;

  const isOpen = panel.classList.toggle('is-open');
panel.classList.toggle('is-quick-view', !isOpen);
  panel.classList.remove('is-quick-input-visible');
  fab.classList.toggle('is-open', isOpen);
  panel.setAttribute('aria-hidden', !isOpen);
  if (badge) badge.style.display = 'none';

  if (isOpen) {
    closeCeraWelcome();
    document.getElementById('cera-input')?.focus();
    updateCeraContextUI();
  } else {
    showCeraIdleMascot({ withCard: false });
  }
  return true;
}

/* ════════════════════════════════════════════════════
   CERA WELCOME CARD (thông báo giới thiệu tách riêng)
   - Mascot + trang trí luôn giữ nguyên khi chưa vào chat
   - Card tự tắt sau 10s hoặc khi bấm ×, mascot vẫn còn
════════════════════════════════════════════════════ */
let _ceraCardTimer = null;

function showCeraWelcomeCard() {
  const welcome = document.getElementById('cera-welcome');
  if (!welcome) return;
  welcome.classList.remove('is-card-hidden');
  clearTimeout(_ceraCardTimer);
  _ceraCardTimer = setTimeout(dismissCeraWelcomeCard, 10000);
}

function dismissCeraWelcomeCard() {
  const welcome = document.getElementById('cera-welcome');
  if (!welcome) return;
  welcome.classList.add('is-card-hidden');
  clearTimeout(_ceraCardTimer);
  _ceraCardTimer = null;
}

function showCeraIdleMascot({ withCard = false } = {}) {
  if (isCeraMobileDisabled()) return;
  const welcome = document.getElementById('cera-welcome');
  const fab = document.getElementById('cera-fab');
  if (!welcome || !fab) return;
  welcome.classList.add('is-open');
  welcome.setAttribute('aria-hidden', 'false');
  fab.classList.add('is-welcome-open');
  fab.setAttribute('aria-expanded', 'false');
  if (withCard) showCeraWelcomeCard();
  else dismissCeraWelcomeCard();
}

function openCeraWelcome() {
  showCeraIdleMascot({ withCard: true });
}

function closeCeraWelcome() {
  const welcome = document.getElementById('cera-welcome');
  const fab = document.getElementById('cera-fab');
  clearTimeout(_ceraCardTimer);
  _ceraCardTimer = null;
  if (welcome) {
    welcome.classList.remove('is-open');
    welcome.setAttribute('aria-hidden', 'true');
  }
  if (fab) {
    fab.classList.remove('is-welcome-open');
    fab.setAttribute('aria-expanded', 'false');
  }
}

function openCeraChatPanel() {
  if (isCeraMobileDisabled()) return;
  const panel = document.getElementById('cera-panel');
  if (!panel) return;
  closeCeraWelcome();
  if (!panel.classList.contains('is-open')) toggleCeraChat();
  document.getElementById('cera-input')?.focus();
}

function openCeraChatWithMenu() {
  if (isCeraMobileDisabled()) return;
  openCeraChatPanel();
  document.getElementById('cera-menu-dropdown')?.classList.add('show');
}

function ceraQuickAction(kind) {
  if (isCeraMobileDisabled()) return;
  openCeraChatPanel();
  const input = document.getElementById('cera-input');
  if (!input) return;
  if (kind === 'study') {
    input.value = 'Gợi ý cho mình cách ôn tập hiệu quả các môn ngành Công nghệ Thực phẩm nhé!';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    ceraSend();
  } else if (kind === 'ask') {
    input.placeholder = 'Nhập câu hỏi bài tập của bạn...';
    input.focus();
  } else {
    input.focus();
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.getElementById('cera-welcome')?.classList.contains('is-open')) {
    dismissCeraWelcomeCard();
  }
});

function toggleCeraMenu(e) {
  if (e) e.stopPropagation();
  const dropdown = document.getElementById('cera-menu-dropdown');
  if (dropdown) dropdown.classList.toggle('show');
}

function hideCeraMenu() {
  const dropdown = document.getElementById('cera-menu-dropdown');
  if (dropdown) dropdown.classList.remove('show');
}

function toggleCeraExpand() {
  const panel = document.getElementById('cera-panel');
  const icon = document.getElementById('cera-expand-icon');
  const text = document.getElementById('cera-expand-text');
  if (!panel) return;

  const isExpanded = panel.classList.toggle('expanded');
  if (icon) {
    icon.className = isExpanded ? 'fa-solid fa-compress' : 'fa-solid fa-expand';
  }
  if (text) {
    text.textContent = isExpanded ? 'Thu nhỏ màn hình' : 'Toàn màn hình';
  }
}

// Đóng menu khi click ra ngoài
document.addEventListener('click', (e) => {
  if (!e.target.closest('.cera-menu-dropdown-wrap')) {
    hideCeraMenu();
  }
});

/* ════════════════════════════════════════════════════
   DRAGGABLE CERA CHATBOT (KÉO-THẢ BẤT KỲ ĐÂU MÀN HÌNH)
════════════════════════════════════════════════════ */
function initCeraQuickView(fab, panel) {
  if (!fab || !panel) return;
  const inputWrap = panel.querySelector('.cera-input-wrap');
  const messages = panel.querySelector('.cera-messages');
  const welcomeMascot = document.querySelector('.cera-welcome-mascot');
  const welcome = welcomeMascot?.closest('.cera-welcome');
  if (!inputWrap || !messages) return;
  panel.classList.add('is-quick-view');
  const position = () => {
    const anchor = welcomeMascot?.closest('.cera-welcome.is-open') ? welcomeMascot : fab;
    let rect = anchor.getBoundingClientRect();
    if (anchor === welcomeMascot && welcome) {
      const base = welcome.getBoundingClientRect();
      const lift = Math.max(0, Math.min(64, base.top - 8));
      welcome.style.setProperty('--cera-hover-lift', lift + 'px');
      // Dùng tọa độ gốc để thanh nhập không chạy theo từng khung chuyển động.
      rect = {
        left: base.left + welcomeMascot.offsetLeft,
        right: base.left + welcomeMascot.offsetLeft + welcomeMascot.offsetWidth,
        top: base.top + welcomeMascot.offsetTop - lift,
        bottom: base.top + welcomeMascot.offsetTop + welcomeMascot.offsetHeight - lift
      };
    }
    const width = Math.min(340, window.innerWidth - 24);
    const x = Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width));
    panel.style.setProperty('--cera-quick-x', x + 'px');
    panel.style.setProperty('--cera-quick-width', width + 'px');
    panel.style.setProperty('--cera-quick-top', Math.min(window.innerHeight - 62, rect.bottom + 5) + 'px');
    panel.style.setProperty('--cera-quick-bottom', Math.max(12, window.innerHeight - rect.top + 8) + 'px');
  };
  const show = () => {
    if (panel.classList.contains('is-open')) return;
    welcome?.classList.add('is-quick-raised');
    position();
    panel.classList.add('is-quick-input-visible');
    panel.setAttribute('aria-hidden', 'false');
  };
  const hide = () => {
    if (panel.classList.contains('is-open')) return;
    panel.classList.remove('is-quick-input-visible');
    welcome?.classList.remove('is-quick-raised');
    if (inputWrap.contains(document.activeElement)) document.activeElement.blur();
    panel.setAttribute('aria-hidden', 'true');
  };
  const toggle = () => {
    if (panel.classList.contains('is-open')) return;
    if (panel.classList.contains('is-quick-input-visible')) {
      hide();
      return;
    }
    show();
    panel.querySelector('#cera-input')?.focus();
  };
  fab.addEventListener('cera:quick-focus', toggle);
  welcomeMascot?.addEventListener('cera:quick-focus', toggle);
  welcomeMascot?.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggle();
  });
  document.addEventListener('click', event => {
    if (fab.contains(event.target) || welcomeMascot?.contains(event.target) ||
        inputWrap.contains(event.target) || messages.contains(event.target) ||
        event.target.closest('.cera-image-preview-container')) return;
    hide();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.classList.contains('is-quick-input-visible')) hide();
  });
  window.addEventListener('resize', position);
  window.addEventListener('pointermove', event => {
    if (event.buttons) requestAnimationFrame(position);
  }, { passive: true });
  const updateReply = () => {
    const items = [...messages.querySelectorAll('.cera-msg')];
    items.forEach(item => item.classList.remove('is-quick-reply'));
    const lastUser = items.findLastIndex(item => item.classList.contains('cera-msg-user'));
    const last = items.at(-1);
    const hasReply = lastUser >= 0 && last && items.indexOf(last) > lastUser && last.classList.contains('cera-msg-bot');
    if (hasReply) last.classList.add('is-quick-reply');
    panel.classList.toggle('has-quick-reply', Boolean(hasReply));
    if (hasReply && panel.classList.contains('is-quick-input-visible')) {
      position();
      panel.setAttribute('aria-hidden', 'false');
    }
  };
  new MutationObserver(updateReply).observe(messages, { childList: true });
  position();
}

function initDraggableCera() {
  const fab = document.getElementById('cera-fab');
  const panel = document.getElementById('cera-panel');
  const header = document.querySelector('.cera-header');
  initCeraQuickView(fab, panel);

  if (fab) {
    let dragMoved = false;

    // Drag logic cho FAB
    makeDraggable(fab, fab, (moved) => { dragMoved = moved; });

    // Click chỉ toggle nếu KHÔNG kéo
    fab.addEventListener('click', () => {
      if (!dragMoved) {
        fab.dispatchEvent(new CustomEvent('cera:quick-focus'));
        fab.dispatchEvent(new CustomEvent('cera:boop'));
      }
    });
  }

  // Drag cả panel qua header
  if (panel && header) makeDraggable(panel, header, () => {});

  // Kéo-thả mascot lớn + trang trí tới vị trí bất kỳ
  const welcome = document.getElementById('cera-welcome');
  const welcomeMascot = document.querySelector('.cera-welcome-mascot');
  if (welcome && welcomeMascot) {
    // Tư thế giữ/kéo: chọn ngẫu nhiên 1 trong 3 hàng ngang của sprite chibi
    const dragLayer = welcomeMascot.querySelector('.cera-drag-layer');
    let dragRow = 1;
    let dragCol = 1;
    let prevDx = 0;
    let smoothVx = 0;
    let glideTimer = null;
    const setDragPose = (row, col) => {
      dragRow = row;
      dragCol = col;
      if (dragLayer) dragLayer.style.backgroundPosition = `${col * 50}% ${row * 50}%`;
    };
    const clearGlide = () => {
      clearTimeout(glideTimer);
      glideTimer = null;
      welcome.classList.remove('is-gliding', 'is-gliding-left', 'is-gliding-right');
      welcome.style.setProperty('--cera-drag-lean', '0deg');
      welcome.style.setProperty('--cera-drag-skew', '0deg');
      welcome.style.setProperty('--cera-drag-lift', '0px');
    };
    const resetDragEffect = () => {
      welcome.classList.remove('is-dragging');
      clearGlide();
    };
    const startDragEffect = () => {
      prevDx = 0;
      smoothVx = 0;
      setDragPose(Math.floor(Math.random() * 3), 1);
      welcome.classList.add('is-dragging');
    };
    window.addEventListener('pointerup', resetDragEffect);
    window.addEventListener('pointercancel', resetDragEffect);
    window.addEventListener('blur', resetDragEffect);

    makeDraggable(welcome, welcomeMascot, (moved, held) => {
      resetDragEffect();
      if (!moved && !held) return;
      welcome.dataset.dragged = 'true';
      setTimeout(() => {
        if (welcome.dataset.dragged === 'true') welcome.dataset.dragged = 'false';
      }, 180);
    }, ({ dx }) => {
      // Kéo sang trái → cột trái, sang phải → cột phải, giữ yên → cột giữa
      let col = 1;
      if (dx < -12) col = 0;
      else if (dx > 12) col = 2;
      if (col !== dragCol) setDragPose(dragRow, col);

      // Hiệu ứng lướt: nghiêng người + vệt gió theo hướng đang di chuyển
      const deltaX = dx - prevDx;
      prevDx = dx;
      smoothVx = Math.abs(deltaX) > 0.5 ? smoothVx * 0.5 + deltaX * 0.5 : smoothVx * 0.7;
      const speed = Math.abs(smoothVx);
      if (speed > 1.2) {
        const goingRight = smoothVx > 0;
        const strength = Math.min(1, speed / 9);
        welcome.classList.add('is-gliding');
        welcome.classList.toggle('is-gliding-right', goingRight);
        welcome.classList.toggle('is-gliding-left', !goingRight);
        welcome.style.setProperty('--cera-drag-lean', `${(goingRight ? 1 : -1) * (2 + strength * 5)}deg`);
        welcome.style.setProperty('--cera-drag-skew', `${(goingRight ? -1 : 1) * strength * 4}deg`);
        welcome.style.setProperty('--cera-drag-lift', `${-strength * 3}px`);
      } else if (welcome.classList.contains('is-gliding')) {
        clearGlide();
      }
      clearTimeout(glideTimer);
      glideTimer = setTimeout(clearGlide, 130);
    }, { holdMs: 320, onStart: startDragEffect });
  }
}

function makeDraggable(el, handle, onEndCallback, onMoveCallback, { holdMs = 0, onStart } = {}) {
  let isPressed = false;
  let isDragging = false;
  let held = false;
  let cancelled = false;
  let holdTimer;
  let previousTransition;
  let hasMoved = false;
  let startX, startY, initLeft, initTop;

  function onPointerDown(e) {
    if (isPressed || (e.type === 'mousedown' && e.button !== 0)) return;
    // Chỉ bỏ qua nếu click vào các element tương tác BÊN TRONG (input, link, select)
    // Không block button nếu handle chính nó là button (FAB)
    if (el !== handle && e.target.closest('input, textarea, a, select')) return;
    if (el === handle && e.target !== el && e.target.closest('input, textarea, a, select')) return;
    isPressed = true;
    isDragging = false;
    held = false;
    cancelled = false;
    hasMoved = false;

    // Chặn bôi đen văn bản khi kéo mascot/panel: chỉ chặn chuột trái, không chặn touch để click vẫn hoạt động
    if (e.type === 'mousedown' && e.button === 0) {
      e.preventDefault();
    }

    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    startX = cx; startY = cy;

    const rect = el.getBoundingClientRect();
    initLeft = rect.left;
    initTop = rect.top;

    if (holdMs > 0) {
      holdTimer = setTimeout(() => {
        if (!isPressed) return;
        held = true;
        onStart?.();
      }, holdMs);
    }

    document.addEventListener('mousemove', onPointerMove);
    document.addEventListener('mouseup', onPointerUp);
    document.addEventListener('touchmove', onPointerMove, { passive: false });
    document.addEventListener('touchend', onPointerUp);
    document.addEventListener('touchcancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);
  }

  function onPointerMove(e) {
    if (!isPressed) return;

    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    const dx = cx - startX;
    const dy = cy - startY;

    const distance = Math.hypot(dx, dy);
    if (!isDragging) {
      if (distance < 8) return;
      // Di chuyển sớm được xem là thao tác nhấp, không tự biến thành kéo.
      if (holdMs > 0 && !held) {
        cancelled = true;
        clearTimeout(holdTimer);
        return;
      }
      isDragging = true;
      hasMoved = true;
      if (!holdMs) onStart?.();
      previousTransition = el.style.transition;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.left = initLeft + 'px';
      el.style.top = initTop + 'px';
      el.style.transition = 'none';
      document.body.classList.add('cera-dragging');
      window.getSelection?.()?.removeAllRanges?.();
    }
    if (e.cancelable) e.preventDefault();

    const newLeft = Math.max(8, Math.min(initLeft + dx, window.innerWidth - el.offsetWidth - 8));
    const newTop = Math.max(8, Math.min(initTop + dy, window.innerHeight - el.offsetHeight - 8));

    el.style.left = newLeft + 'px';
    el.style.top = newTop + 'px';
    if (typeof onMoveCallback === 'function') onMoveCallback({ dx, dy, moved: hasMoved });
  }

  function onPointerUp() {
    if (!isPressed) return;
    isPressed = false;
    clearTimeout(holdTimer);
    if (isDragging) el.style.transition = previousTransition || '';
    isDragging = false;
    document.body.classList.remove('cera-dragging');
    if (hasMoved) window.getSelection?.()?.removeAllRanges?.();

    document.removeEventListener('mousemove', onPointerMove);
    document.removeEventListener('mouseup', onPointerUp);
    document.removeEventListener('touchmove', onPointerMove);
    document.removeEventListener('touchend', onPointerUp);
    document.removeEventListener('touchcancel', onPointerUp);
    window.removeEventListener('blur', onPointerUp);

    onEndCallback?.(hasMoved, held || cancelled);
    setTimeout(() => { hasMoved = false; }, 50);
  }

  handle.addEventListener('mousedown', onPointerDown);
  handle.addEventListener('touchstart', onPointerDown, { passive: false });
}

/* ════════════════════════════════════════════════════
   CERA MASCOT (mascots/skater-*.webp, lưới 3x3)
   - Nhìn theo con trỏ và phản ứng khi bấm vào mascot
════════════════════════════════════════════════════ */
function initCeraMascot() {
  const fab = document.getElementById('cera-fab');
  const fabMascot = document.getElementById('cera-mascot');
  const welcome = document.getElementById('cera-welcome');
  const welcomeMascot = document.getElementById('cera-welcome-sprite');
  if (!fab) return;

  const directions = ['up-left', 'up', 'up-right', 'left', 'center', 'right', 'down-left', 'down', 'down-right'];
  const reactions = ['blink', 'heart', 'sparkle', 'surprised', 'wink', 'bashful', 'sleepy', 'dizzy', 'delighted'];
  const clockwise = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
  const payoffReactions = ['heart', 'sparkle', 'delighted'];
  const sectorSize = (Math.PI * 2) / 8;
  const cell = index => `${(index % 3) * 50}% ${Math.floor(index / 3) * 50}%`;
  const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

  const createMascotController = (mascot, aimTarget) => {
    if (!mascot || !aimTarget) return null;
    const dirLayer = mascot.querySelector('.cera-mascot-dirs');
    const reactLayer = mascot.querySelector('.cera-mascot-react');
    if (!dirLayer || !reactLayer) return null;

    let pointer = null;
    let currentDirection = 'center';
    let currentReaction = null;
    let lastSector = -1;
    let reactionTimers = [];
    let boopCount = 0;
    let lastBoop = 0;

    const updateVisuals = () => {
      dirLayer.style.backgroundPosition = cell(Math.max(0, directions.indexOf(currentDirection)));
      dirLayer.style.opacity = currentReaction ? '0' : '1';
      if (currentReaction) {
        reactLayer.style.backgroundPosition = cell(Math.max(0, reactions.indexOf(currentReaction)));
        reactLayer.style.opacity = '1';
      } else {
        reactLayer.style.opacity = '0';
      }
    };

    const aim = () => {
      if (!pointer || currentReaction) return;
      const rect = aimTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dx = pointer.x - (rect.left + rect.width / 2);
      const dy = pointer.y - (rect.top + rect.height / 2);
      if (Math.hypot(dx, dy) < 70) {
        if (currentDirection !== 'center' || lastSector !== -1) {
          lastSector = -1;
          currentDirection = 'center';
          updateVisuals();
        }
        return;
      }
      const angle = Math.atan2(dy, dx);
      if (lastSector !== -1 && Math.abs(wrapAngle(angle - lastSector * sectorSize)) < sectorSize / 2 + 0.12) return;
      lastSector = (Math.round(angle / sectorSize) + 8) % 8;
      currentDirection = clockwise[lastSector];
      updateVisuals();
    };

    const boop = () => {
      reactionTimers.forEach(clearTimeout);
      reactionTimers = [];
      const later = (delay, reaction) => reactionTimers.push(setTimeout(() => {
        currentReaction = reaction;
        updateVisuals();
      }, delay));
      const now = Date.now();
      boopCount = now - lastBoop < 1600 ? boopCount + 1 : 1;
      lastBoop = now;
      currentReaction = boopCount >= 4 ? 'dizzy' : 'blink';
      if (boopCount >= 4) {
        boopCount = 0;
        later(1100, null);
      } else {
        later(120, payoffReactions[(boopCount - 1) % payoffReactions.length]);
        later(560, null);
      }
      updateVisuals();
      if (mascot.animate) mascot.animate([
        { transform: 'scale(1, 1)', easing: 'ease-in' },
        { transform: 'scale(1.08, .9)', offset: .2, easing: 'ease-out' },
        { transform: 'scale(.96, 1.06)', offset: .48, easing: 'ease-in-out' },
        { transform: 'scale(1.02, .98)', offset: .74, easing: 'ease-in-out' },
        { transform: 'scale(1, 1)' }
      ], { duration: 420, easing: 'linear' });
    };

    window.addEventListener('pointermove', event => {
      pointer = { x: event.clientX, y: event.clientY };
      aim();
    }, { passive: true });
    window.addEventListener('scroll', () => {
      if (pointer) aim();
    }, { passive: true });
    updateVisuals();
    return { boop, aim };
  };

  const fabController = createMascotController(fabMascot, fab);
  if (fabController) fab.addEventListener('cera:boop', fabController.boop);

  // Mascot lớn ở thẻ giới thiệu: cũng nhìn theo con trỏ; kéo để di chuyển; bấm để vào chat
  if (welcome && welcomeMascot) {
    const welcomeHandle = welcome.querySelector('.cera-welcome-mascot');
    createMascotController(welcomeMascot, welcome);
    welcomeHandle.addEventListener('click', () => {
      if (welcome.dataset.dragged === 'true') {
        welcome.dataset.dragged = 'false';
        return;
      }
      if (welcome.classList.contains('is-open')) welcomeHandle.dispatchEvent(new CustomEvent('cera:quick-focus'));
    });
    // Vừa chạm vào mascot thì tắt thông báo tạm để không vướng khi kéo
    welcomeHandle?.addEventListener('pointerdown', () => {
      if (welcome.classList.contains('is-open')) dismissCeraWelcomeCard();
    });
  }

  // Trạng thái mặc định khi chưa vào trò chuyện: hiện mascot lớn + thẻ giới thiệu
  if (welcome) {
    setTimeout(() => {
      const panel = document.getElementById('cera-panel');
      if (!welcome.classList.contains('is-open') && !panel?.classList.contains('is-open')) {
        showCeraIdleMascot({ withCard: false });
      }
    }, 700);
  }
}

/* ════════════════════════════════════════════════════
   CERA — MASCOT GÕ PHÍM KHI XỬ LÝ + ÂM BÁO KHI TRẢ LỜI
   - Khi người học gửi câu hỏi và CERA bắt đầu xử lý: nút nổi, avatar
     header và avatar tin nhắn "đang soạn" chuyển sang mascot gõ phím
     (mascots/cera-typing.webp, 9 khung, modules/ceraTypingMacro.js).
   - Khi câu trả lời được gửi tới người học: trả lại mascot cũ + 1 tiếng
     "ting" nhỏ (Web Audio, không thêm file/thư viện), có thể tắt trong menu.
   - Khi CERA dẫn người học sang một trang học tập: phát ảnh GIF động cổ vũ
     (mascots/cera-nav-cheer.gif) trên nút nổi + avatar header một lượt rồi trả
     mascot cũ — không dùng sprite/macro cho phần này.
════════════════════════════════════════════════════ */
const CERA_SOUND_PREF_KEY = 'qlcl_cera_sound_v1';
const CERA_TYPING_FPS = 8;
// Cổ vũ khi CERA dẫn người học sang một trang học tập: dùng chính ảnh GIF động (trình duyệt tự phát,
// không phải sprite/macro), 31 khung, chuyển động nâng tay rồi hạ tay một lượt rồi mờ dần trả mascot cũ.
// Ảnh tĩnh thay thế khi máy bật "giảm chuyển động".
const CERA_NAV_CHEER_GIF = 'mascots/cera-nav-cheer.gif?v=20261227-navmotion15';
const CERA_NAV_CHEER_STILL = 'mascots/cera-nav-cheer-still.webp?v=20261227-navmotion15';
const CERA_NAV_CHEER_DURATION_MS = 650;
const CERA_NAV_CHEER_FADE_MS = 80;
const CERA_NAV_CHEER_MS = CERA_NAV_CHEER_DURATION_MS - CERA_NAV_CHEER_FADE_MS;
const CERA_NAV_CHEER_STILL_MS = 1300;
const CERA_STUDY_NAV_PAGES = new Set([
  'ontap', 'study-space', 'subject-detail', 'study-reader', 'fteca-watch', 'curriculum-summary', 'about'
]);
let _ceraWorkingMascot = null;
let _ceraWorkingStopTimer = null;
let _ceraNavCheerTimer = null;
let _ceraAudioCtx = null;

function readCeraSoundEnabled() {
  try { return localStorage.getItem(CERA_SOUND_PREF_KEY) !== 'off'; } catch { return true; }
}

function updateCeraSoundUI() {
  const enabled = readCeraSoundEnabled();
  const btn = document.getElementById('cera-sound-toggle');
  const icon = document.getElementById('cera-sound-icon');
  const text = document.getElementById('cera-sound-text');
  if (btn) btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  if (icon) icon.className = enabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
  if (text) text.textContent = enabled ? 'Âm báo: Bật' : 'Âm báo: Tắt';
}

function toggleCeraSound() {
  const next = !readCeraSoundEnabled();
  try { localStorage.setItem(CERA_SOUND_PREF_KEY, next ? 'on' : 'off'); } catch { /* bộ nhớ bị chặn: bỏ qua */ }
  updateCeraSoundUI();
  if (next) playCeraReplyChime();
  return next;
}

function getCeraAudioContext() {
  if (_ceraAudioCtx) return _ceraAudioCtx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try { _ceraAudioCtx = new Ctor(); } catch { _ceraAudioCtx = null; }
  return _ceraAudioCtx;
}

// Tạo/sáng AudioContext ngay trong thao tác gửi của người dùng để trình duyệt
// cho phép phát tiếng nhỏ khi câu trả lời tới (sau vài giây).
function primeCeraAudio() {
  const ctx = getCeraAudioContext();
  if (!ctx) return;
  try { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { /* bỏ qua */ }
}

function playCeraReplyChime() {
  const enabled = readCeraSoundEnabled();
  let played = false;
  if (enabled) {
    const ctx = getCeraAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const start = ctx.currentTime + 0.02;
        const master = ctx.createGain();
        master.gain.value = 0.06; // nhỏ, dịu tai
        master.connect(ctx.destination);
        // Hai nốt ngắn đi lên: Đô6 → Fa6 (≈0,3 giây)
        [
          { freq: 1046.5, at: 0, dur: 0.11 },
          { freq: 1396.9, at: 0.085, dur: 0.2 }
        ].forEach(note => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(note.freq, start + note.at);
          gain.gain.setValueAtTime(0.0001, start + note.at);
          gain.gain.exponentialRampToValueAtTime(0.9, start + note.at + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + note.at + note.dur);
          osc.connect(gain);
          gain.connect(master);
          osc.start(start + note.at);
          osc.stop(start + note.at + note.dur + 0.03);
        });
        played = true;
      } catch { played = false; }
    }
  }
  try {
    window.dispatchEvent(new CustomEvent('cera:reply-chime', { detail: { enabled, played } }));
  } catch { /* bỏ qua */ }
  return played;
}

function initCeraTypingMascot() {
  updateCeraSoundUI();
  const api = window.CeraTypingMacro;
  const make = el => {
    if (!el || !api || typeof api.create !== 'function') return null;
    try { return api.create(el, { fps: CERA_TYPING_FPS, autoplay: false }); } catch (err) {
      console.warn('[CERA] Không khởi tạo được mascot gõ phím:', err);
      return null;
    }
  };
  const state = {
    welcomeIcon: document.getElementById('cera-welcome-sprite'),
    welcomeMacro: make(document.getElementById('cera-welcome-typing')),
    welcomeNavLayer: document.getElementById('cera-welcome-nav'),
    fabIcon: document.getElementById('cera-mascot'),
    fabMacro: null,
    headerAvatar: document.getElementById('cera-header-avatar'),
    headerMacro: null,
    fabNavLayer: document.getElementById('cera-fab-nav'),
    headerNavLayer: document.getElementById('cera-header-nav')
  };
  state.fabMacro = make(document.getElementById('cera-fab-typing'));
  state.headerMacro = make(document.getElementById('cera-header-typing'));
  _ceraWorkingMascot = state;
  // Tải trước GIF cổ vũ để lần điều hướng đầu tiên phát ngay, không chờ mạng.
  try {
    [CERA_NAV_CHEER_GIF, CERA_NAV_CHEER_STILL].forEach(src => { const pre = new Image(); pre.src = src; });
  } catch { /* bỏ qua */ }
  window.addEventListener('pagehide', () => {
    setCeraWorkingMascot(false, { immediate: true });
    stopCeraNavCheer({ immediate: true });
  });
  return _ceraWorkingMascot;
}

// Kế hoạch điều hướng có đưa người học tới một trang học tập không
// (ôn tập, ngân hàng câu hỏi, bài giảng, bài viết, không gian học tập, làm đề…).
function isCeraStudyNavPlan(plan) {
  if (!plan) return false;
  if (plan.kind === 'exam' || plan.kind === 'reader' || plan.kind === 'subject' || plan.kind === 'article') return true;
  if (plan.kind === 'page') return CERA_STUDY_NAV_PAGES.has(plan.page);
  return false;
}

// Gắn ảnh động (GIF) vào lớp cổ vũ của FAB + avatar header. Mỗi lần gắn một thẻ <img> mới
// để trình duyệt phát GIF lại từ khung đầu, kể cả khi người học gửi lệnh điều hướng lặp lại.
function mountCeraNavCheer(src) {
  const state = _ceraWorkingMascot;
  if (!state) return;
  [state.fabNavLayer, state.headerNavLayer, state.welcomeNavLayer].forEach(layer => {
    if (!layer) return;
    const img = document.createElement('img');
    img.className = 'cera-nav-cheer-img';
    img.src = src;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.setAttribute('aria-hidden', 'true');
    layer.replaceChildren(img);
  });
}

function clearCeraNavCheerImages() {
  const state = _ceraWorkingMascot;
  state?.fabNavLayer?.replaceChildren();
  state?.headerNavLayer?.replaceChildren();
  state?.welcomeNavLayer?.replaceChildren();
}

// Trả mascot thường về chỗ cũ sau khi cổ vũ xong (hoặc nhường chỗ ngay khi CERA bắt đầu gõ phím).
function stopCeraNavCheer({ immediate = false } = {}) {
  const state = _ceraWorkingMascot;
  clearTimeout(_ceraNavCheerTimer);
  _ceraNavCheerTimer = null;
  if (!state) return;
  state.fabIcon?.classList.remove('is-nav-cheer');
  state.headerAvatar?.classList.remove('is-nav-cheer');
  state.welcomeIcon?.classList.remove('is-nav-cheer');
  const finish = () => {
    _ceraNavCheerTimer = null;
    if (state.fabIcon?.classList.contains('is-nav-cheer') || state.headerAvatar?.classList.contains('is-nav-cheer') || state.welcomeIcon?.classList.contains('is-nav-cheer')) return;
    // Gỡ ảnh sau khi lớp đã mờ hẳn để lần sau ảnh mới phát lại từ khung đầu.
    clearCeraNavCheerImages();
  };
  // Chờ lớp cổ vũ mờ hết (0.18s) rồi mới gỡ ảnh.
  if (immediate) finish();
  else _ceraNavCheerTimer = setTimeout(finish, 220);
}

// Chạy GIF cổ vũ trên mascot nút nổi + avatar header khi CERA vừa dẫn sang trang học tập.
function playCeraNavCheer() {
  const state = _ceraWorkingMascot;
  if (!state) return false;
  // CERA đang xử lý câu trả lời (mascot gõ phím) thì ưu tiên trạng thái đó.
  if (state.fabIcon?.classList.contains('is-typing') || state.headerAvatar?.classList.contains('is-typing') || state.welcomeIcon?.classList.contains('is-typing')) return false;
  clearTimeout(_ceraNavCheerTimer);
  _ceraNavCheerTimer = null;
  // Luôn phát GIF cổ vũ cho hành động điều hướng do người học chủ động kích hoạt (một lượt với nhịp nâng và hạ tay).
  mountCeraNavCheer(CERA_NAV_CHEER_GIF);
  state.fabIcon?.classList.add('is-nav-cheer');
  state.headerAvatar?.classList.add('is-nav-cheer');
  state.welcomeIcon?.classList.add('is-nav-cheer');
  // GIF tự phát một lượt; hết thời gian thì mờ dần trả mascot cũ về chỗ cũ.
  _ceraNavCheerTimer = setTimeout(() => stopCeraNavCheer(), CERA_NAV_CHEER_MS);
  return true;
}

// Bật/tắt trạng thái "CERA đang gõ phím làm việc" cho mascot nút nổi + avatar header.
function setCeraWorkingMascot(active, { immediate = false } = {}) {
  const state = _ceraWorkingMascot;
  if (!state) return;
  clearTimeout(_ceraWorkingStopTimer);
  _ceraWorkingStopTimer = null;
  const { fabIcon, fabMacro, headerAvatar, headerMacro } = state;
  if (active) {
    // Mascot gõ phím thay ngay lớp cổ vũ điều hướng nếu đang chạy.
    stopCeraNavCheer({ immediate: true });
    fabIcon?.classList.add('is-typing');
    headerAvatar?.classList.add('is-typing');
    state.welcomeIcon?.classList.add('is-typing');
    fabMacro?.play();
    headerMacro?.play();
    state.welcomeMacro?.play();
    return;
  }
  fabIcon?.classList.remove('is-typing');
  headerAvatar?.classList.remove('is-typing');
  state.welcomeIcon?.classList.remove('is-typing');
  const finish = () => {
    _ceraWorkingStopTimer = null;
    if (fabIcon?.classList.contains('is-typing') || headerAvatar?.classList.contains('is-typing') || state.welcomeIcon?.classList.contains('is-typing')) return;
    fabMacro?.setIdle();
    headerMacro?.setIdle();
    state.welcomeMacro?.setIdle();
  };
  // Chờ lớp mascot gõ phím mờ hết rồi mới dừng vòng lặp.
  if (immediate) finish();
  else _ceraWorkingStopTimer = setTimeout(finish, 240);
}

// Avatar nhỏ trong tin nhắn "đang soạn": mascot gõ phím chạy ngay khi tin nhắn xuất hiện.
function createCeraTypingAvatarMacro(typingMsg) {
  const api = window.CeraTypingMacro;
  const el = typingMsg?.querySelector?.('.cera-typing-avatar');
  if (!api || typeof api.create !== 'function' || !el) return null;
  try {
    const macro = api.create(el, { fps: CERA_TYPING_FPS });
    macro.play();
    return macro;
  } catch (err) {
    console.warn('[CERA] Không khởi tạo được mascot gõ phím cho avatar:', err);
    return null;
  }
}

function clearCeraChat() {
  invalidateCeraActiveChat();
  resetCeraChatView({ notice: 'Đã dọn dẹp xong lịch sử chat cũ rồi nè! ✨ Cần tám chuyện hay hỏi bài gì cậu cứ nhắn tớ tiếp nha~ 🪷' });
}

function resetCeraConversationForIdentityChange() {
  invalidateCeraActiveChat();
  removeCeraLearningSuggestions();
  resetCeraChatView();
}

function updateCeraContextUI(q = null) {
  if (q) {
    setCurrentQuestion(q);
    _ceraReviewContext = q.isExamReview ? q : null;
  }
  const contextEl = document.getElementById('cera-context');
  const contextTextEl = document.getElementById('cera-context-text');
  if (!contextEl || !contextTextEl) return;

  const currentQ = q || _ceraReviewContext || State.exam.questions[State.exam.currentIndex];
  if (currentQ && (q || _ceraReviewContext || State.currentTab === 'exam-tab')) {
    const location = [currentQ.subjectName, currentQ.chapterName].filter(Boolean).join(' · ');
    contextTextEl.textContent = `${location ? `${location} · ` : ''}Đang xem: "${String(currentQ.q || '').slice(0, 36)}..."`;
    contextEl.style.display = 'flex';
  } else {
    contextEl.style.display = 'none';
  }
}

let _ceraAttachedBase64 = null;

function handleCeraImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    _ceraAttachedBase64 = e.target.result;
    const previewContainer = document.getElementById('cera-image-preview-container');
    const previewImg = document.getElementById('cera-image-preview');
    if (previewContainer && previewImg) {
      previewImg.src = _ceraAttachedBase64;
      previewContainer.classList.remove('hidden');
    }
  };
  reader.readAsDataURL(file);
}

function removeCeraAttachedImage() {
  _ceraAttachedBase64 = null;
  const previewContainer = document.getElementById('cera-image-preview-container');
  const previewImg = document.getElementById('cera-image-preview');
  const fileInput = document.getElementById('cera-file-input');
  if (previewContainer) previewContainer.classList.add('hidden');
  if (previewImg) previewImg.src = '';
  if (fileInput) fileInput.value = '';
}

function getUserAvatarUrl() {
  if (NavController && NavController.currentUser && NavController.currentUser.avatar) {
    return NavController.currentUser.avatar;
  }
  try {
    const saved = localStorage.getItem('lien_google_user') || localStorage.getItem('lien_user_session') || localStorage.getItem('lien_custom_profile');
    if (saved) {
      const u = JSON.parse(saved);
      if (u && u.avatar) return u.avatar;
      if (u && u.name) return 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + encodeURIComponent(u.name);
    }
  } catch (e) {}
  return 'https://api.dicebear.com/7.x/avataaars/svg?seed=User';
}

function appendCeraCopyButton(container, text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cera-copy-btn';
  button.title = 'Sao chép câu trả lời';
  button.setAttribute('aria-label', 'Sao chép câu trả lời');
  button.innerHTML = '<i class="fa-solid fa-copy"></i>';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      showToast('Đã sao chép câu trả lời', 'success');
    } catch (err) {
      showToast('Không sao chép được, bạn thử Ctrl+C nhé', 'error');
    }
  });
  const bubble = container.querySelector('.cera-msg-bubble');
  if (bubble) bubble.appendChild(button);
  else container.appendChild(button);
  return button;
}

// ─── Thẻ gợi ý ôn tập có cấu trúc trong bong bóng chat CERA ──────────────────
// Nội dung thẻ lấy từ buildLearningSuggestions() (analyzer cục bộ), không lấy
// từ văn bản AI và không dùng HTML do AI sinh. Nút mở chỉ gọi cơ chế điều
// hướng sẵn có của ứng dụng sau khi kiểm tra lại học liệu còn hợp lệ.
function removeCeraLearningSuggestions() {
  document.querySelectorAll('.cera-learning-cards').forEach(el => el.remove());
}

// ─── Đo mức sử dụng tối thiểu (cục bộ, chỉ tổng số đếm) ─────────────────────
// Chỉ lưu 3 bộ đếm cố định trong localStorage của trình duyệt này; không lưu
// UID, email, nội dung chat, câu hỏi hay câu trả lời; không gửi đi đâu.
const CERA_LEARNING_METRICS_KEY = 'qlcl_cera_learning_metrics_v1';

function readCeraLearningMetrics() {
  try {
    return normalizeLearningMetrics(JSON.parse(localStorage.getItem(CERA_LEARNING_METRICS_KEY) || 'null'));
  } catch {
    return normalizeLearningMetrics(null);
  }
}

function recordCeraLearningEvent(eventName) {
  const { recorded, metrics } = recordLearningMetric(readCeraLearningMetrics(), eventName);
  if (!recorded) return null;
  try { localStorage.setItem(CERA_LEARNING_METRICS_KEY, JSON.stringify(metrics)); } catch { /* bộ nhớ đầy/bị chặn: bỏ qua */ }
  try { window.dispatchEvent(new CustomEvent('cera:learning-metric', { detail: { event: eventName } })); } catch { /* ignore */ }
  return metrics;
}

window.getCeraLearningMetrics = readCeraLearningMetrics;

function resolveCeraSuggestionPractice(item) {
  return resolveChapterPracticeTarget(item, {
    bank: DB.getBank(),
    subjectIds: getAllSubjects().map(subject => String(subject?.id || '')).filter(Boolean),
  });
}

function openCeraLearningSuggestion(item, button, statusEl) {
  const target = resolveLearningLinkTarget(item?.link);
  if (!target.ok) {
    if (button) button.disabled = true;
    if (statusEl) statusEl.textContent = 'Học liệu này hiện không còn khả dụng (bài có thể đã bị gỡ hoặc chuyển thành bản nháp).';
    showToast('Học liệu này hiện không còn khả dụng.', 'warning');
    return;
  }
  const panel = document.getElementById('cera-panel');
  const fab = document.getElementById('cera-fab');
  if (panel) {
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
  }
  if (fab) fab.classList.remove('is-open');
  if (target.kind === 'lesson') {
    try {
      NavController.openStudyReader(target.readerContext);
      recordCeraLearningEvent('suggestion_open_material');
      showToast(`Đang mở bài: ${item.link.title || item.label}`, 'success');
    } catch (error) {
      if (statusEl) statusEl.textContent = 'Không mở được bài học. Bạn thử lại hoặc mở qua Không gian học tập nhé.';
      showToast('Không mở được bài học, bạn thử lại nhé.', 'error');
    }
    return;
  }
  try {
    NavController.openSubjectDetail(target.subjectId, 'study-space');
    recordCeraLearningEvent('suggestion_open_material');
    showToast(`Đang mở môn: ${item.link.subjectCode || item.link.subjectName || target.subjectId}`, 'success');
  } catch (error) {
    if (statusEl) statusEl.textContent = 'Không mở được trang môn. Bạn thử lại hoặc mở qua Không gian học tập nhé.';
    showToast('Không mở được trang môn, bạn thử lại nhé.', 'error');
  }
}

function createCeraLearningCard(item) {
  const card = document.createElement('div');
  card.className = 'cera-learning-card';
  card.dataset.rank = String(item.rank || '');

  const top = document.createElement('div');
  top.className = 'cera-learning-card-top';
  const rank = document.createElement('span');
  rank.className = 'cera-learning-rank';
  rank.setAttribute('aria-hidden', 'true');
  rank.textContent = String(item.rank || '');
  const title = document.createElement('div');
  title.className = 'cera-learning-title';
  title.textContent = item.label || item.chapterTitle || 'Chương cần ôn';
  top.append(rank, title);
  card.appendChild(top);

  const stats = document.createElement('div');
  stats.className = 'cera-learning-stats';
  stats.textContent = `Đúng ${item.correct}/${item.attempts} câu · Sai ${item.wrong} · ${item.accuracyPct}% đúng · ${item.exams} bài`;
  card.appendChild(stats);

  const tags = document.createElement('div');
  tags.className = 'cera-learning-tags';
  const statusTag = document.createElement('span');
  statusTag.className = `cera-learning-tag ${item.status === 'weak' ? 'is-weak' : 'is-watch'}`;
  statusTag.textContent = item.statusLabel || (item.status === 'weak' ? 'Yếu' : 'Cần lưu ý');
  const dataTag = document.createElement('span');
  dataTag.className = `cera-learning-tag ${item.tentative || item.confidence === 'low' ? 'is-low' : 'is-ok'}`;
  dataTag.textContent = item.dataNote || '';
  tags.append(statusTag, dataTag);
  card.appendChild(tags);

  const reason = document.createElement('div');
  reason.className = 'cera-learning-reason';
  reason.textContent = `Lý do: ${item.reason || 'chưa đủ căn cứ'}`;
  card.appendChild(reason);

  const material = document.createElement('div');
  material.className = 'cera-learning-material';
  if (item.link && item.link.kind === 'lesson') {
    material.textContent = `Học liệu cùng chương: “${item.link.chapterTitle} — ${item.link.title}”`;
  } else if (item.link && item.link.kind === 'subject') {
    material.textContent = `Học liệu cùng chương: “${item.link.chapterTitle}” (chưa có bài giảng đã phát hành)`;
  } else {
    material.textContent = 'Trạng thái: chưa có liên kết học liệu trong hệ thống';
  }
  card.appendChild(material);

  if (item.materialNote) {
    const note = document.createElement('div');
    note.className = 'cera-learning-reason';
    note.textContent = item.materialNote;
    card.appendChild(note);
  }

  if (item.link) {
    const actions = document.createElement('div');
    actions.className = 'cera-learning-actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cera-learning-open-btn';
    const icon = document.createElement('i');
    icon.className = `fa-solid ${item.link.kind === 'lesson' ? 'fa-book-open' : 'fa-graduation-cap'}`;
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = item.link.kind === 'lesson' ? 'Mở bài học' : 'Mở môn học';
    button.append(icon, label);
    const statusEl = document.createElement('span');
    statusEl.className = 'cera-learning-action-status';
    statusEl.setAttribute('role', 'status');
    button.addEventListener('click', () => openCeraLearningSuggestion(item, button, statusEl));
    actions.append(button, statusEl);
    card.appendChild(actions);
  }

  // "Luyện tập chương này": chỉ hiện nút khi đúng môn + đúng chương đã xác minh
  // và ngân hàng thật có đủ câu; thiếu câu hoặc không xác định chương thì báo rõ
  // tại chỗ và vẫn giữ nguyên nút mở học liệu ở trên.
  const practiceBox = buildCeraPracticeBox(item);
  card.appendChild(practiceBox);
  // Ngân hàng FT4468 (SEED_QUESTIONS) chỉ có sau khi người học từng vào trang Ôn
  // tập; nếu chưa nạp thì nạp rồi kiểm tra lại để không báo thiếu câu oan.
  if (String(item?.subjectId || '') === 'FT4468' && !DB.isSeedLoaded()) {
    ensureStudySeed().then(() => {
      if (!card.isConnected) return;
      practiceBox.replaceWith(buildCeraPracticeBox(item));
    }).catch(() => { /* không nạp được seed: giữ thông báo hiện tại */ });
  }
  return card;
}

function renderCeraLearningCards(bubble, payload) {
  if (!bubble || !payload || !Array.isArray(payload.recommendations) || !payload.recommendations.length) return null;
  const wrap = document.createElement('div');
  wrap.className = 'cera-learning-cards';
  wrap.dataset.analysisStatus = String(payload.status || '');

  const head = document.createElement('div');
  head.className = 'cera-learning-head';
  head.textContent = 'Gợi ý ôn tập từ lịch sử của bạn (tối đa 3 nhóm ưu tiên)';
  wrap.appendChild(head);

  if (payload.lowDataNote) {
    const low = document.createElement('div');
    low.className = 'cera-learning-lowdata';
    low.textContent = payload.lowDataNote;
    wrap.appendChild(low);
  }

  payload.recommendations.slice(0, 3).forEach(item => wrap.appendChild(createCeraLearningCard(item)));

  const foot = document.createElement('div');
  foot.className = 'cera-learning-foot';
  foot.textContent = [payload.sourceNote, payload.chapterOnlyNote].filter(Boolean).join(' ');
  if (foot.textContent) wrap.appendChild(foot);

  bubble.appendChild(wrap);
  return wrap;
}

function buildCeraPracticeBox(item) {
  const practice = resolveCeraSuggestionPractice(item);
  const practiceBox = document.createElement('div');
  practiceBox.className = 'cera-learning-practice';
  if (practice.ok) {
    const practiceActions = document.createElement('div');
    practiceActions.className = 'cera-learning-actions';
    const practiceBtn = document.createElement('button');
    practiceBtn.type = 'button';
    practiceBtn.className = 'cera-learning-practice-btn';
    const pIcon = document.createElement('i');
    pIcon.className = 'fa-solid fa-pen-to-square';
    pIcon.setAttribute('aria-hidden', 'true');
    const pLabel = document.createElement('span');
    pLabel.textContent = `Luyện tập chương này (${practice.questionCount} câu)`;
    practiceBtn.append(pIcon, pLabel);
    const pStatus = document.createElement('span');
    pStatus.className = 'cera-learning-action-status';
    pStatus.setAttribute('role', 'status');
    practiceBtn.addEventListener('click', () => startCeraChapterPracticeFromSuggestion(item, practiceBtn, pStatus));
    practiceActions.append(practiceBtn, pStatus);
    practiceBox.appendChild(practiceActions);
    const pNote = document.createElement('div');
    pNote.className = 'cera-learning-practice-note';
    pNote.textContent = practice.sourceNote;
    practiceBox.appendChild(pNote);
  } else {
    const pNote = document.createElement('div');
    pNote.className = 'cera-learning-practice-note is-unavailable';
    pNote.textContent = practice.message;
    practiceBox.appendChild(pNote);
  }
  return practiceBox;
}

// Danh sách id câu hỏi đã làm (lưu kèm bản ghi kết quả để nhận diện câu lặp ở
// lần sau). Câu không có id thì dùng khóa nội dung đã chuẩn hóa.
function collectExamQuestionIds(questions) {
  const ids = [];
  const seen = new Set();
  (Array.isArray(questions) ? questions : []).forEach(question => {
    if (!question || typeof question !== 'object') return;
    let key = '';
    if (question.id !== undefined && question.id !== null) {
      key = String(question.id).trim();
    } else {
      const text = String(question.q || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 180);
      key = text ? `text:${text}` : '';
    }
    if (!key || seen.has(key)) return;
    seen.add(key);
    ids.push(key.slice(0, 240));
  });
  return ids.slice(0, 500);
}

function closeCeraPanelForPractice() {
  const panel = document.getElementById('cera-panel');
  const fab = document.getElementById('cera-fab');
  if (panel) {
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
  }
  if (fab) fab.classList.remove('is-open');
}

function startCeraChapterPracticeFromSuggestion(item, button, statusEl) {
  if (document.getElementById('cera-send-btn')?.disabled) {
    const message = 'Vui lòng chờ Cera trả lời xong trước khi bắt đầu luyện tập.';
    if (statusEl) statusEl.textContent = message;
    showToast(message, 'warning');
    return;
  }

  // Xác minh lại ngay lúc bấm: đúng môn + chương đã ghi trong gợi ý và ngân
  // hàng thật hiện có đủ câu. Không suy đoán theo môn đang chọn trên giao diện.
  const target = resolveCeraSuggestionPractice(item);
  if (!target.ok) {
    if (statusEl) statusEl.textContent = target.message;
    showToast(target.message, 'warning', 6000);
    return;
  }

  const questions = ExamEngine.buildPracticePaper(target.questionCount, target.chapter, { subjectId: target.subjectId })
    .filter(isValidPracticeQuestion)
    .filter(question => String(question.subjectId || 'FT4468') === target.subjectId
      && String(question.chapter).trim() === String(target.chapter));
  if (questions.length < 2) {
    const message = `Chương "${target.chapterTitle}" (${target.subjectId}) hiện không đủ câu hỏi hợp lệ để tạo bài luyện. Bạn vẫn có thể mở học liệu cùng chương nếu có.`;
    if (statusEl) statusEl.textContent = message;
    showToast(message, 'warning', 6000);
    return;
  }

  closeCeraPanelForPractice();

  const diffCounts = { 1: 0, 2: 0, 3: 0 };
  questions.forEach(question => { diffCounts[question.difficulty || 1] = (diffCounts[question.difficulty || 1] || 0) + 1; });
  const pctOf = value => Math.round(value / questions.length * 100);

  // Chuyển về trang Ôn tập trước (thao tác này đặt lại các thẻ về màn bắt đầu),
  // rồi mới dựng phiên luyện để thẻ làm bài được giữ nguyên.
  NavController.navigateToPage('ontap', 'exam-tab');

  clearExamSessionNotice();
  State.practice.returnToReview = false;
  State.exam.mode = 'chapter-review';
  State.exam.questions = questions;
  State.exam.userAnswers = {};
  State.exam.flagged = {};
  State.exam.currentIndex = 0;
  State.exam.ownerUid = captureExamOwner();
  State.exam.meta = {
    total: questions.length,
    easy: diffCounts[1],
    medium: diffCounts[2],
    hard: diffCounts[3],
    ratioActual: { easy: pctOf(diffCounts[1]), medium: pctOf(diffCounts[2]), hard: pctOf(diffCounts[3]) },
    subjectId: target.subjectId,
    subjectCode: target.subjectId,
    review: { chapter: target.chapter, difficulty: 0, count: String(questions.length), title: target.chapterTitle, source: 'cera-suggestion' },
    ceraPractice: {
      fromSuggestion: true,
      groupKey: target.groupKey,
      subjectId: target.subjectId,
      chapter: target.chapter,
      chapterTitle: target.chapterTitle,
      poolSize: target.poolSize,
      questionCount: questions.length,
    },
  };
  State.exam.result = null;
  resetResultViewState();
  updateDifficultyBar('exam-diff-bar', State.exam.meta.ratioActual);

  hide('review-start-card');
  hide('exam-start-card');
  hide('exam-result-card');
  show('exam-active-card');

  renderExamQuestion();
  renderPalette();

  const pauseBtn = document.getElementById('btn-pause');
  if (pauseBtn) {
    pauseBtn.classList.remove('is-paused');
    pauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i> Tạm dừng';
  }

  startExamTimer(questions.length * 60);
  saveExamSession();
  recordCeraLearningEvent('suggestion_practice_start');
  if (statusEl) statusEl.textContent = `Đã tạo bài luyện ${questions.length} câu cho ${target.chapterTitle}.`;
  showToast(`Đã tạo bài luyện ${questions.length} câu: ${target.chapterTitle} · ${target.subjectId}`, 'success');
}

// Khối "So sánh với lần làm trước" trên màn kết quả: chỉ dựng DOM bằng text,
// lấy nguyên dữ liệu từ compareChapterPracticeAttempts (không dùng AI).
function renderCeraPracticeComparison(report) {
  const box = document.getElementById('cera-practice-comparison');
  if (!box) return;
  box.replaceChildren();
  if (!report || !report.display) {
    box.classList.add('hidden');
    delete box.dataset.status;
    delete box.dataset.tone;
    return;
  }
  const display = report.display;
  box.classList.remove('hidden');
  box.dataset.status = String(report.status || '');
  box.dataset.tone = String(display.tone || 'info');

  const head = document.createElement('div');
  head.className = 'cera-practice-compare-head';
  const title = document.createElement('h4');
  title.textContent = `${display.title}${report.chapterTitle ? ` — ${report.chapterTitle}` : ''}`;
  const badge = document.createElement('span');
  badge.className = `cera-practice-compare-badge is-${display.tone || 'info'}`;
  badge.textContent = display.badge || '';
  head.append(title, badge);
  box.appendChild(head);

  const lines = [
    [display.previousLine, 'is-previous'],
    [display.previousDifficultyLine, 'is-previous-note'],
    [display.currentLine, 'is-current'],
    [display.currentDifficultyLine, 'is-current-note'],
  ].filter(([text]) => Boolean(text));
  if (lines.length) {
    const list = document.createElement('div');
    list.className = 'cera-practice-compare-lines';
    lines.forEach(([text, cls]) => {
      const line = document.createElement('div');
      line.className = `cera-practice-compare-line ${cls}`;
      line.textContent = text;
      list.appendChild(line);
    });
    box.appendChild(list);
  }

  if (display.deltaLine) {
    const delta = document.createElement('div');
    delta.className = 'cera-practice-compare-delta';
    delta.textContent = display.deltaLine;
    box.appendChild(delta);
  }

  if (display.conclusion) {
    const conclusion = document.createElement('p');
    conclusion.className = 'cera-practice-compare-conclusion';
    conclusion.textContent = display.conclusion;
    box.appendChild(conclusion);
  }

  if (Array.isArray(display.notes) && display.notes.length) {
    const notes = document.createElement('ul');
    notes.className = 'cera-practice-compare-notes';
    display.notes.forEach(text => {
      const li = document.createElement('li');
      li.textContent = text;
      notes.appendChild(li);
    });
    box.appendChild(notes);
  }

  if (Array.isArray(display.limits) && display.limits.length) {
    const limits = document.createElement('div');
    limits.className = 'cera-practice-compare-limits';
    const heading = document.createElement('div');
    heading.className = 'cera-practice-compare-limits-title';
    heading.textContent = 'Giới hạn so sánh';
    const ul = document.createElement('ul');
    display.limits.forEach(text => {
      const li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    });
    limits.append(heading, ul);
    box.appendChild(limits);
  }
}

async function ceraSend() {
  if (isCeraMobileDisabled()) return;
  const input = document.getElementById('cera-input');
  const sendBtn = document.getElementById('cera-send-btn');
  const messages = document.getElementById('cera-messages');
  const statusText = document.getElementById('cera-status-text');
  const modelSelect = document.getElementById('cera-model-select');
  if (!input || !sendBtn || !messages) return;
  syncCeraReadingContext();
  const requestActorUid = getSessionOwnerUid();
  const requestSession = _ceraChatSession;
  const requestController = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let pendingLearningPayload = null;
  const ceraUserId = (AuthModule.user || NavController.currentUser || {}).uid
    || (AuthModule.user || NavController.currentUser || {}).email
    || 'guest';

  if (sendBtn.disabled) return;

  const text = input.value.trim();
  const attachedImage = _ceraAttachedBase64;

  if (!text && !attachedImage) return;

  // Trình duyệt chỉ cho phát âm thanh sau thao tác của người dùng: mở khóa ngay lúc gửi.
  primeCeraAudio();

  input.value = '';
  input.style.height = 'auto';
  sendBtn.disabled = true;

  // Render User Message Bubble với Avatar đồng bộ của User
  const userMsg = document.createElement('div');
  userMsg.className = 'cera-msg cera-msg-user';
  let imgHtml = attachedImage ? `<img src="${attachedImage}" style="max-width:180px;max-height:180px;border-radius:8px;margin-bottom:6px;display:block;">` : '';
  const userAvatar = getUserAvatarUrl();
  userMsg.innerHTML = `
    <div class="cera-msg-avatar"><img src="${userAvatar}" alt="User Avatar" referrerpolicy="no-referrer"></div>
    <div class="cera-msg-bubble">${imgHtml}<p>${escapeHtml(text || 'Hãy phân tích hình ảnh này.')}</p></div>`;
  messages.appendChild(userMsg);
  messages.scrollTop = messages.scrollHeight;

  // Clear attached image state
  removeCeraAttachedImage();

  // Mọi tin nhắn có nhắc tên môn đều cập nhật bộ nhớ, kể cả câu hỏi
  // thường không phải lệnh, để lệnh ngắn tiếp theo hiểu đúng môn.
  rememberSubjectMentions(text);
  // Nạp ngân hàng mặc định khi hỏi số môn từ trang chủ.
  if (!attachedImage && /(?:bao nhiêu|bao nhiu|số lượng|mấy)\s+môn/i.test(text)
    && /trắc nghiệm|câu hỏi/i.test(text) && !DB.isSeedLoaded()) {
    try { await ensureStudySeed(); } catch {
      sendBtn.disabled = false;
      const warning = document.createElement('p');
      warning.textContent = 'Tớ chưa tải được đầy đủ ngân hàng câu hỏi. Cậu thử lại nhé.';
      messages.appendChild(warning);
      return;
    }
  }
  const navPlan = attachedImage ? null : planCeraNavigation(text);
  if (navPlan) {
    const isStudyNav = isCeraStudyNavPlan(navPlan);
    let navReply = runCeraNavigation(navPlan);
    if (navPlan.kind !== 'download') {
      navReply = await formulateCeraReply(text, navReply, { summarize: Boolean(navPlan.summarize) });
    }
    if (navPlan.kind !== 'download' && window.matchMedia('(max-width: 760px)').matches) {
      navReply += '\n\nĐóng khung chat để xem trang vừa mở nhé.';
    }
    // Không ghi vào phiên chat đã bị đổi/xóa trong lúc xử lý.
    if (!isCeraChatSessionActive(requestSession) || getSessionOwnerUid() !== requestActorUid) {
      sendBtn.disabled = false;
      return;
    }
    // Vừa dẫn người học sang trang học tập: chạy animation cổ vũ trên mascot góc.
    if (isStudyNav) playCeraNavCheer();
    _ceraHistory.push({ role: 'user', content: text });
    _ceraHistory.push({ role: 'bot', content: navReply });
    const navMsg = document.createElement('div');
    navMsg.className = 'cera-msg cera-msg-bot';
    navMsg.innerHTML = `
      <div class="cera-msg-avatar"><span class="cera-mascot-badge" role="img" aria-label="FTECA 24"></span></div>
      <div class="cera-msg-bubble"></div>`;
    messages.appendChild(navMsg);
    renderCeraReplyInto(navMsg.querySelector('.cera-msg-bubble'), navReply);
    appendCeraCopyButton(navMsg, navReply);
    messages.scrollTop = messages.scrollHeight;
    sendBtn.disabled = false;
    playCeraReplyChime();
    return;
  }

  const typingMsg = document.createElement('div');
  typingMsg.className = 'cera-msg cera-msg-bot cera-typing';
  typingMsg.innerHTML = `
    <div class="cera-msg-avatar"><span class="cera-typing-macro cera-typing-avatar" role="img" aria-label="FTECA 24 đang làm việc"></span></div>
    <div class="cera-msg-bubble">
      <div class="cera-typing-dots"><span></span><span></span><span></span></div>
    </div>`;
  messages.appendChild(typingMsg);
  messages.scrollTop = messages.scrollHeight;

  // Đổi mascot cũ -> mascot gõ phím trong lúc CERA xử lý câu hỏi.
  setCeraWorkingMascot(true);
  const typingMacro = createCeraTypingAvatarMacro(typingMsg);
  if (statusText) statusText.innerHTML = '<span class="cera-dot thinking"></span>FTECA 24 đang soạn câu trả lời...';
  // Cập nhật trạng thái theo mốc thời gian để người học biết hệ thống vẫn đang
  // chạy (tra nguồn học thuật có thể mất 1-3 giây trước khi gọi AI).
  const statusTimers = [
    setTimeout(() => {
      if (isCeraChatSessionActive(requestSession) && statusText) statusText.innerHTML = '<span class="cera-dot thinking"></span>Đang tra cứu nguồn học thuật...';
    }, 1400),
    setTimeout(() => {
      if (isCeraChatSessionActive(requestSession) && statusText) statusText.innerHTML = '<span class="cera-dot thinking"></span>Đang tổng hợp và soạn câu trả lời...';
    }, 4200),
    setTimeout(() => {
      if (isCeraChatSessionActive(requestSession) && statusText) statusText.innerHTML = '<span class="cera-dot thinking"></span>Câu trả lời sắp xong, chờ mình xíu nhé...';
    }, 9000)
  ];
  const clearStatusTimers = () => statusTimers.forEach(clearTimeout);
  _ceraActiveChat = { session: requestSession, actorUid: requestActorUid, controller: requestController, clearStatusTimers, typingMsg, typingMacro, sendBtn, statusText };
  const isCurrentRequest = () => isCeraChatSessionActive(requestSession)
    && _ceraActiveChat?.session === requestSession
    && getSessionOwnerUid() === requestActorUid;

  try {
    let reply = '';
    const selectedModel = modelSelect?.value || 'standard';

    if (attachedImage) {
      // Phân tích hình ảnh / Giải bài tập bằng Vision AI
      reply = await ceraAnalyzeImage(attachedImage, text, _ceraHistory);
    } else if (selectedModel !== 'standard') {
      // Gọi Premium AI Zone
      reply = await ceraChat(text, _ceraHistory, { isPremium: true, premiumModelId: selectedModel, userId: ceraUserId, signal: requestController?.signal || null });
    } else {
      // Gọi Standard Cera; kênh nội bộ onLearningSuggestions nhận gợi ý có cấu
      // trúc từ analyzer cục bộ (không thay đổi hợp đồng trả chuỗi của ceraChat).
      reply = await ceraChat(text, _ceraHistory, {
        userId: ceraUserId,
        signal: requestController?.signal || null,
        onLearningSuggestions: (payload) => {
          if (isCurrentRequest()) pendingLearningPayload = payload;
        }
      });
    }

    if (!isCurrentRequest()) return;

    try { typingMacro?.destroy?.(); } catch { /* bỏ qua */ }
    typingMsg.remove();

    _ceraHistory.push({ role: 'user', content: text || 'Hình ảnh' });
    _ceraHistory.push({ role: 'bot', content: reply });

    const botMsg = document.createElement('div');
    botMsg.className = 'cera-msg cera-msg-bot';
    botMsg.innerHTML = `
      <div class="cera-msg-avatar"><span class="cera-mascot-badge" role="img" aria-label="FTECA 24"></span></div>
      <div class="cera-msg-bubble"></div>`;
    messages.appendChild(botMsg);
    renderCeraReplyInto(botMsg.querySelector('.cera-msg-bubble'), reply);
    // Chỉ gắn gợi ý nếu phiên/tài khoản chưa đổi trong lúc chờ phản hồi.
    if (pendingLearningPayload && isCurrentRequest()) {
      renderCeraLearningCards(botMsg.querySelector('.cera-msg-bubble'), pendingLearningPayload);
    }
    appendCeraCopyButton(botMsg, reply);
    // Câu trả lời đã tới người học: 1 tiếng "ting" nhỏ báo hiệu (finally sẽ đổi lại mascot cũ).
    playCeraReplyChime();
  } catch (err) {
    if (!isCurrentRequest()) return;
    try { typingMacro?.destroy?.(); } catch { /* bỏ qua */ }
    typingMsg.remove();
    const errMsg = document.createElement('div');
    errMsg.className = 'cera-msg cera-msg-bot';
    errMsg.innerHTML = `
      <div class="cera-msg-avatar"><span class="cera-mascot-badge" role="img" aria-label="FTECA 24"></span></div>
      <div class="cera-msg-bubble" style="background:#fee2e2;color:#991b1b;"><p>❌ Rất tiếc, đã có lỗi: ${escapeHtml(err.message)}</p></div>`;
    messages.appendChild(errMsg);
  } finally {
    clearStatusTimers();
    const wasActiveRequest = _ceraActiveChat?.session === requestSession;
    if (wasActiveRequest) {
      _ceraActiveChat = null;
      // Đã trả lời (hoặc lỗi/bị hủy): trả lại mascot cũ.
      setCeraWorkingMascot(false);
    }
    if (isCeraChatSessionActive(requestSession)) {
      sendBtn.disabled = false;
      if (statusText) statusText.innerHTML = '<span class="cera-dot"></span>Sẵn sàng hỗ trợ bạn';
      messages.scrollTop = messages.scrollHeight;
    }
  }
}

function ceraKeyDown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    ceraSend();
  }
}

const CERA_MATH_TOKEN_PREFIX = '\uE000CERA_MATH_';
const CERA_MATH_DELIMITERS = DEFAULT_DELIMITERS.filter(delimiter => delimiter.left !== '$');

// Chỉ coi $...$ là công thức khi bên trong có dấu hiệu toán học; tránh nhầm
// các đoạn giá tiền như "$5 đến $10" thành công thức.
function looksLikeCeraDollarMath(inner) {
  const value = String(inner || '').trim();
  if (!value || value.length > 300) return false;
  if (/\\[a-zA-Z]+|[=^_+\-*/<>]/.test(value)) return true;
  if (/[à-ỹđ]/i.test(value)) return false;
  return /^[A-Za-z0-9]{1,24}$/.test(value);
}

// Tách công thức LaTeX ra trước khi định dạng Markdown để các ký tự *, _, |,
// backtick hoặc xuống dòng bên trong công thức không bị hiểu nhầm. Công thức
// được thay bằng mã tạm; sau khi dựng DOM mới trả lại text gốc cho KaTeX.
function protectCeraMath(raw) {
  const source = String(raw ?? '').replace(/\r\n?/g, '\n');
  const math = [];
  let out = '';
  let index = 0;
  const push = (start, end, stored) => {
    const id = math.length;
    math.push(stored ?? source.slice(start, end));
    out += `${CERA_MATH_TOKEN_PREFIX}${id}\uE001`;
    index = end;
  };
  while (index < source.length) {
    const char = source[index];
    if (char === '\\' && (source[index + 1] === '[' || source[index + 1] === '(')) {
      const close = source[index + 1] === '[' ? '\\]' : '\\)';
      const end = source.indexOf(close, index + 2);
      if (end !== -1) {
        push(index, end + close.length);
        continue;
      }
    }
    if (char === '$' && source[index + 1] === '$') {
      const end = source.indexOf('$$', index + 2);
      if (end !== -1) {
        push(index, end + 2);
        continue;
      }
    }
    if (char === '$' && source[index + 1] !== '$' && source[index - 1] !== '\\') {
      let cursor = index + 1;
      let close = -1;
      while (cursor < source.length && source[cursor] !== '\n') {
        if (source[cursor] === '$' && source[cursor - 1] !== '\\') {
          if (source[cursor + 1] === '$') {
            cursor += 2;
            continue;
          }
          close = cursor;
          break;
        }
        cursor += 1;
      }
      if (close !== -1) {
        const inner = source.slice(index + 1, close);
        if (looksLikeCeraDollarMath(inner)) {
          push(index, close + 1, `\\(${inner}\\)`);
          continue;
        }
      }
    }
    out += char;
    index += 1;
  }
  return { text: out, math };
}

function restoreCeraMath(root, math) {
  if (!root || !math?.length) return;
  const tokenPattern = new RegExp(`${CERA_MATH_TOKEN_PREFIX}(\\d+)\\uE001`, 'g');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  textNodes.forEach(node => {
    if (!node.nodeValue || !node.nodeValue.includes(CERA_MATH_TOKEN_PREFIX)) return;
    const parts = node.nodeValue.split(tokenPattern);
    // split() với nhóm bắt giữ trả về [chữ, id, chữ, id, ...].
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (part === '') continue;
      if (i % 2 === 1) {
        const value = math[Number(part)];
        if (value != null) {
          fragment.appendChild(document.createTextNode(value));
          continue;
        }
        // Không tìm thấy công thức tương ứng: giữ nguyên mã để không mất chữ.
        fragment.appendChild(document.createTextNode(CERA_MATH_TOKEN_PREFIX + part + '\uE001'));
        continue;
      }
      fragment.appendChild(document.createTextNode(part));
    }
    node.replaceWith(fragment);
  });
}

function renderCeraReplyInto(bubble, text) {
  if (!bubble) return;
  const { text: protectedText, math } = protectCeraMath(text);
  bubble.innerHTML = formatCeraReply(protectedText);
  if (!math.length) return;
  restoreCeraMath(bubble, math);
  void renderMathIn(bubble, { delimiters: CERA_MATH_DELIMITERS });
}

function formatCeraReply(text) {
  const escaped = escapeHtml(String(text || '')).replace(/\r\n/g, '\n');
  const lines = escaped.split('\n');
  const out = [];
  let paragraph = [];
  let listItems = [];
  let listTag = '';

  const flushParagraph = () => {
    if (!paragraph.length) return;
    out.push(`<p>${paragraph.join('<br>')}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!listItems.length) return;
    out.push(`<${listTag}>${listItems.join('')}</${listTag}>`);
    listItems = [];
    listTag = '';
  };
  const flushAll = () => { flushParagraph(); flushList(); };

  const isTableRow = line => line.includes('|') && line.trim() !== '';
  const isTableSeparator = line => /^[\s|:-]+$/.test(line) && line.includes('-');

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      flushAll();
      continue;
    }

    // Bảng Markdown: | cột | cột | + dòng phân cách |---|---|
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1].trim())) {
      flushAll();
      const header = splitCeraTableRow(line);
      const aligns = splitCeraTableRow(lines[i + 1].trim()).map(cell => {
        const left = cell.startsWith(':');
        const right = cell.endsWith(':');
        return left && right ? 'center' : right ? 'right' : left ? 'left' : '';
      });
      const rows = [];
      i += 2;
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitCeraTableRow(lines[i].trim()));
        i += 1;
      }
      i -= 1;
      out.push(renderCeraTable(header, aligns, rows));
      continue;
    }

    // Tiêu đề Markdown (### 1. Cơ chế...)
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      flushAll();
      out.push(`<h4>${inlineCera(heading[1])}</h4>`);
      continue;
    }

    // Đường kẻ ngang --- / *** / ___
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushAll();
      out.push('<hr>');
      continue;
    }

    const bullet = line.match(/^[-*+]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (listTag && listTag !== 'ul') flushList();
      listTag = 'ul';
      listItems.push(`<li>${inlineCera(bullet[1])}</li>`);
      continue;
    }

    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (numbered) {
      flushParagraph();
      if (listTag && listTag !== 'ol') flushList();
      listTag = 'ol';
      listItems.push(`<li>${inlineCera(numbered[1])}</li>`);
      continue;
    }

    flushList();
    paragraph.push(inlineCera(line));
  }

  flushAll();
  return out.join('');
}

function inlineCera(text) {
  return String(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function splitCeraTableRow(line) {
  let value = String(line).trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|')) value = value.slice(0, -1);
  return value.split('|').map(cell => cell.trim());
}

function renderCeraTable(header, aligns, rows) {
  const columnCount = Math.max(header.length, ...rows.map(row => row.length), 1);
  const paddedHeader = [...header];
  while (paddedHeader.length < columnCount) paddedHeader.push('');
  const alignStyle = index => (aligns[index] ? ` style="text-align:${aligns[index]}"` : '');
  const head = paddedHeader
    .map((cell, index) => `<th${alignStyle(index)}>${inlineCera(cell)}</th>`)
    .join('');
  const body = rows.map(row => {
    const cells = [];
    for (let index = 0; index < columnCount; index += 1) {
      cells.push(`<td${alignStyle(index)}>${inlineCera(row[index] ?? '')}</td>`);
    }
    return `<tr>${cells.join('')}</tr>`;
  }).join('');
  return `<div class="cera-table-wrap"><table class="cera-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function escapeAttr(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/* ════════════════════════════════════════════════════
   EXPOSE TO GLOBAL (for HTML onclick handlers)
════════════════════════════════════════════════════ */
Object.assign(window, {
  shareUrl,
  showToast,
  switchTab,
  onStudyModeChange,
  endExamResult,
  QuizShares,
  QuizSharePage,
  initiateExam,
  initiateChapterReview,
  onChapterReviewConfigChange,
  refreshChapterReviewSetup,
  navExamQuestion,
  selectExamOption,
  toggleFlagCurrentQuestion,
  togglePaletteExpanded,
  confirmSubmitExam,
  finishExam,
  toggleReviewDetails,
  setHistoryRange,
  setHistorySort,
  toggleHistoryDetail,
  toggleHistoryTopics,
  showMoreHistory,
  setResultFilter,
  setResultSort,
  toggleAllResultDetails,
  toggleResultPalette,
  toggleResultReviewExpanded,
  startWrongQuestionPractice,
  returnToExamResult,
  returnFromExamChapterPractice,
  startSpacedReviewSession,
  leaveSpacedReviewSession,
  checkPracticeAnswer,
  onStudyToolbarCountChange,
  onStudyToolbarDifficultyChange,
  onBankFilter,
  applyBankSubjectScope,
  updateSubjectBanner,
  changeBankPage,
  toggleBankCard,
  toggleBankMarkedFilter,
  toggleBankQuestionMark,
  handleGenerateQuestions,
  handleFileUpload,
  deleteSource,
  openSettings,
  closeSettings,
  saveSettings,
  toggleTheme,
  applyThemeChoice,
  togglePauseExam,
  openModal,
  closeModal,
  toggleCeraChat,
  toggleCeraExpand,
  toggleCeraMenu,
  hideCeraMenu,
  clearCeraChat,
  toggleCeraSound,
  ceraSend,
  ceraKeyDown,
  openCeraWelcome,
  closeCeraWelcome,
  showCeraWelcomeCard,
  dismissCeraWelcomeCard,
  openCeraChatPanel,
  openCeraChatWithMenu,
  ceraQuickAction,
  handleCeraImageUpload,
  removeCeraAttachedImage,
  onBlockFilterChange,
  openReviewGeneratedModal,
  closeReviewGeneratedModal,
  handleToggleCustomSubjectInput,
  updatePendingQuestion,
  updatePendingOption,
  addPendingQuestion,
  deletePendingQuestion,
  saveReviewedQuestions,
  renderAdminDashboard,
  switchAdminSubTab,
  renderAdminUserList,
  filterAdminUserList,
  grantAdminUserPremium,
  revokeAdminUserPremium,
  handleAdminImportJSON,
  handleAdminPostAnnouncement,
  // CMS Articles
  adminOpenArticleEditor,
  adminCloseArticleEditor,
  adminSaveArticle,
  adminDeleteArticle,
  adminTogglePinArticle,
  // Feedback Inbox
  renderAdminFeedbackInbox,
  adminMarkFeedback,
  adminDeleteFeedback,
  // Resources
  adminSaveResource,
  adminDeleteResource,
  renderAdminResourceList,
  switchResourceInputMode,
  openUserResourceViewer,
  // Bank AI 4-step
  switchBankSourceMode,
  adminBankExtractFile,
  adminBankFetchURL,
  adminBankGoStep,
  adminBankGenerateQuestions,
  adminBankAddBlankQuestion,
  adminBankConfirmSave,
  setAdminBankCount,
  NavController,
  AuthModule,
  navigateToPage: (p, sub) => NavController.navigateToPage(p, sub),
  openSubjectPage: (s) => NavController.openSubjectDetail(s),
});

/* ════════════════════════════════════════════════════
   ADMIN DASHBOARD & 3-TIER ROLE MANAGEMENT CONTROLLER
════════════════════════════════════════════════════ */


/* --- ADMIN SUB-TAB SWITCHER --- */
function switchAdminSubTab(tabName) {
  // Hide all subtab content panels
  var allSubtabs = document.querySelectorAll('.admin-subtab-content');
  allSubtabs.forEach(function(el) { el.classList.add('hidden'); });

  // Remove active from all zone buttons
  var allBtns = document.querySelectorAll('.admin-zone-btn');
  allBtns.forEach(function(btn) { btn.classList.remove('active'); });

  // Show selected subtab
  var targetTab = document.getElementById('admin-subtab-' + tabName);
  if (targetTab) targetTab.classList.remove('hidden');

  // Activate matching button
  var targetBtn = document.getElementById('admin-' + tabName + '-tab-btn');
  if (targetBtn) targetBtn.classList.add('active');

  // Render content per tab
  if (tabName === 'overview') { renderAdminDashboard(); }
  else if (tabName === 'users') { renderAdminUserList(); }
  else if (tabName === 'cms') {
    renderAdminArticleList();
    _initTinyMCEEditors();
  }
  else if (tabName === 'announcement') {
    renderAdminAnnouncementList();
    _initTinyMCEEditors();
  }
  else if (tabName === 'feedback') { void openAdminFeedbackInbox(); }
  else if (tabName === 'resources') { 
    _populateResourceSubjectDropdown();
    renderAdminResourceList(); 
  }
  else if (tabName === 'bank') { _populateBankSubjectDropdown(); }
  else if (tabName === 'subject-config') { _initSubjectConfigTab(); }
  else if (tabName === 'review-lessons') { initReviewLessonAdmin(); }
  else if (tabName === 'interactive-lessons') { adminLoadInteractiveLessons(); }
}
window.refreshUserRolesFromServer = async function() {
  try {
    const serverRoles = await pullUserRolesFromServer();
    if (serverRoles && typeof serverRoles === 'object') DB.mergeUserRolesFromServer(serverRoles);
    const currentEmail = NavController.currentUser?.email;
    if (currentEmail) await AuthModule.syncCurrentUserRoleFromFirestore?.(currentEmail).catch(() => false);
    if (NavController.currentUser?.email) {
      NavController.currentUser.role = getUserRole(NavController.currentUser.email);
      localStorage.setItem('lien_google_user', JSON.stringify(NavController.currentUser));
      NavController.renderUserAuthZone();
    }
    if (document.getElementById('admin-users-table-body')) renderAdminDashboard();
    return true;
  } catch (error) {
    console.warn('[User roles] Không thể làm mới dữ liệu cloud:', error);
    return false;
  }
};

function renderAdminDashboard() {
  const statUsers = document.getElementById('stat-total-users');
  const statPremium = document.getElementById('stat-premium-users');
  const statQuestions = document.getElementById('stat-total-questions');
  const statSubjects = document.getElementById('stat-total-subjects');

  const users = DB.getAllRegisteredUsers();
  const premiumEmails = DB.getPremiumEmails().map(e => (e || '').toLowerCase());
  const bank = DB.getBank();
  const subjects = getAllSubjects();

  if (statUsers) statUsers.textContent = users.length;
  if (statPremium) statPremium.textContent = premiumEmails.length || 0;
  if (statQuestions) statQuestions.textContent = bank.length || 0;
  if (statSubjects) statSubjects.textContent = subjects.length || 35;

  renderAdminUserList();
  
  // Pre-populate dropdowns for all tabs
  _populateResourceSubjectDropdown();
  _populateBankSubjectDropdown();

  if (window.renderAdminDashboardExtras) window.renderAdminDashboardExtras();
}



function formatRelativeTime(iso) {
  const ts = Date.parse(iso || '');
  if (!ts) return 'Chưa ghi nhận';
  const min = Math.floor((Date.now() - ts) / 60000);
  if (min < 1) return 'Vừa xong';
  if (min < 60) return `${min} phút trước`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
}

function renderAdminUserList(filterText = '') {
  const tbody = document.getElementById('admin-users-table-body');
  if (!tbody) return;

  const users = DB.getAllRegisteredUsers();
  const superAdmins = ['nguyenphuongtinh557@gmail.com', 'macnghich@gmail.com'];
  const premiumEmails = DB.getPremiumEmails().map(e => (e || '').toLowerCase());

  const keyword = filterText.trim().toLowerCase();
  const filteredUsers = users.filter(u => {
    if (!keyword) return true;
    return (u.name || '').toLowerCase().includes(keyword) || (u.email || '').toLowerCase().includes(keyword);
  });

  if (filteredUsers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted">Không tìm thấy học viên nào phù hợp.</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredUsers.map((u, idx) => {
    const emailLower = (u.email || '').toLowerCase();
    const isSuperAdmin = superAdmins.includes(emailLower);
    const isPremium = premiumEmails.includes(emailLower);

    let roleBadge = '<span class="badge badge-newbie">🌱 NEWBIE</span>';
    if (isSuperAdmin) {
      roleBadge = '<span class="badge badge-admin"><i class="fa-solid fa-shield-halved"></i> SUPER ADMIN</span>';
    } else if (isPremium) {
      roleBadge = '<span class="badge badge-premium"><i class="fa-solid fa-crown"></i> PREMIUM</span>';
    }

    const actionBtn = isSuperAdmin ? `
      <span class="text-xs text-muted font-bold">🛡️ Quản trị viên Tối cao</span>
    ` : (isPremium ? `
      <button class="btn btn-secondary btn-xs" data-email="${escapeAttr(u.email || '')}" onclick="revokeAdminUserPremium(this.dataset.email)">
        <i class="fa-solid fa-user-minus"></i> Hạ xuống Newbie
      </button>
    ` : `
      <button class="btn btn-success btn-xs font-bold" data-email="${escapeAttr(u.email || '')}" onclick="grantAdminUserPremium(this.dataset.email)">
        <i class="fa-solid fa-crown"></i> Cấp Quyền PREMIUM
      </button>
    `);

    const formattedDate = u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('vi-VN') + ' ' + new Date(u.lastLogin).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Vừa xong';
    const lastLoginTs = Date.parse(u.lastLogin || '') || 0;
    const online = lastLoginTs && (Date.now() - lastLoginTs) < 30 * 60 * 1000;

    return `
      <tr>
        <td class="font-bold">${idx + 1}</td>
        <td>
          <div class="adm-user-cell">
            <img class="adm-avatar" src="${escapeAttr(u.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + encodeURIComponent(u.name || 'User'))}" referrerpolicy="no-referrer" alt="">
            <span class="font-semibold">${escapeHtml(u.name || 'Học viên')}</span>
          </div>
        </td>
        <td class="font-mono text-xs">${escapeHtml(u.email || '')}</td>
        <td>${roleBadge}</td>
        <td class="text-xs text-muted" title="${escapeHtml(formattedDate)}">${formatRelativeTime(u.lastLogin)}</td>
        <td><span class="adm-status ${online ? 'online' : 'offline'}"><i></i>${online ? 'Online' : 'Offline'}</span></td>
        <td style="text-align:right;">${actionBtn}</td>
      </tr>
    `;
  }).join('');
}

function filterAdminUserList(keyword) {
  renderAdminUserList(keyword);
}

async function grantAdminUserPremium(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return;
  if (DB.getPremiumEmails().map(item => String(item || '').trim().toLowerCase()).includes(cleanEmail)) {
    showToast(`[${cleanEmail}] đã có quyền PREMIUM. Không tạo thông báo mới.`, 'info');
    return;
  }

  const result = await DB.grantPremium(cleanEmail);
  const firestoreResult = await updateUserRoleInFirestore(cleanEmail, 'PREMIUM');
  const announcement = await DB.createPremiumRoleAnnouncement(cleanEmail, 'premium_granted');
  const isSynced = (result.synced || firestoreResult.ok) && announcement.synced;
  showToast(isSynced ? `🎉 Đã cấp quyền PREMIUM cho [${cleanEmail}] và đồng bộ Cloud!` : `⚠️ Đã cấp PREMIUM cho [${cleanEmail}] cục bộ, nhưng cloud chưa đồng bộ đầy đủ.`, isSynced ? 'success' : 'warning');
  renderAdminDashboard();
  if (document.getElementById('notification-center-shell')) renderNotificationCenter();
  if (NavController.currentUser?.email?.toLowerCase() === cleanEmail) NavController.renderUserAuthZone();
}

async function revokeAdminUserPremium(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return;
  if (!DB.getPremiumEmails().map(item => String(item || '').trim().toLowerCase()).includes(cleanEmail)) {
    showToast(`[${cleanEmail}] không có quyền PREMIUM. Không tạo thông báo mới.`, 'info');
    return;
  }

  const result = await DB.revokePremium(cleanEmail);
  const firestoreResult = await updateUserRoleInFirestore(cleanEmail, 'NEWBIE');
  const announcement = await DB.createPremiumRoleAnnouncement(cleanEmail, 'premium_revoked');
  const isSynced = (result.synced || firestoreResult.ok) && announcement.synced;
  showToast(isSynced ? `ℹ️ Đã hạ [${cleanEmail}] xuống NEWBIE và đồng bộ Cloud!` : `⚠️ Đã hạ [${cleanEmail}] xuống NEWBIE cục bộ, nhưng cloud chưa đồng bộ đầy đủ.`, isSynced ? 'info' : 'warning');
  renderAdminDashboard();
  if (document.getElementById('notification-center-shell')) renderNotificationCenter();
  if (NavController.currentUser?.email?.toLowerCase() === cleanEmail) NavController.renderUserAuthZone();
}

async function handleAdminImportJSON() {
  const fileInput = document.getElementById('admin-import-json-file');
  if (!fileInput || !fileInput.files.length) {
    showToast('Vui lòng chọn 1 file .json chứa ngân hàng câu hỏi!', 'error');
    return;
  }

  const file = fileInput.files[0];
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data)) {
        showToast('File JSON không hợp lệ. Phải là một mảng mảng câu hỏi [...]', 'error');
        return;
      }

      const added = DB.addQuestions(data, { skipSync: false });
      showToast(`🎉 Đã nạp thành công ${added} câu hỏi vào hệ thống và đồng bộ Server Cloud!`, 'success');
      fileInput.value = '';
      updateBankCount();
      renderAdminDashboard();
    } catch (err) {
      showToast('Lỗi đọc file JSON: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
}



/* ════════════════════════════════════════════════════
   ADMIN CMS
════════════════════════════════════════════════════ */
function _formatDateForDateInput(dateStr) {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return dateStr;
  const parts = dateStr.split('/');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  }
  return new Date().toISOString().split('T')[0];
}

function _formatInputDateForDisplay(dateStr) {
  if (!dateStr) return new Date().toLocaleDateString('vi-VN');
  if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

let _adminTinyMCEArticle = null;
let _adminTinyMCEAnnouncement = null;
let _adminTinyMCEResource = null;

async function _initTinyMCEEditors() {
  await ensureTinyMCE();
  // TinyMCE configuration
  const tinyConfig = {
    height: 400,
    menubar: true,
    plugins: [
      'advlist', 'autolink', 'lists', 'link', 'image', 'charmap', 'preview',
      'anchor', 'searchreplace', 'visualblocks', 'code', 'fullscreen',
      'insertdatetime', 'media', 'table', 'help', 'wordcount'
    ],
    toolbar: 'undo redo | blocks | bold italic forecolor backcolor | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | table | link image media | removeformat code | help',
    content_style: 'body { font-family: Inter, sans-serif; font-size: 14px; } table { border-collapse: collapse; width: 100%; } table td, table th { border: 1px solid #ccc; padding: 8px; }',
    table_default_attributes: {
      border: '1',
      style: 'border-collapse: collapse; width: 100%;'
    },
    table_default_styles: {
      'border-collapse': 'collapse',
      'width': '100%'
    },
    images_upload_handler: (blobInfo, progress) => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject('Lỗi đọc ảnh');
        reader.readAsDataURL(blobInfo.blob());
      });
    },
    file_picker_types: 'image',
    automatic_uploads: true,
    images_reuse_filename: true,
    branding: false,
  };

  // Init article editor
  if (!_adminTinyMCEArticle) {
    tinymce.init({
      ...tinyConfig,
      selector: '#admin-tinymce-article',
      height: 450,
      setup: (editor) => {
        _adminTinyMCEArticle = editor;
      }
    });
  }

  // Init announcement editor
  if (!_adminTinyMCEAnnouncement) {
    tinymce.init({
      ...tinyConfig,
      selector: '#admin-tinymce-announcement',
      height: 300,
      setup: (editor) => {
        _adminTinyMCEAnnouncement = editor;
      }
    });
  }

  // Init resource editor
  if (!_adminTinyMCEResource) {
    tinymce.init({
      ...tinyConfig,
      selector: '#admin-tinymce-resource',
      height: 350,
      setup: (editor) => {
        _adminTinyMCEResource = editor;
      }
    });
  }
}

function adminOpenArticleEditor() {
  document.getElementById('admin-article-id').value = '';
  document.getElementById('admin-article-title').value = '';
  document.getElementById('admin-article-cover').value = '';
  const excerptInput = document.getElementById('admin-article-excerpt');
  if (excerptInput) excerptInput.value = '';
  const dateInput = document.getElementById('admin-article-date');
  if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];
  document.getElementById('admin-article-tags').value = '';
  document.getElementById('admin-article-category').value = 'Công nghệ chế biến';
  document.getElementById('admin-article-status').value = 'published';
  document.getElementById('admin-editor-title-label').textContent = '✏️ Soạn Thảo Bài Viết Mới';
  
  // Hide preview
  previewArticleCover('');
  
  if (_adminTinyMCEArticle) {
    _adminTinyMCEArticle.setContent('');
  }
  
  document.getElementById('admin-article-editor').style.display = '';
  setTimeout(() => _initTinyMCEEditors(), 100);
}

function adminEditArticle(id) {
  let articles = DB.getArticles();
  if (!articles || !articles.length) {
    if (window.ArticlesModule) articles = window.ArticlesModule.getArticlesData();
  }
  const article = articles.find(a => a.id === id);
  if (!article) return;

  console.log('[DEBUG] adminEditArticle - Setting cover URL:', article.cover);

  document.getElementById('admin-article-id').value = id;
  document.getElementById('admin-article-title').value = article.title || '';
  document.getElementById('admin-article-cover').value = article.cover || '';
  
  // Prevent auto-change by storing original value
  const coverInput = document.getElementById('admin-article-cover');
  if (coverInput) {
    coverInput.dataset.originalValue = article.cover || '';
  }
  
  // Preview ảnh bìa
  previewArticleCover(article.cover || '');
  
  const excerptInput = document.getElementById('admin-article-excerpt');
  if (excerptInput) excerptInput.value = article.excerpt || '';
  const dateInput = document.getElementById('admin-article-date');
  if (dateInput) dateInput.value = _formatDateForDateInput(article.date);
  document.getElementById('admin-article-tags').value = (article.tags || []).join(', ');
  document.getElementById('admin-article-category').value = article.category || 'Công nghệ chế biến';
  document.getElementById('admin-article-status').value = article.status || (article.featured ? 'pinned' : 'published');
  document.getElementById('admin-editor-title-label').textContent = `✏️ Chỉnh Sửa Bài Viết: ${article.title}`;
  document.getElementById('admin-article-editor').style.display = '';

  setTimeout(() => {
    _initTinyMCEEditors();
    if (_adminTinyMCEArticle && article.content) {
      _adminTinyMCEArticle.setContent(article.content);
    }
  }, 100);
}

function previewArticleCover(url) {
  const previewContainer = document.getElementById('admin-article-cover-preview');
  const previewImg = document.getElementById('admin-article-cover-img');
  if (!previewContainer || !previewImg) return;

  // Always clear the previous image first: a changed URL must never appear to use the old cover.
  previewContainer.style.display = 'none';
  previewImg.removeAttribute('src');
  previewImg.style.opacity = '1';
  previewImg.style.filter = 'none';

  const cleanUrl = (url || '').trim();
  if (!cleanUrl) return;

  let parsedUrl;
  try {
    parsedUrl = new URL(cleanUrl);
    if (!/^https?:$/.test(parsedUrl.protocol)) throw new Error('unsupported protocol');
  } catch {
    return;
  }

  // Ignore stale asynchronous results when the admin changes the URL again while an image loads.
  const requestId = String(Date.now());
  previewImg.dataset.previewRequestId = requestId;
  const loader = new Image();
  loader.onload = () => {
    if (previewImg.dataset.previewRequestId !== requestId) return;
    previewImg.src = cleanUrl;
    previewImg.alt = 'Xem trước ảnh bìa đã chọn';
    previewContainer.style.display = 'block';
  };
  loader.onerror = () => {
    if (previewImg.dataset.previewRequestId !== requestId) return;
    previewContainer.style.display = 'none';
    showToast('⚠️ Không thể tải ảnh từ URL này. Hãy dùng liên kết ảnh trực tiếp (HTTPS).', 'warning');
  };
  loader.src = cleanUrl;
}

function adminCloseArticleEditor() {
  document.getElementById('admin-article-editor').style.display = 'none';
}

function adminSaveArticle(forceStatus) {
  const title = document.getElementById('admin-article-title').value.trim();
  if (!title) { showToast('Vui lòng nhập tiêu đề bài viết!', 'error'); return; }
  
  const content = _adminTinyMCEArticle ? _adminTinyMCEArticle.getContent() : '';
  const textContent = _adminTinyMCEArticle ? _adminTinyMCEArticle.getContent({format: 'text'}).trim() : '';
  
  if (!textContent) { showToast('Nội dung bài viết không được để trống!', 'error'); return; }

  const status = forceStatus || document.getElementById('admin-article-status').value;
  const excerptInput = document.getElementById('admin-article-excerpt');
  const excerpt = excerptInput ? excerptInput.value.trim() : (textContent.slice(0, 140) + '...');
  
  // Validate cover URL - Chấp nhận mọi URL hợp lệ
  let coverUrl = document.getElementById('admin-article-cover').value.trim();
  
  if (coverUrl) {
    // Check if URL is valid
    if (!coverUrl.startsWith('http://') && !coverUrl.startsWith('https://')) {
      showToast('❌ URL ảnh bìa phải bắt đầu bằng http:// hoặc https://', 'error');
      return;
    }
    
    // Basic URL validation
    try {
      new URL(coverUrl);
    } catch (e) {
      showToast('❌ URL không hợp lệ. Vui lòng kiểm tra lại định dạng.', 'error');
      return;
    }
  } else {
    // Default cover nếu không nhập - để trống hoặc dùng placeholder
    coverUrl = '';
  }

  const articleId = document.getElementById('admin-article-id').value || ('art_' + Date.now());

  // Preserve existing views count or default to 0
  const existingArticle = DB.getArticles().find(a => a.id === articleId);
  const currentViews = existingArticle ? (existingArticle.views || 0) : 0;

  const dateInput = document.getElementById('admin-article-date');
  // Auto timestamp: new article gets today's publish date automatically
  let formattedDate;
  if (!existingArticle) {
    // Brand new article: use today as publish date
    formattedDate = new Date().toLocaleDateString('vi-VN');
  } else if (dateInput && dateInput.value) {
    // Existing article edit: respect admin's date choice
    formattedDate = _formatInputDateForDisplay(dateInput.value);
  } else {
    // Fallback: keep existing date
    formattedDate = existingArticle.date || new Date().toLocaleDateString('vi-VN');
  }

  const article = {
    id: articleId,
    title,
    excerpt,
    content,
    category: document.getElementById('admin-article-category').value || 'Công nghệ chế biến',
    status,
    featured: status === 'pinned',
    cover: coverUrl,
    date: formattedDate,
    readTime: `${Math.max(2, Math.ceil(textContent.length / 500))} phút đọc`,
    views: currentViews,
    tags: document.getElementById('admin-article-tags').value.split(',').map(t => t.trim()).filter(Boolean),
    author: NavController.currentUser?.name || 'Admin System',
  };

  console.log('[DEBUG] Saving article with cover URL:', coverUrl);
  console.log('[DEBUG] Full article object:', article);

  DB.saveArticle(article);
  adminCloseArticleEditor();
  renderAdminArticleList();

  if (window.ArticlesModule && window.ArticlesModule.renderArticlesView) {
    window.ArticlesModule.renderArticlesView();
  }

  showToast(status === 'draft' ? '📝 Đã lưu nháp bài viết!' : '🎉 Đã đăng bài viết và đồng bộ thành công!', 'success');
}

function renderAdminArticleList() {
  const container = document.getElementById('admin-article-list');
  if (!container) return;

  let articles = DB.getArticles();
  if (!articles || !articles.length) {
    articles = ArticlesModule.getArticlesData();
  }

  if (!articles || !articles.length) {
    container.innerHTML = '<p class="text-xs text-muted text-center py-4">Chưa có bài viết nào.</p>';
    return;
  }

  const statusLabel = (article) => {
    if (article.status === 'pinned' || article.featured) return '<span class="badge badge-warning">📌 Nổi bật</span>';
    if (article.status === 'draft') return '<span class="badge badge-secondary">📝 Nháp</span>';
    return '<span class="badge badge-success">✅ Đã đăng</span>';
  };

  container.innerHTML = [...articles]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .map(article => `
      <div class="article-card-admin">
        <img class="article-thumb" src="${escapeHtml(article.cover || 'https://placehold.co/300x200/e3f2fd/1976d2?text=No+Cover')}" alt="">
        <div class="article-info">
          <h4>${escapeHtml(article.title || 'Không có tiêu đề')}</h4>
          <p class="article-excerpt-preview">${escapeHtml(article.excerpt || 'Bài viết chưa có mô tả ngắn.')}</p>
          <div class="article-meta">
            <span>${escapeHtml(article.category || 'Chưa phân loại')}</span>
            <span>📅 ${escapeHtml(article.date || '')}</span>
            <span>👁️ ${Number(article.views) || 0}</span>
          </div>
        </div>
        <div class="article-actions-row">
          ${statusLabel(article)}
          <button class="btn btn-secondary btn-xs" onclick="adminEditArticle('${String(article.id).replace(/'/g, "\\'")}')">Sửa</button>
          <button class="btn btn-secondary btn-xs" onclick="adminTogglePinArticle('${String(article.id).replace(/'/g, "\\'")}')">${article.status === 'pinned' || article.featured ? 'Bỏ ghim' : 'Ghim'}</button>
          <button class="btn btn-danger btn-xs" onclick="adminDeleteArticle('${String(article.id).replace(/'/g, "\\'")}')">Xóa</button>
        </div>
      </div>
    `).join('');
}

function adminDeleteArticle(id) {
  if (!confirm('Bạn có chắc chắn muốn xóa bài viết này khỏi hệ thống?')) return;
  DB.deleteArticle(id);
  renderAdminArticleList();

  // Force reload articles module data
  if (window.ArticlesModule) {
    // Clear any cached data
    window.ArticlesModule.currentCategory = 'Tất cả';
    window.ArticlesModule.activeArticleId = null;
    // Re-render if user is on articles page
    window.ArticlesModule.renderArticlesView();
  }

  showToast('🗑️ Đã xóa bài viết thành công.', 'info');
}

function adminTogglePinArticle(id) {
  let articles = DB.getArticles();
  if (!articles || !articles.length) {
    if (window.ArticlesModule) articles = window.ArticlesModule.getArticlesData();
  }
  const article = articles.find(a => a.id === id);
  if (!article) return;

  const isCurrentlyPinned = article.status === 'pinned' || article.featured;
  article.status = isCurrentlyPinned ? 'published' : 'pinned';
  article.featured = !isCurrentlyPinned;

  DB.saveArticle(article);
  renderAdminArticleList();

  if (window.ArticlesModule && window.ArticlesModule.renderArticlesView) {
    window.ArticlesModule.renderArticlesView();
  }

  showToast(article.featured ? '📌 Đã ghim bài viết lên vị trí Nổi Bật (Hero)!' : 'ℹ️ Đã bỏ ghim bài viết.', 'info');
}

/* ─── RICH ANNOUNCEMENT ────────────────────────────────────────────────────── */
async function handleAdminPostAnnouncement() {
  const titleInput = document.getElementById('admin-announcement-title');
  const typeSelect = document.getElementById('admin-announcement-type');
  const scopeSelect = document.getElementById('admin-announcement-scope');
  const title = titleInput ? titleInput.value.trim() : '';
  const type = typeSelect ? typeSelect.value : 'info';
  const scope = scopeSelect ? scopeSelect.value : 'all';

  let content = '';
  if (_adminTinyMCEAnnouncement) {
    content = _adminTinyMCEAnnouncement.getContent();
    if (!_adminTinyMCEAnnouncement.getContent({format: 'text'}).trim()) {
      showToast('Vui lòng nhập nội dung thông báo!', 'error'); return;
    }
  } else {
    const contentInput = document.getElementById('admin-announcement-content');
    content = contentInput ? contentInput.value.trim() : '';
  }

  if (!title) { showToast('Vui lòng nhập tiêu đề thông báo!', 'error'); return; }
  if (!content) { showToast('Vui lòng nhập nội dung thông báo!', 'error'); return; }

  const result = await DB.addAnnouncement({ title, content, type, category: type, scope, author: NavController.currentUser?.name || 'Admin' });
  if (document.getElementById('notification-center-shell')) renderNotificationCenter();
  renderAdminAnnouncementList();

  if (!result.synced) {
    showToast('Chưa gửi được thông báo lên Cloud. Bản nháp đã lưu trên máy này để thử lại.', 'warning');
    return;
  }

  showToast('📢 Đã gửi thông báo đến học viên.', 'success');
  if (titleInput) titleInput.value = '';
  if (_adminTinyMCEAnnouncement) _adminTinyMCEAnnouncement.setContent('');
}

function renderAdminAnnouncementList() {
  const el = document.getElementById('admin-announcement-list');
  if (!el) return;
  const list = DB.getAnnouncements();
  if (!list.length) { el.innerHTML = `<div class="text-xs text-muted text-center py-3">Chưa có thông báo nào.</div>`; return; }
  const typeIcon = { info: '💡', update: '🚀', alert: '⚠️', success: '🎉' };
  const scopeLabel = a => a.scope === 'premium'
    ? '💎 PREMIUM'
    : a.scope === 'newbie'
      ? '🌱 NEWBIE'
      : a.scope === 'user'
        ? `👤 Riêng: ${escapeHtml(a.recipientEmail || 'không rõ')}`
        : '👥 Tất cả';
  el.innerHTML = list.slice(0, 20).map(a => `
    <div class="feedback-item" style="padding:10px 12px;">
      <div class="fb-icon">${typeIcon[a.type] || '📢'}</div>
      <div class="fb-body">
        <h5>${escapeHtml(a.title)}</h5>
        <p>${new Date(a.createdAt).toLocaleDateString('vi-VN')} · ${a.category || a.type || 'info'} · Phạm vi: ${scopeLabel(a)}</p>
      </div>
      <button class="btn btn-danger btn-xs" onclick="adminDeleteAnnouncement('${escapeAttr(a.id)}')"><i class="fa-solid fa-trash"></i></button>
    </div>
  `).join('');
}

async function adminDeleteAnnouncement(id) {
  const result = await DB.deleteAnnouncement(id);
  if (NotificationCenterState.selectedId === id) NotificationCenterState.selectedId = null;
  renderAdminAnnouncementList();
  if (document.getElementById('notification-center-shell')) renderNotificationCenter();
  showToast(result.synced ? 'Đã xóa thông báo.' : 'Đã xóa trên máy này nhưng chưa xóa được trên Cloud. Thông báo có thể xuất hiện lại.', result.synced ? 'info' : 'warning');
}

/* ─── SUPPORT TICKETS ─────────────────────────────────────────────────────── */
async function refreshFeedbacksFromServer({ render = true } = {}) {
  try {
    const remoteFeedbacks = await pullFeedbacksFromServer();
    const merged = DB.mergeFeedbacksFromServer(remoteFeedbacks);
    if (render && document.getElementById('report-ticket-history-list')) renderUserTicketHistory();
    if (render && document.getElementById('admin-feedback-list')) renderAdminFeedbackInbox();
    return merged;
  } catch (error) {
    console.warn('[Feedback] Không thể tải ticket từ cloud:', error);
    return null;
  }
}
window.refreshFeedbacksFromServer = refreshFeedbacksFromServer;

function renderUserTicketHistory() {
  const container = document.getElementById('report-ticket-history-list'); if (!container) return;
  const user = NavController.currentUser || {}; const email = (user.email || '').toLowerCase();
  const tickets = DB.getFeedbacks().filter(f => email && (f.userEmail || '').toLowerCase() === email);
  document.getElementById('report-ticket-count').textContent = tickets.length;
  const statusLabel = { submitted:'Đã gửi', acknowledged:'Đã ghi nhận', processing:'Đang xử lý', fixed:'Đã sửa', unable:'Không tái hiện được' };
  container.innerHTML = tickets.length ? tickets.map(t => `<article class="report-history-item"><div><strong>${escapeHtml(t.ticketCode || t.id)}</strong><span class="report-status ${t.status}">${statusLabel[t.status] || t.status}</span></div><h3>${escapeHtml(t.title || t.content)}</h3><p>${new Date(t.updatedAt || t.createdAt).toLocaleString('vi-VN')}</p>${t.adminResponse ? `<p><strong>Phản hồi từ đội ngũ:</strong> ${escapeHtml(t.adminResponse)}</p>` : ''}</article>`).join('') : '<div class="report-history-empty">Chưa có ticket nào. Ticket mới sẽ xuất hiện ở đây.</div>';
}
async function submitSupportTicket(event) {
  event.preventDefault(); const user = NavController.currentUser;
  if (!user?.email) { showToast('Vui lòng đăng nhập trước khi gửi ticket để nhận phản hồi riêng.', 'error'); return; }
  const content = document.getElementById('report-ticket-content').value.trim(); const title = document.getElementById('report-ticket-title').value.trim();
  if (!title || !content) return;
  const result = await DB.submitFeedback({ type: document.getElementById('report-ticket-type').value, priority: document.getElementById('report-ticket-priority').value, title, content, page: document.getElementById('report-ticket-page').value || location.pathname, device: navigator.userAgent, userName: user.name || user.displayName || user.email, userEmail: user.email });
  document.getElementById('report-ticket-result').textContent = result.synced ? `Đã gửi ${result.item.ticketCode}. Bạn sẽ nhận phản hồi riêng tại Trung tâm Thông báo.` : `Đã lưu ${result.item.ticketCode} trên thiết bị, nhưng chưa đồng bộ đến Admin.`;
  event.target.reset(); document.getElementById('report-ticket-page').value = location.pathname; document.getElementById('report-ticket-device').value = navigator.userAgent;
  renderUserTicketHistory(); showToast(result.synced ? 'Đã gửi ticket hỗ trợ đến Admin.' : 'Ticket chưa đến Admin vì đồng bộ cloud thất bại.', result.synced ? 'success' : 'warning');
}
async function initSupportTicketPage() { const page = document.getElementById('report-ticket-page'), device = document.getElementById('report-ticket-device'); if (page) page.value = location.pathname; if (device) device.value = navigator.userAgent; await refreshFeedbacksFromServer(); renderUserTicketHistory(); }
window.submitSupportTicket = submitSupportTicket;
window.initSupportTicketPage = initSupportTicketPage;

/* ─── FEEDBACK INBOX ───────────────────────────────────────────────────────── */
async function openAdminFeedbackInbox() {
  await refreshFeedbacksFromServer({ render: false });
  renderAdminFeedbackInbox();
}
window.openAdminFeedbackInbox = openAdminFeedbackInbox;

function renderAdminFeedbackInbox() {
  const el = document.getElementById('admin-feedback-list');
  const filterEl = document.getElementById('admin-feedback-filter');
  const filter = filterEl ? filterEl.value : 'all';
  if (!el) return;

  let feedbacks = DB.getFeedbacks();
  if (['submitted', 'acknowledged', 'processing', 'fixed', 'unable'].includes(filter)) {
    feedbacks = feedbacks.filter(f => f.status === filter);
  } else if (['bug', 'content', 'feature', 'other'].includes(filter)) {
    feedbacks = feedbacks.filter(f => f.type === filter);
  }

  // Update badge
  const unreadCount = DB.getFeedbacks().filter(f => f.status === 'submitted').length;
  const badge = document.getElementById('admin-feedback-badge');
  if (badge) { badge.textContent = unreadCount; badge.style.display = unreadCount > 0 ? 'inline-flex' : 'none'; }

  if (!feedbacks.length) {
    el.innerHTML = `<div class="text-xs text-muted text-center py-4">${filter === 'all' ? 'Chưa có phản hồi nào từ học viên.' : 'Không có phản hồi nào ở trạng thái này.'}</div>`;
    return;
  }

  const typeIcon = { bug: '🐛', content: '📚', feature: '✨', other: '📝' };
  const statusLabel = { submitted:'Mới gửi', acknowledged:'Đã ghi nhận', processing:'Đang xử lý', fixed:'Đã sửa', unable:'Không tái hiện được' };
  el.innerHTML = feedbacks.map(f => `
    <article class="support-admin-ticket">
      <header><div><span class="fb-icon">${typeIcon[f.type] || '💬'}</span><strong>${escapeHtml(f.ticketCode || f.id)} · ${escapeHtml(f.title || 'Phản hồi')}</strong></div><span class="report-status ${f.status}">${statusLabel[f.status] || f.status}</span></header>
      <p class="support-admin-user">${escapeHtml(f.userName)} · ${escapeHtml(f.userEmail)} · ${escapeHtml(f.priority || 'normal')}</p><p>${escapeHtml(f.content)}</p><small>${escapeHtml(f.page || '')} · ${new Date(f.createdAt).toLocaleString('vi-VN')}</small>
      <div class="support-admin-history">${(f.history || []).map(h => `<span>${escapeHtml(h.status)} · ${escapeHtml(h.message)} · ${new Date(h.at).toLocaleString('vi-VN')}</span>`).join('')}</div>
      <textarea id="admin-response-${f.id}" class="form-textarea" rows="2" placeholder="Ghi chú gửi riêng cho người báo lỗi...">${escapeHtml(f.adminResponse || '')}</textarea>
      <div class="fb-actions">${[['acknowledged','Ghi nhận'],['processing','Đang xử lý'],['fixed','Đã sửa'],['unable','Không tái hiện được']].map(([s,l]) => `<button class="btn btn-secondary btn-xs" onclick="adminMarkFeedback('${f.id}','${s}')">${l}</button>`).join('')}<button class="btn btn-danger btn-xs" onclick="adminDeleteFeedback('${f.id}')"><i class="fa-solid fa-trash"></i></button></div>
    </article>`).join('');
}

async function adminMarkFeedback(id, status) {
  const feedback = DB.getFeedbacks().find(f => f.id === id); if (!feedback) return;
  const response = document.getElementById(`admin-response-${id}`)?.value.trim() || '';
  const label = { acknowledged:'Đã ghi nhận', processing:'Đang xử lý', fixed:'Đã sửa', unable:'Không tái hiện được' }[status] || status;
  const result = await DB.updateFeedback(id, { status, adminResponse: response, historyEntry: { status, message: response || `Ticket ${label.toLowerCase()}.`, actor: 'Admin' } });
  if (!result.synced) { showToast('Không gửi được cập nhật lên Cloud; trạng thái chỉ lưu trên máy này.', 'warning'); renderAdminFeedbackInbox(); return; }
  // Server tạo thông báo riêng cho học viên trong cùng giao dịch PATCH.
  await refreshFeedbacksFromServer();
  await window.refreshAnnouncementsFromServer?.();
  renderAdminDashboard();
  if (document.getElementById('notification-center-shell')) renderNotificationCenter();
  showToast('Đã cập nhật ticket và gửi thông báo đến học viên.', 'success');
}

async function adminDeleteFeedback(id) {
  if (!confirm('Xóa phản hồi này?')) return;
  const result = await DB.deleteFeedback(id);
  showToast(result.synced ? 'Đã xóa ticket và đồng bộ cloud.' : 'Đã xóa cục bộ, cloud chưa đồng bộ.', result.synced ? 'info' : 'warning');
  if (result.synced) await refreshFeedbacksFromServer(); else renderAdminFeedbackInbox();
}

/* ─── RESOURCES ─────────────────────────────────────────────────────────────── */
function _populateResourceSubjectDropdown() {
  const select = document.getElementById('admin-resource-subject');
  if (!select) {
    console.warn('[Resources] Dropdown not found: admin-resource-subject');
    return;
  }
  const subjects = getAllSubjects();
  console.log('[Resources] Populating dropdown with', subjects.length, 'subjects');
  if (!subjects || subjects.length === 0) {
    select.innerHTML = '<option value="">Không có môn học nào</option>';
    return;
  }
  select.innerHTML = subjects.map(s => `<option value="${s.id}">${s.code} — ${s.name}</option>`).join('');
}

function renderAdminResourceList() {
  const el = document.getElementById('admin-resource-list');
  const subjectEl = document.getElementById('admin-resource-subject');
  if (!el || !subjectEl) return;
  const subjectId = subjectEl.value;
  const resources = DB.getResources(subjectId);

  if (!resources.length) {
    el.innerHTML = `<div class="text-xs text-muted text-center py-4">Chưa có tài nguyên nào cho môn này.</div>`;
    return;
  }
  const typeIcon = { slide: '🎞️', outline: '📄', exam: '📝', video: '▶️', reference: '📚' };
  el.innerHTML = resources.map(r => `
    <div class="resource-item">
      <div class="res-icon">${typeIcon[r.type] || '📁'}</div>
      <div class="res-body">
        <a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.name)}</a>
        <div class="res-meta">${r.type}${r.year ? ' &middot; ' + r.year : ''} &middot; ${new Date(r.createdAt).toLocaleDateString('vi-VN')}</div>
      </div>
      <button class="btn btn-danger btn-xs" onclick="adminDeleteResource('${r.id}')"><i class="fa-solid fa-trash"></i></button>
    </div>
  `).join('');
}

let _currentResourceInputMode = 'url';
function switchResourceInputMode(mode) {
  _currentResourceInputMode = mode;
  ['url', 'file', 'editor'].forEach(m => {
    const box = document.getElementById(`resinput-${m}`);
    const btn = document.getElementById(`resmode-${m}`);
    if (box) box.style.display = m === mode ? '' : 'none';
    if (btn) btn.classList.toggle('active', m === mode);
  });
  if (mode === 'editor') {
    setTimeout(() => _initTinyMCEEditors(), 100);
  }
}

async function adminSaveResource() {
  const subjectId = document.getElementById('admin-resource-subject')?.value;
  const type = document.getElementById('admin-resource-type')?.value;
  const name = document.getElementById('admin-resource-name')?.value.trim();
  const year = document.getElementById('admin-resource-year')?.value.trim();

  if (!subjectId || !name) { showToast('Vui lòng chọn Môn học và nhập Tên tài nguyên!', 'error'); return; }

  let url = '';
  let content = '';
  let fileName = '';

  if (_currentResourceInputMode === 'url') {
    url = document.getElementById('admin-resource-url')?.value.trim();
    if (!url) { showToast('Vui lòng nhập Link URL tài nguyên!', 'error'); return; }
  } else if (_currentResourceInputMode === 'file') {
    const fileInput = document.getElementById('admin-resource-file-input');
    if (fileInput && fileInput.files && fileInput.files.length) {
      const file = fileInput.files[0];
      if (file.size > 650_000) {
        showToast('Tệp lớn hơn ~650 KB chưa lưu được lên Cloud. Hãy dùng tab "Nhập Link URL" (Google Drive/YouTube) cho tệp lớn.', 'error');
        return;
      }
      fileName = file.name;
      try {
        const dataUrl = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = e => res(e.target.result);
          r.onerror = rej;
          r.readAsDataURL(file);
        });
        url = dataUrl;
      } catch {
        url = '';
      }
    } else {
      showToast('Vui lòng chọn File tài liệu tải lên!', 'error'); return;
    }
  } else if (_currentResourceInputMode === 'editor') {
    if (_adminTinyMCEResource) {
      content = _adminTinyMCEResource.getContent();
      if (!_adminTinyMCEResource.getContent({format: 'text'}).trim()) {
        showToast('Nội dung soạn thảo không được để trống!', 'error'); return;
      }
    }
  }

  try {
    const result = await DB.saveResource({
      subjectId,
      type,
      name,
      url,
      content,
      fileName,
      year,
      inputMode: _currentResourceInputMode,
      author: NavController.currentUser?.name || 'Admin'
    });
    renderAdminResourceList();

    if (!result.synced) {
      showToast(result.reason === 'resource-too-large'
        ? 'Tài nguyên quá lớn để lưu Cloud (giới hạn ~650 KB). Tài nguyên chỉ được lưu trên máy này.'
        : 'Chưa gửi được tài nguyên lên Cloud. Bản lưu tạm vẫn còn trên máy này để thử lại.', 'warning');
      return;
    }

    showToast('🎉 Đã lưu tài nguyên và đồng bộ lên Cloud!', 'success');
    document.getElementById('admin-resource-name').value = '';
    document.getElementById('admin-resource-url').value = '';
    document.getElementById('admin-resource-year').value = '';
    if (_adminTinyMCEResource) _adminTinyMCEResource.setContent('');
    const fileInput = document.getElementById('admin-resource-file-input');
    if (fileInput) fileInput.value = '';
  } catch (error) {
    showToast(error?.message === 'resource-storage-quota'
      ? 'Bộ nhớ trình duyệt đã đầy nên chưa lưu được tài nguyên. Hãy dùng link Drive hoặc xóa bớt dữ liệu.'
      : 'Không lưu được tài nguyên. Vui lòng thử lại.', 'error');
  }
}

async function adminDeleteResource(id) {
  if (!confirm('Xóa tài nguyên này?')) return;
  const result = await DB.deleteResource(id);
  renderAdminResourceList();
  showToast(result.synced ? 'Đã xóa tài nguyên.' : 'Đã xóa trên máy này nhưng chưa xóa được trên Cloud. Tài nguyên có thể xuất hiện lại.', result.synced ? 'info' : 'warning');
}

/* ─── AI BANK 4-STEP WORKFLOW ──────────────────────────────────────────────── */
let _bankExtractedText = '';
let _bankGeneratedQuestions = [];

function _populateBankSubjectDropdown() {
  const select = document.getElementById('admin-bank-subject');
  if (!select) return;
  const subjects = getAllSubjects();
  select.innerHTML = subjects.map(s => `<option value="${s.id}">${s.code} — ${s.name}</option>`).join('');
}

function switchBankSourceMode(mode) {
  ['file', 'paste', 'url'].forEach(m => {
    document.getElementById(`bank-source-${m}`).style.display = m === mode ? '' : 'none';
    document.getElementById(`srcmode-${m}`).classList.toggle('active', m === mode);
  });
}

async function adminBankExtractFile() {
  const fileInput = document.getElementById('admin-bank-file');
  if (!fileInput?.files?.length) { showToast('Chọn file trước!', 'error'); return; }
  const file = fileInput.files[0];
  const preview = document.getElementById('admin-bank-file-preview');
  preview.style.display = '';
  preview.textContent = '⏳ Đang đọc file...';

  try {
    let text = '';
    if (file.name.endsWith('.pdf')) {
      await ensurePdfJs();
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        text += tc.items.map(s => s.str).join(' ') + '\n';
      }
    } else if (file.name.endsWith('.docx') || file.name.endsWith('.doc')) {
      await ensureMammoth();
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      text = result.value;
    } else {
      text = await file.text();
    }
    _bankExtractedText = text.slice(0, 80000);
    preview.textContent = `✅ Đã đọc ${_bankExtractedText.length} ký tự.\n\n${_bankExtractedText.slice(0, 500)}...`;
    showToast('✅ Đã bóc tách nội dung file thành công!', 'success');
  } catch (e) {
    preview.textContent = '❌ Lỗi đọc file: ' + e.message;
    showToast('Lỗi đọc file: ' + e.message, 'error');
  }
}

async function adminBankFetchURL() {
  const urlInput = document.getElementById('admin-bank-url');
  const status = document.getElementById('admin-bank-url-status');
  const preview = document.getElementById('admin-bank-url-preview');
  const url = urlInput?.value?.trim();
  if (!url) { showToast('Nhập URL trước!', 'error'); return; }

  status.textContent = '⏳ Đang dùng Jina AI Reader để đọc trang web...';
  status.style.color = 'var(--text-muted)';
  preview.style.display = 'none';

  try {
    const content = await fetchWebContent(url);
    _bankExtractedText = content;
    preview.style.display = '';
    preview.textContent = `✅ Đã đọc ${content.length} ký tự từ URL.\n\n${content.slice(0, 600)}...`;
    status.textContent = `✅ Thành công! Đọc được ${content.length.toLocaleString()} ký tự.`;
    status.style.color = 'var(--success)';
    showToast('✅ Jina AI đã đọc xong nội dung trang web!', 'success');
  } catch (e) {
    status.textContent = '❌ Không thể đọc URL: ' + e.message + '. Hãy thử paste nội dung thủ công.';
    status.style.color = 'var(--danger)';
  }
}

function adminBankGoStep(stepNum) {
  const panels = [1, 2, 3, 4];
  panels.forEach(n => {
    const panel = document.getElementById(`admin-bank-panel-${n}`);
    const step = document.getElementById(`bank-step-${n}`);
    if (panel) panel.style.display = n === stepNum ? '' : 'none';
    if (step) {
      step.classList.toggle('active', n === stepNum);
      step.classList.toggle('done', n < stepNum);
    }
  });

  if (stepNum === 2) _populateBankSubjectDropdown();
  if (stepNum === 3) _renderBankReviewList();
  if (stepNum === 4) _renderBankSummary();
}

function setAdminBankCount(n) {
  const input = document.getElementById('admin-bank-count');
  if (input) { input.value = n; }
  const est = document.getElementById('bank-est-count');
  if (est) est.textContent = n;
}

async function adminBankGenerateQuestions() {
  const sourceText = _bankExtractedText ||
    document.getElementById('admin-bank-paste-text')?.value?.trim() ||
    '';

  if (!sourceText || sourceText.length < 100) {
    showToast('Cần ít nhất 100 ký tự nội dung nguồn để sinh câu hỏi!', 'error');
    return;
  }

  const count = parseInt(document.getElementById('admin-bank-count')?.value) || 20;
  const difficulty = document.getElementById('admin-bank-difficulty')?.value || 'mixed';
  const model = document.getElementById('admin-bank-model')?.value || 'google/gemini-2.0-flash-exp:free';
  const subjectId = document.getElementById('admin-bank-subject')?.value || DB.getActiveSubject();
  const subjectName = getAllSubjects().find(s => s.id === subjectId)?.name || subjectId;

  const difficultyText = { mixed: 'hỗn hợp (dễ/trung bình/khó)', easy: 'dễ', medium: 'trung bình', hard: 'khó' }[difficulty] || 'hỗn hợp';

  const btn = document.querySelector('#admin-bank-panel-2 .btn-success');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI đang sinh câu hỏi...'; }

  try {
    const prompt = `Bạn là chuyên gia soạn câu hỏi trắc nghiệm cho môn học "${subjectName}".
Dựa trên nội dung giáo trình sau, hãy sinh chính xác ${count} câu hỏi trắc nghiệm độ khó ${difficultyText}.

YÊU CẦU FORMAT — Trả về JSON hợp lệ (chỉ JSON, không có text khác):
[
  {
    "q": "Câu hỏi đầy đủ?",
    "options": ["A. Đáp án A", "B. Đáp án B", "C. Đáp án C", "D. Đáp án D"],
    "correct": 0,
    "difficulty": 1,
    "exp": "Giải thích ngắn gọn tại sao đáp án đúng."
  }
]
Trong đó: correct = index 0-3, difficulty = 1(dễ) 2(trung bình) 3(khó).

NỘI DUNG GIÁO TRÌNH:
---
${sourceText.slice(0, 12000)}
---

Sinh đúng ${count} câu. Chỉ trả về JSON array, không có bình luận nào khác.`;

    const rawText = await AIPool.callChat({
      provider: 'openrouter',
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      maxTokens: 16000
    });

    // Parse JSON từ response
    const match = rawText.match(/\[[\s\S]*\]/);
    if (!match) throw new Error('Không tìm thấy JSON hợp lệ trong phản hồi AI');
    const questions = JSON.parse(match[0]);
    if (!Array.isArray(questions) || !questions.length) throw new Error('Danh sách câu hỏi rỗng');

    _bankGeneratedQuestions = questions.map((q, i) => ({
      ...q,
      subjectId,
      _tempIdx: i,
      _markedDelete: false,
    }));

    showToast(`🎉 AI đã sinh ${_bankGeneratedQuestions.length} câu hỏi thành công!`, 'success');
    adminBankGoStep(3);
  } catch (e) {
    showToast('Lỗi sinh câu hỏi: ' + e.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-robot"></i> Bắt Đầu Sinh Câu Hỏi'; }
  }
}

function _renderBankReviewList() {
  const el = document.getElementById('admin-bank-questions-list');
  if (!el) return;
  if (!_bankGeneratedQuestions.length) {
    el.innerHTML = `<div class="text-xs text-muted text-center py-4">Không có câu hỏi nào. Quay lại bước trước và chạy AI.</div>`;
    return;
  }

  el.innerHTML = _bankGeneratedQuestions.map((q, i) => `
    <div class="bank-review-card ${q._markedDelete ? 'marked-delete' : ''}" id="brc-${i}">
      <div class="brc-header">
        <span class="brc-num">Câu ${i + 1} / ${_bankGeneratedQuestions.length} &nbsp; 
          <span class="text-xs" style="color:${q.difficulty===3?'var(--danger)':q.difficulty===2?'var(--accent)':'var(--success)'}">
            ${q.difficulty === 3 ? '🔥 Khó' : q.difficulty === 2 ? '🤔 TB' : '😊 Dễ'}
          </span>
        </span>
        <button class="btn btn-danger btn-xs" onclick="_bankToggleDelete(${i})">${q._markedDelete ? '↩️ Khôi phục' : '🗑️ Xóa câu'}</button>
      </div>
      <textarea class="brc-q" rows="2" onchange="_bankUpdateQ(${i},'q',this.value)">${escapeHtml(q.q || '')}</textarea>
      <div class="brc-options">
        ${(q.options || []).map((opt, oi) => `
          <div class="brc-option">
            <input type="radio" name="correct-${i}" value="${oi}" ${q.correct === oi ? 'checked' : ''} onchange="_bankUpdateQ(${i},'correct',${oi})">
            <input type="text" value="${escapeHtml(opt)}" onchange="_bankUpdateQ(${i},'opt${oi}',this.value)">
          </div>
        `).join('')}
      </div>
      <textarea class="brc-exp" rows="2" placeholder="Giải thích..." onchange="_bankUpdateQ(${i},'exp',this.value)">${escapeHtml(q.exp || '')}</textarea>
    </div>
  `).join('');

  _updateBankCounts();
}

function _bankToggleDelete(idx) {
  _bankGeneratedQuestions[idx]._markedDelete = !_bankGeneratedQuestions[idx]._markedDelete;
  const card = document.getElementById(`brc-${idx}`);
  if (card) card.classList.toggle('marked-delete', _bankGeneratedQuestions[idx]._markedDelete);
  _updateBankCounts();
}

function _bankUpdateQ(idx, field, val) {
  const q = _bankGeneratedQuestions[idx];
  if (!q) return;
  if (field === 'q') q.q = val;
  else if (field === 'exp') q.exp = val;
  else if (field === 'correct') q.correct = parseInt(val);
  else if (field.startsWith('opt')) {
    const oi = parseInt(field.replace('opt', ''));
    if (!q.options) q.options = [];
    q.options[oi] = val;
  }
  _updateBankCounts();
}

function _updateBankCounts() {
  const remaining = _bankGeneratedQuestions.filter(q => !q._markedDelete).length;
  const remEl = document.getElementById('bank-remaining-count');
  const confEl = document.getElementById('bank-confirm-count');
  if (remEl) remEl.textContent = remaining;
  if (confEl) confEl.textContent = remaining;
}

function adminBankAddBlankQuestion() {
  _bankGeneratedQuestions.push({
    q: 'Câu hỏi mới...',
    options: ['A. Đáp án A', 'B. Đáp án B', 'C. Đáp án C', 'D. Đáp án D'],
    correct: 0,
    difficulty: 1,
    exp: '',
    subjectId: document.getElementById('admin-bank-subject')?.value || DB.getActiveSubject(),
    _tempIdx: _bankGeneratedQuestions.length,
    _markedDelete: false,
  });
  _renderBankReviewList();
}

function _renderBankSummary() {
  const el = document.getElementById('admin-bank-summary');
  if (!el) return;
  const valid = _bankGeneratedQuestions.filter(q => !q._markedDelete);
  const subjectId = valid[0]?.subjectId || '';
  const subjectName = getAllSubjects().find(s => s.id === subjectId)?.name || subjectId;
  const byDiff = { 1: 0, 2: 0, 3: 0 };
  valid.forEach(q => { byDiff[q.difficulty || 1]++; });
  el.innerHTML = `
    <div class="grid-2 gap-3">
      <div><div class="text-xs text-muted">Môn học đích</div><div class="font-bold">${escapeHtml(subjectName)}</div></div>
      <div><div class="text-xs text-muted">Tổng câu sẽ lưu</div><div class="font-bold text-primary text-xl">${valid.length} câu</div></div>
      <div><div class="text-xs text-muted">Dễ</div><div class="font-bold text-success">${byDiff[1]} câu</div></div>
      <div><div class="text-xs text-muted">Trung bình</div><div class="font-bold" style="color:var(--accent)">${byDiff[2]} câu</div></div>
      <div><div class="text-xs text-muted">Khó</div><div class="font-bold text-danger">${byDiff[3]} câu</div></div>
    </div>
  `;
}

async function adminBankConfirmSave() {
  const valid = _bankGeneratedQuestions.filter(q => !q._markedDelete);
  if (!valid.length) { showToast('Không có câu hỏi hợp lệ để lưu!', 'error'); return; }

  const btn = document.getElementById('admin-bank-confirm-btn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu vào kho...'; }

  try {
    const added = DB.addQuestions(valid.map(q => {
      const { _tempIdx, _markedDelete, ...clean } = q;
      return clean;
    }), { skipSync: false });

    showToast(`🎉 Đã lưu ${added} câu hỏi vào kho và đồng bộ lên Server Cloud thành công!`, 'success');
    _bankGeneratedQuestions = [];
    _bankExtractedText = '';
    adminBankGoStep(1);
    renderAdminDashboard();
  } catch (e) {
    showToast('Lỗi lưu câu hỏi: ' + e.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-database"></i> Xác Nhận Lưu Vào Kho & Đồng Bộ Server Cloud'; }
  }
}

/* ─── STUDY READER ───────────────────────────────────────────────────────── */
let _studyReaderContext = null;
let _studyReaderNoteTimer = null;
let _studyReaderAnnotationEnabled = false;
let _studyReaderAnnotationColor = '#2563eb';
let _studyReaderPendingPatch = null;
let _studyReaderPendingRange = null;
let _studyReaderHlSeq = 0;
let _studyReaderResizeObs = null;
let _studyReaderResizeRaf = 0;
let _studyReaderSelectionTimer = null;
let _studyReaderExtrasBound = false;

function isStudyReaderAllowedUrl(value) {
  if (!value) return false;
  const str = String(value).trim();
  if (!str) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(str)) {
    return true;
  }
  if (str.startsWith('blob:') || str.startsWith('/') || str.startsWith('./') || str.startsWith('../')) {
    return true;
  }
  try {
    const baseUrl = typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost';
    const parsed = new URL(str, baseUrl);
    return ['http:', 'https:', 'blob:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}
function buildLessonOutline(blocks = []) {
  return (Array.isArray(blocks) ? blocks : []).filter(b => b?.type === 'heading')
    .map((b, i) => ({ id: `reader-heading-${i}`, level: String(b.level || 'h2').toLowerCase() === 'h3' ? 'h3' : 'h2', title: String(b.content || '').replace(/<[^>]*>/g, '').trim() || `Phần ${i + 1}` }));
}
function studyReaderResourceCategory(r = {}) {
  if (/đề thi|exam|giữa kỳ|cuối kỳ|thi thử|ngân hàng đề/i.test(String(r.name || ''))) return 'exam';
  const type = String(r.type || '').toLowerCase();
  if (type === 'exam' || type === 'quiz') return 'exam';
  return 'lecture';
}
function getStudyReaderDetails(context = {}) {
  if (context.summaryResult) {
    return {
      ...context,
      details: { chapters: [] },
      resources: [],
      resource: null,
      lesson: null,
      summaryResult: context.summaryResult
    };
  }
  const details = DB.getSubjectDetails(context.subjectId) || {};
  const visibleResources = DB.getResources(context.subjectId).filter(r => r.readerConfig?.visibility !== 'draft');
  const resource = context.resourceId ? visibleResources.find(r => r.id === context.resourceId) : null;
  const resourceCategory = context.resourceCategory === 'exam' || context.resourceCategory === 'lecture' ? context.resourceCategory : studyReaderResourceCategory(resource || {});
  const resources = visibleResources.filter(r => studyReaderResourceCategory(r) === resourceCategory);
  let found = null;
  for (const chapter of details.chapters || []) for (const lesson of chapter.lessons || []) if (lesson.id === (context.lessonId || resource?.readerConfig?.lessonId)) found = { chapter, lesson };
  if (!found && !resource && NavController.pendingReaderRoute?.subject !== context.subjectId) { const chapter = (details.chapters || []).find(c => c.lessons?.length); if (chapter) found = { chapter, lesson: chapter.lessons[0] }; }
  return { ...context, details, resources, resource, resourceCategory, lesson: found?.lesson || null, chapterId: found?.chapter?.id || context.chapterId || resource?.readerConfig?.chapterId || null };
}
function stripStudyReaderText(value) { const el = document.createElement('div'); el.innerHTML = String(value || ''); return (el.textContent || '').replace(/\s+/g, ' ').trim(); }
function extractStudyReaderText(context = _studyReaderContext || {}) {
  const data = getStudyReaderDetails(context);
  if (data.summaryResult) {
    const result = data.summaryResult;
    return [
      result.title,
      result.overview,
      ...(result.key_points || []),
      ...(result.chapters || []).flatMap(chapter => [chapter.title, chapter.content, ...(chapter.key_points || [])])
    ].filter(Boolean).join('\n\n');
  }
  return data.resource ? [data.resource.name, stripStudyReaderText(data.resource.content), data.resource.description].filter(Boolean).join('\n\n') : [data.lesson?.title, ...(data.lesson?.blocks || []).map(b => stripStudyReaderText(b.content))].filter(Boolean).join('\n\n');
}
function safeStudyReaderRichText(html) {
  const template = document.createElement('template'); template.innerHTML = String(html || '');
  const allowed = new Set(['P','DIV','SPAN','BR','STRONG','B','EM','I','U','S','DEL','SUB','SUP','UL','OL','LI','H1','H2','H3','H4','H5','H6','BLOCKQUOTE','PRE','CODE','A','IMG','FIGURE','FIGCAPTION','TABLE','THEAD','TBODY','TFOOT','TR','TH','TD','VIDEO','SOURCE','IFRAME','HR']);
  template.content.querySelectorAll('*').forEach(node => {
    if (!allowed.has(node.tagName)) return node.replaceWith(document.createTextNode(node.textContent || ''));
    const rawAlign = (node.style ? node.style.textAlign : '') || node.getAttribute('align') || '';
    [...node.attributes].forEach(attr => {
      const name = attr.name.toLowerCase();
      let valid = false;
      if (['class', 'style', 'align', 'id', 'title'].includes(name)) {
        valid = true;
      } else if (node.tagName === 'A' && name === 'href') {
        valid = isStudyReaderAllowedUrl(attr.value);
      } else if (['IMG', 'VIDEO', 'SOURCE', 'IFRAME'].includes(node.tagName)) {
        if (['alt', 'width', 'height', 'controls', 'allowfullscreen', 'loading', 'data-review-float-x', 'data-review-float-y'].includes(name)) {
          valid = true;
        } else if (name === 'src') {
          if (node.tagName === 'IFRAME') {
            try {
              const baseUrl = typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost';
              const parsed = new URL(attr.value, baseUrl);
              valid = isStudyReaderAllowedUrl(attr.value) && /youtube\.com|youtu\.be|vimeo\.com/i.test(parsed.hostname);
            } catch {
              valid = false;
            }
          } else {
            valid = isStudyReaderAllowedUrl(attr.value);
          }
        }
      }
      if (!valid) node.removeAttribute(attr.name);
    });
    const align = { left: 'left', center: 'center', right: 'right', justify: 'justify', start: 'left', end: 'right' }[String(rawAlign).trim().toLowerCase()];
    if (align && node.style) node.style.textAlign = align;
    if (node.tagName === 'A') { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    if (node.tagName === 'IMG' && node.classList.contains('review-floating-media')) {
      const x = Number(node.getAttribute('data-review-float-x') || 0), y = Number(node.getAttribute('data-review-float-y') || 0);
      node.style.position = 'absolute'; node.style.left = Math.max(-240, Math.min(900, x)) + 'px'; node.style.top = Math.max(-240, Math.min(1600, y)) + 'px';
    }
  }); return template.innerHTML;
}
function studyReaderExternalButton(url) { return isStudyReaderAllowedUrl(url) ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i> Mở tài liệu gốc</a>` : ''; }
function syncCeraReadingContext() {
  const data = _studyReaderContext;
  const readingPage = window.NavController?.activePage === 'study-reader';
  if (!data || !readingPage) { setCurrentReading(null); return; }
  setCurrentReading({
    subjectId: data.subjectId || null,
    lessonId: data.lessonId || null,
    resourceId: data.resourceId || null,
    title: data.summaryResult?.title || data.lesson?.title || data.resource?.name || '',
    summary: _studyReaderSummary || null
  });
}
// ── Tiến độ học tập thật cho bài giảng (lưu trong qlcl_lesson_progress theo người học + môn) ──
function isStudyReaderLessonCompleted(subjectId, lessonId) {
  if (!subjectId || !lessonId) return false;
  try {
    const record = DB.getLessonProgress(studySpaceProgressUserKey(), subjectId);
    return Array.isArray(record?.completedLessons) && record.completedLessons.includes(lessonId);
  } catch { return false; }
}

function setStudyReaderLessonCompleted(subjectId, lessonId, completed) {
  if (!subjectId || !lessonId) return false;
  const userKey = studySpaceProgressUserKey();
  try {
    const map = DB.getLessonProgressMap() || {};
    const key = `${userKey}_${subjectId}`;
    const current = map[key] && typeof map[key] === 'object' ? map[key] : { completedLessons: [], lastLessonId: null };
    const list = Array.isArray(current.completedLessons) ? current.completedLessons.slice() : [];
    const index = list.indexOf(lessonId);
    if (completed && index < 0) list.push(lessonId);
    if (!completed && index >= 0) list.splice(index, 1);
    map[key] = { ...current, completedLessons: list, lastLessonId: lessonId };
    localStorage.setItem('qlcl_lesson_progress', JSON.stringify(map));
    return true;
  } catch (error) {
    console.warn('[Study progress] Không lưu được tiến độ bài giảng:', error);
    return false;
  }
}

function updateStudyReaderCompleteButton() {
  const button = document.getElementById('study-reader-complete-btn');
  if (!button) return;
  const subjectId = _studyReaderContext?.subjectId;
  const lessonId = _studyReaderContext?.lesson?.id || _studyReaderContext?.lessonId;
  const done = isStudyReaderLessonCompleted(subjectId, lessonId);
  button.classList.toggle('is-done', done);
  button.setAttribute('aria-pressed', String(done));
  button.innerHTML = `<i class="fa-${done ? 'solid' : 'regular'} fa-circle-check" aria-hidden="true"></i><span>${done ? 'Đã học xong bài này' : 'Đánh dấu đã học xong'}</span>`;
}

function toggleStudyReaderLessonComplete() {
  const subjectId = _studyReaderContext?.subjectId;
  const lessonId = _studyReaderContext?.lesson?.id || _studyReaderContext?.lessonId;
  if (!subjectId || !lessonId) return;
  const next = !isStudyReaderLessonCompleted(subjectId, lessonId);
  if (!setStudyReaderLessonCompleted(subjectId, lessonId, next)) {
    showToast('Không lưu được tiến độ học tập. Hãy kiểm tra bộ nhớ trình duyệt và thử lại.', 'error');
    return;
  }
  updateStudyReaderCompleteButton();
  showToast(next ? 'Đã đánh dấu hoàn thành bài học.' : 'Đã bỏ đánh dấu hoàn thành bài học.', next ? 'success' : 'info');
}

function renderStudyReaderContent(context = _studyReaderContext || {}) {
  const data = getStudyReaderDetails(context); _studyReaderContext = { ...data, resourceId: data.resource?.id || null, lessonId: data.lesson?.id || null };
  if (_studyReaderEraseHighlight) studyReaderSetHighlightErase(false);
  if (_studyReaderHighlightHistoryKey !== studyReaderHighlightContextKey()) _studyReaderHighlightHistory = [];
  syncCeraReadingContext();
  const content = document.getElementById('study-reader-content'); if (!content) return data;
  if (data.summaryResult) {
    const result = data.summaryResult;
    const chapters = Array.isArray(result.chapters) ? result.chapters : [];
    const chapterHtml = chapters.map((chapter, index) => `<section class="summary-study-chapter" id="summary-study-chapter-${index + 1}"><h2>${escapeHtml(chapter.title || `Chương ${index + 1}`)}</h2>${chapter.content ? `<div class="student-reader-body">${_csMarkdown(chapter.content)}</div>` : ''}${Array.isArray(chapter.key_points) && chapter.key_points.length ? `<ul>${chapter.key_points.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul>` : ''}</section>`).join('');
    const summaryText = [result.title, result.overview, ...(result.key_points || []), ...chapters.flatMap(chapter => [chapter.title, chapter.content])].filter(Boolean).join(' ');
    content.innerHTML = `${studyReaderHeadMarkup({ kicker: 'Không gian ôn tập', title: result.title || context.title || 'Tài liệu ôn tập', meta: `${studyReaderEstimateMinutes(summaryText)} phút ước tính`, typeLabel: 'Tài liệu ôn tập' })}<section class="student-reader-body summary-study-overview">${result.overview ? _csMarkdown(result.overview) : ''}${Array.isArray(result.key_points) && result.key_points.length ? `<h2>Điểm cần nhớ</h2><ul>${result.key_points.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul>` : ''}</section>${chapterHtml || '<p class="interactive-reader-text">Bản tóm tắt chưa có nội dung chương.</p>'}`;
  } else if (data.resource) {
    const r = data.resource, url = isStudyReaderAllowedUrl(r.url) ? r.url : '', embeddable = url && (/\.pdf(?:[?#]|$)/i.test(url) || /drive\.google\.com|youtu(?:\.be|be\.com)/i.test(url));
    const resourceText = [r.name, stripStudyReaderText(r.content), r.description].filter(Boolean).join(' ');
    const pill = studyReaderLessonPill(data)?.label || '';
    content.innerHTML = `${studyReaderHeadMarkup({ kicker: 'Tài liệu học tập', title: r.name || 'Tài liệu', meta: `${studyReaderEstimateMinutes(resourceText)} phút ước tính`, pill, typeLabel: 'Tài liệu' })}${r.content ? `<section class="student-reader-body">${safeStudyReaderRichText(r.content)}</section>` : '<div class="study-reader-empty"><div><i class="fa-solid fa-pen-to-square"></i><p>Admin chưa đăng nội dung trọng tâm cho tài liệu này.</p><small>File gốc có thể tải từ nút ở góc trên bên phải.</small></div></div>'}`;
  } else if (data.lesson) {
    const outline = buildLessonOutline(data.lesson.blocks); let n = 0;
    const body = (data.lesson.blocks || []).map(b => { const text = escapeHtml(b.content || '').replace(/\n/g, '<br>'); if (b.type === 'lessonDocument') return `<article class="review-lesson-document">${safeStudyReaderRichText(b.content)}</article>`; if (b.type === 'image' && isStudyReaderAllowedUrl(b.src)) return `<figure class="review-lesson-media-reader"><img src="${escapeHtml(b.src)}" alt="${escapeHtml(b.alt || '')}"></figure>`; if (b.type === 'video' && isStudyReaderAllowedUrl(b.src)) return `<p class="review-lesson-media-reader"><a href="${escapeHtml(b.src)}" target="_blank" rel="noopener noreferrer">Mở video bài giảng</a></p>`; if (b.type === 'heading') { const h = outline[n++]; return `<${h.level} id="${h.id}" class="interactive-reader-heading">${text}</${h.level}>`; } return b.type === 'legacyHtml' ? `<div class="student-reader-body">${safeStudyReaderRichText(b.content)}</div>` : `<p class="interactive-reader-text">${text}</p>`; }).join('') || '<p class="interactive-reader-text">Bài học chưa có nội dung soạn thảo.</p>';
    const lessonDone = isStudyReaderLessonCompleted(data.subjectId, data.lesson.id);
    const lessonText = getLessonSummarySource(data.lesson) || [data.lesson.title, ...(data.lesson.blocks || []).map(b => stripStudyReaderText(b.content))].join(' ');
    const pill = studyReaderLessonPill(data)?.label || '';
    content.innerHTML = `${studyReaderHeadMarkup({ kicker: 'Bài giảng tương tác', title: data.lesson.title || 'Bài giảng', meta: `${studyReaderEstimateMinutes(lessonText)} phút ước tính`, pill, typeLabel: 'Bài giảng' })}<section class="student-reader-body">${body}</section>
      <div class="study-reader-lesson-complete">
        <button type="button" id="study-reader-complete-btn" class="study-reader-complete-btn${lessonDone ? ' is-done' : ''}" aria-pressed="${lessonDone}">
          <i class="fa-${lessonDone ? 'solid' : 'regular'} fa-circle-check" aria-hidden="true"></i>
          <span>${lessonDone ? 'Đã học xong bài này' : 'Đánh dấu đã học xong'}</span>
        </button>
        <small class="study-reader-complete-hint">Tiến độ được lưu trên thiết bị này và hiển thị trên thẻ môn.</small>
      </div>`;
    content.querySelector('.sr-doc-top')?.append(content.querySelector('.study-reader-lesson-complete'));
    content.querySelector('#study-reader-complete-btn')?.addEventListener('click', toggleStudyReaderLessonComplete);
  } else if (subjectDetailsLoadState === 'loading' || (NavController.pendingReaderRoute && readerResourcesLoadState === 'loading')) {
    content.innerHTML = '<div class="study-reader-empty" role="status"><div class="study-reader-empty-card"><h3>Đang tải bài giảng…</h3><p>Đang lấy chương và mục lục của học phần.</p></div></div>';
  } else if (subjectDetailsLoadState === 'error' || NavController.pendingReaderRoute) {
    const message = subjectDetailsLoadState === 'error' || readerResourcesLoadState === 'error'
      ? 'Kiểm tra kết nối mạng rồi thử lại.'
      : 'Không tìm thấy bài trong liên kết này. Bạn có thể chọn bài khác trong mục lục.';
    content.innerHTML = `<div class="study-reader-empty" role="alert"><div class="study-reader-empty-card"><h3>Chưa tải được bài giảng</h3><p>${message}</p><button type="button" class="btn btn-primary" id="study-reader-retry">Thử tải lại</button></div></div>`;
    document.getElementById('study-reader-retry').onclick = () => { void syncPublicSubjectDetails(); void syncPublicResources(); };
  } else content.innerHTML = '<div class="study-reader-empty"><div class="study-reader-empty-card"><div class="empty-pencil-icon"><i class="fa-solid fa-pen-nib"></i></div><h3>Chưa có nội dung tài liệu</h3><p>Tài liệu sẽ hiển thị tại đây khi bạn chọn bài học từ danh sách mục lục.</p></div></div>';
  void renderMathIn(content);
  restoreStudyReaderHighlights(); mountStudyReaderAnnotationLayer(); return data;
}
function toggleStudyReaderFocusMode() {
  const page = document.getElementById('page-study-reader');
  if (!page) return;
  const isFocus = page.classList.toggle('focus-mode');
  const btn = document.getElementById('study-reader-focus-toggle');
  if (btn) {
    btn.classList.toggle('active', isFocus);
    btn.innerHTML = isFocus
      ? '<i class="fa-solid fa-compress"></i> <span>Thoát tập trung</span>'
      : '<i class="fa-solid fa-expand"></i> <span>Tập trung</span>';
  }
  showToast(isFocus ? '🔍 Đã bật Chế độ Tập Trung Đọc' : 'Đã thoát Chế độ Tập Trung', 'info');
}
function renderStudyReaderToc(context = _studyReaderContext || {}) {
  const data = getStudyReaderDetails(context), list = document.getElementById('study-reader-toc-list'); if (!list) return; list.innerHTML = '';
  const add = (label, action, active = false, parent = list, kind = '') => {
    const button = document.createElement('button'); button.type = 'button';
    button.dataset.readerLabel = label.toLocaleLowerCase('vi-VN'); button.textContent = label;
    button.classList.toggle('active', active); button.classList.toggle('is-active', active);
    if (kind) button.classList.add(kind);
    button.onclick = action; parent.appendChild(button);
    return button;
  };
  const count = document.getElementById('study-reader-toc-count');
  const lessonTotal = (data.details?.chapters || []).reduce((total, chapter) => total + (chapter.lessons || []).length, 0);
  if (count) count.textContent = `${lessonTotal || (data.resources || []).length} bài`;
  if (data.summaryResult) {
    add('Tổng quan', () => document.getElementById('study-reader-content')?.scrollTo({ top: 0, behavior: 'smooth' }), true);
    (data.summaryResult.chapters || []).forEach((chapter, index) => add(chapter.title || `Chương ${index + 1}`, () => document.getElementById(`summary-study-chapter-${index + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
    return;
  }
  (data.details.chapters || []).forEach(chapter => {
    const group = document.createElement('div'); group.className = 'study-reader-toc-group';
    const heading = document.createElement('div'); heading.className = 'study-reader-toc-chapter'; heading.setAttribute('role', 'button'); heading.tabIndex = 0; heading.setAttribute('aria-expanded', 'true');
    const label = document.createElement('span'); label.textContent = studyReaderDisplayTitle(chapter.title || 'Chương học');
    const chevron = document.createElement('i'); chevron.className = 'fa-solid fa-chevron-down study-reader-toc-chevron'; chevron.setAttribute('aria-hidden', 'true');
    heading.append(label, chevron);
    const lessons = document.createElement('div'); lessons.className = 'study-reader-toc-lessons';
    const toggle = () => { const collapsed = heading.classList.toggle('is-collapsed'); heading.setAttribute('aria-expanded', String(!collapsed)); lessons.classList.toggle('study-reader-m-hidden', collapsed); };
    heading.onclick = toggle;
    heading.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } };
    (chapter.lessons || []).forEach(lesson => { add(studyReaderDisplayTitle(lesson.title || 'Bài học'), () => renderStudyReader({ subjectId: data.subjectId, chapterId: chapter.id, lessonId: lesson.id, returnPage: data.returnPage || 'subject-detail' }), data.lesson?.id === lesson.id, lessons, 'is-lesson'); if (data.lesson?.id === lesson.id) buildLessonOutline(lesson.blocks).forEach(item => add(`↳ ${item.title}`, () => document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), false, lessons, 'is-outline')); });
    if (data.lesson?.id && (chapter.lessons || []).some(lesson => lesson.id === data.lesson.id)) heading.classList.add('has-active');
    if (data.lesson && (chapter.lessons || []).some(lesson => lesson.id === data.lesson.id) && !buildLessonOutline(data.lesson.blocks).length) {
      const body = document.querySelector('#study-reader-content .student-reader-body');
      const sections = Array.from(body?.querySelectorAll('h2, h3, h4, p') || []).filter(el => {
        const label = (el.textContent || '').trim();
        return label.length <= 140 && (el.matches('h2, h3, h4') || /^\d+\.\d+(?:\.\d+)*[.\s]+\S/.test(label) || /^mở đầu\b/iu.test(label));
      });
      sections.forEach((el, index) => {
        if (!el.id) el.id = `reader-document-section-${index}`;
        add((el.textContent || '').trim(), () => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), false, lessons, 'is-outline');
      });
    }
    group.append(heading, lessons);
    list.appendChild(group);
  });
  data.resources.forEach(r => add(`📎 ${r.name || 'Tài liệu'}`, () => renderStudyReader({ subjectId: data.subjectId, resourceId: r.id, returnPage: data.returnPage || 'subject-detail' }), data.resource?.id === r.id, list, 'is-resource'));
}
function renderStudyReaderLessonSwitcher(context = _studyReaderContext || {}) {
  const data = getStudyReaderDetails(context), rail = document.getElementById('study-reader-lesson-switcher');
  if (!rail) return;
  const lessons = [];
  (data.details.chapters || []).forEach(chapter => (chapter.lessons || []).forEach(lesson => lessons.push({ id: lesson.id, chapterId: chapter.id, title: lesson.title || 'Bài giảng', chapter: chapter.title || 'Bài học' })));
  rail.innerHTML = '';
  rail.hidden = lessons.length < 2;
  lessons.forEach((lesson, index) => {
    const button = document.createElement('button'); button.type = 'button';
    button.className = `study-reader-lesson-tab${data.lesson?.id === lesson.id ? ' active' : ''}`;
    button.innerHTML = `<b>${String(index + 1).padStart(2, '0')}</b><span><small>${escapeHtml(lesson.chapter)}</small>${escapeHtml(lesson.title)}</span>`;
    button.onclick = () => renderStudyReader({ subjectId: data.subjectId, chapterId: lesson.chapterId, lessonId: lesson.id, returnPage: data.returnPage || 'subject-detail' });
    rail.appendChild(button);
  });
}
function studyReaderNoteKey() {
  const user = AuthModule.user || NavController.currentUser || {};
  return user.uid || user.email || 'guest';
}
function getStudyReaderNote() { return DB.getUserNote(studyReaderNoteKey(), _studyReaderContext); }
function saveStudyReaderNote(patch) {
  clearTimeout(_studyReaderNoteTimer);
  _studyReaderNoteTimer = null;
  const note = DB.saveUserNote(studyReaderNoteKey(), _studyReaderContext, patch);
  const status = document.getElementById('study-reader-note-status');
  if (status) status.textContent = `Đã lưu ${new Date(note.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
  return note;
}
function queueStudyReaderNoteSave(patch) {
  _studyReaderPendingPatch = { ...(_studyReaderPendingPatch || {}), ...patch };
  clearTimeout(_studyReaderNoteTimer);
  _studyReaderNoteTimer = setTimeout(flushStudyReaderNote, 450);
  const status = document.getElementById('study-reader-note-status');
  if (status) status.textContent = 'Đang lưu…';
}
function flushStudyReaderNote() {
  clearTimeout(_studyReaderNoteTimer);
  _studyReaderNoteTimer = null;
  if (!_studyReaderPendingPatch) return null;
  const patch = _studyReaderPendingPatch;
  _studyReaderPendingPatch = null;
  return saveStudyReaderNote(patch);
}
function loadStudyReaderNote() {
  const input = document.getElementById('study-reader-note-input'), note = getStudyReaderNote();
  if (input) input.value = note.text || '';
  const status = document.getElementById('study-reader-note-status');
  if (status) status.textContent = note.updatedAt ? 'Đã lưu' : 'Chưa lưu';
  renderStudyReaderNotes();
}
function studyReaderEstimateMinutes(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
function studyReaderLessonPill(data = {}) {
  const lessons = [];
  (data.details?.chapters || []).forEach((chapter, cIdx) => (chapter.lessons || []).forEach(lesson => lessons.push({ chapterIndex: cIdx + 1, lessonId: lesson.id })));
  const idx = data.lesson ? lessons.findIndex(item => item.lessonId === data.lesson.id) : -1;
  if (idx >= 0) return { chapterIndex: lessons[idx].chapterIndex, lessonIndex: idx + 1, total: lessons.length, label: `Chương ${lessons[idx].chapterIndex} · Bài ${idx + 1}/${lessons.length}` };
  if (data.resource) {
    const list = data.resources || [], idxR = list.findIndex(r => r.id === data.resource.id);
    return { chapterIndex: 0, lessonIndex: idxR + 1, total: list.length || 1, label: `Tài liệu${list.length > 1 ? ` ${idxR + 1}/${list.length}` : ''}` };
  }
  return null;
}
function studyReaderDisplayTitle(value) {
  const title = String(value || '').trim();
  if (!title || title !== title.toLocaleUpperCase('vi-VN') || title === title.toLocaleLowerCase('vi-VN')) return title;
  return title.toLocaleLowerCase('vi-VN')
    .replace(/(^|[:–—]\s*)(\p{L})/gu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase('vi-VN'))
    .replace(/\b(ai|ft\d{4}|fteca)\b/gi, word => word.toUpperCase());
}
function studyReaderHeadMarkup({ kicker, title, meta, pill, typeLabel }) {
  return `<header class="study-reader-document-head">
      <div class="sr-doc-top study-reader-desktop-only">
        <button type="button" class="sr-back-inline" data-sr-back><i class="fa-solid fa-arrow-left" aria-hidden="true"></i><span>Quay lại</span></button>
        ${pill ? `<span class="sr-doc-pill"><i class="fa-regular fa-bookmark" aria-hidden="true"></i>${escapeHtml(pill)}</span>` : ''}
      </div>
      <div class="sr-doc-chip study-reader-desktop-only"><span>FTECA 24</span>${typeLabel ? `<em>${escapeHtml(typeLabel)}</em>` : ''}</div>
      <div class="study-reader-kicker">${escapeHtml(kicker)}</div>
      <h1 class="study-reader-doc-title">${escapeHtml(studyReaderDisplayTitle(title))}</h1>
      ${meta ? `<div class="sr-doc-meta study-reader-desktop-only"><i aria-hidden="true"></i><span>Đang đọc · ${escapeHtml(meta)}</span></div>` : ''}
    </header>`;
}
function textOffset(root, node, offset) {
  if (!root || !node) return -1;
  try {
    const range = document.createRange();
    range.setStart(root, 0);
    range.setEnd(node, offset);
    return String(range.toString() || '').length;
  } catch { return -1; }
}
function normalizeStudyReaderHexColor(color) { return /^#[0-9a-f]{6}$/i.test(String(color || '')) ? String(color).toLowerCase() : '#2563eb'; }
function studyReaderNewAnchorId() { return `hl-${Date.now().toString(36)}-${(++_studyReaderHlSeq).toString(36)}`; }
function getStudyReaderHighlights() {
  const note = getStudyReaderNote();
  return (Array.isArray(note.highlights) ? note.highlights : [])
    .filter(item => item && Number.isFinite(Number(item.start)) && Number.isFinite(Number(item.end)) && Number(item.end) > Number(item.start))
    .map(item => ({ ...item, id: item.id || '', color: item.color || '', note: typeof item.note === 'string' ? item.note : '' }));
}
function studyReaderRangeInfo(root, range) {
  if (!root || !range) return null;
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  if (range.startContainer.parentElement?.closest('.sr-sel-bar, .study-reader-annotation-layer, .study-reader-lesson-complete')) return null;
  const start = textOffset(root, range.startContainer, range.startOffset);
  const end = textOffset(root, range.endContainer, range.endOffset);
  if (start < 0 || end <= start) return null;
  const quote = String(range.toString() || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!quote) return null;
  return { start, end, quote };
}
function currentStudyReaderSelectionRange() {
  const root = document.getElementById('study-reader-content'), selection = window.getSelection?.();
  if (root && selection?.rangeCount && !selection.isCollapsed && root.contains(selection.anchorNode) && root.contains(selection.focusNode)) return selection.getRangeAt(0).cloneRange();
  if (root && _studyReaderPendingRange && root.contains(_studyReaderPendingRange.startContainer) && root.contains(_studyReaderPendingRange.endContainer)) return _studyReaderPendingRange.cloneRange();
  return null;
}
// Range vắt qua nhiều đoạn/khối nên tô theo từng đoạn văn bản; tô từ cuối lên để không làm lệch node phía trước.
function wrapStudyReaderHighlightOffsets(start, end, color = '#2563eb', id = '') {
  const root = document.getElementById('study-reader-content');
  if (!root || !(end > start)) return 0;
  const hex = normalizeStudyReaderHexColor(color);
  const segments = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node, pos = 0;
  while ((node = walker.nextNode())) {
    const len = node.nodeValue.length, next = pos + len;
    const from = Math.max(start, pos), to = Math.min(end, next);
    if (to > from && !node.parentElement?.closest('mark.study-reader-highlight, .study-reader-annotation-layer, .sr-sel-bar, script, style')) segments.push({ node, from: from - pos, to: to - pos });
    pos = next;
    if (pos >= end) break;
  }
  let made = 0;
  for (let i = segments.length - 1; i >= 0; i--) {
    const { node: textNode, from, to } = segments[i];
    if (!textNode.isConnected || from < 0 || to > textNode.nodeValue.length || from >= to) continue;
    const range = document.createRange();
    range.setStart(textNode, from); range.setEnd(textNode, to);
    const mark = document.createElement('mark');
    mark.className = 'study-reader-highlight';
    mark.dataset.hlId = id;
    mark.style.setProperty('--sr-hl', hex);
    mark.style.setProperty('--sr-hl-soft', `${hex}2e`);
    try { range.surroundContents(mark); made++; } catch {}
  }
  return made;
}
function restoreStudyReaderHighlights() {
  const root = document.getElementById('study-reader-content');
  if (!root) return;
  const full = String(root.textContent || '');
  const anchors = getStudyReaderHighlights();
  let dirty = false;
  anchors.forEach(anchor => {
    let start = Number(anchor.start), end = Number(anchor.end);
    const quote = String(anchor.quote || '').replace(/\s+/g, ' ').trim();
    const sliceAt = (s, e) => String(full.slice(s, e) || '').replace(/\s+/g, ' ').trim();
    if (quote && sliceAt(start, end) !== quote) {
      let idx = full.indexOf(quote);
      let nextStart = idx, nextEnd = idx >= 0 ? idx + quote.length : -1;
      if (idx < 0) { const head = quote.slice(0, Math.min(quote.length, 40)); idx = full.indexOf(head); nextStart = idx; nextEnd = idx >= 0 ? idx + quote.length : -1; }
      if (nextStart >= 0 && nextEnd > nextStart && nextEnd <= full.length) { start = nextStart; end = nextEnd; anchor.start = start; anchor.end = end; dirty = true; }
      else return;
    }
    if (!anchor.id) { anchor.id = studyReaderNewAnchorId(); dirty = true; }
    wrapStudyReaderHighlightOffsets(start, end, anchor.color, anchor.id);
  });
  if (dirty) { try { DB.saveUserNote(studyReaderNoteKey(), _studyReaderContext, { highlights: anchors }); } catch {} }
}
function removeStudyReaderMark(id) {
  if (!id) return;
  document.querySelectorAll('#study-reader-content mark.study-reader-highlight').forEach(mark => {
    if (mark.dataset.hlId !== id) return;
    const parent = mark.parentNode; if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize?.();
  });
}
function studyReaderFormatNoteTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}
function studyReaderUpdateNoteCount(anchors) {
  const count = document.getElementById('study-reader-note-count');
  if (count) count.textContent = `${anchors.filter(a => String(a.note || '').trim()).length} ghi chú`;
}
function renderStudyReaderNotes() {
  const list = document.getElementById('study-reader-notes-list');
  if (!list) return;
  const anchors = getStudyReaderHighlights();
  studyReaderUpdateNoteCount(anchors);
  if (!anchors.length) {
    list.innerHTML = '<div class="sr-notes-empty"><i class="fa-regular fa-comment-dots" aria-hidden="true"></i><b>Chưa có ghi chú nào</b><span>Bôi đen một đoạn văn trong bài rồi bấm “Ghi chú” hoặc “Highlight” để gắn vào đúng đoạn đó.</span></div>';
    return;
  }
  const activeId = document.activeElement?.closest?.('#study-reader-notes-list [data-hl-id]')?.dataset?.hlId || '';
  list.innerHTML = anchors.map(anchor => {
    const hex = normalizeStudyReaderHexColor(anchor.color);
    const noteText = String(anchor.note || '');
    const time = anchor.updatedAt || anchor.createdAt;
    return `<article class="sr-note-card${noteText.trim() ? ' has-note' : ''}" data-hl-id="${escapeHtml(anchor.id)}" style="--sr-hl:${hex};--sr-hl-soft:${hex}2e">
        <button type="button" class="sr-note-jump" data-note-action="jump" title="Tới đoạn được đánh dấu"><span class="sr-note-dot" aria-hidden="true"></span><q>${escapeHtml(String(anchor.quote || '').slice(0, 200) || 'Đoạn đã đánh dấu')}</q></button>
        <textarea class="sr-note-text" data-note-input rows="2" placeholder="Viết ghi chú cho đoạn này…" aria-label="Ghi chú cho đoạn đã chọn">${escapeHtml(noteText)}</textarea>
        <div class="sr-note-foot"><small>${time ? `Cập nhật ${escapeHtml(studyReaderFormatNoteTime(time))}` : 'Đã đánh dấu'}</small><button type="button" class="sr-note-del" data-note-action="delete" title="Xóa ghi chú và đánh dấu" aria-label="Xóa ghi chú và đánh dấu"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></button></div>
      </article>`;
  }).join('');
  if (activeId) list.querySelector(`[data-hl-id="${activeId}"] textarea`)?.focus({ preventScroll: true });
}
function openStudyReaderNotesPanel() {
  const panel = document.getElementById('study-reader-right-panel');
  if (!panel) return;
  panel.classList.add('open');
  document.getElementById('study-reader-panel-toggle')?.setAttribute('aria-expanded', 'true');
}
function closeStudyReaderNotesPanel() {
  const panel = document.getElementById('study-reader-right-panel');
  if (!panel) return;
  panel.classList.remove('open');
  document.getElementById('study-reader-panel-toggle')?.setAttribute('aria-expanded', 'false');
}
function hideStudyReaderSelectionBar() { const bar = document.getElementById('study-reader-selection-bar'); if (bar) bar.hidden = true; }
let _studyReaderHighlightHistory = [];
let _studyReaderHighlightHistoryKey = '';
let _studyReaderEraseHighlight = false;
function studyReaderHighlightContextKey() {
  return DB.getUserNoteKey(studyReaderNoteKey(), _studyReaderContext);
}
function studyReaderRememberHighlight(id, before) {
  const key = studyReaderHighlightContextKey();
  if (_studyReaderHighlightHistoryKey !== key) {
    _studyReaderHighlightHistoryKey = key;
    _studyReaderHighlightHistory = [];
  }
  _studyReaderHighlightHistory.push({ id, before: before ? { ...before } : null });
  if (_studyReaderHighlightHistory.length > 50) _studyReaderHighlightHistory.shift();
}
function studyReaderSetHighlightErase(enabled) {
  _studyReaderEraseHighlight = enabled;
  const button = document.querySelector('#study-reader-toolbar [data-reader-action="erase-highlight"]');
  button?.classList.toggle('active', enabled);
  button?.setAttribute('aria-pressed', String(enabled));
  document.getElementById('study-reader-content')?.classList.toggle('is-erasing-highlight', enabled);
}
function studyReaderToggleHighlightErase() {
  const enabled = !_studyReaderEraseHighlight;
  if (enabled && _studyReaderAnnotationEnabled) studyReaderToggleAnnotation();
  studyReaderSetHighlightErase(enabled);
  hideStudyReaderSelectionBar();
  showToast(enabled ? 'Bấm vào đoạn highlight cần xóa. Bấm Xóa tô lần nữa để tắt.' : 'Đã tắt chế độ xóa highlight.', 'info');
}
function studyReaderUndoHighlight() {
  if (_studyReaderHighlightHistoryKey !== studyReaderHighlightContextKey() || !_studyReaderHighlightHistory.length)
    return showToast('Chưa có thao tác highlight để hoàn tác trong phiên này.', 'info');
  const pending = _studyReaderHighlightHistory.at(-1);
  if (!pending.before && String(getStudyReaderHighlights().find(item => item.id === pending.id)?.note || '').trim()
      && !window.confirm('Hoàn tác sẽ xóa cả ghi chú của đoạn này. Bạn có muốn tiếp tục không?')) return;
  const { id, before } = _studyReaderHighlightHistory.pop();
  const anchors = getStudyReaderHighlights();
  const next = anchors.filter(item => item.id !== id);
  if (before) {
    const current = anchors.find(item => item.id === id);
    next.push({ ...before, note: current ? current.note : before.note });
  }
  saveStudyReaderNote({ highlights: next });
  removeStudyReaderMark(id);
  if (before) wrapStudyReaderHighlightOffsets(before.start, before.end, before.color, id);
  renderStudyReaderNotes();
  showToast('Đã hoàn tác highlight.', 'success');
}
function studyReaderAddAnchorFromRange(range) {
  const root = document.getElementById('study-reader-content');
  const info = root ? studyReaderRangeInfo(root, range) : null;
  if (!info) return null;
  const anchors = getStudyReaderHighlights();
  let anchor = anchors.find(item => Number(item.start) <= info.start && Number(item.end) >= info.end);
  if (!anchor) {
    const now = new Date().toISOString();
    anchor = { id: studyReaderNewAnchorId(), start: info.start, end: info.end, quote: info.quote, color: normalizeStudyReaderHexColor(_studyReaderAnnotationColor), note: '', createdAt: now, updatedAt: now };
    anchors.push(anchor);
    studyReaderRememberHighlight(anchor.id, null);
    saveStudyReaderNote({ highlights: anchors });
    wrapStudyReaderHighlightOffsets(anchor.start, anchor.end, anchor.color, anchor.id);
  }
  window.getSelection?.()?.removeAllRanges?.();
  _studyReaderPendingRange = null;
  hideStudyReaderSelectionBar();
  renderStudyReaderNotes();
  return anchor;
}
function studyReaderApplyHighlight(colorOverride) {
  const range = currentStudyReaderSelectionRange();
  const before = getStudyReaderHighlights().length;
  const anchor = studyReaderAddAnchorFromRange(range);
  if (!anchor) return showToast('Chọn đoạn văn trong bài giảng trước khi highlight.', 'info');
  if (colorOverride) {
    const anchors = getStudyReaderHighlights();
    const target = anchors.find(item => item.id === anchor.id);
    if (target && target.color !== normalizeStudyReaderHexColor(colorOverride)) {
      studyReaderRememberHighlight(target.id, target);
      target.color = normalizeStudyReaderHexColor(colorOverride);
      saveStudyReaderNote({ highlights: anchors });
      removeStudyReaderMark(anchor.id);
      wrapStudyReaderHighlightOffsets(target.start, target.end, target.color, target.id);
      renderStudyReaderNotes();
    }
  }
  if (getStudyReaderHighlights().length === before && !String(anchor.note || '').trim()) showToast('Đoạn này đã được đánh dấu rồi. Bấm vào đoạn để xem hoặc bỏ đánh dấu.', 'info');
  else showToast('Đã highlight đoạn văn. Bấm vào đoạn để xem hoặc bỏ đánh dấu.', 'success');
}
function studyReaderCreateNoteFromSelection() {
  const range = currentStudyReaderSelectionRange();
  const anchor = studyReaderAddAnchorFromRange(range);
  if (!anchor) {
    openStudyReaderNotesPanel();
    document.getElementById('study-reader-note-input')?.focus({ preventScroll: true });
    showToast('Chưa chọn đoạn văn — hãy viết ghi chú chung, hoặc bôi đen một đoạn để gắn ghi chú vào đúng đoạn đó.', 'info');
    return;
  }
  openStudyReaderNotesPanel();
  const card = [...document.querySelectorAll('#study-reader-notes-list [data-hl-id]')].find(item => item.dataset.hlId === anchor.id);
  card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  card?.querySelector('textarea')?.focus({ preventScroll: true });
  showToast('Đã gắn ghi chú vào đoạn văn đã chọn. Viết nội dung rồi tiếp tục đọc nhé.', 'success');
}
function studyReaderJumpToAnchor(id) {
  const mark = [...document.querySelectorAll('#study-reader-content mark.study-reader-highlight')].find(item => item.dataset.hlId === id);
  if (!mark) return showToast('Không tìm thấy đoạn được đánh dấu trong bài.', 'info');
  mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  mark.classList.remove('is-flash'); void mark.offsetWidth; mark.classList.add('is-flash');
  setTimeout(() => mark.classList.remove('is-flash'), 1400);
}
function studyReaderDeleteAnchor(id, message = '') {
  const anchors = getStudyReaderHighlights();
  const next = anchors.filter(item => item.id !== id);
  if (next.length === anchors.length) return;
  studyReaderRememberHighlight(id, anchors.find(item => item.id === id));
  saveStudyReaderNote({ highlights: next });
  removeStudyReaderMark(id);
  renderStudyReaderNotes();
  if (message) showToast(message, 'success');
}
function studyReaderUpdateAnchorNote(id, value) {
  const anchors = getStudyReaderHighlights();
  const anchor = anchors.find(item => item.id === id);
  if (!anchor) return;
  anchor.note = String(value || '');
  anchor.updatedAt = new Date().toISOString();
  saveStudyReaderNote({ highlights: anchors });
  const card = [...document.querySelectorAll('#study-reader-notes-list [data-hl-id]')].find(item => item.dataset.hlId === id);
  if (card) card.classList.toggle('has-note', Boolean(anchor.note.trim()));
  studyReaderUpdateNoteCount(anchors);
}
function syncStudyReaderToolbarState() {
  document.querySelectorAll('#study-reader-toolbar [data-reader-action="annotate"]').forEach(btn => {
    btn.classList.toggle('active', _studyReaderAnnotationEnabled);
    btn.setAttribute('aria-pressed', String(_studyReaderAnnotationEnabled));
  });
  const palette = document.getElementById('study-reader-color-palette');
  document.querySelectorAll('#study-reader-toolbar [data-reader-action="palette"]').forEach(btn => btn.setAttribute('aria-expanded', String(Boolean(palette && !palette.classList.contains('hidden')))));
}
function mountStudyReaderAnnotationLayer() {
  const root = document.getElementById('study-reader-content');
  if (!root) return;
  root.querySelector('.study-reader-annotation-layer')?.remove();
  if (!_studyReaderAnnotationEnabled && !(getStudyReaderNote().annotations || []).length) return;
  root.style.position = 'relative';
  const width = Math.max(1, root.clientWidth), height = Math.max(1, root.scrollHeight);
  // Limit the backing bitmap for long lessons while retaining logical coordinates.
  const dpr = Math.min(window.devicePixelRatio || 1, 2, 16384 / width, 16384 / height, Math.sqrt(12000000 / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.className = 'study-reader-annotation-layer';
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
  canvas.style.pointerEvents = _studyReaderAnnotationEnabled ? 'auto' : 'none';
  canvas.style.touchAction = _studyReaderAnnotationEnabled ? 'none' : 'auto';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const drawStroke = stroke => {
    const points = stroke?.points || [];
    if (!points.length) return;
    ctx.strokeStyle = normalizeStudyReaderHexColor(stroke.color);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = Number(stroke.width) > 0 ? Number(stroke.width) : 2.4;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, i) => { const x = p.x * width, y = p.y * height; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    if (points.length === 1) { ctx.arc(points[0].x * width, points[0].y * height, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); return; }
    ctx.stroke();
  };
  const redraw = extra => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    (getStudyReaderNote().annotations || []).forEach(drawStroke);
    if (extra) drawStroke(extra);
  };
  redraw();
  let active = null, strokeBox = null, activePointer = null;
  const refreshStrokeBox = () => { if (active) strokeBox = canvas.getBoundingClientRect(); };
  const pointFromEvent = event => {
    const box = strokeBox || canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))
    };
  };
  // Paint only the new segment while drawing. Existing notes stay on the canvas.
  const appendPoint = event => {
    const points = active.points, previous = points[points.length - 1];
    const next = pointFromEvent(event);
    if (next.x === previous.x && next.y === previous.y) return;
    points.push(next);
    ctx.strokeStyle = active.color;
    ctx.lineWidth = active.width;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(previous.x * width, previous.y * height);
    ctx.lineTo(next.x * width, next.y * height);
    ctx.stroke();
  };
  const finishStroke = () => {
    if (!active) return;
    const stroke = active; active = null;
    window.removeEventListener('scroll', refreshStrokeBox, true);
    window.removeEventListener('resize', refreshStrokeBox);
    activePointer = null; strokeBox = null;
    if (stroke.points.length === 1) stroke.points.push({ ...stroke.points[0] });
    saveStudyReaderNote({ annotations: [...(getStudyReaderNote().annotations || []), stroke] });
  };
  canvas.addEventListener('pointerdown', event => {
    if (!_studyReaderAnnotationEnabled || active) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    hideStudyReaderSelectionBar();
    strokeBox = canvas.getBoundingClientRect();
    if (!strokeBox.width || !strokeBox.height) { strokeBox = null; return; }
    activePointer = event.pointerId;
    active = { id: `st-${Date.now().toString(36)}`, color: normalizeStudyReaderHexColor(_studyReaderAnnotationColor), width: 2.4, points: [pointFromEvent(event)] };
    window.addEventListener('scroll', refreshStrokeBox, true);
    window.addEventListener('resize', refreshStrokeBox);
    drawStroke(active);
  });
  canvas.addEventListener('pointermove', event => {
    if (!active || event.pointerId !== activePointer) return;
    if (event.cancelable) event.preventDefault();
    const samples = event.getCoalescedEvents?.();
    if (samples?.length) samples.forEach(appendPoint);
    else appendPoint(event);
  });
  canvas.addEventListener('pointerup', event => {
    if (!active || event.pointerId !== activePointer) return;
    appendPoint(event);
    finishStroke();
    try { canvas.releasePointerCapture(event.pointerId); } catch {}
  });
  canvas.addEventListener('pointercancel', finishStroke);
  canvas.addEventListener('lostpointercapture', () => { if (active) finishStroke(); });
  canvas.addEventListener('contextmenu', event => { if (_studyReaderAnnotationEnabled) event.preventDefault(); });
  root.appendChild(canvas);
}
function studyReaderToggleAnnotation() {
  if (_studyReaderEraseHighlight) studyReaderSetHighlightErase(false);
  _studyReaderAnnotationEnabled = !_studyReaderAnnotationEnabled;
  mountStudyReaderAnnotationLayer();
  syncStudyReaderToolbarState();
  showToast(_studyReaderAnnotationEnabled ? 'Chế độ vẽ đã bật. Kéo chuột hoặc ngón tay để vẽ trên bài; bấm “Vẽ” lần nữa để tắt.' : 'Chế độ vẽ đã tắt.', 'info');
}
function studyReaderUndoAnnotation() {
  const strokes = getStudyReaderNote().annotations || [];
  if (!strokes.length) return showToast('Chưa có nét vẽ để hoàn tác.', 'info');
  saveStudyReaderNote({ annotations: strokes.slice(0, -1) });
  mountStudyReaderAnnotationLayer();
  showToast('Đã hoàn tác nét vẽ gần nhất.', 'success');
}
function studyReaderClearAnnotations() {
  if (!(getStudyReaderNote().annotations || []).length) return showToast('Chưa có nét vẽ để xóa.', 'info');
  saveStudyReaderNote({ annotations: [] });
  mountStudyReaderAnnotationLayer();
  showToast('Đã xóa toàn bộ nét vẽ.', 'success');
}
function filterStudyReaderToc(query) {
  const value = String(query || '').trim().toLocaleLowerCase('vi-VN');
  document.querySelectorAll('#study-reader-toc-list button').forEach(button => {
    const match = !value || String(button.dataset.readerLabel || '').includes(value);
    button.hidden = !match;
    button.style.display = match ? '' : 'none';
    button.classList.toggle('reader-search-match', Boolean(value && match));
  });
  if (value) document.querySelectorAll('#study-reader-toc-list .study-reader-toc-chapter').forEach(heading => {
    heading.classList.remove('is-collapsed'); heading.setAttribute('aria-expanded', 'true');
    let node = heading.nextElementSibling;
    while (node && !node.classList.contains('study-reader-toc-chapter')) { node.classList.remove('study-reader-m-hidden'); node = node.nextElementSibling; }
  });
  document.querySelectorAll('#study-reader-toc-list .study-reader-toc-group').forEach(group => {
    const hasMatch = [...group.querySelectorAll('button')].some(button => !button.hidden);
    group.hidden = Boolean(value) && !hasMatch;
  });
}
function onStudyReaderSelectionChange() {
  clearTimeout(_studyReaderSelectionTimer);
  _studyReaderSelectionTimer = setTimeout(() => {
    const root = document.getElementById('study-reader-content'), bar = document.getElementById('study-reader-selection-bar'), selection = window.getSelection?.();
    if (!root || !bar || !selection?.rangeCount || selection.isCollapsed || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode) || !window.matchMedia('(min-width: 761px)').matches || _studyReaderAnnotationEnabled || _studyReaderEraseHighlight) { hideStudyReaderSelectionBar(); return; }
    const range = selection.getRangeAt(0);
    const info = studyReaderRangeInfo(root, range);
    if (!info || info.quote.length < 2) { hideStudyReaderSelectionBar(); return; }
    _studyReaderPendingRange = range.cloneRange();
    const rect = range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) { hideStudyReaderSelectionBar(); return; }
    bar.hidden = false;
    const barWidth = bar.offsetWidth || 220, barHeight = bar.offsetHeight || 40;
    const left = Math.max(12, Math.min(window.innerWidth - barWidth - 12, rect.left + rect.width / 2 - barWidth / 2));
    let top = rect.top - barHeight - 10;
    if (top < 82) top = rect.bottom + 10;
    bar.style.left = `${left}px`; bar.style.top = `${Math.max(74, top)}px`;
  }, 90);
}
function studyReaderHandleContentClick(event) {
  const mark = event.target.closest?.('mark.study-reader-highlight');
  if (!mark) return;
  const id = mark.dataset.hlId;
  const anchor = getStudyReaderHighlights().find(item => item.id === id);
  if (!anchor) { removeStudyReaderMark(id); return; }
  if (_studyReaderEraseHighlight) {
    if (String(anchor.note || '').trim() && !window.confirm('Đoạn này có ghi chú. Bạn có muốn xóa cả ghi chú và highlight không?')) return;
    studyReaderDeleteAnchor(id, 'Đã xóa highlight.');
    return;
  }
  if (String(anchor.note || '').trim()) {
    openStudyReaderNotesPanel();
    const card = [...document.querySelectorAll('#study-reader-notes-list [data-hl-id]')].find(item => item.dataset.hlId === id);
    card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (card) { card.classList.remove('is-flash'); void card.offsetWidth; card.classList.add('is-flash'); setTimeout(() => card.classList.remove('is-flash'), 1200); }
  } else {
    studyReaderDeleteAnchor(id, 'Đã bỏ đánh dấu đoạn văn.');
  }
}
function observeStudyReaderContent() {
  if (typeof ResizeObserver === 'undefined') return;
  if (!_studyReaderResizeObs) _studyReaderResizeObs = new ResizeObserver(() => {
    if (_studyReaderResizeRaf) return;
    _studyReaderResizeRaf = requestAnimationFrame(() => {
      _studyReaderResizeRaf = 0;
      const root = document.getElementById('study-reader-content');
      const canvas = root?.querySelector('.study-reader-annotation-layer');
      if (!root || !canvas) return;
      if (Math.abs(parseFloat(canvas.style.width) - root.clientWidth) > 2 || Math.abs(parseFloat(canvas.style.height) - root.scrollHeight) > 2) mountStudyReaderAnnotationLayer();
    });
  });
  const root = document.getElementById('study-reader-content');
  if (root && !root.dataset.srObserved) { _studyReaderResizeObs.observe(root); root.dataset.srObserved = '1'; }
}
function bindStudyReaderSelectionBar() {
  const bar = document.getElementById('study-reader-selection-bar');
  bar?.addEventListener('pointerdown', event => event.preventDefault());
  bar?.addEventListener('click', event => {
    const button = event.target.closest?.('[data-sel-action]');
    if (!button) return;
    const action = button.dataset.selAction;
    if (action === 'note') studyReaderCreateNoteFromSelection();
    else if (action === 'highlight') studyReaderApplyHighlight();
  });
}
function initStudyReaderExtras() {
  if (_studyReaderExtrasBound) { observeStudyReaderContent(); return; }
  _studyReaderExtrasBound = true;
  document.getElementById('study-reader-panel-close')?.addEventListener('click', closeStudyReaderNotesPanel);
  const list = document.getElementById('study-reader-notes-list');
  list?.addEventListener('input', event => { const card = event.target.closest?.('[data-hl-id]'); if (card && event.target.matches('textarea')) studyReaderUpdateAnchorNote(card.dataset.hlId, event.target.value); });
  list?.addEventListener('click', event => {
    const button = event.target.closest?.('[data-note-action]'); if (!button) return;
    const card = button.closest('[data-hl-id]'); if (!card) return;
    const id = card.dataset.hlId;
    if (button.dataset.noteAction === 'jump') { studyReaderJumpToAnchor(id); return; }
    if (button.dataset.noteAction === 'delete') studyReaderDeleteAnchor(id, 'Đã xóa ghi chú và dấu đoạn văn.');
  });
  const content = document.getElementById('study-reader-content');
  content?.addEventListener('click', event => {
    if (event.target.closest?.('[data-sr-back]')) { flushStudyReaderNote(); NavController.closeStudyReader(); return; }
    studyReaderHandleContentClick(event);
  });
  bindStudyReaderSelectionBar();
  document.addEventListener('selectionchange', onStudyReaderSelectionChange);
  window.addEventListener('scroll', hideStudyReaderSelectionBar, true);
  window.addEventListener('resize', hideStudyReaderSelectionBar);
  window.addEventListener('pagehide', flushStudyReaderNote);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushStudyReaderNote(); });
  window.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && window.matchMedia('(min-width: 761px)').matches) {
      const search = document.getElementById('study-reader-top-search');
      if (search) { event.preventDefault(); search.focus(); search.select(); }
    }
  });
  observeStudyReaderContent();
}
function updateStudyReaderHeaderChrome() {
  window.NavController?.renderUserAuthZone();
}

let _studyReaderSummaryMode = 'study'; // ✅ DEFAULT: Tóm tắt chi tiết (thay vì 'quick')
let _studyReaderSummary = null;
function getLessonSummarySource(lesson = {}) {
  const allowed = new Set(['heading', 'text', 'lessonDocument', 'legacyHtml']);
  return (Array.isArray(lesson.blocks) ? lesson.blocks : []).filter(block => allowed.has(block?.type))
    .map(block => stripStudyReaderText(block.content)).filter(Boolean).join('\n\n') || stripStudyReaderText(lesson.content);
}
function lessonSummaryHash(chapter = {}, lesson = {}) {
  const value = `${chapter.title || ''}\n${lesson.title || ''}\n${getLessonSummarySource(lesson)}`;
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) { hash ^= value.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  return `v1-${(hash >>> 0).toString(16)}-${value.length}`;
}
function renderStudyReaderSummary(summary) {
  const result = document.getElementById('study-reader-ai-result');
  if (!result) return;
  result.closest('.study-reader-ai')?.classList.toggle('has-summary', Boolean(summary));
  if (!summary) { result.innerHTML = ''; return; }
  const section = (title, items) => items?.length ? `<section><b>${title}</b><ul>${items.map(item => `<li>${escapeHtml(String(item))}</li>`).join('')}</ul></section>` : '';
  result.innerHTML = `${section('Ý chính', summary.mainPoints)}${section('Từ khóa cần nhớ', summary.keywords)}${section('Lưu ý dễ nhầm', summary.pitfalls)}${section('Câu hỏi ôn nhanh', summary.quickQuestions)}<small>Nguồn: ${escapeHtml(summary.source || '')}</small>`;
}
function setStudyReaderSummaryStatus(text, state = '') {
  const status = document.getElementById('study-reader-ai-status');
  if (status) { status.textContent = text; status.dataset.state = state; }
}
async function loadStudyReaderSummaryCache() {
  const data = getStudyReaderDetails(_studyReaderContext || {}), lesson = data.lesson;
  const saveBtn = document.getElementById('study-reader-ai-save');
  const regenBtn = document.getElementById('study-reader-ai-regenerate');
  if (saveBtn) saveBtn.disabled = true;

  if (!lesson) {
    setStudyReaderSummaryStatus('Chỉ hỗ trợ tóm tắt bài giảng chính thức.', 'empty');
    if (regenBtn) regenBtn.disabled = true;
    renderStudyReaderSummary(null);
    return;
  }
  const ai = lesson.aiSummary || {};
  if (!ai.enabled) {
    setStudyReaderSummaryStatus('Admin chưa bật AI tóm tắt cho bài này.', 'disabled');
    if (regenBtn) regenBtn.disabled = true;
    renderStudyReaderSummary(null);
    return;
  }

  if (regenBtn) regenBtn.disabled = false;

  const subjectId = data.subjectId;
  const lessonId = lesson.id;

  setStudyReaderSummaryStatus('Đang tải tóm tắt…', 'loading');
  try {
    const firestoreData = await readSummary(subjectId, lessonId);
    if (firestoreData && firestoreData[_studyReaderSummaryMode]) {
      const summaryObj = firestoreData[_studyReaderSummaryMode];
      _studyReaderSummary = summaryObj;
      renderStudyReaderSummary(summaryObj);
      setStudyReaderSummaryStatus('Bản tóm tắt tiêu chuẩn từ hệ thống.', 'ready');
      if (saveBtn) saveBtn.disabled = false;
      syncCeraReadingContext();
    } else {
      _studyReaderSummary = null;
      renderStudyReaderSummary(null);
      setStudyReaderSummaryStatus('Bản tóm tắt cho bài này đang được chuẩn bị. Bạn có thể bấm "Tạo lại bằng AI".', 'empty');
      syncCeraReadingContext();
    }
  } catch (err) {
    console.warn('[StudyReader] Lỗi tải tóm tắt:', err);
    _studyReaderSummary = null;
    renderStudyReaderSummary(null);
    setStudyReaderSummaryStatus('Bản tóm tắt cho bài này đang được chuẩn bị.', 'empty');
    syncCeraReadingContext();
  }
}

async function requestStudentSummaryRegenerate() {
  const data = getStudyReaderDetails(_studyReaderContext || {}), lesson = data.lesson;
  if (!lesson) return showToast('Không tìm thấy bài giảng.', 'error');
  const source = getLessonSummarySource(lesson);
  if (source.length < 40) return showToast('Bài học chưa có đủ nội dung để tóm tắt.', 'info');

  const chapter = data.details?.chapters?.find(ch => ch.id === data.chapterId) || {};
  const btnRegen = document.getElementById('study-reader-ai-regenerate');
  const btnSave = document.getElementById('study-reader-ai-save');
  if (btnRegen) btnRegen.disabled = true;

  const modeLabels = { quick: '1 phút', study: 'Chi tiết' }; // ✅ XÓA 'exam': 'Học kỹ'
  const modeName = modeLabels[_studyReaderSummaryMode] || 'bài học';
  setStudyReaderSummaryStatus(`Đang tạo tóm tắt mới bằng AI (${modeName})…`, 'loading');

  try {
    const result = await AIPool.generateLessonSummary({
      mode: _studyReaderSummaryMode,
      chapterTitle: chapter.title || 'Chương học',
      lessonTitle: lesson.title || 'Bài học',
      source,
      instruction: ''
    });

    _studyReaderSummary = result;
    renderStudyReaderSummary(result);
    setStudyReaderSummaryStatus('Đã tạo bản tóm tắt mới thành công bằng AI.', 'ready');
    if (btnSave) btnSave.disabled = false;
    syncCeraReadingContext();
    showToast('✨ Đã tạo bản tóm tắt mới thành công!', 'success');
  } catch (error) {
    console.error('[Student Summary Regenerate] Lỗi:', error);
    setStudyReaderSummaryStatus(error.message || 'Không thể tạo lại tóm tắt. Vui lòng thử lại!', 'error');
  } finally {
    if (btnRegen) btnRegen.disabled = false;
  }
}

function initStudyReaderSummaryControls() {
  document.querySelectorAll('[data-summary-mode]').forEach(button => {
    button.onclick = () => {
      // 🚧 KHÓA NÚT "ÔN THI" (exam mode)
      if (button.dataset.summaryMode === 'exam') {
        alert('🚧 Tính năng "Ôn thi" đang được nâng cấp. Vui lòng sử dụng chế độ "Chi tiết" hoặc "1 phút".');
        return;
      }
      
      _studyReaderSummaryMode = button.dataset.summaryMode;
      document.querySelectorAll('[data-summary-mode]').forEach(item => item.classList.toggle('active', item === button));
      loadStudyReaderSummaryCache();
    };
  });

  const btnSummary = document.getElementById('study-reader-ai-summary');
  if (btnSummary) btnSummary.style.display = 'none';

  const btnRegen = document.getElementById('study-reader-ai-regenerate');
  if (btnRegen) {
    btnRegen.style.display = 'inline-flex';
    btnRegen.onclick = requestStudentSummaryRegenerate;
  }

  const instructionInput = document.getElementById('study-reader-ai-instruction');
  if (instructionInput) instructionInput.style.display = 'none';

  document.getElementById('study-reader-ai-save')?.addEventListener('click', () => {
    if (!_studyReaderSummary) return;
    const text = [
      'Ý chính', ...(_studyReaderSummary.mainPoints || []), '',
      'Từ khóa cần nhớ', ...(_studyReaderSummary.keywords || []), '',
      'Lưu ý dễ nhầm', ...(_studyReaderSummary.pitfalls || []), '',
      'Câu hỏi ôn nhanh', ...(_studyReaderSummary.quickQuestions || []), '',
      `Nguồn: ${_studyReaderSummary.source || ''}`
    ].join('\n');
    const input = document.getElementById('study-reader-note-input');
    if (input) {
      input.value += `${input.value ? '\n\n' : ''}${text}`;
      saveStudyReaderNote({ text: input.value });
    }
  });

  document.getElementById('study-reader-ai-explain')?.addEventListener('click', () => showToast('Tính năng giải thích phần bôi đen sẽ hoàn thiện ở giai đoạn tiếp theo.', 'info'));

  loadStudyReaderSummaryCache();
}

function bindStudyReaderControls() {
  const back = document.getElementById('study-reader-back');
  if (back) back.onclick = () => { flushStudyReaderNote(); NavController.closeStudyReader(); };
  const backToc = document.getElementById('study-reader-back-toc');
  if (backToc) backToc.onclick = () => { flushStudyReaderNote(); NavController.closeStudyReader(); };
  const input = document.getElementById('study-reader-note-input');
  if (input) input.oninput = () => queueStudyReaderNoteSave({ text: input.value });
  const find = document.getElementById('study-reader-find');
  const topSearch = document.getElementById('study-reader-top-search');
  if (find) find.oninput = () => { if (topSearch && topSearch.value !== find.value) topSearch.value = find.value; filterStudyReaderToc(find.value); };
  if (topSearch) topSearch.oninput = () => { if (find && find.value !== topSearch.value) find.value = topSearch.value; filterStudyReaderToc(topSearch.value); };

  const palette = document.getElementById('study-reader-color-palette');
  const actionHandlers = {
    note: studyReaderCreateNoteFromSelection,
    highlight: () => studyReaderApplyHighlight(),
    'undo-highlight': studyReaderUndoHighlight,
    'erase-highlight': studyReaderToggleHighlightErase,
    annotate: studyReaderToggleAnnotation,
    undo: studyReaderUndoAnnotation,
    clear: studyReaderClearAnnotations,
    palette: () => { if (!palette) return; palette.classList.toggle('hidden'); syncStudyReaderToolbarState(); }
  };
  document.querySelectorAll('#study-reader-toolbar [data-reader-action]').forEach(b => {
    b.onclick = () => {
      const fn = actionHandlers[b.dataset.readerAction];
      if (fn) fn();
    };
  });
  document.querySelectorAll('#study-reader-toolbar [data-annotation-color]').forEach(button => button.onclick = () => {
    _studyReaderAnnotationColor = normalizeStudyReaderHexColor(button.dataset.annotationColor);
    document.querySelectorAll('#study-reader-toolbar [data-annotation-color]').forEach(item => item.classList.toggle('active', item === button));
    const dot = document.querySelector('#study-reader-toolbar [data-reader-action="palette"]');
    if (dot) dot.style.setProperty('--sr-pen', _studyReaderAnnotationColor);
    if (_studyReaderAnnotationEnabled) showToast(`Đã chọn màu ${button.title || 'mới'} cho bút vẽ.`, 'info');
  });
  syncStudyReaderToolbarState();
}
function bindStudyReaderDrawers() {
  const pairs = [['study-reader-toc-toggle', 'study-reader-toc'], ['study-reader-panel-toggle', 'study-reader-right-panel']];
  const close = (trigger, panel) => { panel.classList.remove('open'); trigger.setAttribute('aria-expanded', 'false'); trigger.focus(); };
  pairs.forEach(([triggerId, panelId]) => {
    const trigger = document.getElementById(triggerId), panel = document.getElementById(panelId);
    if (!trigger || !panel) return;
    trigger.onclick = () => { const open = !panel.classList.contains('open'); pairs.forEach(([otherTriggerId, otherPanelId]) => { const other = document.getElementById(otherPanelId), otherTrigger = document.getElementById(otherTriggerId); if (other && other !== panel) other.classList.remove('open'); if (otherTrigger && otherTrigger !== trigger) otherTrigger.setAttribute('aria-expanded', 'false'); }); panel.classList.toggle('open', open); trigger.setAttribute('aria-expanded', String(open)); };
    panel.tabIndex = -1;
    panel.onkeydown = event => { if (event.key === 'Escape') { event.preventDefault(); close(trigger, panel); } };
  });
  if (!bindStudyReaderDrawers._keyBound) {
    bindStudyReaderDrawers._keyBound = true;
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      hideStudyReaderSelectionBar();
      pairs.forEach(([triggerId, panelId]) => { const trigger = document.getElementById(triggerId), panel = document.getElementById(panelId); if (trigger && panel?.classList.contains('open')) { event.preventDefault(); close(trigger, panel); } });
    });
  }
}

function renderStudyReaderHeaderResourceLink(context = _studyReaderContext || {}) {
  const link = document.getElementById('study-reader-resource-link');
  if (!link) return;
  const data = getStudyReaderDetails(context);
  const resource = [data.resource, ...(data.resources || [])].find(item => item && isStudyReaderAllowedUrl(item.url));
  if (!resource) { link.hidden = true; link.removeAttribute('href'); return; }
  link.hidden = false;
  link.href = resource.url;
  link.title = `Tải xuống: ${resource.name || 'tài liệu'}`;
  link.setAttribute('aria-label', `Tải xuống ${resource.name || 'tài liệu'}`);
  const label = link.querySelector('span'); if (label) label.textContent = 'Tải xuống';
}

function renderStudyReader(context = {}) {
  flushStudyReaderNote();
  hideStudyReaderSelectionBar();
  _studyReaderPendingRange = null;
  _studyReaderContext = { ...context, returnPage: context.returnPage || 'curriculum-summary' };
  const subject = getAllSubjects().find(s => s.id === context.subjectId) || {};
  const crumb = document.getElementById('study-reader-crumb');
  if (crumb) crumb.textContent = context.summaryResult ? 'Ôn tập · Tóm tắt chi tiết' : `${subject.code || context.subjectId || ''} · ${subject.name || 'Tài liệu học tập'}`;
  _studyReaderSummary = null;
  renderStudyReaderContent(_studyReaderContext);
  renderStudyReaderToc(_studyReaderContext);
  renderStudyReaderHeaderResourceLink(_studyReaderContext);
  renderStudyReaderLessonNav(_studyReaderContext);
  bindStudyReaderControls();
  bindStudyReaderDrawers();
  initStudyReaderExtras();
  loadStudyReaderNote();
  updateStudyReaderHeaderChrome();
  initStudyReaderMobileLayer(_studyReaderContext);
  window.NavController?.syncStudyReaderUrl?.(_studyReaderContext);
}

/* ─── STUDY READER · lớp mobile (≤760px, chỉ giao diện) ────────────────── */
function isStudyReaderMobile() { return window.matchMedia('(max-width: 760px)').matches; }

function setStudyReaderMobileView(view) {
  const page = document.getElementById('page-study-reader');
  if (!page) return;
  page.classList.toggle('sr-mobile-toc', view === 'toc');
  document.querySelectorAll('[data-reader-mobile="toc"]').forEach(btn => btn.classList.toggle('active', view === 'toc'));
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function studyReaderMobileLessons(data) {
  const lessons = [];
  (data.details?.chapters || []).forEach(chapter => (chapter.lessons || []).forEach(lesson => lessons.push({ chapterId: chapter.id, lesson })));
  return lessons;
}

function decorateStudyReaderTocMobile() {
  const list = document.getElementById('study-reader-toc-list');
  if (!list) return;
  list.querySelectorAll('.study-reader-toc-chapter').forEach(heading => {
    if (heading.querySelector('.study-reader-m-chevron, .study-reader-toc-chevron')) return;
    heading.insertAdjacentHTML('beforeend', '<i class="fa-solid fa-chevron-up study-reader-m-chevron" aria-hidden="true"></i>');
    heading.onclick = () => {
      const collapsed = heading.classList.toggle('is-collapsed');
      let node = heading.nextElementSibling;
      while (node && !node.classList.contains('study-reader-toc-chapter')) {
        node.classList.toggle('study-reader-m-hidden', collapsed);
        node = node.nextElementSibling;
      }
    };
  });
  list.querySelectorAll('button').forEach(item => {
    if (item.querySelector('.study-reader-m-icon') || item.textContent.trim().startsWith('↳')) return;
    item.insertAdjacentHTML('afterbegin', '<i class="fa-regular fa-file-lines study-reader-m-icon" aria-hidden="true"></i>');
  });
}

function syncStudyReaderMobileLabel() {
  const kicker = document.querySelector('#study-reader-content .study-reader-kicker')?.textContent?.trim();
  const location = document.getElementById('study-reader-location');
  if (kicker && location) location.innerHTML = `<i class="fa-solid fa-book-open"></i> ${escapeHtml(kicker)}`;
}

/* Bài dán từ Word thường mở đầu bằng nhiều đoạn trống — cột hẹp thì thành khoảng trắng lớn */
function hideStudyReaderEmptyParagraphs() {
  document.querySelectorAll('#study-reader-content .student-reader-body p').forEach(paragraph => {
    if (paragraph.querySelector('img, video, iframe, table, svg, canvas')) return;
    if (!paragraph.textContent.replace(/[\s\u00a0\u200b]/g, '')) paragraph.classList.add('study-reader-m-hidden');
  });
}

function openStudyReaderNotesMobile() {
  const selection = window.getSelection?.();
  const text = String(selection || '').trim();
  const root = document.getElementById('study-reader-content');
  document.getElementById('study-reader-right-panel')?.classList.add('open');
  if (text && root?.contains(selection.anchorNode)) studyReaderCreateNoteFromSelection();
}

function bindStudyReaderMobileControls() {
  document.querySelectorAll('[data-reader-mobile]').forEach(btn => {
    btn.onclick = () => {
      if (btn.dataset.readerMobile === 'toc') setStudyReaderMobileView('toc');
      if (btn.dataset.readerMobile === 'colors') document.getElementById('study-reader-color-palette')?.classList.toggle('hidden');
    };
  });
  const noteBtn = document.querySelector('[data-reader-action="note"]');
  if (noteBtn) noteBtn.onclick = openStudyReaderNotesMobile;
  const back = document.getElementById('study-reader-back');
  if (back) back.onclick = () => {
    const page = document.getElementById('page-study-reader');
    if (page?.classList.contains('sr-mobile-toc')) setStudyReaderMobileView('reader');
    else NavController.closeStudyReader();
  };
  const panel = document.getElementById('study-reader-right-panel');
  if (panel) {
    if (!panel.querySelector('.study-reader-m-close')) panel.insertAdjacentHTML('afterbegin', '<button type="button" class="study-reader-m-close" aria-label="Đóng bảng ghi chú"><i class="fa-solid fa-xmark"></i></button>');
    panel.querySelector('.study-reader-m-close').onclick = () => panel.classList.remove('open');
  }
}

function renderStudyReaderLessonNav(context = _studyReaderContext) {
  const nav = document.querySelector('.study-reader-lesson-nav');
  if (!nav) return;
  const data = getStudyReaderDetails(context);
  const lessons = studyReaderMobileLessons(data);
  const index = data.lesson ? lessons.findIndex(item => item.lesson.id === data.lesson.id) : -1;
  const counter = document.getElementById('study-reader-lesson-counter');
  if (counter) counter.textContent = `${index >= 0 ? index + 1 : 1} / ${lessons.length || 1}`;
  const go = (target) => {
    if (!target) return;
    renderStudyReader({ subjectId: data.subjectId, chapterId: target.chapterId, lessonId: target.lesson.id, returnPage: data.returnPage });
    setStudyReaderMobileView('reader');
  };
  const prev = document.getElementById('study-reader-prev-lesson');
  const next = document.getElementById('study-reader-next-lesson');
  if (prev) { prev.onclick = () => go(lessons[index - 1]); prev.disabled = index <= 0; }
  if (next) { next.onclick = () => go(lessons[index + 1]); next.disabled = index < 0 || index >= lessons.length - 1; }
  nav.classList.toggle('study-reader-m-hidden', index < 0);
}

function initStudyReaderMobileLayer(context = _studyReaderContext) {
  const page = document.getElementById('page-study-reader');
  if (!page) return;
  if (!isStudyReaderMobile()) { page.classList.remove('sr-mobile-toc'); return; }
  page.classList.remove('sr-mobile-toc');
  decorateStudyReaderTocMobile();
  syncStudyReaderMobileLabel();
  hideStudyReaderEmptyParagraphs();
  bindStudyReaderMobileControls();
  renderStudyReaderLessonNav(context);
}

window.addEventListener('resize', () => {
  if (!isStudyReaderMobile()) document.getElementById('page-study-reader')?.classList.remove('sr-mobile-toc');
});

function isReaderResourceSupported(r) { return Boolean(r?.content || isStudyReaderAllowedUrl(r?.url)); }
function openUnsupportedResourceViewer(subjectId, resource) {
  const modal = document.getElementById('modal-subject-resource-viewer');
  if (!modal) return;
  const titleEl = document.getElementById('resource-viewer-title');
  const codeEl = document.getElementById('resource-viewer-subject-code');
  if (titleEl) titleEl.textContent = resource.name || 'Tài liệu';
  if (codeEl) codeEl.textContent = subjectId;
  const target = document.getElementById('resource-viewer-content-list') || document.getElementById('resource-viewer-content');
  if (target) {
    target.innerHTML = `
      <div class="picker-item-card empty-card" style="margin: 10px 0;">
        <div class="empty-icon-wrap" style="background:#fff7ed;color:#ea580c;">
          <i class="fa-solid fa-file-arrow-down"></i>
        </div>
        <div class="empty-text-wrap">
          <h4>Định dạng tài liệu bên ngoài</h4>
          <p>Tài liệu này không hỗ trợ chế độ xem trực tiếp. Bạn có thể mở liên kết gốc hoặc tải về máy để xem.</p>
          <div style="margin-top:12px;">
            ${studyReaderExternalButton(resource.url)}
          </div>
        </div>
      </div>
    `;
  }
  modal.classList.add('open');
}
// Mở một tài liệu/đề thi cụ thể: có nội dung đọc trực tiếp thì vào trình đọc, link ngoài thì mở bảng xem liên kết.
function openStudyResourceItem(subjectId, resource, category, returnPage = 'subject-detail') {
  if (!resource || resource.empty) return;
  if (resource.fallback) { NavController.openStudyReader({ subjectId, returnPage }); return; }
  if (isReaderResourceSupported(resource)) NavController.openStudyReader({ subjectId, resourceId: resource.id, resourceCategory: category, returnPage });
  else openUnsupportedResourceViewer(subjectId, resource);
}

function openUserResourceViewer(subjectId, category) {
  if (category === 'quiz') return NavController.startSubjectExam(subjectId);
  // Mở từ Không gian học tập (overlay): đóng trình đọc quay về Không gian học tập, không quay lại trang môn cũ.
  const returnPage = window.NavController?.activePage === 'study-space' ? 'study-space' : 'subject-detail';

  // Tài liệu học tập mở bài giảng đầu tiên trong mục lục. File đính kèm vẫn
  // có thể mở từ mục tài nguyên hoặc nút tải xuống trong trình đọc.
  if (category === 'lecture') {
    const chapters = DB.getSubjectDetails(subjectId)?.chapters || [];
    const chapter = chapters.find(item => item.lessons?.length);
    const lesson = chapter?.lessons[0];
    NavController.openStudyReader({
      subjectId,
      ...(lesson ? { chapterId: chapter.id, lessonId: lesson.id } : {}),
      returnPage
    });
    return;
  }

  const resources = DB.getResources(subjectId).filter(r => r.type === category && r.readerConfig?.visibility !== 'draft');
  // Chỉ có đúng 1 bản → không hiện bảng chọn, đi thẳng vào nội dung đó.
  if (resources.length === 1) {
    openStudyResourceItem(subjectId, resources[0], category, returnPage);
    return;
  }
  const allSubs = typeof getAllSubjects === 'function' ? getAllSubjects() : [];
  const subject = allSubs.find(s => s.id === subjectId) || { id: subjectId, name: subjectId, code: subjectId };
  
  const categoryTitle = category === 'exam' ? 'Chọn Đề Thi Ôn Tập' : 'Chọn Tài Liệu Học Tập';
  const categoryBadge = category === 'exam' ? 'Đề Thi Các Năm' : 'Bài Giảng Interactive';
  const headerIcon = category === 'exam' ? 'fa-file-signature' : 'fa-book-open-reader';
  
  const picker = document.createElement('div');
  picker.className = 'modal-overlay open study-reader-resource-picker';
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-modal', 'true');

  const itemsList = (resources.length ? resources : [{
    name: category === 'exam' ? 'Chưa có đề thi các năm được đăng' : 'Bài giảng tương tác',
    fallback: true,
    empty: category === 'exam'
  }]);

  picker.innerHTML = `
    <div class="modal-box picker-modal-box">
      <div class="picker-modal-header">
        <div class="picker-header-meta">
          <span class="picker-subject-tag">
            <i class="fa-solid fa-graduation-cap"></i> ${escapeHtml(subject.code || subjectId)} · ${escapeHtml(subject.name || '')}
          </span>
          <span class="picker-category-chip">${categoryBadge}</span>
        </div>
        <div class="picker-title-row">
          <h2 class="picker-title"><i class="fa-solid ${headerIcon} picker-title-icon"></i> ${categoryTitle}</h2>
          <button class="picker-close-btn" type="button" aria-label="Đóng">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <p class="picker-subtitle">Vui lòng chọn tài liệu bạn muốn mở đọc và ghi chú trực tiếp.</p>
      </div>

      <div class="study-reader-picker-list"></div>

      <div class="picker-handwritten-footer">
        <div class="picker-handwritten-note">
          <div class="picker-handwritten-wrap">
            <span class="picker-handwritten-text">Học tốt nhé! ✨</span>
            <svg class="picker-doodle-underline" viewBox="0 0 100 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M4 10 C 25 15, 65 14, 96 6" stroke="#08bd79" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M88 4 L90 7 L93 8 L90 9 L88 12 L86 9 L83 8 L86 7 Z" fill="#34d399" opacity="0.9"/>
            </svg>
          </div>
        </div>
      </div>
    </div>
  `;

  // Đóng có hiệu ứng mờ + thu nhỏ (170ms) rồi mới gỡ; bấm lại trong lúc đang đóng thì bỏ qua.
  const close = () => {
    if (picker.dataset.closing) return;
    picker.dataset.closing = '1';
    picker.classList.add('is-closing');
    picker.setAttribute('aria-hidden', 'true');
    setTimeout(() => picker.remove(), 170);
  };
  picker.querySelector('.picker-close-btn').onclick = (event) => {
    event.currentTarget.classList.add('is-pressed');
    close();
  };
  picker.onclick = (e) => {
    if (e.target === picker) close();
  };

  const list = picker.querySelector('.study-reader-picker-list');
  
  itemsList.forEach((r, index) => {
    const itemCard = document.createElement('div');
    itemCard.style.setProperty('--picker-i', String(index));
    
    if (r.empty) {
      itemCard.className = 'picker-item-card empty-card';
      itemCard.innerHTML = `
        <div class="empty-icon-wrap">
          <i class="fa-solid fa-folder-open"></i>
        </div>
        <div class="empty-text-wrap">
          <h4>${escapeHtml(r.name)}</h4>
          <p>Đề thi cho môn học này đang được đội ngũ FTECA cập nhật. Vui lòng quay lại sau!</p>
        </div>
      `;
    } else {
      itemCard.className = 'picker-item-card';
      const fileExt = r.url ? r.url.split('.').pop().toUpperCase() : (r.fallback ? 'DOC' : 'DOC');
      const iconClass = category === 'exam' ? 'fa-file-lines' : (r.fallback ? 'fa-book-bookmark' : 'fa-file-pdf');
      
      itemCard.innerHTML = `
        <div class="picker-item-icon">
          <i class="fa-solid ${iconClass}"></i>
        </div>
        <div class="picker-item-info">
          <div class="picker-item-title">${escapeHtml(r.name)}</div>
          <div class="picker-item-meta">
            <span class="picker-item-type-badge">${r.fallback ? 'Tài liệu' : escapeHtml(fileExt)}</span>
            <span class="picker-item-status"><i class="fa-solid fa-circle-check"></i> Đã sẵn sàng</span>
          </div>
        </div>
        <button type="button" class="picker-item-action-btn">
          <span>Xem ngay</span>
          <i class="fa-solid fa-arrow-right"></i>
        </button>
      `;

      itemCard.onclick = () => {
        close();
        if (r.empty) return showToast('Đề thi các năm đang được cập nhật.', 'info');
        openStudyResourceItem(subjectId, r, category, returnPage);
      };
    }

    list.appendChild(itemCard);
  });

  document.body.appendChild(picker);
}
window.renderStudyReader = renderStudyReader;
window.openUserResourceViewer = openUserResourceViewer;
window.extractStudyReaderText = extractStudyReaderText;
window.renderStudyReaderContent = renderStudyReaderContent;
window.renderStudyReaderToc = renderStudyReaderToc;
window.studyReaderCreateNoteFromSelection = studyReaderCreateNoteFromSelection;
window.studyReaderApplyHighlight = studyReaderApplyHighlight;
window.studyReaderToggleAnnotation = studyReaderToggleAnnotation;
window.studyReaderUndoAnnotation = studyReaderUndoAnnotation;
window.studyReaderClearAnnotations = studyReaderClearAnnotations;
window.toggleStudyReaderFocusMode = toggleStudyReaderFocusMode;


// Expose internal functions to window for inline event handlers
window._bankToggleDelete = _bankToggleDelete;
window._bankUpdateQ = _bankUpdateQ;
window.adminDeleteAnnouncement = adminDeleteAnnouncement;
window.adminEditArticle = adminEditArticle;
window.openUserResourceViewer = openUserResourceViewer;

// Boot
document.addEventListener('DOMContentLoaded', init);



function initHomeMotion() {
  const home = document.getElementById('page-home');
  if (!home || home.dataset.motionReady === '1') return;
  home.dataset.motionReady = '1';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  home.querySelectorAll('[data-home-reveal-group]').forEach((group) => {
    const items = [...group.querySelectorAll('[data-home-reveal-item]')];
    items.forEach((item, i) => {
      item.style.setProperty('--home-delay', (i * 90) + 'ms');
      item.classList.add('home-reveal');
    });
  });
  home.querySelectorAll('[data-home-reveal]').forEach((el) => {
    const step = Number(el.getAttribute('data-home-reveal') || 0);
    el.style.setProperty('--home-delay', (step * 110) + 'ms');
    el.classList.add('home-reveal');
  });

  const revealTargets = home.querySelectorAll('.home-reveal');
  const show = (el) => {
    if (el.classList.contains('is-in')) return;
    el.classList.add('is-in');
    if (el.classList.contains('home-stat-item')) animateStatNum(el.querySelector('.home-stat-num'));
  };

  if (reduce || !('IntersectionObserver' in window)) {
    revealTargets.forEach(show);
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        show(entry.target);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
    revealTargets.forEach((el) => io.observe(el));
    requestAnimationFrame(() => {
      revealTargets.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.92 && r.bottom > 0) show(el);
      });
    });
  }

  function animateStatNum(el) {
    if (!el || el.dataset.counted === '1' || reduce) return;
    const raw = (el.textContent || '').trim();
    const m = raw.match(/^(\d+[\.,]?\d*)(.*)$/);
    if (!m) return;
    const num = parseFloat(m[1].replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) return;
    const suffix = m[2] || '';
    const decimals = (m[1].split(/[.,]/)[1] || '').length;
    const duration = 1100;
    const start = performance.now();
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const val = num * ease(p);
      const txt = decimals ? val.toFixed(decimals) : String(Math.round(val));
      el.textContent = txt + suffix;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = raw;
    };
    el.dataset.counted = '1';
    requestAnimationFrame(tick);
  }

  const hero = home.querySelector('.home-hero-section');
  const visual = home.querySelector('[data-home-parallax]');
  if (!hero || !visual || reduce) return;
  const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!finePointer) return;
  let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0;
  const apply = () => {
    raf = 0;
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    visual.style.setProperty('--hx', cx.toFixed(2) + 'px');
    visual.style.setProperty('--hy', cy.toFixed(2) + 'px');
    visual.classList.toggle('is-parallax', Math.abs(cx) > 0.05 || Math.abs(cy) > 0.05);
    if (Math.abs(tx - cx) > 0.1 || Math.abs(ty - cy) > 0.1) raf = requestAnimationFrame(apply);
  };
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - 0.5) * 10;
    ty = ((e.clientY - r.top) / r.height - 0.5) * 8;
    if (!raf) raf = requestAnimationFrame(apply);
  });
  hero.addEventListener('pointerleave', () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(apply); });
}
function bootHomeMotion() { try { initHomeMotion(); } catch (e) { console.warn('[HomeMotion]', e); } }
function initClickFeedback() {
  if (window.__ftecaClickFxReady) return;
  window.__ftecaClickFxReady = true;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  let last = 0;
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const now = performance.now();
    if (now - last < 40) return; // tránh nhân đôi
    last = now;
    // Ripple nhẹ tại vị trí bấm
    const ring = document.createElement('span');
    ring.className = 'fx-click-ring';
    ring.style.left = e.clientX + 'px';
    ring.style.top = e.clientY + 'px';
    document.body.appendChild(ring);
    ring.addEventListener('animationend', () => ring.remove(), { once: true });
    setTimeout(() => ring.remove(), 700);

    // Hero (trang chủ): quỹ đạo/hạt "nhịp" nhẹ khi người dùng bấm
    const home = document.getElementById('page-home');
    if (!home || home.classList.contains('hidden')) return;
    const heroRight = home.querySelector('.home-hero-right');
    if (!heroRight) return;
    heroRight.classList.remove('home-click-pulse');
    // force reflow để bấm liên tiếp vẫn có phản hồi
    void heroRight.offsetWidth;
    heroRight.classList.add('home-click-pulse');
    clearTimeout(heroRight.__pulseTimer);
    heroRight.__pulseTimer = setTimeout(() => heroRight.classList.remove('home-click-pulse'), 520);
  }, { passive: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootHomeMotion);
else bootHomeMotion();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initClickFeedback);
else initClickFeedback();
// Debug helper: Monitor cover URL input changes
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      const coverInput = document.getElementById('admin-article-cover');
      if (coverInput) {
        let lastValue = '';
        
        // Monitor all changes
        const observer = new MutationObserver(() => {
          const currentValue = coverInput.value;
          if (currentValue !== lastValue) {
            console.log('[DEBUG] Cover URL changed:', {
              from: lastValue,
              to: currentValue,
              stack: new Error().stack
            });
            lastValue = currentValue;
          }
        });
        
        observer.observe(coverInput, { 
          attributes: true, 
          attributeFilter: ['value'] 
        });
        
        // Also monitor input events
        coverInput.addEventListener('input', (e) => {
          console.log('[DEBUG] User typing cover URL:', e.target.value);
          lastValue = e.target.value;
        });
        
        // Monitor value property changes
        let internalValue = coverInput.value;
        Object.defineProperty(coverInput, 'value', {
          get() {
            return internalValue;
          },
          set(newValue) {
            if (internalValue !== newValue) {
              console.log('[DEBUG] Cover value setter called:', {
                from: internalValue,
                to: newValue,
                stack: new Error().stack.split('\n').slice(2, 5).join('\n')
              });
              internalValue = newValue;
              coverInput.setAttribute('value', newValue);
            }
          },
          configurable: true
        });
      }
    }, 1000);
  });
}


/* ════════════════════════════════════════════════════
   EXPOSE ADMIN FUNCTIONS TO WINDOW (for inline onclick)
════════════════════════════════════════════════════ */
window.previewArticleCover = previewArticleCover;
window.adminOpenArticleEditor = adminOpenArticleEditor;
window.adminEditArticle = adminEditArticle;
window.adminCloseArticleEditor = adminCloseArticleEditor;
window.adminSaveArticle = adminSaveArticle;
window.adminDeleteArticle = adminDeleteArticle;
window.renderAdminArticleList = renderAdminArticleList;


/* ═══════════════════════════════════════════════════════════════════
   STUDY SPACE
   ═══════════════════════════════════════════════════════════════════ */
const StudySpace = { query: '', blockId: 'ALL', hasArticlesOnly: false, contentOnly: false, favoritesOnly: false, sort: 'recent', selectedId: null };
let studySpaceAssistantCleanup = null;
let studySpaceHeroDecorationCleanup = null;

function normalizeStudySpaceValue(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi-VN')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

function studySpaceArticlesForSubject(subject, articles = DB.getArticles()) {
  const subjectId = normalizeStudySpaceValue(subject.id);
  const subjectCode = normalizeStudySpaceValue(subject.code);
  const subjectName = normalizeStudySpaceValue(subject.name);

  return (Array.isArray(articles) ? articles : []).filter(article => {
    if (subjectId && normalizeStudySpaceValue(article.subjectId) === subjectId) return true;
    if (subjectCode && normalizeStudySpaceValue(article.subjectCode) === subjectCode) return true;
    if (subjectName && normalizeStudySpaceValue(article.subject) === subjectName) return true;

    // Bài cũ chưa có trường liên kết: chỉ nhận diện mã môn như một token độc lập
    // trong nội dung mô tả, tránh "FT445" khớp nhầm "FT4455".
    const text = [article.tags, article.title, article.excerpt]
      .flatMap(value => Array.isArray(value) ? value : [value])
      .map(normalizeStudySpaceValue)
      .join(' ');
    const tokens = text.split(/[^a-z0-9]+/i);
    return Boolean(subjectCode) && tokens.includes(subjectCode);
  });
}

function studySpaceResourcesForSubject(subject, resources = DB.getResources()) {
  const subjectId = normalizeStudySpaceValue(subject.id);
  const subjectCode = normalizeStudySpaceValue(subject.code);
  return (Array.isArray(resources) ? resources : []).filter(resource => {
    const resourceSubjectId = normalizeStudySpaceValue(resource.subjectId);
    const resourceSubjectCode = normalizeStudySpaceValue(resource.subjectCode);
    return Boolean(subjectId && resourceSubjectId === subjectId) || Boolean(subjectCode && resourceSubjectCode === subjectCode);
  }).map(resource => ({
    ...resource,
    contentType: 'resource',
    title: resource.name || resource.title || 'Tài nguyên học tập',
    excerpt: resource.description || ({ lecture: 'Bài giảng do quản trị viên cập nhật.', exam: 'Đề thi do quản trị viên cập nhật.' }[resource.type] || 'Nội dung do quản trị viên cập nhật.')
  }));
}

function studySpaceContentForSubject(subject, articles, resources) {
  return [
    ...studySpaceArticlesForSubject(subject, articles).map(article => ({ ...article, contentType: 'article' })),
    ...studySpaceResourcesForSubject(subject, resources)
  ];
}

// ── Yêu thích môn học: bấm trái tim trên thẻ để ghim môn lên đầu danh sách ──
const STUDY_SPACE_FAVORITES_KEY = 'qlcl_study_favorite_subjects';
let studySpaceFavoriteCache = null;

function getStudySpaceFavoriteIds() {
  if (Array.isArray(studySpaceFavoriteCache)) return studySpaceFavoriteCache.slice();
  let list = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STUDY_SPACE_FAVORITES_KEY) || '[]');
    if (Array.isArray(parsed)) list = parsed.filter(id => typeof id === 'string' && id);
  } catch (e) {
    list = [];
  }
  studySpaceFavoriteCache = list.slice(0, 200);
  return studySpaceFavoriteCache.slice();
}

function isStudySpaceFavorite(subjectId) {
  return getStudySpaceFavoriteIds().includes(String(subjectId));
}

function saveStudySpaceFavoriteIds(list) {
  studySpaceFavoriteCache = list.slice(0, 200);
  try {
    localStorage.setItem(STUDY_SPACE_FAVORITES_KEY, JSON.stringify(studySpaceFavoriteCache));
  } catch (e) {
    // Hết dung lượng trình duyệt: vẫn giữ thứ tự yêu thích trong phiên hiện tại.
  }
}

// Gọi khi bấm nút trái tim (không kích hoạt mở trang môn của thẻ cha).
function toggleStudySpaceFavorite(subjectId, event) {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  const id = String(subjectId || '');
  if (!id) return;
  const list = getStudySpaceFavoriteIds();
  const index = list.indexOf(id);
  const adding = index < 0;
  if (adding) list.unshift(id); // vừa yêu thích → lên đầu danh sách
  else list.splice(index, 1);
  saveStudySpaceFavoriteIds(list);
  refreshStudySpaceAfterFavorite();
  const subject = getAllSubjects().find(item => item.id === id);
  const label = subject ? `${subject.code || ''} ${subject.name || ''}`.trim() : id;
  showToast(adding ? `Đã yêu thích ${label}` : `Đã bỏ yêu thích ${label}`, adding ? 'success' : 'info', 2200);
}

function handleStudySpaceCardKeydown(event, subjectId) {
  if (event.target !== event.currentTarget) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  selectStudySpaceSubject(subjectId);
}

function refreshStudySpaceAfterFavorite() {
  const root = document.getElementById('study-space-root');
  const isMobile = window.matchMedia('(max-width: 860px)').matches;
  if (isMobile && root) {
    const list = root.querySelector('.ms-list');
    if (list) {
      const subjects = getStudySpaceSubjects();
      list.innerHTML = mobileStudySpaceListHtml(subjects);
      const meta = root.querySelector('.ms-list-meta');
      if (meta) meta.textContent = `${subjects.length} môn • ${subjects.reduce((total, subject) => total + subject.articles.length, 0)} tài nguyên`;
      return;
    }
  }
  const scrollY = window.scrollY;
  renderStudySpace();
  window.scrollTo(0, scrollY);
}

function getStudySpaceSubjects() {
  const query = normalizeStudySpaceValue(StudySpace.query);
  const articles = DB.getArticles();
  const resources = DB.getResources();
  const contentIndex = StudySpace.hasArticlesOnly ? getStudySpaceContentIndex() : null;
  const favoriteIds = getStudySpaceFavoriteIds();
  const favoriteRank = new Map(favoriteIds.map((id, index) => [id, index]));
  return getAllSubjects().map(subject => ({ ...subject, articles: studySpaceContentForSubject(subject, articles, resources) }))
    // Môn được yêu thích luôn đứng đầu (môn vừa thả tim gần nhất đứng trước), còn lại giữ nguyên thứ tự gốc.
    .sort((a, b) => {
      const rankA = favoriteRank.has(String(a.id)) ? favoriteRank.get(String(a.id)) : Infinity;
      const rankB = favoriteRank.has(String(b.id)) ? favoriteRank.get(String(b.id)) : Infinity;
      return rankA === rankB ? 0 : (rankA < rankB ? -1 : 1);
    })
    .filter(subject => StudySpace.blockId === 'ALL' || subject.blockId === StudySpace.blockId)
    .filter(subject => !StudySpace.hasArticlesOnly
      || subject.articles.length
      || (contentIndex.bankCounts.get(subject.id) || 0) > 0
      || (contentIndex.lessonCounts.get(subject.id) || 0) > 0)
    .filter(subject => !StudySpace.contentOnly || subject.articles.length > 0)
    .filter(subject => !StudySpace.favoritesOnly || favoriteIds.includes(String(subject.id)))
    .filter(subject => !query || normalizeStudySpaceValue(`${subject.code} ${subject.name}`).includes(query))
    .sort((a, b) => {
      const mode = StudySpace.sort || 'recent';
      if (mode === 'name') return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
      const favA = favoriteRank.has(String(a.id)) ? favoriteRank.get(String(a.id)) : Infinity;
      const favB = favoriteRank.has(String(b.id)) ? favoriteRank.get(String(b.id)) : Infinity;
      if (favA !== favB) return favA < favB ? -1 : 1;
      if (mode === 'progress') return studySpaceLessonProgress(b.id).percent - studySpaceLessonProgress(a.id).percent;
      return studySpaceLatestContentTime(b) - studySpaceLatestContentTime(a);
    });
}

let studySpaceContentIndexCache = null;
let studySpaceContentIndexAt = 0;
const STUDY_SPACE_CONTENT_INDEX_TTL = 60_000;

function getStudySpaceContentIndex() {
  if (studySpaceContentIndexCache && Date.now() - studySpaceContentIndexAt < STUDY_SPACE_CONTENT_INDEX_TTL) {
    return studySpaceContentIndexCache;
  }

  const bankCounts = new Map();
  DB.getBank().forEach(question => {
    const subjectId = question.subjectId || 'FT4468';
    bankCounts.set(subjectId, (bankCounts.get(subjectId) || 0) + 1);
  });

  const lessonCounts = new Map();
  const lessonIdsBySubject = new Map();
  const detailsMap = DB.getAllSubjectDetailsMap();
  Object.entries(detailsMap).forEach(([subjectId, details]) => {
    const lessons = (details?.chapters || []).flatMap(chapter => chapter?.lessons || []);
    const count = lessons.length;
    if (count > 0) {
      lessonCounts.set(subjectId, count);
      lessonIdsBySubject.set(subjectId, new Set(lessons.map(lesson => String(lesson?.id || '')).filter(Boolean)));
    }
  });

  studySpaceContentIndexCache = { bankCounts, lessonCounts, lessonIdsBySubject };
  studySpaceContentIndexAt = Date.now();
  return studySpaceContentIndexCache;
}

function studySpaceSubjectGroup(subject) {
  const name = normalizeStudySpaceValue(subject.name);
  if (subject.blockId === 'GDQP' || /quoc phong|quan su|chien dau/.test(name)) return 'defense';
  if (/an toan|chat luong|kiem soat|doc to/.test(name)) return 'safety';
  if (/vi sinh|sinh hoc|enzyme/.test(name)) return 'microbiology';
  if (/hoa|phu gia|phong thi nghiem/.test(name)) return 'chemistry';
  if (/che bien|bao quan|cong nghe|ky thuat|thiet bi|san xuat|tu dong hoa/.test(name)) return 'processing';
  if (subject.blockId === 'DC_CHUNG' || subject.blockId === 'DC_TUCHON') return 'general';
  return 'food';
}

function studySpaceSubjectIcon(subject) {
  const group = studySpaceSubjectGroup(subject);
  const name = normalizeStudySpaceValue(subject.name);
  if (group === 'defense') return 'fa-shield-halved';
  if (group === 'safety') return 'fa-shield-heart';
  if (group === 'chemistry') return 'fa-flask';
  if (group === 'microbiology') return 'fa-bacteria';
  if (group === 'processing') return 'fa-gears';
  if (/vat ly|xac suat|thong ke|dien/.test(name)) return 'fa-atom';
  if (/quan ly|marketing|kinh te/.test(name)) return 'fa-chart-line';
  return 'fa-book-open';
}

// ── Yêu cầu đăng nhập trước khi sử dụng các tính năng AI ───────────────────
window.requireLoggedInForFeature = function(featureName = 'tính năng này') {
  const user = NavController?.currentUser || AuthModule?.user;
  if (user && user.email) return true;

  showToast(`🔒 Vui lòng đăng nhập FTECA để sử dụng ${featureName}.`, 'error');
  if (window.AuthModal?.openLogin) {
    window.AuthModal.openLogin();
  } else {
    const loginBtn = document.querySelector('.btn-google-signin');
    if (loginBtn) loginBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  return false;
};

// ── Khoá tính năng đang phát triển với user thường ───────────────────────────
window._guardDevFeature = function(featureName = 'Tính năng này') {
  const user = NavController?.currentUser;
  const isAdmin = user && user.email && getActiveAdminEmails().includes(user.email.toLowerCase());
  if (isAdmin) {
    showToast(`🛠️ [Admin] Đang phát triển: ${featureName}`, 'info');
    return true;
  }
  showToast(`🚧 ${featureName} đang được phát triển — sẽ sớm ra mắt!`, 'info');
  return false;
};

// ── Cập nhật stats trang chủ theo thời gian thực ──────────────────────────────
function updateHomeStats() {
  const elSubjects  = document.getElementById('stat-subjects');
  const elQuestions = document.getElementById('stat-questions');
  const elUsers     = document.getElementById('stat-users');

  if (!elSubjects && !elQuestions && !elUsers) return; // chưa render

  const subjects  = getAllSubjects();
  const bank      = DB.getBank();
  const users     = DB.getAllRegisteredUsers();

  // Môn học hỗ trợ
  if (elSubjects) {
    const count = subjects.length || 0;
    elSubjects.textContent = count > 0 ? count + '+' : '35+';
  }
  // Floating card môn học
  const elFloat = document.getElementById('stat-subjects-float');
  if (elFloat) {
    const count = subjects.length || 0;
    elFloat.textContent = count > 0 ? count + '+' : '35+';
  }

  // Câu hỏi ngân hàng đề
  if (elQuestions) {
    const count = bank.length || 0;
    if (count >= 1000) {
      elQuestions.textContent = (count / 1000).toFixed(1).replace('.0','') + 'K+';
    } else if (count > 0) {
      elQuestions.textContent = count.toLocaleString('vi-VN') + '+';
    } else {
      elQuestions.textContent = '5.000+';
    }
  }

  // Sinh viên đang học
  if (elUsers) {
    const count = users.length || 0;
    if (count >= 1000) {
      elUsers.textContent = (count / 1000).toFixed(1).replace('.0','') + 'K+';
    } else if (count > 0) {
      elUsers.textContent = count + '+';
    } else {
      elUsers.textContent = '1K+';
    }
  }
}

// Gọi lần đầu + cập nhật mỗi 30 giây
window.updateHomeStats = updateHomeStats;
setInterval(updateHomeStats, 30000);

function studySpaceAIAction(action) {
  if (action === 'quiz') {
    // AI generation is open to signed-out users too.
    return NavController.navigateToPage('aigen');
  }
  if (action === 'summary') {
    return NavController.navigateToPage('curriculum-summary');
  }
  if (action === 'chat') {
    const panel = document.getElementById('cera-panel');
    if (!panel || !panel.classList.contains('is-open')) toggleCeraChat();
    return;
  }
  const messages = { plan:'Lộ trình ôn tập sẽ được cá nhân hóa theo môn bạn chọn.' };
  showToast(messages[action] || 'Tính năng AI đang được chuẩn bị.', 'info');
}

// Mốc cập nhật gần nhất của nội dung môn (bài đăng / tài liệu) để hiển thị dưới thanh tỷ lệ.
function studySpaceLatestContentTime(subject) {
  const times = (subject.articles || [])
    .map(item => {
      const iso = item?.updatedAt || item?.createdAt || '';
      const parsed = iso ? Date.parse(iso) : NaN;
      if (Number.isFinite(parsed)) return parsed;
      const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(item?.date || '').trim());
      return match ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])).getTime() : NaN;
    })
    .filter(Number.isFinite);
  return times.length ? Math.max(...times) : 0;
}

// Khoá người học dùng cho tiến độ bài giảng — thống nhất với DB.getLessonProgress và thống kê hồ sơ.
function studySpaceProgressUserKey() {
  const user = (typeof NavController !== 'undefined' && NavController?.currentUser)
    || (typeof AuthModule !== 'undefined' && AuthModule?.user)
    || null;
  return String(user?.uid || user?.email || 'guest');
}

// Tiến độ học tập thật của môn: số bài giảng đã đánh dấu học xong / tổng số bài giảng của môn.
function studySpaceLessonProgress(subjectId) {
  const index = getStudySpaceContentIndex();
  const lessonIds = index.lessonIdsBySubject?.get(subjectId) || null;
  const total = lessonIds ? lessonIds.size : (index.lessonCounts.get(subjectId) || 0);
  if (!total) return { completed: 0, total: 0, percent: 0 };
  let record = { completedLessons: [] };
  try {
    record = DB.getLessonProgress(studySpaceProgressUserKey(), subjectId) || record;
  } catch { /* ignore corrupt progress */ }
  const completedSet = new Set((Array.isArray(record.completedLessons) ? record.completedLessons : []).map(String));
  const completed = lessonIds
    ? [...lessonIds].filter(id => completedSet.has(id)).length
    : Math.min(completedSet.size, total);
  const percent = Math.max(0, Math.min(100, Math.round((completed / total) * 100)));
  return { completed, total, percent };
}

// Dữ liệu hiển thị dùng chung cho thẻ môn (desktop + mobile):
// thanh tiến độ = tiến độ học tập thật (bài giảng đã học xong / tổng số bài),
// trạng thái dưới cùng là "Có bài đăng" / "Không có bài đăng" theo số bài đăng thực tế của môn.
function studySpaceCardModel(subject) {
  const articles = Array.isArray(subject.articles) ? subject.articles : [];
  const icon = studySpaceSubjectIcon(subject);
  const articleCount = articles.filter(item => item.contentType === 'article').length;
  const resourceCount = articles.filter(item => item.contentType === 'resource').length;
  const totalCount = articleCount + resourceCount;
  const hasPosts = totalCount > 0;
  const progress = studySpaceLessonProgress(subject.id);
  const subjectBlock = KNOWLEDGE_BLOCKS[subject.blockId];
  const latestTime = studySpaceLatestContentTime(subject);
  const latestLabel = latestTime
    ? new Date(latestTime).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '';
  const progressLabel = progress.total
    ? (progress.completed >= progress.total
        ? `<b>${progress.completed}/${progress.total}</b> bài đã học xong`
        : `<b>${progress.completed}/${progress.total}</b> bài đã học`)
    : 'Chưa có bài giảng';
  const progressTitle = progress.total
    ? `Tiến độ học tập: ${progress.completed}/${progress.total} bài (${progress.percent}%)`
    : 'Môn chưa có bài giảng để theo dõi tiến độ';
  return {
    icon, articleCount, resourceCount, totalCount, hasPosts, subjectBlock, latestLabel, progressLabel, progressTitle,
    progressPercent: progress.percent, progressCompleted: progress.completed, progressTotal: progress.total,
    activityLabel: latestLabel ? `Cập nhật gần nhất ${latestLabel}` : 'Chưa có cập nhật',
    statusLabel: hasPosts ? 'Có bài đăng' : 'Không có bài đăng',
    statusIcon: hasPosts ? 'fa-circle-check' : 'fa-hourglass-half'
  };
}

function renderStudySpaceSubjectCard(subject) {
  const group = studySpaceSubjectGroup(subject);
  const isSelected = StudySpace.selectedId === subject.id;
  const card = studySpaceCardModel(subject);
  const subjectBlock = card.subjectBlock;

  const isFavorite = isStudySpaceFavorite(subject.id);
  const favLabel = isFavorite ? `Bỏ yêu thích ${subject.code}` : `Yêu thích ${subject.code}`;

  return `<div class="study-space-subject-card" role="button" tabindex="0" data-subject-id="${escapeHtml(subject.id)}" data-subject-group="${group}" data-has-articles="${subject.articles.length > 0}" data-has-posts="${card.hasPosts}" data-favorite="${isFavorite}" data-selected="${isSelected}" aria-label="${escapeHtml(`${subject.code} — ${subject.name}`)}" onclick="selectStudySpaceSubject('${subject.id}')" onkeydown="handleStudySpaceCardKeydown(event, '${subject.id}')">
    <span class="study-space-subject-art" aria-hidden="true">
      <span class="study-space-subject-icon"><i class="fa-solid ${card.icon}"></i></span>
      <span class="study-space-subject-top"><b>${escapeHtml(subject.code)}</b>${subject.semester ? `<small>HK ${escapeHtml(subject.semester)}</small>` : ''}</span>
    </span>
    <span class="study-space-subject-body">
      <span class="study-space-subject-head">
        <span class="study-space-subject-credits"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i>${subject.credits ? `${escapeHtml(subject.credits)} tín chỉ` : escapeHtml(subject.code)}</span>
        <button type="button" class="study-space-subject-fav${isFavorite ? ' is-fav' : ''}" aria-pressed="${isFavorite}" aria-label="${escapeHtml(favLabel)}" title="${escapeHtml(favLabel)}" onclick="toggleStudySpaceFavorite('${subject.id}', event)"><i class="fa-${isFavorite ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i></button>
      </span>
      <strong class="study-space-subject-title">${escapeHtml(subject.name)}</strong>
      <span class="study-space-subject-progress" title="${card.progressTitle}" aria-label="${card.progressTitle}">
        <span class="study-space-subject-bar" aria-hidden="true"><i style="width:${card.progressPercent}%"></i></span>
        <span class="study-space-subject-percent" aria-hidden="true">${card.progressPercent}%</span>
        <span class="study-space-subject-progress-label">${card.progressLabel}</span>
      </span>
      <span class="study-space-subject-activity">${card.activityLabel}</span>
      ${subjectBlock ? `<span class="study-space-subject-tutor"><span class="study-space-subject-avatar" aria-hidden="true"><i class="fa-solid ${card.icon}"></i></span><span class="study-space-subject-block" title="${escapeHtml(subjectBlock.name)}">${escapeHtml(subjectBlock.name)}</span></span>` : ''}
    </span>
    <span class="study-space-subject-foot">
      <span class="study-space-subject-status${card.hasPosts ? ' is-has-posts' : ''}"><i class="fa-solid ${card.statusIcon}" aria-hidden="true"></i>${card.statusLabel}</span>
      <span class="study-space-subject-open" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></span>
    </span>
  </div>`;
}

function mountStudySpaceHeroDecoration(hero) {
  if (!hero) return;

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const decoration = document.createElementNS(svgNamespace, 'svg');
  decoration.classList.add('study-hub-hero-flow');
  decoration.setAttribute('viewBox', '0 0 760 268');
  decoration.setAttribute('preserveAspectRatio', 'none');
  decoration.setAttribute('aria-hidden', 'true');

  const appendShape = (name, attributes) => {
    const shape = document.createElementNS(svgNamespace, name);
    Object.entries(attributes).forEach(([key, value]) => shape.setAttribute(key, value));
    decoration.append(shape);
  };

  appendShape('path', { class: 'study-hub-flow-bottom-curve', d: 'M185 207 C204 207 221 207 237 207 C250 207 258 218 268 220 C281 223 310 188 334 190 S385 203 420 174 C448 151 468 152 490 174 S535 199 555 180 S580 166 590 171' });
  appendShape('path', { class: 'study-hub-flow-bottom-curve study-hub-flow-bottom-parallel', d: 'M185 210 C204 210 221 210 237 210 C250 210 258 221 268 223 C281 226 310 191 334 193 S385 206 420 177 C448 154 468 155 490 177 S535 202 555 183 S580 169 590 174' });
  appendShape('path', { class: 'study-hub-flow-bottom-curve study-hub-flow-bottom-parallel', d: 'M185 213 C204 213 221 213 237 213 C250 213 258 224 268 226 C281 229 310 194 334 196 S385 209 420 180 C448 157 468 158 490 180 S535 205 555 186 S580 172 590 177' });
  appendShape('path', { class: 'study-hub-flow-bottom-curve study-hub-flow-bottom-parallel', d: 'M185 216 C204 216 221 216 237 216 C250 216 258 227 268 229 C281 232 310 197 334 199 S385 212 420 183 C448 160 468 161 490 183 S535 208 555 189 S580 175 590 180' });
  [2.2, 1.6, 2].forEach((radius, index) => appendShape('circle', {
    class: `study-hub-flow-particle${index === 1 ? ' study-hub-flow-particle-small' : ''}`,
    cx: '0',
    cy: '0',
    r: String(radius)
  }));
  appendShape('circle', { class: 'study-hub-flow-static-particle', cx: '247', cy: '190', r: '1.7' });
  appendShape('circle', { class: 'study-hub-flow-static-particle study-hub-flow-static-particle-small', cx: '430', cy: '188', r: '1.3' });
  appendShape('circle', { class: 'study-hub-flow-static-particle', cx: '442', cy: '166', r: '1.5' });
  appendShape('path', { class: 'study-hub-flow-spark', d: 'M263 164 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z' });
  appendShape('circle', { class: 'study-hub-flow-spark-dot', cx: '278', cy: '170', r: '1.5' });
  appendShape('circle', { class: 'study-hub-flow-spark-dot study-hub-flow-spark-dot-small', cx: '284', cy: '176', r: '1' });

  hero.prepend(decoration);
}

/* ── Không gian học tập — giao diện mobile (chỉ ≤860px) ────────────────── */
const STUDY_SPACE_MOBILE_CATEGORIES = [
  { id: 'DC_CHUNG', icon: 'fa-book-open', theme: 'violet', label: 'Đại cương<br>(Bắt buộc)' },
  { id: 'DC_TUCHON', icon: 'fa-chart-line', theme: 'blue', label: 'Đại cương<br>(Tự chọn)' },
  { id: 'CS_NGANH', icon: 'fa-flask', theme: 'amber', label: 'Cơ sở ngành' },
  { id: 'GDQP', icon: 'fa-shield-halved', theme: 'pink', label: 'Quốc phòng<br>&amp; An ninh' }
];
let studySpaceMobileViewport = null;

function renderMobileStudySpaceSubjectCard(subject) {
  const group = studySpaceSubjectGroup(subject);
  const card = studySpaceCardModel(subject);
  const subjectBlock = card.subjectBlock;
  const isFavorite = isStudySpaceFavorite(subject.id);
  const favLabel = isFavorite ? `Bỏ yêu thích ${subject.code}` : `Yêu thích ${subject.code}`;
  return `<div class="ms-card" role="button" tabindex="0" data-subject-id="${escapeHtml(subject.id)}" data-subject-group="${group}" data-has-posts="${card.hasPosts}" data-favorite="${isFavorite}" aria-label="${escapeHtml(`${subject.code} — ${subject.name}`)}" onclick="selectStudySpaceSubject('${subject.id}')" onkeydown="handleStudySpaceCardKeydown(event, '${subject.id}')">
    <span class="ms-card-art" aria-hidden="true">
      <span class="ms-card-icon"><i class="fa-solid ${card.icon}"></i></span>
      <span class="ms-card-code">${escapeHtml(subject.code)}</span>
      ${subject.semester ? `<small class="ms-card-term">HK ${escapeHtml(subject.semester)}</small>` : ''}
    </span>
    <span class="ms-card-body">
      <span class="ms-card-head">
        <span class="ms-card-credits"><i class="fa-solid fa-star" aria-hidden="true"></i>${subject.credits ? `${escapeHtml(subject.credits)} tín chỉ` : escapeHtml(subject.code)}</span>
        <button type="button" class="ms-card-fav${isFavorite ? ' is-fav' : ''}" aria-pressed="${isFavorite}" aria-label="${escapeHtml(favLabel)}" title="${escapeHtml(favLabel)}" onclick="toggleStudySpaceFavorite('${subject.id}', event)"><i class="fa-${isFavorite ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i></button>
      </span>
      <strong class="ms-card-title">${escapeHtml(subject.name)}</strong>
      <span class="ms-card-progress" title="${card.progressTitle}" aria-label="${card.progressTitle}">
        <span class="ms-card-bar" aria-hidden="true"><i style="width:${card.progressPercent}%"></i></span>
        <span class="ms-card-progress-label">${card.progressLabel}</span>
      </span>
      <span class="ms-card-activity">${card.activityLabel}</span>
      ${subjectBlock ? `<span class="ms-card-tutor"><span class="ms-card-avatar" aria-hidden="true"><i class="fa-solid ${card.icon}"></i></span><span class="ms-card-tag" title="${escapeHtml(subjectBlock.name)}">${escapeHtml(subjectBlock.name)}</span></span>` : ''}
    </span>
    <span class="ms-card-foot">
      <span class="ms-card-status${card.hasPosts ? ' is-has-posts' : ''}"><i class="fa-solid ${card.statusIcon}" aria-hidden="true"></i>${card.statusLabel}</span>
      <span class="ms-card-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></span>
    </span>
  </div>`;
}

function mobileStudySpaceListHtml(subjects) {
  return subjects.length
    ? subjects.map(renderMobileStudySpaceSubjectCard).join('')
    : '<div class="ms-empty"><i class="fa-regular fa-folder-open" aria-hidden="true"></i><p>Không tìm thấy môn học phù hợp.</p></div>';
}

function renderMobileStudySpace(root) {
  const subjects = getStudySpaceSubjects();
  const contentCount = subjects.reduce((total, subject) => total + subject.articles.length, 0);
  const activeBlock = StudySpace.blockId || 'ALL';

  const categories = STUDY_SPACE_MOBILE_CATEGORIES.map(category => {
    const blockName = KNOWLEDGE_BLOCKS[category.id]?.name || category.id;
    return `<button class="ms-cat" type="button" data-theme="${category.theme}" aria-pressed="${activeBlock === category.id}" aria-label="${blockName}" onclick="setStudySpaceFilter('${category.id}')">
      <span class="ms-cat-icon"><i class="fa-solid ${category.icon}" aria-hidden="true"></i></span>
      <span class="ms-cat-label">${category.label}</span>
    </button>`;
  }).join('');

  root.innerHTML = `<div class="ms-page">
    <header class="mh-header">
      <div class="mh-header-left">
        <button class="mh-menu-btn" type="button" aria-label="Mở thanh tính năng" onclick="NavController.toggleSidebar()"><i class="fa-solid fa-bars" aria-hidden="true"></i></button>
        <button class="mh-brand" type="button" onclick="NavController.navigateToPage('home')" aria-label="FTECA - Trang chủ">
          <img src="fteca.webp" alt="FTECA 24" class="mh-logo">
        </button>
      </div>
      <div class="mh-header-actions">
        <button class="mh-icon-btn" type="button" aria-label="Tìm kiếm" onclick="window.mhFocusStudySearch?.()"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>
        <button class="mh-icon-btn" type="button" aria-label="Thông báo" onclick="NavController.navigateToPage('notifications')"><i class="fa-regular fa-bell" aria-hidden="true"></i></button>
        <button class="mh-avatar-btn mh-avatar-guest" type="button" data-mh-account aria-label="Đăng nhập FTECA" title="Đăng nhập FTECA" onclick="window.mhOpenAccount?.()"></button>
      </div>
    </header>

    <section class="ms-hero">
      <span class="ms-badge"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> KHÔNG GIAN HỌC TẬP</span>
      <div class="ms-hero-row">
        <div class="ms-hero-copy">
          <h1 class="ms-title">Khám phá<br>môn học<br><span>theo cách<br>của bạn</span></h1>
          <span class="ms-handwrite" aria-hidden="true">Let's Learn Together! <i class="fa-solid fa-heart"></i></span>
        </div>
        <div class="ms-hero-art" aria-hidden="true"><img class="ms-hero-img" src="assets/study-space-scene.webp" alt=""></div>
      </div>
    </section>

    <p class="ms-sub">Tài liệu chọn lọc, lộ trình rõ ràng và luôn có AI đồng hành.</p>

    <div class="ms-search">
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <input id="study-space-search" type="search" value="${StudySpace.query.replace(/"/g, '&quot;')}" placeholder="Tìm môn học theo tên hoặc mã môn..." oninput="searchStudySpaceSubjects(this.value)">
    </div>

    <button class="ms-ai-bar" type="button" onclick="studySpaceAIAction('chat')">
      <span class="ms-ai-avatar"><img src="assets/study-ai-robot.webp" alt=""></span>
      <span class="ms-ai-title">Hỗ trợ trợ lý AI</span>
      <span class="ms-ai-go" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></span>
    </button>

    <section class="ms-cats-section">
      <div class="ms-section-head">
        <h2>Danh mục nổi bật</h2>
        <button class="ms-more" type="button" onclick="setStudySpaceFilter('ALL')">Xem tất cả <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
      </div>
      <div class="ms-cats">${categories}</div>
    </section>

    <section class="ms-list-section">
      <div class="ms-section-head ms-list-head">
        <span class="ms-list-meta">${subjects.length} môn • ${contentCount} tài nguyên</span>
        <button class="ms-filter-chip" type="button" aria-pressed="${StudySpace.hasArticlesOnly}" onclick="setStudySpaceFilter(null, ${!StudySpace.hasArticlesOnly})">
          <i class="fa-solid fa-filter" aria-hidden="true"></i>Có bài đăng
        </button>
      </div>
      <div class="ms-list">${mobileStudySpaceListHtml(subjects)}</div>
    </section>
  </div>`;

  window.mhSyncAccountButtons?.();
}

window.addEventListener('resize', () => {
  const isMobile = window.matchMedia('(max-width: 860px)').matches;
  if (isMobile === studySpaceMobileViewport) return;
  studySpaceMobileViewport = isMobile;
  if (isMobile) closeStudySpaceOverlay({ restoreFocus: false });
  if (NavController.activePage === 'study-space') renderStudySpace();
});

function studySpaceOverviewStats() {
  const articles = DB.getArticles();
  const resources = DB.getResources();
  const list = getAllSubjects();
  let resourceTotal = 0;
  let posted = 0;
  list.forEach(subject => {
    const content = studySpaceContentForSubject(subject, articles, resources);
    resourceTotal += content.length;
    if (content.length > 0) posted += 1;
  });
  return { subjects: list.length, resources: resourceTotal, posted };
}

/* ── Hiệu ứng chuyển trang Không gian học tập (desktop) ──
   Chỉ phát khi vừa từ trang khác quay lại / tải trang (root.dataset.ssEntered được xoá lúc trang bị ẩn),
   không phát lại mỗi lần gõ tìm kiếm, lọc hay sắp xếp (renderStudySpace gọi lại nhưng đã có ssEntered). */
let studySpaceEntryObserverReady = false;
let studySpaceEnteredAt = 0;
let studySpaceRefreshTimer = 0;

function ensureStudySpaceEntryWatcher() {
  if (studySpaceEntryObserverReady) return;
  const page = document.getElementById('page-study-space');
  if (!page || typeof MutationObserver === 'undefined') return;
  studySpaceEntryObserverReady = true;
  new MutationObserver(() => {
    if (!page.classList.contains('hidden')) return;
    const root = document.getElementById('study-space-root');
    if (root) delete root.dataset.ssEntered;
  }).observe(page, { attributes: true, attributeFilter: ['class'] });
}

// Đếm số liệu hero từ 0 lên giá trị thật khi vừa vào trang (tôn trọng prefers-reduced-motion).
function animateStudySpaceStats(root) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const nums = Array.from(root.querySelectorAll('.ss-hero-stats b[data-ss-count]'));
  if (!nums.length) return;
  const items = nums.map(el => ({ el, target: Math.max(0, Number(el.dataset.ssCount) || 0) }));
  const duration = 720;
  const start = performance.now();
  items.forEach(({ el }) => { el.textContent = '0'; });
  const tick = now => {
    // rAF có thể trả timestamp sớm hơn performance.now() vài ms → kẹp p ≥ 0 để số đếm không bị âm.
    const p = Math.max(0, Math.min(1, (now - start) / duration));
    const eased = 1 - Math.pow(1 - p, 3);
    items.forEach(({ el, target }) => { el.textContent = String(Math.round(target * eased)); });
    if (p < 1) requestAnimationFrame(tick);
    else items.forEach(({ el, target }) => { el.textContent = String(target); });
  };
  requestAnimationFrame(tick);
}

// Parallax rất nhẹ theo con trỏ trên banner: nhân vật, mũi tên và toà nhà dịch vài px lệch nhau.
function mountStudySpaceHeroMotion(root) {
  const hero = root.querySelector('.ss-hero');
  if (!hero) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let raf = 0, tx = 0, ty = 0;
  const apply = () => {
    raf = 0;
    hero.style.setProperty('--ss-px', `${tx.toFixed(1)}px`);
    hero.style.setProperty('--ss-py', `${ty.toFixed(1)}px`);
  };
  hero.addEventListener('pointermove', event => {
    const rect = hero.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    tx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - .5) * 2)) * 7;
    ty = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - .5) * 2)) * 5;
    hero.classList.add('is-parallax');
    if (!raf) raf = requestAnimationFrame(apply);
  });
  hero.addEventListener('pointerleave', () => {
    hero.classList.remove('is-parallax');
    tx = 0; ty = 0;
    if (!raf) raf = requestAnimationFrame(apply);
  });
}

// Vệt sáng xanh chạy theo con trỏ trên thẻ môn (chỉ đổi biến CSS, không vẽ lại DOM).
function mountStudySpaceCardSpotlight(root) {
  const grid = root.querySelector('.study-space-subject-grid');
  if (!grid) return;
  grid.addEventListener('pointermove', event => {
    const card = event.target.closest?.('.study-space-subject-card');
    if (!card || !grid.contains(card)) return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    card.style.setProperty('--ss-mx', `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
    card.style.setProperty('--ss-my', `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
  });
  grid.addEventListener('pointerout', event => {
    const card = event.target.closest?.('.study-space-subject-card');
    if (card && !card.contains(event.relatedTarget)) {
      card.style.removeProperty('--ss-mx');
      card.style.removeProperty('--ss-my');
    }
  });
}

function renderStudySpace() {
  const root = document.getElementById('study-space-root');
  if (!root) return;
  ensureStudySpaceEntryWatcher();
  const isEntering = !root.dataset.ssEntered;
  root.dataset.ssEntered = '1';
  if (isEntering) studySpaceEnteredAt = Date.now();
  studySpaceAssistantCleanup?.();
  studySpaceAssistantCleanup = null;
  studySpaceHeroDecorationCleanup?.();
  studySpaceHeroDecorationCleanup = null;
  studySpaceMobileViewport = window.matchMedia('(max-width: 860px)').matches;
  if (studySpaceMobileViewport) {
    renderMobileStudySpace(root);
    return;
  }
  const subjects = getStudySpaceSubjects();
  const stats = studySpaceOverviewStats();
  const viewMode = StudySpace.favoritesOnly ? 'favorites' : (StudySpace.contentOnly ? 'resources' : 'all');
  const sortMode = StudySpace.sort || 'recent';
  const sortOptions = [
    ['recent', 'Mới cập nhật'],
    ['name', 'Tên A → Z'],
    ['progress', 'Tiến độ cao nhất']
  ];
  const blockName = StudySpace.blockId !== 'ALL' ? (KNOWLEDGE_BLOCKS[StudySpace.blockId]?.name || StudySpace.blockId) : '';
  const hasActiveFilter = Boolean(StudySpace.query.trim()) || viewMode !== 'all' || Boolean(blockName);
  const resultNote = hasActiveFilter
    ? `<p class="ss-note" role="status">${subjects.length} môn phù hợp${blockName ? ` · ${escapeHtml(blockName)}` : ''}</p>`
    : '';
  root.innerHTML = `<div class="ss-shell${isEntering ? ' ss-enter' : ''}"><main class="ss-main">
  <section class="ss-hero">
    <div class="ss-hero-stage">
      <img class="ss-hero-wave" src="assets/study-space/banner-wave.webp?v=20270104-ontap9" alt="" aria-hidden="true" onerror="this.style.display='none'">
      <img class="ss-hero-building" src="assets/study-space/banner-building.webp?v=20270104-ontap9" alt="" aria-hidden="true" onerror="this.style.display='none'">
      <span class="ss-hero-badge"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> FTECA 24</span>
      <h1>Không gian <em>ôn tập</em></h1>
      <p>Chọn môn học, xem tài liệu và tiếp tục hành trình học tập của bạn.</p>
      <div class="ss-hero-stats">
        <span><i class="fa-solid fa-book-open" aria-hidden="true"></i><b data-ss-count="${stats.subjects}">${stats.subjects}</b> môn học</span>
        <span><i class="fa-solid fa-folder-open" aria-hidden="true"></i><b data-ss-count="${stats.resources}">${stats.resources}</b> tài nguyên</span>
        <span><i class="fa-solid fa-comment-dots" aria-hidden="true"></i><b data-ss-count="${stats.posted}">${stats.posted}</b> môn có bài đăng</span>
      </div>
    </div>
    <img class="ss-hero-img" src="${studySpaceCharacterAsset()}" alt="" aria-hidden="true" onerror="this.style.display='none'">
    <img class="ss-hero-icon" src="assets/study-space/banner-arrow.svg?v=20270104-ontap9" alt="" aria-hidden="true" onerror="this.style.display='none'">
  </section>
  <section class="ss-toolbar" aria-label="Tìm kiếm và lọc môn học">
    <div class="study-space-search ss-search"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input id="study-space-search" type="search" value="${escapeHtml(StudySpace.query)}" placeholder="Tìm theo tên hoặc mã môn học" aria-label="Tìm theo tên hoặc mã môn học" oninput="searchStudySpaceSubjects(this.value)"></div>
    <div class="ss-views" role="group" aria-label="Lọc môn học">
      <button type="button" class="ss-view${viewMode === 'all' ? ' is-active' : ''}" aria-pressed="${viewMode === 'all'}" onclick="setStudySpaceView('all')"><i class="fa-solid fa-table-cells-large" aria-hidden="true"></i>Tất cả môn học</button>
      <button type="button" class="ss-view${viewMode === 'resources' ? ' is-active' : ''}" aria-pressed="${viewMode === 'resources'}" onclick="setStudySpaceView('resources')"><i class="fa-regular fa-file-lines" aria-hidden="true"></i>Có tài liệu</button>
      <button type="button" class="ss-view${viewMode === 'favorites' ? ' is-active' : ''}" aria-pressed="${viewMode === 'favorites'}" onclick="setStudySpaceView('favorites')"><i class="fa-regular fa-heart" aria-hidden="true"></i>Yêu thích</button>
    </div>
    <label class="ss-sort"><i class="fa-solid fa-arrow-up-wide-short" aria-hidden="true"></i><select id="study-space-sort" aria-label="Sắp xếp môn học" onchange="setStudySpaceSort(this.value)">${sortOptions.map(([value, label]) => `<option value="${value}"${sortMode === value ? ' selected' : ''}>${label}</option>`).join('')}</select><i class="fa-solid fa-chevron-down ss-sort-caret" aria-hidden="true"></i></label>
  </section>
  ${resultNote}
  <section class="study-space-subject-grid">${subjects.length ? subjects.map(renderStudySpaceSubjectCard).join('') : '<div class="study-space-empty">Không tìm thấy môn học phù hợp.</div>'}</section>
  </main></div>`;
  if (isEntering) animateStudySpaceStats(root);
  mountStudySpaceHeroMotion(root);
  mountStudySpaceCardSpotlight(root);
}

// Đồng bộ bài viết/tài nguyên chạy nền sau khi trang đã vẽ: vẽ lại Không gian học tập
// để số liệu hero + tiến độ dùng dữ liệu mới, trừ khi người dùng đang gõ tìm kiếm.
function refreshStudySpaceIfActive() {
  if (typeof NavController === 'undefined' || NavController.activePage !== 'study-space') return;
  if (document.activeElement?.id === 'study-space-search') return;
  const root = document.getElementById('study-space-root');
  if (!root) return;
  // Đang chạy hiệu ứng vào trang: hoãn vẽ lại tới khi hiệu ứng xong để không cắt ngang animation.
  const enterElapsed = Date.now() - studySpaceEnteredAt;
  if (studySpaceEnteredAt && enterElapsed < 1500) {
    clearTimeout(studySpaceRefreshTimer);
    studySpaceRefreshTimer = setTimeout(() => refreshStudySpaceIfActive(), 1500 - enterElapsed + 30);
    return;
  }
  const scrollY = window.scrollY;
  renderStudySpace();
  window.scrollTo(0, scrollY);
}

function setStudySpaceView(mode) {
  StudySpace.favoritesOnly = mode === 'favorites';
  StudySpace.contentOnly = mode === 'resources';
  StudySpace.hasArticlesOnly = false;
  renderStudySpace();
}
function setStudySpaceSort(value) {
  StudySpace.sort = ['recent', 'name', 'progress'].includes(value) ? value : 'recent';
  renderStudySpace();
}
function setStudySpaceFilter(blockId, hasArticlesOnly) {
  if (blockId) StudySpace.blockId = blockId;
  if (typeof hasArticlesOnly === 'boolean') StudySpace.hasArticlesOnly = hasArticlesOnly;
  renderStudySpace();
}
function searchStudySpaceSubjects(query) {
  StudySpace.query = String(query || '');

  // Mobile: chỉ vẽ lại danh sách môn. Vẽ lại cả trang (renderStudySpace) khiến
  // mỗi phím bấm phải dựng lại hero, ảnh webp và ~40 thẻ → gõ rất trễ trên điện thoại.
  if (studySpaceMobileViewport) {
    const root = document.getElementById('study-space-root');
    const list = root?.querySelector('.ms-list');
    if (list) {
      const subjects = getStudySpaceSubjects();
      const contentCount = subjects.reduce((total, subject) => total + subject.articles.length, 0);
      list.innerHTML = mobileStudySpaceListHtml(subjects);
      const meta = root.querySelector('.ms-list-meta');
      if (meta) meta.textContent = `${subjects.length} môn • ${contentCount} tài nguyên`;
      return;
    }
  }

  const source = document.getElementById('study-space-search');
  const selectionStart = source?.selectionStart ?? String(query || '').length;
  const selectionEnd = source?.selectionEnd ?? selectionStart;
  renderStudySpace();

  // renderStudySpace thay toàn bộ catalog, vì vậy khôi phục focus và con trỏ
  // để người dùng có thể gõ liên tục mà không cần nhấp lại vào ô tìm kiếm.
  const input = document.getElementById('study-space-search');
  if (input) {
    input.focus({ preventScroll: true });
    const caret = Math.min(selectionStart, input.value.length);
    input.setSelectionRange(caret, Math.min(selectionEnd, input.value.length));
  }
}
/* ── Overlay chọn môn học (desktop): nền mờ + chip mã môn/HK + tiêu đề + 4 orb ──
   Bấm thẻ môn ở Không gian học tập (desktop) sẽ mở overlay này thay vì vào thẳng
   trang môn; mỗi orb đi thẳng tới nội dung tương ứng (giống 4 dòng truy cập nhanh
   trong trang môn học). Mobile ≤860px giữ nguyên luồng cũ. */
const STUDY_SPACE_OVERLAY_SECTIONS = [
  { id: 'lecture', icon: 'fa-book-open', label: 'Tài liệu học tập' },
  { id: 'bank', icon: 'fa-circle-question', label: 'Ngân hàng câu hỏi' },
  { id: 'exam', icon: 'fa-file-lines', label: 'Đề thi' },
  { id: 'review', icon: 'fa-bullseye', label: 'Ôn tập' }
];
// Mô tả ngắn ưu tiên cho overlay (đồng bộ copy với thiết kế); môn khác dùng shortDesc trong dữ liệu môn.
const STUDY_SPACE_OVERLAY_TAGLINES = {
  FT4457: 'Khám phá kiến thức về hóa học trong thực phẩm, ứng dụng vào đời sống và nghiên cứu.'
};
let studySpaceOverlayState = null;

function studySpaceOverlayInfo(subjectId) {
  const subject = getAllSubjects().find(item => String(item.id) === String(subjectId));
  if (!subject) return null;
  const details = (typeof DB !== 'undefined' && DB.getSubjectDetails && DB.getSubjectDetails(subject.id)) || {};
  const code = String(details.code || subject.code || subject.id || '');
  const name = String(details.name || subject.name || code);
  const semester = details.semester || subject.semester || '';
  const codeKey = String(subject.code || code || subject.id || '').toUpperCase();
  const shortDesc = String(details.shortDesc || '').replace(/\s+/g, ' ').trim();
  const description = STUDY_SPACE_OVERLAY_TAGLINES[codeKey] || shortDesc
    || `Khám phá kiến thức và tài nguyên học tập của môn ${name}, ứng dụng vào học tập và thực tiễn.`;
  return { id: subject.id, code, name, semester, description };
}

// Tên môn: phần đầu màu trắng, 1–2 từ cuối tô gradient xanh FTECA (vd "Hóa học" + "thực phẩm").
function studySpaceOverlayTitleHtml(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const accentCount = words.length >= 3 ? 2 : 1;
  const plain = words.slice(0, words.length - accentCount).join(' ');
  const accent = words.slice(-accentCount).join(' ');
  const accentHtml = `<span class="ss-ov-title-accent">${escapeHtml(accent)}</span>`;
  return plain ? `${escapeHtml(plain)} ${accentHtml}` : accentHtml;
}

function openStudySpaceOverlay(subjectId) {
  const info = studySpaceOverlayInfo(subjectId);
  if (!info) return;
  closeStudySpaceOverlay({ restoreFocus: false, skipUrl: true });
  NavController.syncUrl('subject-detail', { subject: info.id });
  // Gỡ ngay overlay cũ còn đang mờ dần để không trùng id / nhầm phần tử khi mở lại thật nhanh.
  document.querySelectorAll('.ss-ov.is-closing').forEach(node => node.remove());
  const previousFocus = document.activeElement;
  const el = document.createElement('div');
  el.className = 'ss-ov is-open';
  el.id = 'study-space-overlay';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'ss-overlay-title');
  el.setAttribute('aria-describedby', 'ss-overlay-desc');
  el.dataset.subjectId = String(info.id);
  const chip = `<span class="ss-ov-chip"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i><b>${escapeHtml(info.code)}</b>${info.semester ? `<i class="ss-ov-chip-sep" aria-hidden="true"></i><span>HK ${escapeHtml(info.semester)}</span>` : ''}</span>`;
  const orbs = STUDY_SPACE_OVERLAY_SECTIONS.map((section, index) => `
      <button type="button" class="ss-ov-orb${index === 0 ? ' is-active' : ''}" data-ss-ov-section="${section.id}"${index === 0 ? ' aria-current="true"' : ''}>
        <span class="ss-ov-orb-disc" aria-hidden="true"><i class="fa-solid ${section.icon}"></i></span>
        <span class="ss-ov-orb-label">${section.label}</span>
      </button>`).join('');
  const sparkPath = 'M20 2c1.6 9.8 6.4 15.2 18 18-11.6 2.8-16.4 8.2-18 18-1.6-9.8-6.4-15.2-18-18 11.6-2.8 16.4-8.2 18-18Z';
  el.innerHTML = `
    <div class="ss-ov-atmo" aria-hidden="true"></div>
    <button type="button" class="ss-ov-close" aria-label="Đóng" title="Đóng (Esc)"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    <div class="ss-ov-inner">
      <svg class="ss-ov-orbits" viewBox="0 0 980 560" fill="none" aria-hidden="true" focusable="false">
        <ellipse class="ss-ov-orbit-line" cx="490" cy="205" rx="400" ry="215" transform="rotate(-10 490 205)"/>
        <ellipse class="ss-ov-orbit-line ss-ov-orbit-faint" cx="500" cy="240" rx="450" ry="265" transform="rotate(-16 500 240)"/>
      </svg>
      <svg class="ss-ov-spark ss-ov-spark-a" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="${sparkPath}" fill="currentColor"/></svg>
      <svg class="ss-ov-spark ss-ov-spark-b" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="${sparkPath}" fill="currentColor"/></svg>
      <span class="ss-ov-spark-dot" aria-hidden="true"></span>
      ${chip}
      <h2 class="ss-ov-title" id="ss-overlay-title">${studySpaceOverlayTitleHtml(info.name)}<span class="ss-ov-title-shine" aria-hidden="true" data-text="${escapeHtml(info.name)}"></span></h2>
      <p class="ss-ov-desc" id="ss-overlay-desc">${escapeHtml(info.description)}</p>
      <div class="ss-ov-actions" role="group" aria-label="Chọn nội dung học tập">
        <span class="ss-ov-ring ss-ov-ring-a" aria-hidden="true"></span>
        <span class="ss-ov-ring ss-ov-ring-b" aria-hidden="true"></span>
        ${orbs}
      </div>
    </div>`;

  const setActiveOrb = sectionId => {
    el.querySelectorAll('.ss-ov-orb').forEach(orb => {
      const active = orb.dataset.ssOvSection === sectionId;
      orb.classList.toggle('is-active', active);
      if (active) orb.setAttribute('aria-current', 'true');
      else orb.removeAttribute('aria-current');
    });
  };
  el.addEventListener('click', event => {
    const target = event.target;
    if (target === el || target.closest?.('.ss-ov-close')) {
      // Nút X: gắn .is-pressed để X xoay + thu nhỏ + tỏa vòng sóng ngay lúc overlay mờ dần.
      target.closest?.('.ss-ov-close')?.classList.add('is-pressed');
      closeStudySpaceOverlay();
      return;
    }
    const orb = target.closest?.('.ss-ov-orb');
    if (orb) chooseStudySpaceOverlaySection(String(info.id), orb.dataset.ssOvSection);
  });
  el.addEventListener('pointerover', event => {
    const orb = event.target.closest?.('.ss-ov-orb');
    if (orb) setActiveOrb(orb.dataset.ssOvSection);
  });
  el.addEventListener('focusin', event => {
    const orb = event.target.closest?.('.ss-ov-orb');
    if (orb) setActiveOrb(orb.dataset.ssOvSection);
  });

  // Giữ focus trong overlay (X + 4 orb), Esc để đóng; đổi trang/back thì tự đóng theo.
  const onKeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeStudySpaceOverlay();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = [el.querySelector('.ss-ov-close'), ...el.querySelectorAll('.ss-ov-orb')].filter(Boolean);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !el.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !el.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };
  const onPop = () => closeStudySpaceOverlay({ restoreFocus: false, skipUrl: true });
  document.addEventListener('keydown', onKeydown, true);
  window.addEventListener('popstate', onPop);

  document.body.appendChild(el);
  document.body.classList.add('ss-ov-open');
  studySpaceOverlayState = { el, subjectId: String(info.id), previousFocus, onKeydown, onPop };
  el.querySelector('.ss-ov-close')?.focus({ preventScroll: true });
}

let studySpaceOverlayCloseTimer = 0;

function closeStudySpaceOverlay(options = {}) {
  const state = studySpaceOverlayState;
  if (state) {
    studySpaceOverlayState = null;
    if (!options.skipUrl && NavController.activePage === 'study-space') {
      NavController.syncUrl('study-space', {}, { replace: true });
    }
    document.removeEventListener('keydown', state.onKeydown, true);
    window.removeEventListener('popstate', state.onPop);
    if (options.restoreFocus !== false && state.previousFocus && document.contains(state.previousFocus)) {
      try { state.previousFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    // Mờ + thu nhỏ dần (170ms) rồi mới gỡ khỏi DOM để chuyển cảnh ăn khớp với bảng chọn / trình đọc.
    const el = state.el;
    if (el && el.isConnected && !el.classList.contains('is-closing')) {
      el.classList.remove('is-open');
      el.classList.add('is-closing');
      el.removeAttribute('id');
      el.setAttribute('aria-hidden', 'true');
      el.querySelectorAll('button').forEach(btn => { btn.tabIndex = -1; });
      clearTimeout(studySpaceOverlayCloseTimer);
      studySpaceOverlayCloseTimer = setTimeout(() => el.remove(), 170);
    } else {
      el?.remove();
    }
  }
  if (!studySpaceOverlayState) document.body.classList.remove('ss-ov-open');
}

// Mỗi orb đi thẳng tới nội dung đích, không qua trang chi tiết môn cũ (/mon/...).
// Tài liệu học tập / Đề thi: có từ 2 bản trở lên mới hiện bảng chọn; chỉ 1 bản thì mở thẳng nội dung đó.
function chooseStudySpaceOverlaySection(subjectId, section) {
  const tab = STUDY_SPACE_OVERLAY_SECTIONS.some(item => item.id === section) ? section : 'lecture';
  closeStudySpaceOverlay({ restoreFocus: false, skipUrl: true });
  StudySpace.selectedId = subjectId;
  if (tab === 'bank') {
    NavController.navigateToPage('ontap', 'bank-tab', { subject: subjectId });
    return;
  }
  if (tab === 'review') {
    NavController.startSubjectExam(subjectId);
    return;
  }
  openUserResourceViewer(subjectId, tab === 'exam' ? 'exam' : 'lecture');
}

function selectStudySpaceSubject(subjectId) {
  StudySpace.selectedId = subjectId;
  NavController.openSubjectDetail(subjectId, 'study-space');
}
Object.assign(window, { renderStudySpace, setStudySpaceFilter, setStudySpaceView, setStudySpaceSort, searchStudySpaceSubjects, selectStudySpaceSubject, handleStudySpaceCardKeydown, studySpaceAIAction, toggleStudySpaceFavorite, openStudySpaceOverlay, closeStudySpaceOverlay, chooseStudySpaceOverlaySection });

/* ═══════════════════════════════════════════════════════════════════
   CURRICULUM SUMMARY — Production v2.0 (Lean Pipeline)
   Sử dụng docSummarizerEngine.js: chunk + self-check + retry + merge + SHA-256 cache
   ═══════════════════════════════════════════════════════════════════ */

import {
  runSummarizationPipeline,
  SummaryCache,
  FileParser
} from './modules/docSummarizerEngine.js';

const CS_HISTORY_KEY = 'fteca_curriculum_summary_history_v2';
const CS_MAX_HISTORY = 10;
let _csMode = 'study'; // ✅ Mặc định chế độ "Chi tiết" (thay vì 'exam')
let _csCurrentFile = null;
let _csCurrentResult = null;
let _csCurrentSourceText = '';
let _csCurrentSummaryId = '';
let _csInited = false;
let _csRunning = false;

// ─ Khởi tạo trang ──────────────────────────────────────────────────
function initCurriculumSummaryPage() {
  renderCurriculumSummaryHistory();
  if (_csInited) return;
  _csInited = true;

  // Mode cards (Tất cả các chế độ, đặc biệt Học Sâu & Ôn Thi)
  document.querySelectorAll('[data-cs-mode]').forEach(card => {
    card.addEventListener('click', () => {
      const selectedMode = card.dataset.csMode || 'study';
      
      // 🚧 KHÓA CHẾ ĐỘ "HỌC SÂU & ÔN THI"
      if (selectedMode === 'exam') {
        alert('🚧 Chế độ "Học sâu & Ôn thi" đang được nâng cấp. Vui lòng sử dụng "Tóm tắt chi tiết" hoặc "Tóm tắt nhanh".');
        return;
      }
      
      _csMode = selectedMode;
      document.querySelectorAll('[data-cs-mode]').forEach(c => c.classList.toggle('active', c.dataset.csMode === selectedMode));
    });
  });

  // Back button
  document.getElementById('cs-btn-back-input')?.addEventListener('click', () => {
    document.getElementById('cs-result-stage')?.classList.add('hidden');
    document.getElementById('cs-input-stage')?.classList.remove('hidden');
  });

  // Reload button
  document.getElementById('cs-btn-reload-summary')?.addEventListener('click', () => {
    runCurriculumSummary();
  });

  document.getElementById('cs-btn-export-pdf')?.addEventListener('click', () => {
    exportCurriculumSummaryPdf(_csCurrentResult, document.getElementById('cs-active-doc-title')?.textContent || 'Tài liệu học tập');
  });
  document.getElementById('cs-btn-share-summary')?.addEventListener('click', shareCurrentCurriculumSummary);

  document.getElementById('cs-btn-study-summary')?.addEventListener('click', () => {
    if (!_csCurrentResult) {
      showToast('Chưa có bản tóm tắt để ôn tập.', 'info');
      return;
    }
    window._summaryStudyResult = _csCurrentResult;
    window._summaryStudyTitle = document.getElementById('cs-active-doc-title')?.textContent || 'Tài liệu ôn tập';
    NavController.navigateToPage('summary-study');
  });

  // Tab navigation
  document.querySelectorAll('.cs-tab-item').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      const targetTab = tabBtn.dataset.csTab;
      document.querySelectorAll('.cs-tab-item').forEach(b => b.classList.toggle('active', b === tabBtn));
      document.querySelectorAll('.cs-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.id !== `cs-pane-${targetTab}`);
      });
    });
  });

  // File input
  const fileInput = document.getElementById('curriculum-file-input');
  if (fileInput) {
    fileInput.addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (file) csHandleFileSelect(file);
    });
  }

  // Remove file
  document.getElementById('curriculum-remove-file')?.addEventListener('click', () => {
    _csCurrentFile = null;
    _csCurrentResult = null;
    _csCurrentSourceText = '';
    const fi = document.getElementById('curriculum-file-input');
    if (fi) fi.value = '';
    document.getElementById('curriculum-file-preview')?.classList.add('hidden');
    const inner = document.querySelector('.curriculum-dropzone-inner');
    if (inner) inner.style.display = '';
  });

  // Drag & Drop
  const zone = document.getElementById('curriculum-dropzone');
  if (zone) {
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const file = e.dataTransfer.files?.[0];
      if (file) {
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (['pdf', 'docx', 'doc', 'txt'].includes(ext)) csHandleFileSelect(file);
        else showToast('Vui lòng chọn file PDF, DOCX hoặc TXT.', 'info');
      }
    });
    zone.addEventListener('click', e => {
      if (e.target.closest('label, button, input')) return;
      document.getElementById('curriculum-file-input')?.click();
    });
  }

  // Textarea char count
  const textarea = document.getElementById('curriculum-text-input');
  const charCount = document.getElementById('curriculum-char-count');
  if (textarea && charCount) {
    const updateCount = () => {
      charCount.textContent = `${textarea.value.length.toLocaleString('vi-VN')} / 100.000 ký tự`;
    };
    updateCount();
    textarea.addEventListener('input', updateCount);
  }

  // Run button
  document.getElementById('curriculum-run-btn')?.addEventListener('click', runCurriculumSummary);

  // Clear history
  document.getElementById('curriculum-clear-history-btn')?.addEventListener('click', async () => {
    if (!confirm('Xóa toàn bộ lịch sử tóm tắt và các liên kết chia sẻ tương ứng?')) return;
    try {
      await deleteCurriculumHistoryEntries(readCurriculumSummaryHistory());
      SummaryCache.clearAll();
      renderCurriculumSummaryHistory();
      showToast('Đã xóa lịch sử và các liên kết chia sẻ.', 'info');
    } catch (error) {
      console.error('[CurriculumSummary] Không thể xóa lịch sử:', error);
      showToast('Không thể xóa lịch sử và liên kết chia sẻ. Vui lòng thử lại.', 'error');
    }
  });
}

// ─ Xử lý file được chọn ───────────────────────────────────────────
function csHandleFileSelect(file) {
  if (file.size > 20 * 1024 * 1024) return showToast('File tối đa 20MB.', 'error');
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!['pdf', 'docx', 'doc', 'txt'].includes(ext)) {
    return showToast('Vui lòng chọn file PDF, DOCX hoặc TXT.', 'error');
  }

  _csCurrentFile = file;
  _csCurrentResult = null;
  _csCurrentSourceText = '';

  const inner = document.querySelector('.curriculum-dropzone-inner');
  if (inner) inner.style.display = 'none';

  const preview = document.getElementById('curriculum-file-preview');
  const icon = document.getElementById('curriculum-file-icon');
  if (preview) {
    preview.classList.remove('hidden');
    document.getElementById('curriculum-file-name').textContent = file.name;
    document.getElementById('curriculum-file-size').textContent = `${(file.size / 1024).toFixed(1)} KB`;
    if (icon) {
      if (['docx', 'doc'].includes(ext)) {
        icon.className = 'fa-solid fa-file-word'; icon.style.color = '#2563eb';
      } else if (ext === 'txt') {
        icon.className = 'fa-solid fa-file-lines'; icon.style.color = '#6366f1';
      } else {
        icon.className = 'fa-solid fa-file-pdf'; icon.style.color = '#ef4444';
      }
    }
  }

  const titleInput = document.getElementById('curriculum-doc-title');
  if (titleInput && !titleInput.value.trim()) {
    titleInput.value = file.name.replace(/\.(pdf|docx|doc|txt)$/i, '');
  }
  showToast(`Đã chọn: ${file.name}`, 'info');
}

// ─ Progress Bar Renderer ──────────────────────────────────────────
function _csUpdateProgress(msg, pct) {
  const status = document.getElementById('curriculum-status');
  if (!status) return;

  // Lấy hoặc tạo progress wrapper
  let wrapper = document.getElementById('cs-progress-wrapper');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.id = 'cs-progress-wrapper';
    wrapper.style.cssText = 'margin-top:12px;';
    wrapper.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span id="cs-progress-msg" style="font-size:13px;font-weight:600;color:var(--text-primary);"></span>
        <span id="cs-progress-pct" style="font-size:12px;font-weight:700;color:var(--primary);"></span>
      </div>
      <div style="height:8px;background:var(--border);border-radius:99px;overflow:hidden;">
        <div id="cs-progress-bar" style="height:100%;background:linear-gradient(90deg,#10b981,#2563eb);border-radius:99px;transition:width 0.4s ease;width:0%"></div>
      </div>`;
    status.parentNode?.insertBefore(wrapper, status.nextSibling);
  }

  document.getElementById('cs-progress-msg').textContent = msg;
  if (pct >= 0) {
    document.getElementById('cs-progress-pct').textContent = `${pct}%`;
    document.getElementById('cs-progress-bar').style.width = `${pct}%`;
  }
  status.textContent = msg;
  status.className = 'curriculum-status loading';
  renderCurriculumSummaryMobileProgress(wrapper, msg, pct);
}

/* ─── MÀN "ĐANG TÓM TẮT" MOBILE (≤760px, chỉ giao diện) ─────────────────
   Các bước bên dưới chỉ là nhãn trình diễn, trạng thái suy ra từ pct mà
   pipeline đã báo về — không đổi luồng xử lý. */
const CS_PROGRESS_STEPS = ['Tiếp nhận tài liệu', 'Phân tích nội dung', 'Tổng hợp ý chính', 'Hoàn tất tóm tắt'];

function renderCurriculumSummaryMobileProgress(wrapper, msg, pct) {
  if (!window.matchMedia('(max-width: 760px)').matches) return;
  let panel = wrapper.querySelector('.cs-m-progress');
  if (!panel) {
    wrapper.insertAdjacentHTML('beforeend', `
      <div class="cs-m-progress">
        <header class="cs-m-progress-bar">
          <button type="button" class="cs-m-progress-close" aria-label="Thu nhỏ bảng tiến trình"><i class="fa-solid fa-arrow-left"></i></button>
          <span class="cs-m-progress-bar-label">Đang tóm tắt</span>
        </header>
        <div class="cs-m-progress-body">
          <div class="cs-m-progress-halo"><span class="cs-m-progress-orb"><i class="fa-solid fa-wand-magic-sparkles"></i></span></div>
          <h3 class="cs-m-progress-title">AI đang phân tích tài liệu...</h3>
          <p class="cs-m-progress-note">Quá trình có thể mất 15 – 60 giây</p>
          <div class="cs-m-progress-track"><span class="cs-m-progress-fill"></span></div>
          <div class="cs-m-progress-count"></div>
          <ul class="cs-m-progress-steps">
            ${CS_PROGRESS_STEPS.map(label => `<li><i class="fa-regular fa-circle"></i><span>${label}</span></li>`).join('')}
          </ul>
        </div>
      </div>`);
    panel = wrapper.querySelector('.cs-m-progress');
    panel.querySelector('.cs-m-progress-close').onclick = () => wrapper.classList.toggle('cs-m-progress-min');
  }
  if (wrapper.classList.contains('cs-m-progress-min')) return;
  const activeIndex = pct >= 100 ? 4 : pct >= 85 ? 2 : pct >= 15 ? 1 : 0;
  panel.querySelector('.cs-m-progress-fill').style.width = `${Math.max(pct, 0)}%`;
  panel.querySelector('.cs-m-progress-count').textContent = pct >= 0 ? `${pct}%` : '';
  panel.querySelector('.cs-m-progress-note').textContent = msg || 'Quá trình có thể mất 15 – 60 giây';
  panel.querySelectorAll('.cs-m-progress-steps li').forEach((step, index) => {
    step.classList.toggle('is-done', index < activeIndex);
    step.classList.toggle('is-active', index === activeIndex);
    const icon = step.querySelector('i');
    icon.className = index < activeIndex ? 'fa-solid fa-circle-check' : index === activeIndex ? 'fa-regular fa-circle-dot' : 'fa-regular fa-circle';
  });
}

function _csRemoveProgress() {
  document.getElementById('cs-progress-wrapper')?.remove();
}

// ─ MAIN RUNNER (Production Pipeline v2.0) ───────────────────────
async function runCurriculumSummary() {
  if (_csRunning) return;

  const btn = document.getElementById('curriculum-run-btn');
  const status = document.getElementById('curriculum-status');
  const title = document.getElementById('curriculum-doc-title')?.value.trim() || 'Tài liệu không rõ tên';

  function setStatus(msg, cls = '') {
    if (!status) return;
    status.textContent = msg;
    status.className = `curriculum-status${cls ? ' ' + cls : ''}`;
  }

  const rawText = document.getElementById('curriculum-text-input')?.value.trim() || '';
  if (!_csCurrentFile && rawText.length < 200) {
    setStatus('Vui lòng upload tài liệu hoặc dán ít nhất 200 ký tự vào ô văn bản.', 'error');
    showToast('Cần có nội dung tài liệu để tóm tắt!', 'info');
    return;
  }

  _csRunning = true;
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xử lý...'; }
  setStatus('Đang khởi động pipeline AI...', 'loading');

  try {
    const result = await runSummarizationPipeline({
      file: _csCurrentFile || null,
      rawText: _csCurrentFile ? '' : rawText,
      docTitle: title,
      mode: _csMode,
      onProgress: (msg, pct) => _csUpdateProgress(msg, pct)
    });

    _csCurrentResult = result;
    _csCurrentSourceText = _csCurrentFile ? '' : rawText; // không lưu file binary vào RAM

    _csRemoveProgress();
    const isDeep = _csMode === 'study'; // ✅ THAY 'exam' → 'study'
    setStatus(result.cached
      ? '⚡ Đã tải từ bộ nhớ đệm — phản hồi tức thì!'
      : isDeep ? '✅ Tóm tắt chi tiết hoàn thành!' : '✅ Tóm tắt nhanh hoàn thành!',
      'success'
    );

    // Lưu lịch sử
    _csCurrentSummaryId = csv2SaveHistory({ title, mode: _csMode, result });

    renderCurriculumSummaryResultV2(result, title);
    showToast(result.cached ? '⚡ Tải từ cache!' : isDeep ? '🧠 Học sâu tài liệu thành công!' : '✨ Tóm tắt tài liệu thành công!', 'success');

  } catch (err) {
    _csRemoveProgress();
    console.error('[CurriculumSummary v2] Lỗi:', err);
    const errMsg = _csParseError(err);
    setStatus(errMsg, 'error');
    showToast(_csMode === 'study' ? 'Không thể tóm tắt chi tiết lúc này. Vui lòng thử lại!' : 'Không thể tóm tắt lúc này. Vui lòng thử lại!', 'error');
  } finally {
    _csRunning = false;
    if (btn) { btn.disabled = false; btn.innerHTML = _csRunBtnHTML(); }
  }
}

// ✅ XÓA hàm isDeepMode() - không còn cần thiết

function _csRunBtnHTML() {
  return _csMode === 'study'
    ? '<i class="fa-solid fa-file-lines"></i> Tóm tắt chi tiết bằng AI'
    : '<i class="fa-solid fa-wand-magic-sparkles"></i> Tóm tắt nhanh bằng AI';
}

let _summaryStudyColor = '#fde68a';
let _summaryStudyDrawing = false;
let _summaryStudyErasing = false;
let _summaryStudyDrawingCanvas = null;
let _summaryStudyDrawingContext = null;
let _summaryStudyDrawingResizeObserver = null;
let _summaryStudyDrawingActiveStroke = null;
let _summaryStudyDrawingPendingFrame = null;
let _summaryStudyDrawingDrawnPointCount = 0;
let _summaryStudyFinishDrawing = null;
let _summaryStudyEditing = false;
let _summaryStudyUndoStack = [];
let _summaryStudyRedoStack = [];
let _summaryStudyRichTextEditor = null;
let _summaryStudyEditorMountPromise = null;
let _summaryStudyEditorSaveTimer = null;
let _summaryStudyEditorDirty = false;
let _summaryStudyEditorOriginalHtml = '';
let _summaryStudyZoom = 100;
let _summaryStudyRibbonBookmark = null;
let _summaryStudyContextHighlight = null;
let _summaryStudyContextSelection = null;
let _summaryStudyInteractionQuote = '';
const SUMMARY_STUDY_COLOR_KEY = 'fteca_summary_study_annotation_color_v1';
const SUMMARY_STUDY_HIGH_CONTRAST_KEY = 'fteca_summary_study_high_contrast_v1';
let _summaryStudyTermResult = null;
let _summaryStudyChatHistory = [];
let _summaryStudyChatDocumentTitle = '';
let _summaryStudyPendingQuote = '';
let _summaryStudyReadOnly = false;
let _summaryStudyLoadedShareId = '';
let _summaryStudyActiveNoteId = null;
let _summaryStudyActiveNoteAnchor = null;
let _summaryStudySelfExplainAnchor = null;
let _summaryStudySelectionToolbarPicked = null;
const SUMMARY_STUDY_SAVED_TERMS_KEY = 'fteca_summary_study_saved_terms_v1';
const SUMMARY_STUDY_LUMI_PANEL_KEY = 'lumi_panel_open';
const SUMMARY_STUDY_OUTLINE_PANEL_KEY = 'left_panel_open_v2';
let _summaryStudyLumiReturnFocus = null;

function setSummaryStudyLumiPanelOpen(open, { persist = true } = {}) {
  const shell = document.querySelector('.summary-study-shell');
  if (!shell) return;
  const isOpen = Boolean(open) && !shell.classList.contains('is-shared');
  const wasOpen = shell.classList.contains('is-ai-visible');
  if (isOpen && !wasOpen && document.activeElement instanceof HTMLElement) {
    _summaryStudyLumiReturnFocus = document.activeElement;
  }
  shell.classList.toggle('is-ai-visible', isOpen);
  const panel = document.querySelector('.summary-study-ai');
  const backdrop = document.getElementById('summary-study-ai-backdrop');
  if (panel) panel.setAttribute('aria-hidden', String(!isOpen));
  if (backdrop) backdrop.hidden = !isOpen;
  document.querySelectorAll('[data-summary-action="toggle-ai"]').forEach(button => {
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-label', isOpen ? 'Đóng trợ lý Lumi' : 'Mở trợ lý Lumi');
  });
  if (persist) {
    try {
      localStorage.setItem(SUMMARY_STUDY_LUMI_PANEL_KEY, String(isOpen));
    } catch (error) {
      console.warn('[SummaryStudy] Không thể lưu trạng thái Lumi:', error);
      showToast('Không thể lưu tùy chọn hiển thị Lumi trên thiết bị này.', 'warning');
    }
  }
  if (isOpen) {
    document.getElementById('summary-study-chat-input')?.focus({ preventScroll: true });
  } else if (wasOpen && _summaryStudyLumiReturnFocus?.isConnected) {
    _summaryStudyLumiReturnFocus.focus({ preventScroll: true });
    _summaryStudyLumiReturnFocus = null;
  }
}

function getSummaryStudyLumiPanelOpen() {
  try {
    return localStorage.getItem(SUMMARY_STUDY_LUMI_PANEL_KEY) === 'true';
  } catch (error) {
    console.warn('[SummaryStudy] Không đọc được trạng thái Lumi:', error);
    return false;
  }
}

function getSummaryStudyOutlinePanelOpen() {
  try {
    const savedPreference = localStorage.getItem(SUMMARY_STUDY_OUTLINE_PANEL_KEY);
    if (savedPreference === 'true') return true;
    if (savedPreference === 'false') return false;
    return true;
  } catch (error) {
    console.warn('[SummaryStudy] Không đọc được trạng thái kho thuật ngữ:', error);
    return true;
  }
}

function setSummaryStudyOutlinePanelOpen(open, { persist = true } = {}) {
  const shell = document.querySelector('.summary-study-shell');
  if (!shell) return;
  const isOpen = Boolean(open);
  const isMobile = window.matchMedia('(max-width: 720px)').matches;
  shell.classList.toggle('is-outline-hidden', !isOpen);
  shell.classList.toggle('is-outline-visible', isMobile && isOpen);
  document.querySelectorAll('[data-summary-action="outline"]').forEach(button => {
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-label', isOpen ? 'Ẩn kho thuật ngữ và dẫn hướng' : 'Hiện kho thuật ngữ và dẫn hướng');
  });
  if (persist) {
    try {
      localStorage.setItem(SUMMARY_STUDY_OUTLINE_PANEL_KEY, String(isOpen));
    } catch (error) {
      console.warn('[SummaryStudy] Không thể lưu trạng thái kho thuật ngữ:', error);
      showToast('Không thể lưu tùy chọn hiển thị kho thuật ngữ trên thiết bị này.', 'warning');
    }
  }
}

function getSummaryStudySavedTerms() {
  try {
    const saved = JSON.parse(localStorage.getItem(SUMMARY_STUDY_SAVED_TERMS_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(item => item?.term && item?.meaning) : [];
  } catch (error) {
    console.warn('[SummaryStudy] Không đọc được kho thuật ngữ:', error);
    return [];
  }
}
function saveSummaryStudySavedTerms(terms) {
  localStorage.setItem(SUMMARY_STUDY_SAVED_TERMS_KEY, JSON.stringify(terms.slice(0, 50)));
}
function renderSummaryStudySavedTerms() {
  const container = document.getElementById('summary-study-saved-terms');
  if (!container) return;
  const terms = getSummaryStudySavedTerms();
  document.querySelector('.summary-study-storage-head')?.classList.toggle('is-empty', !terms.length);
  container.innerHTML = terms.length
    ? terms.map((item, index) => `<button type="button" class="summary-study-saved-term" data-saved-term-index="${index}"><i class="fa-regular fa-star"></i><span>${escapeHtml(item.term)}</span></button>`).join('')
    : '<small>Chưa có thuật ngữ nào được lưu.</small>';
  container.querySelectorAll('[data-saved-term-index]').forEach(button => button.addEventListener('click', () => {
    const item = terms[Number(button.dataset.savedTermIndex)];
    if (item) showSummaryStudyTermResult(item, true);
  }));
}
function showSummaryStudyTermResult(data, saved = false) {
  const dialog = document.getElementById('summary-study-term-dialog');
  const status = document.getElementById('summary-study-term-status');
  const result = document.getElementById('summary-study-term-result');
  const saveButton = document.getElementById('summary-study-term-save');
  if (!dialog || !status || !result) return;
  _summaryStudyTermResult = data;
  dialog.hidden = false;
  status.textContent = `Thuật ngữ: ${data.term}`;
  result.innerHTML = `<section><b>Ý nghĩa</b><p>${escapeHtml(data.meaning || 'Chưa có giải thích.')}</p></section><section><b>Cách dùng trong Công nghệ thực phẩm</b><p>${escapeHtml(data.usage || 'Chưa có thông tin.')}</p></section><section><b>Ví dụ thực tế</b><p>${escapeHtml(data.example || 'Chưa có ví dụ.')}</p></section>`;
  if (saveButton) {
    saveButton.classList.toggle('is-saved', saved || getSummaryStudySavedTerms().some(item => item.term === data.term));
    saveButton.innerHTML = `<i class="${saveButton.classList.contains('is-saved') ? 'fa-solid' : 'fa-regular'} fa-star"></i>`;
  }
}

function summaryStudyStorageKey(title) {
  const identity = !_summaryStudyReadOnly && typeof _csCurrentSummaryId === 'string' && _csCurrentSummaryId
    ? `id_${_csCurrentSummaryId}`
    : String(title || 'summary').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 80);
  return `fteca_summary_study_${identity}`;
}
function summaryStudyDocumentStorageKey(title) {
  return `${summaryStudyStorageKey(title)}_document_v1`;
}
function summaryStudyHistoryStorageKey(title = window._summaryStudyTitle) {
  return `${summaryStudyStorageKey(title)}_history_v1`;
}
function summaryStudyLegacyStorageKey(title) {
  return `fteca_summary_study_${String(title || 'summary').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 80)}`;
}
function getSummaryStudyState(title = window._summaryStudyTitle) {
  try {
    const storageKey = summaryStudyStorageKey(title);
    const legacyKey = summaryStudyLegacyStorageKey(title);
    const raw = JSON.parse(localStorage.getItem(storageKey) || (storageKey !== legacyKey ? localStorage.getItem(legacyKey) : null) || '{}');
    const savedDocument = localStorage.getItem(summaryStudyDocumentStorageKey(title))
      ?? (storageKey !== legacyKey ? localStorage.getItem(`${legacyKey}_document_v1`) : null);
    const editedHtml = savedDocument === null ? raw.editedHtml : savedDocument;
    return {
      editedHtml: typeof editedHtml === 'string' ? editedHtml : '',
      hasEditedHtml: savedDocument !== null || typeof raw.editedHtml === 'string',
      highlights: Array.isArray(raw.highlights) ? raw.highlights : [],
      annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
      notes: Array.isArray(raw.notes) ? raw.notes.filter(note => note?.id && Number.isFinite(note.start) && Number.isFinite(note.end) && typeof note.text === 'string') : []
    };
  } catch (error) {
    console.warn('[SummaryStudy] Không đọc được dữ liệu chú thích:', error);
    return { editedHtml: '', hasEditedHtml: false, highlights: [], annotations: [], notes: [] };
  }
}
function saveSummaryStudyState(patch = {}) {
  const title = window._summaryStudyTitle || 'summary';
  const state = { ...getSummaryStudyState(title), ...patch, updatedAt: new Date().toISOString() };
  if (Object.prototype.hasOwnProperty.call(patch, 'editedHtml')) {
    localStorage.setItem(summaryStudyDocumentStorageKey(title), String(patch.editedHtml || ''));
    state.hasEditedHtml = true;
  }
  const { editedHtml, ...metadata } = state;
  localStorage.setItem(summaryStudyStorageKey(title), JSON.stringify(metadata));
  return state;
}
function summaryStudyPushUndo() {
  const body = document.getElementById('summary-study-document-body');
  if (!body) return;
  _summaryStudyUndoStack.push({ html: body.innerHTML, state: getSummaryStudyState() });
  if (_summaryStudyUndoStack.length > 30) _summaryStudyUndoStack.shift();
  _summaryStudyRedoStack = [];
}
function summaryStudyUndo() {
  if (_summaryStudyRichTextEditor) {
    _summaryStudyRichTextEditor.undoManager.undo();
    return;
  }
  const previous = _summaryStudyUndoStack.pop();
  const body = document.getElementById('summary-study-document-body');
  if (!previous || !body) return showToast('Không còn thay đổi để hoàn tác.', 'info');
  _summaryStudyRedoStack.push({ html: body.innerHTML, state: getSummaryStudyState() });
  restoreSummaryStudySnapshot(previous, body);
  showToast('Đã hoàn tác thay đổi gần nhất.', 'success');
}
function summaryStudyRedo() {
  if (_summaryStudyRichTextEditor) {
    _summaryStudyRichTextEditor.undoManager.redo();
    return;
  }
  const next = _summaryStudyRedoStack.pop();
  const body = document.getElementById('summary-study-document-body');
  if (!next || !body) return showToast('Không còn thay đổi để làm lại.', 'info');
  _summaryStudyUndoStack.push({ html: body.innerHTML, state: getSummaryStudyState() });
  restoreSummaryStudySnapshot(next, body);
  showToast('Đã làm lại thay đổi.', 'success');
}
function restoreSummaryStudySnapshot(snapshot, body) {
  body.innerHTML = snapshot.html;
  const { editedHtml = '', hasEditedHtml = false, ...metadata } = snapshot.state;
  saveSummaryStudyState(metadata);
  if (hasEditedHtml) {
    saveSummaryStudyState({ editedHtml: editedHtml || summaryStudyContentWithoutHighlights(body) });
  } else {
    localStorage.removeItem(summaryStudyDocumentStorageKey(window._summaryStudyTitle));
  }
  restoreSummaryStudyHighlights();
  renderSummaryStudyNotes();
  mountSummaryStudyDrawingLayer();
}
function summaryStudyContentWithoutHighlights(body) {
  const clone = body.cloneNode(true);
  clone.querySelectorAll('mark.summary-study-highlight').forEach(mark => mark.replaceWith(document.createTextNode(mark.textContent || '')));
  clone.querySelectorAll('.summary-study-note-marker').forEach(marker => marker.remove());
  clone.querySelector('.summary-study-drawing-layer')?.remove();
  return clone.innerHTML;
}
function reanchorSummaryStudyAnnotations(body, { removeMissing = false } = {}) {
  const state = getSummaryStudyState();
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let documentText = '';
  while (walker.nextNode()) {
    documentText += walker.currentNode.nodeValue || '';
  }
  let detached = 0;
  let changed = false;
  const reanchor = entry => {
    if (!entry.quote) return entry;
    let match = -1;
    let nearestDistance = Infinity;
    let cursor = 0;
    while ((cursor = documentText.indexOf(entry.quote, cursor)) !== -1) {
      const distance = Math.abs(cursor - entry.start);
      if (distance < nearestDistance) {
        match = cursor;
        nearestDistance = distance;
      }
      cursor += 1;
    }
    if (match < 0) {
      detached += 1;
      if (removeMissing) {
        changed = true;
        return null;
      }
      return entry;
    }
    changed ||= entry.start !== match || entry.end !== match + entry.quote.length;
    return { ...entry, start: match, end: match + entry.quote.length };
  };
  const highlights = state.highlights.map(reanchor).filter(Boolean);
  const notes = state.notes.map(reanchor).filter(Boolean);
  if (changed) saveSummaryStudyState({ highlights, notes });
  return detached;
}
function summaryStudyTextOffset(root, node, offset) {
  if (!root || !node || (node !== root && !root.contains(node))) return -1;
  try {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.setEnd(node, offset);
    return range.toString().length;
  } catch {
    return -1;
  }
}
function summaryStudyRangeForAnchor(anchor) {
  const root = document.getElementById('summary-study-document-body');
  if (!root) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; let total = 0, startNode, endNode, startOffset, endOffset, item;
  while ((item = walker.nextNode())) nodes.push(item);
  for (const node of nodes) {
    const next = total + node.nodeValue.length;
    if (!startNode && anchor.start >= total && anchor.start <= next) { startNode = node; startOffset = anchor.start - total; }
    if (anchor.end >= total && anchor.end <= next) { endNode = node; endOffset = anchor.end - total; break; }
    total = next;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset); range.setEnd(endNode, endOffset);
  return range;
}
function restoreSummaryStudyHighlights() {
  const root = document.getElementById('summary-study-document-body');
  if (!root) return;
  summaryStudyUnwrapHighlights(root);
  getSummaryStudyState().highlights.forEach(anchor => {
    const range = summaryStudyRangeForAnchor(anchor);
    if (!range || range.collapsed) return;
    const mark = document.createElement('mark');
    mark.className = 'summary-study-highlight';
    mark.dataset.summaryHighlightId = anchor.id || `${anchor.start}-${anchor.end}`;
    mark.style.backgroundColor = anchor.color || _summaryStudyColor;
    try { mark.appendChild(range.extractContents()); range.insertNode(mark); } catch (error) { console.warn('[SummaryStudy] Không khôi phục được đánh dấu:', error); }
  });
}
function renderSummaryStudyNotes() {
  const root = document.getElementById('summary-study-document-body');
  if (!root) return;
  root.querySelectorAll('.summary-study-note-marker').forEach(marker => marker.remove());
  const notes = getSummaryStudyState().notes.slice().sort((a, b) => a.end - b.end);
  notes.forEach(note => {
    const range = summaryStudyRangeForAnchor({ start: note.end, end: note.end });
    if (!range) return;
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'summary-study-note-marker';
    marker.dataset.summaryNoteId = note.id;
    marker.setAttribute('aria-label', 'Mở ghi chú');
    marker.title = 'Mở ghi chú';
    range.collapse(true);
    range.insertNode(marker);
  });
}
function summaryStudySelection() {
  const root = document.getElementById('summary-study-document-body');
  if (_summaryStudyRichTextEditor) {
    const editorBody = _summaryStudyRichTextEditor.getBody();
    const editorRange = _summaryStudyRichTextEditor.selection.getRng();
    if (editorBody && editorRange && !editorRange.collapsed &&
        editorBody.contains(editorRange.startContainer) && editorBody.contains(editorRange.endContainer)) {
      const start = summaryStudyTextOffset(editorBody, editorRange.startContainer, editorRange.startOffset);
      const end = summaryStudyTextOffset(editorBody, editorRange.endContainer, editorRange.endOffset);
      const range = start >= 0 && end > start ? summaryStudyRangeForAnchor({ start, end }) : null;
      const quote = _summaryStudyRichTextEditor.selection.getContent({ format: 'text' }).slice(0, 500);
      if (range && quote.trim()) {
        return {
          selection: window.getSelection(),
          range,
          start,
          end,
          quote,
          editor: _summaryStudyRichTextEditor,
          editorRange: editorRange.cloneRange()
        };
      }
    }
  }
  const selection = window.getSelection?.();
  if (!root || !selection?.rangeCount || selection.isCollapsed || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null;
  const range = selection.getRangeAt(0);
  const start = summaryStudyTextOffset(root, range.startContainer, range.startOffset);
  const end = summaryStudyTextOffset(root, range.endContainer, range.endOffset);
  return start >= 0 && end > start ? { selection, range, start, end, quote: selection.toString().slice(0, 500) } : null;
}

function summaryStudyEditorRangeForAnchor(editorBody, start, end) {
  if (!editorBody || start < 0 || end <= start) return null;
  const walker = editorBody.ownerDocument.createTreeWalker(editorBody, NodeFilter.SHOW_TEXT);
  let total = 0, startNode, endNode, startOffset, endOffset, item;
  while ((item = walker.nextNode())) {
    const next = total + item.nodeValue.length;
    if (!startNode && start >= total && start <= next) {
      startNode = item;
      startOffset = start - total;
    }
    if (end >= total && end <= next) {
      endNode = item;
      endOffset = end - total;
      break;
    }
    total = next;
  }
  if (!startNode || !endNode) return null;
  const range = editorBody.ownerDocument.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

function hideSummaryStudySelectionToolbar() {
  const toolbar = document.getElementById('selection-toolbar');
  if (toolbar) toolbar.hidden = true;
  _summaryStudySelectionToolbarPicked = null;
}

function updateSummaryStudySelectionToolbar() {
  const toolbar = document.getElementById('selection-toolbar');
  if (!toolbar || _summaryStudyReadOnly) return hideSummaryStudySelectionToolbar();
  const hasOpenDialog = [...document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden]):not([aria-hidden="true"])')].some(dialog => {
    const style = getComputedStyle(dialog);
    const rect = dialog.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
  });
  if (hasOpenDialog) return hideSummaryStudySelectionToolbar();
  const picked = summaryStudySelection();
  if (!picked || !picked.quote.trim()) return hideSummaryStudySelectionToolbar();
  const selectionRange = picked.editor ? picked.editorRange : picked.range;
  const rect = selectionRange?.getBoundingClientRect();
  if (!rect || (!rect.width && !rect.height)) return hideSummaryStudySelectionToolbar();
  let left = rect.left, top = rect.top, right = rect.right, bottom = rect.bottom;
  if (picked.editor) {
    const iframe = picked.editor.iframeElement || picked.editor.getContentAreaContainer()?.querySelector('iframe');
    const frameRect = iframe?.getBoundingClientRect();
    if (!frameRect) return hideSummaryStudySelectionToolbar();
    left += frameRect.left;
    right += frameRect.left;
    top += frameRect.top;
    bottom += frameRect.top;
  }
  toolbar.hidden = false;
  _summaryStudySelectionToolbarPicked = picked;
  const toolbarWidth = toolbar.offsetWidth;
  const toolbarHeight = toolbar.offsetHeight;
  const x = Math.max(8, Math.min(left + (right - left) / 2 - toolbarWidth / 2, window.innerWidth - toolbarWidth - 8));
  const y = Math.max(8, Math.min(top - toolbarHeight - 8 >= 8 ? top - toolbarHeight - 8 : bottom + 8, window.innerHeight - toolbarHeight - 8));
  toolbar.style.left = `${x}px`;
  toolbar.style.top = `${y}px`;
}

async function runSummaryStudySelectionToolbarAction(action) {
  const picked = summaryStudySelection() || _summaryStudySelectionToolbarPicked;
  if (!picked) return showToast('Hãy bôi đen một đoạn văn bản trước.', 'info');
  if (action === 'read-aloud') {
    try {
      if (!readSummaryText(picked.quote)) showToast('Trình duyệt này chưa hỗ trợ đọc văn bản.', 'error');
    } catch (error) {
      console.error('[SummaryStudy] Không thể đọc đoạn văn bản:', error);
      showToast('Không thể đọc đoạn văn bản đã chọn.', 'error');
    }
    return;
  }
  if (action === 'ask-lumi') {
    _summaryStudyPendingQuote = picked.quote.slice(0, 500);
    setSummaryStudyLumiPanelOpen(true);
    return;
  }
  if (action === 'highlight' || action === 'note') {
    document.querySelector(`[data-summary-action="${action}"]`)?.click();
    return;
  }
  const command = { bold: 'Bold', italic: 'Italic', underline: 'Underline' }[action];
  if (!command) return;
  if (_summaryStudyReadOnly) return showToast('Tài liệu được chia sẻ ở chế độ chỉ đọc.', 'info');
  if (picked.editor) {
    picked.editor.selection.setRng(picked.editorRange);
    summaryStudyRunEditorCommand(command);
    return;
  }
  const editor = await setSummaryStudyEditing(true);
  if (!editor) return;
  const range = summaryStudyEditorRangeForAnchor(editor.getBody(), picked.start, picked.end);
  if (!range) return showToast('Không thể khôi phục đoạn chọn trong trình soạn thảo.', 'error');
  editor.selection.setRng(range);
  summaryStudyRunEditorCommand(command);
}

function initSummaryStudySelectionToolbar() {
  const toolbar = document.getElementById('selection-toolbar');
  if (!toolbar || toolbar.dataset.bound === 'true') return;
  toolbar.dataset.bound = 'true';
  toolbar.addEventListener('pointerdown', event => event.preventDefault());
  toolbar.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('[data-selection-action]') : null;
    if (button) void runSummaryStudySelectionToolbarAction(button.dataset.selectionAction);
  });
  document.addEventListener('selectionchange', updateSummaryStudySelectionToolbar);
  document.getElementById('summary-study-document-body')?.addEventListener('mouseup', updateSummaryStudySelectionToolbar);
  document.addEventListener('scroll', updateSummaryStudySelectionToolbar, true);
  window.addEventListener('resize', updateSummaryStudySelectionToolbar);
  document.addEventListener('pointerdown', event => {
    if (!toolbar.contains(event.target) && !document.getElementById('summary-study-document-body')?.contains(event.target)) {
      hideSummaryStudySelectionToolbar();
    }
  });
}
function splitSummaryStudyHighlights(highlights, start, end, quoteForRange) {
  return highlights.flatMap(anchor => {
    if (anchor.end <= start || anchor.start >= end) return [anchor];
    const remaining = [];
    const createRemainder = (from, to, side) => {
      if (to <= from) return;
      remaining.push({
        ...anchor,
        id: `${anchor.id || `highlight-${anchor.start}-${anchor.end}`}-${side}-${from}-${to}`,
        start: from,
        end: to,
        quote: quoteForRange(from, to)
      });
    };
    createRemainder(anchor.start, Math.min(anchor.end, start), 'left');
    createRemainder(Math.max(anchor.start, end), anchor.end, 'right');
    return remaining;
  });
}
function summaryStudyUnwrapHighlights(root) {
  root.querySelectorAll('mark.summary-study-highlight').forEach(mark => {
    mark.replaceWith(...mark.childNodes);
  });
}
function summaryStudyQuoteForRange(start, end) {
  const range = summaryStudyRangeForAnchor({ start, end });
  return range?.toString() || '';
}
function openSummaryStudyNoteDialog(note = null, picked = null) {
  const dialog = document.getElementById('summary-study-note-dialog');
  const quote = document.getElementById('summary-study-note-quote');
  const input = document.getElementById('summary-study-note-input');
  const deleteButton = document.getElementById('summary-study-note-delete');
  if (!dialog || !quote || !input || !deleteButton) return;
  if (!note && !picked) return showToast('Hãy bôi đen đoạn cần ghi chú trước.', 'info');
  _summaryStudyActiveNoteId = note?.id || null;
  _summaryStudyActiveNoteAnchor = note
    ? { start: note.start, end: note.end, quote: note.quote }
    : { start: picked.start, end: picked.end, quote: picked.quote };
  quote.textContent = _summaryStudyActiveNoteAnchor.quote;
  input.value = note?.text || '';
  deleteButton.hidden = !note;
  dialog.hidden = false;
  input.focus();
}
function saveSummaryStudyNote() {
  const input = document.getElementById('summary-study-note-input');
  const text = input?.value.trim();
  if (!text) return showToast('Hãy nhập nội dung ghi chú trước khi lưu.', 'info');
  if (!_summaryStudyActiveNoteAnchor) return showToast('Không tìm thấy vị trí ghi chú.', 'error');
  summaryStudyPushUndo();
  const notes = getSummaryStudyState().notes;
  const existingIndex = notes.findIndex(note => note.id === _summaryStudyActiveNoteId);
  const note = {
    id: _summaryStudyActiveNoteId || `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ..._summaryStudyActiveNoteAnchor,
    text,
    updatedAt: new Date().toISOString()
  };
  if (existingIndex >= 0) notes[existingIndex] = note;
  else notes.push(note);
  saveSummaryStudyState({ notes });
  renderSummaryStudyNotes();
  document.getElementById('summary-study-note-dialog').hidden = true;
  showToast(existingIndex >= 0 ? 'Đã cập nhật ghi chú.' : 'Đã lưu ghi chú tại đoạn đã chọn.', 'success');
}
function deleteSummaryStudyNote() {
  if (!_summaryStudyActiveNoteId) return;
  summaryStudyPushUndo();
  const notes = getSummaryStudyState().notes.filter(note => note.id !== _summaryStudyActiveNoteId);
  saveSummaryStudyState({ notes });
  renderSummaryStudyNotes();
  document.getElementById('summary-study-note-dialog').hidden = true;
  showToast('Đã xóa ghi chú.', 'success');
}
function openSummaryStudyNoteById(noteId) {
  const note = getSummaryStudyState().notes.find(item => item.id === noteId);
  if (note) openSummaryStudyNoteDialog(note);
}
function renderSummaryStudyExplanationFeedback(feedback) {
  const normalizedLines = [];
  let previousWasListItem = false;
  for (const rawLine of String(feedback || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      if (normalizedLines.length && normalizedLines[normalizedLines.length - 1] !== '') normalizedLines.push('');
      previousWasListItem = false;
      continue;
    }
    const heading = line.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);
    if (heading) {
      if (normalizedLines.length && normalizedLines[normalizedLines.length - 1] !== '') normalizedLines.push('');
      normalizedLines.push(`## ${heading[1].replace(/:\s*$/, '')}`);
      if (heading[2]) normalizedLines.push('', heading[2]);
      previousWasListItem = false;
      continue;
    }
    const isListItem = /^(?:[-*•]|\d+[.)])\s+/.test(line);
    if (!previousWasListItem && normalizedLines.length && normalizedLines[normalizedLines.length - 1] !== '') normalizedLines.push('');
    normalizedLines.push(line);
    previousWasListItem = isListItem;
  }
  return `<div class="summary-study-self-explain-markdown">${_csMarkdown(normalizedLines.join('\n'))}</div>`;
}
function openSummaryStudySelfExplain() {
  const picked = summaryStudySelection();
  if (!picked) return showToast('Hãy bôi đen phần bạn muốn tự giải thích trước.', 'info');
  _summaryStudySelfExplainAnchor = { start: picked.start, end: picked.end, quote: picked.quote };
  const dialog = document.getElementById('summary-study-self-explain-dialog');
  const input = document.getElementById('summary-study-self-explain-input');
  const result = document.getElementById('summary-study-self-explain-result');
  const source = document.getElementById('summary-study-self-explain-source');
  const submit = document.getElementById('summary-study-self-explain-submit');
  if (!dialog || !input || !result || !source || !submit) return;
  input.value = '';
  input.disabled = false;
  result.hidden = true;
  result.textContent = '';
  result.classList.remove('is-error');
  source.hidden = true;
  source.textContent = _summaryStudySelfExplainAnchor.quote;
  submit.disabled = false;
  submit.textContent = 'Đối chiếu với AI';
  dialog.hidden = false;
  input.focus();
}
async function compareSummaryStudySelfExplanation() {
  const input = document.getElementById('summary-study-self-explain-input');
  const result = document.getElementById('summary-study-self-explain-result');
  const source = document.getElementById('summary-study-self-explain-source');
  const submit = document.getElementById('summary-study-self-explain-submit');
  const body = document.getElementById('summary-study-document-body');
  const explanation = input?.value.trim();
  if (!explanation) return showToast('Hãy thử giải thích theo cách hiểu của bạn trước.', 'info');
  if (!_summaryStudySelfExplainAnchor || !result || !source || !submit || !body) return;
  input.disabled = true;
  submit.disabled = true;
  submit.textContent = 'Đang đối chiếu…';
  result.hidden = false;
  result.classList.remove('is-error');
  result.textContent = 'Lumi đang so sánh với nội dung tài liệu…';
  try {
    const feedback = await AIPool.compareSummaryStudyExplanation({
      documentTitle: window._summaryStudyTitle || 'Tài liệu học tập',
      sourceText: _summaryStudySelfExplainAnchor.quote,
      summary: body.innerText.slice(0, 12000),
      studentExplanation: explanation
    });
    result.innerHTML = renderSummaryStudyExplanationFeedback(feedback);
    source.hidden = false;
    submit.textContent = 'Đối chiếu lại';
  } catch (error) {
    console.error('[Lumi] Không thể đối chiếu lời giải thích:', error);
    result.classList.add('is-error');
    result.textContent = error.message === 'empty-student-explanation'
      ? 'Hãy nhập phần giải thích của bạn trước.'
      : 'Lumi chưa thể đối chiếu lúc này. Vui lòng thử lại.';
    submit.textContent = 'Thử lại';
  } finally {
    input.disabled = false;
    submit.disabled = false;
  }
}
async function shareSummaryStudySelection() {
  const picked = summaryStudySelection();
  if (!picked) return showToast('Hãy bôi đen đoạn tóm tắt muốn chia sẻ trước.', 'info');
  const root = document.getElementById('summary-study-document-body');
  const section = picked.range.startContainer.parentElement?.closest('.summary-study-section');
  const payload = {
    title: String(window._summaryStudyTitle || 'Bản tóm tắt').slice(0, 160),
    section: section?.querySelector('h2')?.textContent?.trim().slice(0, 120) || '',
    excerpt: picked.quote.slice(0, 700)
  };
  if (!root || !payload.excerpt) return showToast('Không lấy được đoạn cần chia sẻ.', 'warning');
  const url = new URL(location.href);
  url.hash = new URLSearchParams({ 'study-share': JSON.stringify(payload) }).toString();
  try {
    if (navigator.share) {
      await navigator.share({
        title: `${payload.section || payload.title} — FTECA`,
        text: `${payload.title}${payload.section ? ` · ${payload.section}` : ''}\n\n${payload.excerpt}`,
        url: url.href
      });
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url.href);
      showToast('Đã sao chép liên kết của đoạn tóm tắt.', 'success');
    } else {
      throw new Error('clipboard-unavailable');
    }
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.error('[SummaryStudy] Không chia sẻ được đoạn tóm tắt:', error);
      showToast('Không thể chia sẻ trên trình duyệt này.', 'error');
    }
  }
}
function showSharedSummaryStudyExcerpt() {
  const params = new URLSearchParams(location.hash.replace(/^#/, ''));
  const raw = params.get('study-share');
  if (!raw || raw.length > 4096) return;
  try {
    const data = JSON.parse(raw);
    if (typeof data.title !== 'string' || typeof data.excerpt !== 'string' || !data.excerpt.trim()) return;
    const dialog = document.getElementById('summary-study-shared-dialog');
    const title = document.getElementById('summary-study-shared-title');
    const excerpt = document.getElementById('summary-study-shared-excerpt');
    if (!dialog || !title || !excerpt) return;
    title.textContent = data.section ? `${data.title} · ${data.section}` : data.title;
    excerpt.textContent = data.excerpt.slice(0, 700);
    dialog.hidden = false;
  } catch (error) {
    console.warn('[SummaryStudy] Liên kết chia sẻ không hợp lệ:', error);
  }
}
function applySummaryStudyHighlight() {
  const picked = summaryStudySelection();
  if (!picked) return showToast('Hãy bôi đen đoạn văn trước khi đánh dấu.', 'info');
  if (picked.quote.length > 10000) return showToast('Mỗi lần chỉ có thể đánh dấu tối đa 10.000 ký tự.', 'warning');
  summaryStudyPushUndo();
  const highlights = splitSummaryStudyHighlights(
    getSummaryStudyState().highlights,
    picked.start,
    picked.end,
    summaryStudyQuoteForRange
  );
  const anchor = { id: `highlight-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, start: picked.start, end: picked.end, quote: picked.quote, color: _summaryStudyColor };
  highlights.push(anchor);
  const mark = document.createElement('mark');
  mark.className = 'summary-study-highlight'; mark.dataset.summaryHighlightId = anchor.id; mark.style.backgroundColor = _summaryStudyColor;
  try {
    const extracted = picked.range.extractContents();
    summaryStudyUnwrapHighlights(extracted);
    mark.appendChild(extracted);
    picked.range.insertNode(mark);
    summaryStudyUnwrapHighlights(document.getElementById('summary-study-document-body'));
    saveSummaryStudyState({ highlights });
    restoreSummaryStudyHighlights();
    picked.selection.removeAllRanges();
  } catch (error) {
    console.warn('[SummaryStudy] Không thể đánh dấu:', error);
    showToast('Không thể đánh dấu đoạn này.', 'warning');
  }
}
function summaryStudyHighlightFromTarget(target) {
  const mark = target?.closest?.('mark.summary-study-highlight');
  return mark && document.getElementById('summary-study-document-body')?.contains(mark) ? mark : null;
}
function removeSummaryStudyHighlight(target = null, selectedRange = null) {
  const root = document.getElementById('summary-study-document-body');
  if (!root) return showToast('Không tìm thấy nội dung bản tóm tắt.', 'error');
  const picked = selectedRange ? null : summaryStudySelection();
  let range = selectedRange || picked?.range || null;
  const contextMark = summaryStudyHighlightFromTarget(target);
  const selectionMarks = range
    ? [...root.querySelectorAll('mark.summary-study-highlight')].filter(mark => range.intersectsNode(mark))
    : [];
  if (!selectionMarks.length) {
    const mark = contextMark || summaryStudyHighlightFromSelection();
    if (!mark) return showToast('Hãy chọn đoạn đã đánh dấu hoặc đặt con trỏ vào vùng đánh dấu.', 'info');
    range = document.createRange();
    range.selectNodeContents(mark);
  }
  const start = summaryStudyTextOffset(root, range.startContainer, range.startOffset);
  const end = summaryStudyTextOffset(root, range.endContainer, range.endOffset);
  if (start < 0 || end <= start) return showToast('Không xác định được đoạn cần bỏ đánh dấu.', 'warning');
  summaryStudyPushUndo();
  const extracted = range.extractContents();
  summaryStudyUnwrapHighlights(extracted);
  range.insertNode(extracted);
  const highlights = splitSummaryStudyHighlights(
    getSummaryStudyState().highlights,
    start,
    end,
    summaryStudyQuoteForRange
  );
  summaryStudyUnwrapHighlights(root);
  saveSummaryStudyState({ highlights, editedHtml: summaryStudyContentWithoutHighlights(root) });
  restoreSummaryStudyHighlights();
  showToast('Đã bỏ đánh dấu.', 'success');
}
function summaryStudyHighlightFromSelection() {
  const selection = window.getSelection?.();
  return selection?.anchorNode ? summaryStudyHighlightFromTarget(selection.anchorNode.parentElement) : null;
}
function summaryStudyDistanceToSegment(point, start, end, width, height) {
  const px = (point.x - start.x) * width, py = (point.y - start.y) * height;
  const sx = (end.x - start.x) * width, sy = (end.y - start.y) * height;
  const lengthSquared = sx * sx + sy * sy;
  const ratio = lengthSquared ? Math.max(0, Math.min(1, (px * sx + py * sy) / lengthSquared)) : 0;
  return Math.hypot(px - ratio * sx, py - ratio * sy);
}
function drawSummaryStudyStroke(ctx, stroke, width, height) {
  if (!stroke.points?.length) return;
  if (stroke.points.length === 1) {
    ctx.beginPath();
    ctx.arc(stroke.points[0].x * width, stroke.points[0].y * height, 1, 0, Math.PI * 2);
    ctx.fillStyle = stroke.color || '#10b981';
    ctx.fill();
    return;
  }
  ctx.beginPath();
  stroke.points.forEach((point, index) => index
    ? ctx.lineTo(point.x * width, point.y * height)
    : ctx.moveTo(point.x * width, point.y * height));
  ctx.strokeStyle = stroke.color || '#10b981';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}
function redrawSummaryStudyDrawing(strokes) {
  const canvas = _summaryStudyDrawingCanvas, ctx = _summaryStudyDrawingContext;
  if (!canvas || !ctx) return;
  const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
  const ratio = canvas.width / width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  strokes.forEach(stroke => drawSummaryStudyStroke(ctx, stroke, width, height));
  if (_summaryStudyDrawingActiveStroke) {
    drawSummaryStudyStroke(ctx, _summaryStudyDrawingActiveStroke, width, height);
    _summaryStudyDrawingDrawnPointCount = _summaryStudyDrawingActiveStroke.points.length;
  }
}
const SUMMARY_STUDY_MAX_CANVAS_PIXELS = 16_777_216;
function summaryStudyCanvasPixelRatio(width, height, devicePixelRatio = 1) {
  const desiredRatio = Math.min(1, Math.max(0.1, Number(devicePixelRatio) || 1));
  const pixelBudgetRatio = Math.sqrt(SUMMARY_STUDY_MAX_CANVAS_PIXELS / (Math.max(1, width) * Math.max(1, height)));
  return Math.min(desiredRatio, pixelBudgetRatio);
}
function resizeSummaryStudyDrawingLayer() {
  const canvas = _summaryStudyDrawingCanvas, root = canvas?.parentElement;
  if (!canvas || !root) return;
  const width = Math.max(1, root.clientWidth), height = Math.max(1, root.scrollHeight, root.clientHeight);
  const ratio = summaryStudyCanvasPixelRatio(width, height, window.devicePixelRatio || 1);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const pixelWidth = Math.max(1, Math.floor(width * ratio)), pixelHeight = Math.max(1, Math.floor(height * ratio));
  const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
  if (resized) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d');
  const contextChanged = ctx !== _summaryStudyDrawingContext;
  _summaryStudyDrawingContext = ctx;
  if (!ctx) {
    showToast('Không thể khởi tạo vùng vẽ cho bản tóm tắt này.', 'error');
    return;
  }
  if (!resized && !contextChanged) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  redrawSummaryStudyDrawing(getSummaryStudyState().annotations);
}
function flushSummaryStudyActiveStroke() {
  const stroke = _summaryStudyDrawingActiveStroke, canvas = _summaryStudyDrawingCanvas, ctx = _summaryStudyDrawingContext;
  if (!stroke || !canvas || !ctx || stroke.points.length < 2) return;
  const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
  const startIndex = Math.max(1, _summaryStudyDrawingDrawnPointCount);
  if (startIndex >= stroke.points.length) return;
  ctx.beginPath();
  ctx.moveTo(stroke.points[startIndex - 1].x * width, stroke.points[startIndex - 1].y * height);
  for (let index = startIndex; index < stroke.points.length; index++) {
    const point = stroke.points[index];
    ctx.lineTo(point.x * width, point.y * height);
  }
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  _summaryStudyDrawingDrawnPointCount = stroke.points.length;
}
function persistSummaryStudyAnnotations(strokes) {
  try {
    saveSummaryStudyState({ annotations: strokes });
    return true;
  } catch (error) {
    console.error('[SummaryStudy] Không thể lưu nét vẽ:', error);
    showToast('Không lưu được nét vẽ. Có thể bộ nhớ trình duyệt đã đầy.', 'error');
    return false;
  }
}
function mountSummaryStudyDrawingLayer() {
  const root = document.getElementById('summary-study-document-body');
  if (!root) return;
  root.style.position = 'relative';
  let canvas = root.querySelector('.summary-study-drawing-layer');
  if (!canvas && (_summaryStudyReadOnly || (!_summaryStudyDrawing && !getSummaryStudyState().annotations.length))) {
    _summaryStudyDrawingResizeObserver?.disconnect();
    _summaryStudyDrawingResizeObserver = null;
    _summaryStudyDrawingCanvas = null;
    _summaryStudyDrawingContext = null;
    _summaryStudyFinishDrawing = null;
    return;
  }
  if (!canvas || canvas !== _summaryStudyDrawingCanvas) {
    _summaryStudyDrawingResizeObserver?.disconnect();
    _summaryStudyDrawingActiveStroke = null;
    if (_summaryStudyDrawingPendingFrame !== null) cancelAnimationFrame(_summaryStudyDrawingPendingFrame);
    _summaryStudyDrawingPendingFrame = null;
    canvas = document.createElement('canvas');
    canvas.className = 'summary-study-drawing-layer';
    root.appendChild(canvas);
    _summaryStudyDrawingCanvas = canvas;
    const strokes = getSummaryStudyState().annotations.slice();
    let erased = false;
    let erasePoints = [];
    const pointAt = event => {
      const box = canvas.getBoundingClientRect();
      return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    };
    const eraseAt = point => {
      const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
      const hitIndex = strokes.findIndex(stroke => {
        const points = stroke.points || [];
        if (points.length === 1) return summaryStudyDistanceToSegment(point, points[0], points[0], width, height) <= 14;
        return points.some((item, index) => index > 0
          && summaryStudyDistanceToSegment(point, points[index - 1], item, width, height) <= 14);
      });
      if (hitIndex < 0) return false;
      if (!erased) { summaryStudyPushUndo(); erased = true; }
      strokes.splice(hitIndex, 1);
      return true;
    };
    const processErasePoints = () => {
      let changed = false;
      for (const point of erasePoints.splice(0)) changed = eraseAt(point) || changed;
      if (changed) redrawSummaryStudyDrawing(strokes);
    };
    const finish = () => {
      if (_summaryStudyDrawingPendingFrame !== null) {
        cancelAnimationFrame(_summaryStudyDrawingPendingFrame);
        _summaryStudyDrawingPendingFrame = null;
      }
      if (_summaryStudyErasing) processErasePoints();
      else flushSummaryStudyActiveStroke();
      const active = _summaryStudyDrawingActiveStroke;
      if (active?.points.length) strokes.push(active);
      _summaryStudyDrawingActiveStroke = null;
      _summaryStudyDrawingDrawnPointCount = 0;
      if (active?.points.length || erased) {
        if (!persistSummaryStudyAnnotations(strokes)) {
          strokes.splice(0, strokes.length, ...getSummaryStudyState().annotations);
          redrawSummaryStudyDrawing(strokes);
        }
      }
      erased = false;
    };
    _summaryStudyFinishDrawing = finish;
    const queueFrame = () => {
      if (_summaryStudyDrawingPendingFrame !== null) return;
      _summaryStudyDrawingPendingFrame = requestAnimationFrame(() => {
        _summaryStudyDrawingPendingFrame = null;
        if (_summaryStudyErasing) processErasePoints();
        else flushSummaryStudyActiveStroke();
      });
    };
    canvas.onpointerdown = event => {
      event.preventDefault();
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      canvas.setPointerCapture(event.pointerId);
      if (_summaryStudyErasing) {
        erasePoints.push(pointAt(event));
        queueFrame();
        return;
      }
      summaryStudyPushUndo();
      const point = pointAt(event);
      _summaryStudyDrawingActiveStroke = { color: _summaryStudyColor, points: [point] };
      _summaryStudyDrawingDrawnPointCount = 1;
      const ctx = _summaryStudyDrawingContext;
      if (ctx) {
        ctx.beginPath();
        ctx.arc(point.x * box.width, point.y * box.height, 1, 0, Math.PI * 2);
        ctx.fillStyle = _summaryStudyColor;
        ctx.fill();
      }
    };
    canvas.onpointermove = event => {
      const box = canvas.getBoundingClientRect();
      const samples = event.getCoalescedEvents ? event.getCoalescedEvents() : [event];
      if (_summaryStudyErasing) {
        samples.forEach(sample => erasePoints.push(pointAt(sample)));
        queueFrame();
        return;
      }
      const active = _summaryStudyDrawingActiveStroke;
      if (!active) return;
      for (const sample of samples) {
        const point = pointAt(sample), previous = active.points[active.points.length - 1];
        const dx = (point.x - previous.x) * box.width, dy = (point.y - previous.y) * box.height;
        if (dx * dx + dy * dy >= 1) active.points.push(point);
      }
      flushSummaryStudyActiveStroke();
    };
    canvas.onpointerup = finish;
    canvas.onpointercancel = finish;
    canvas.onlostpointercapture = finish;
    if (typeof ResizeObserver !== 'undefined') {
      _summaryStudyDrawingResizeObserver = new ResizeObserver(resizeSummaryStudyDrawingLayer);
      _summaryStudyDrawingResizeObserver.observe(root);
    }
    resizeSummaryStudyDrawingLayer();
    redrawSummaryStudyDrawing(strokes);
  }
  canvas.classList.toggle('is-eraser', _summaryStudyErasing);
  canvas.style.pointerEvents = _summaryStudyDrawing ? 'auto' : 'none';
  document.querySelector('[data-summary-action="draw"]')?.classList.toggle('active', _summaryStudyDrawing && !_summaryStudyErasing);
  document.querySelector('[data-summary-action="erase"]')?.classList.toggle('active', _summaryStudyErasing);
}
function summaryStudySetEditorStatus(message, state = '') {
  const status = document.getElementById('summary-study-editor-status');
  if (status) {
    status.textContent = message;
    status.dataset.state = state;
  }
  const headerStatus = document.getElementById('summary-study-save-status');
  const footerStatus = document.getElementById('summary-study-statusbar-save');
  const savedTime = state === 'saved' ? message.match(/lúc\s+(\d{1,2}:\d{2})/u)?.[1] : '';
  const isReadOnly = state === 'saved' && message === 'Chế độ chỉ đọc';
  if (headerStatus) {
    if (state === 'dirty') {
      headerStatus.textContent = '● Đang soạn thảo...';
      headerStatus.title = message;
    } else if (state === 'saving') {
      headerStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Đang lưu...';
      headerStatus.title = 'Đang lưu thay đổi trên thiết bị';
    } else if (state === 'loading') {
      headerStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Đang tải...';
      headerStatus.title = message;
    } else if (state === 'error') {
      headerStatus.textContent = 'Lỗi lưu';
      headerStatus.title = message;
    } else if (isReadOnly) {
      headerStatus.textContent = message;
      headerStatus.title = message;
    } else {
      headerStatus.textContent = '✓ Đã lưu';
      headerStatus.title = savedTime ? `Đã lưu trên thiết bị lúc ${savedTime}` : message;
    }
  }
  if (footerStatus) {
    if (state === 'saved' && !isReadOnly) footerStatus.textContent = savedTime ? `✓ ${savedTime}` : '✓ Đã lưu';
    else if (state === 'dirty') footerStatus.textContent = '● Đang soạn thảo';
    else if (state === 'saving') footerStatus.textContent = 'Đang lưu...';
    else if (state === 'loading') footerStatus.textContent = 'Đang tải...';
    else if (state === 'error') footerStatus.textContent = 'Lỗi lưu';
    else if (state === 'ready') footerStatus.textContent = '✓';
    else footerStatus.textContent = message;
    footerStatus.title = state === 'saved' && savedTime ? `Đã lưu trên thiết bị lúc ${savedTime}` : message;
  }
  document.querySelector('.summary-study-shell')?.setAttribute('data-save-state', state || 'saved');
}
function summaryStudyUpdateWordCount() {
  const text = _summaryStudyRichTextEditor
    ? _summaryStudyRichTextEditor.getContent({ format: 'text' })
    : document.getElementById('summary-study-document-body')?.innerText || '';
  const count = text.trim() ? text.trim().split(/\s+/u).length : 0;
  const label = document.getElementById('summary-study-word-count');
  if (label) label.textContent = `${count.toLocaleString('vi-VN')} từ`;
}
function summaryStudyFind() {
  const query = document.getElementById('summary-study-find')?.value.trim();
  if (!query) return showToast('Nhập nội dung cần tìm.', 'info');
  if (_summaryStudyRichTextEditor) {
    _summaryStudyRichTextEditor.execCommand('SearchReplace');
    return;
  }
  const body = document.getElementById('summary-study-document-body');
  if (!body) return;
  const text = body.textContent || '';
  const selection = window.getSelection();
  const currentOffset = selection?.rangeCount
    ? summaryStudyTextOffset(body, selection.getRangeAt(0).endContainer, selection.getRangeAt(0).endOffset)
    : 0;
  const haystack = text.toLocaleLowerCase();
  const firstMatch = haystack.indexOf(query.toLocaleLowerCase(), Math.max(currentOffset, 0));
  const matchIndex = firstMatch >= 0 ? firstMatch : haystack.indexOf(query.toLocaleLowerCase());
  if (matchIndex < 0) return showToast('Không tìm thấy nội dung phù hợp.', 'info');
  const range = summaryStudyRangeForAnchor({ start: matchIndex, end: matchIndex + query.length });
  if (!range || !selection) return showToast('Không thể chọn kết quả tìm kiếm.', 'error');
  selection.removeAllRanges();
  selection.addRange(range);
  range.startContainer.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function summaryStudyRunEditorCommand(command, value) {
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi định dạng tài liệu.', 'info');
    return;
  }
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  if (command === 'FormatBlock') value = `<${String(value || 'p').toLowerCase()}>`;
  editor.undoManager.transact(() => editor.execCommand(command, false, value));
  editor.nodeChanged();
  scheduleSummaryStudyEditorSave(editor);
}
function summaryStudyRunEditorTool(tool, options = {}) {
  if (tool.startsWith('diagram-')) return summaryStudyRunDiagramTool(tool, options);
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi dùng công cụ tài liệu.', 'info');
    return;
  }
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  const previousContent = editor.getContent();
  runSummaryEditorTool(editor, tool, options);
  if (editor.getContent() !== previousContent) {
    editor.nodeChanged();
    scheduleSummaryStudyEditorSave(editor);
  }
}
function summaryStudyActivateRibbonTab(tab) {
  if (!tab || tab.hidden) return;
  const selected = tab.dataset.summaryRibbonTab;
  document.querySelectorAll('[data-summary-ribbon-tab]').forEach(item => {
    const active = item === tab;
    item.classList.toggle('active', active);
    item.setAttribute('aria-selected', String(active));
    item.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll('[data-summary-ribbon-panel]').forEach(panel => {
    panel.hidden = panel.dataset.summaryRibbonPanel !== selected;
  });
}
function summaryStudySetTableContext(isInsideTable, context = {}) {
  const tableTabs = ['table-design', 'table-layout'];
  tableTabs.forEach(name => {
    const tab = document.querySelector(`[data-summary-ribbon-tab="${name}"]`);
    const panel = document.querySelector(`[data-summary-ribbon-panel="${name}"]`);
    if (tab) tab.hidden = !isInsideTable;
    if (panel) panel.hidden = !isInsideTable || !tab?.classList.contains('active');
  });
  if (isInsideTable) {
    const options = new Set(context.options || []);
    document.querySelectorAll('[data-summary-table-option]').forEach(control => {
      control.checked = options.has(control.dataset.summaryTableOption);
    });
    const rowHeight = document.querySelector('[data-summary-table-size="row-height"]');
    const columnWidth = document.querySelector('[data-summary-table-size="column-width"]');
    if (rowHeight) rowHeight.value = context.rowHeightCm || '';
    if (columnWidth) columnWidth.value = context.columnWidthCm || '';
  }
  const activeTab = document.querySelector('[data-summary-ribbon-tab].active');
  if (!isInsideTable && activeTab?.dataset.summaryRibbonTab.startsWith('table-')) {
    summaryStudyActivateRibbonTab(document.querySelector('[data-summary-ribbon-tab="home"]'));
  }
}
function summaryStudySetImageContext(isInsideImage, context = {}) {
  const tab = document.querySelector('[data-summary-ribbon-tab="picture-format"]');
  const panel = document.querySelector('[data-summary-ribbon-panel="picture-format"]');
  if (tab) tab.hidden = !isInsideImage;
  if (panel) panel.hidden = !isInsideImage || !tab?.classList.contains('active');
  if (isInsideImage) {
    const width = document.querySelector('[data-summary-image-size="width"]');
    const height = document.querySelector('[data-summary-image-size="height"]');
    const layout = document.querySelector('[data-summary-image-layout-select]');
    const border = document.querySelector('[data-summary-image-border]');
    if (width) width.value = context.width ? String(context.width) : '';
    if (height) height.value = context.height ? String(context.height) : '';
    if (layout) layout.value = context.layout || 'inline';
    if (border) border.value = context.border || 'none';
  }
  const activeTab = document.querySelector('[data-summary-ribbon-tab].active');
  if (!isInsideImage && activeTab?.dataset.summaryRibbonTab === 'picture-format') {
    summaryStudyActivateRibbonTab(document.querySelector('[data-summary-ribbon-tab="home"]'));
  }
}
function summaryStudySetChartContext(isInsideChart, context = {}) {
  const tab = document.querySelector('[data-summary-ribbon-tab="chart-design"]');
  const panel = document.querySelector('[data-summary-ribbon-panel="chart-design"]');
  if (tab) tab.hidden = !isInsideChart;
  if (panel) panel.hidden = !isInsideChart || !tab?.classList.contains('active');
  if (isInsideChart) {
    const type = document.querySelector('[data-summary-chart-type]');
    const palette = document.querySelector('[data-summary-chart-palette]');
    if (type) type.value = context.type || 'column';
    if (palette) palette.value = context.palette || 'teal';
  }
  const activeTab = document.querySelector('[data-summary-ribbon-tab].active');
  if (!isInsideChart && activeTab?.dataset.summaryRibbonTab === 'chart-design') {
    summaryStudyActivateRibbonTab(document.querySelector('[data-summary-ribbon-tab="home"]'));
  }
}
function summaryStudySetDiagramContext(isInsideDiagram, context = {}) {
  const tab = document.querySelector('[data-summary-ribbon-tab="diagram-design"]');
  const panel = document.querySelector('[data-summary-ribbon-panel="diagram-design"]');
  if (tab) tab.hidden = !isInsideDiagram;
  if (panel) panel.hidden = !isInsideDiagram || !tab?.classList.contains('active');
  if (isInsideDiagram) {
    const layout = document.querySelector('[data-summary-diagram-layout]');
    const palette = document.querySelector('[data-summary-diagram-palette]');
    if (layout) layout.value = context.layout || 'process';
    if (palette) palette.value = context.palette || 'teal';
  }
  const activeTab = document.querySelector('[data-summary-ribbon-tab].active');
  if (!isInsideDiagram && activeTab?.dataset.summaryRibbonTab === 'diagram-design') {
    summaryStudyActivateRibbonTab(document.querySelector('[data-summary-ribbon-tab="home"]'));
  }
}
function summaryStudySetShapeContext(isInsideShape, context = {}) {
  const tab = document.querySelector('[data-summary-ribbon-tab="shape-format"]');
  const panel = document.querySelector('[data-summary-ribbon-panel="shape-format"]');
  if (tab) tab.hidden = !isInsideShape;
  if (panel) panel.hidden = !isInsideShape || !tab?.classList.contains('active');
  if (isInsideShape) {
    const type = document.querySelector('[data-summary-shape-type]');
    const fill = document.querySelector('[data-summary-shape-fill]');
    const outline = document.querySelector('[data-summary-shape-outline]');
    const alignment = context.alignment || 'center';
    const layout = document.querySelector('[data-summary-shape-layout]');
    const width = document.querySelector('[data-summary-shape-size="width"]');
    const height = document.querySelector('[data-summary-shape-size="height"]');
    if (type) type.value = context.type || 'rectangle';
    if (fill) fill.value = context.fill || '#DDF4EE';
    if (outline) outline.value = context.outline || '#168C71';
    if (layout) layout.value = context.layout || 'center';
    document.querySelectorAll('[data-summary-shape-align]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.summaryShapeAlign === alignment));
    });
    if (width) width.value = context.width ? String(context.width) : '';
    if (height) height.value = context.height ? String(context.height) : '';
  }
  const activeTab = document.querySelector('[data-summary-ribbon-tab].active');
  if (!isInsideShape && activeTab?.dataset.summaryRibbonTab === 'shape-format') {
    summaryStudyActivateRibbonTab(document.querySelector('[data-summary-ribbon-tab="home"]'));
  }
}
function summaryStudyRunShapeTool(tool, options = {}) {
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi dùng công cụ hình dạng.', 'info');
    return;
  }
  const selectedNode = editor.selection.getNode();
  const selectedShape = selectedNode?.closest?.('figure.summary-study-shape') || null;
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  try {
    runSummaryEditorTool(editor, tool, { ...options, shape: selectedShape });
  } catch (error) {
    console.error('[SummaryStudyEditor] Không thể cập nhật hình dạng:', error);
    showToast(error.message || 'Không thể cập nhật hình dạng.', 'error');
  }
}
function summaryStudyRunChartTool(tool, options = {}) {
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi dùng công cụ biểu đồ.', 'info');
    return;
  }
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  try {
    runSummaryEditorTool(editor, tool, options);
  } catch (error) {
    console.error('[SummaryStudyEditor] Không thể cập nhật biểu đồ:', error);
    showToast(error.message || 'Không thể cập nhật biểu đồ.', 'error');
  }
}
function summaryStudyRunDiagramTool(tool, options = {}) {
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi dùng công cụ sơ đồ.', 'info');
    return;
  }
  const selectedNode = editor.selection.getNode();
  const selectedDiagram = selectedNode?.closest?.('figure.summary-study-diagram') || null;
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  try {
    runSummaryEditorTool(editor, tool, { ...options, diagram: selectedDiagram });
  } catch (error) {
    console.error('[SummaryStudyEditor] Không thể cập nhật sơ đồ:', error);
    showToast(error.message || 'Không thể cập nhật sơ đồ.', 'error');
  }
}
function summaryStudyRunTableCommand(command, value) {
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi dùng công cụ bảng.', 'info');
    return;
  }
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  try {
    const previousContent = editor.getContent();
    runSummaryEditorTableCommand(editor, command, value);
    if (editor.getContent() !== previousContent) {
      editor.nodeChanged();
      scheduleSummaryStudyEditorSave(editor);
    }
  } catch (error) {
    console.error('[SummaryStudyEditor] Không thể áp dụng lệnh bảng:', error);
    showToast(error.message || 'Không thể áp dụng thao tác cho bảng này.', 'error');
  }
}
function summaryStudyRememberRibbonSelection() {
  if (!_summaryStudyRichTextEditor) return;
  _summaryStudyRibbonBookmark = _summaryStudyRichTextEditor.selection.getBookmark(2, true);
}
function summaryStudyInsert(type) {
  const editor = _summaryStudyRichTextEditor;
  if (!editor || _summaryStudyReadOnly) {
    showToast('Bấm “Chỉnh sửa” trước khi chèn nội dung.', 'info');
    return;
  }
  editor.focus();
  if (_summaryStudyRibbonBookmark) {
    editor.selection.moveToBookmark(_summaryStudyRibbonBookmark);
    _summaryStudyRibbonBookmark = null;
  }
  if (type === 'link') {
    const entered = window.prompt('Nhập địa chỉ liên kết (https://...)');
    if (!entered) return;
    let url;
    try {
      url = new URL(entered.trim());
    } catch {
      showToast('Địa chỉ liên kết không hợp lệ.', 'error');
      return;
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      showToast('Chỉ hỗ trợ liên kết HTTP hoặc HTTPS.', 'error');
      return;
    }
    editor.execCommand('mceInsertLink', false, { href: url.href });
  } else if (type === 'image') {
    editor.execCommand('mceImage');
    return;
  } else if (type === 'table') {
    const rows = Number(window.prompt('Số hàng (1–20):', '3'));
    const columns = Number(window.prompt('Số cột (1–10):', '3'));
    if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || rows > 20 || columns < 1 || columns > 10) {
      showToast('Bảng cần có 1–20 hàng và 1–10 cột.', 'error');
      return;
    }
    const html = `<table><tbody>${Array.from({ length: rows }, () => `<tr>${Array.from({ length: columns }, () => '<td><p>&nbsp;</p></td>').join('')}</tr>`).join('')}</tbody></table><p>&nbsp;</p>`;
    editor.insertContent(sanitizeRichTextHtml(html));
  } else if (type === 'page-break') {
    editor.insertContent('<div class="summary-study-page-break" data-summary-page-break="true" contenteditable="false"><span>Ngắt trang</span></div><p>&nbsp;</p>');
  }
  editor.nodeChanged();
  scheduleSummaryStudyEditorSave(editor);
}
function renderSummaryStudyVersionHistory() {
  const list = document.getElementById('summary-study-history-list');
  const preview = document.getElementById('summary-study-history-preview');
  if (!list) return;
  let versions;
  if (preview) preview.hidden = true;
  try {
    versions = readSummaryDocumentHistory(localStorage, summaryStudyHistoryStorageKey());
  } catch (error) {
    console.error('[SummaryStudyHistory] Không thể đọc lịch sử phiên bản:', error);
    list.replaceChildren();
    const message = document.createElement('p');
    message.className = 'summary-study-history-empty';
    message.textContent = error.message;
    list.append(message);
    if (preview) preview.hidden = true;
    return;
  }

  list.replaceChildren();
  if (!versions.length) {
    const empty = document.createElement('p');
    empty.className = 'summary-study-history-empty';
    empty.textContent = 'Chưa có phiên bản nào. Nhập tên rồi bấm “Lưu phiên bản” để tạo mốc đầu tiên.';
    list.append(empty);
    if (preview) preview.hidden = true;
    return;
  }

  versions.forEach(version => {
    const item = document.createElement('article');
    item.className = 'summary-study-history-item';
    const details = document.createElement('div');
    details.className = 'summary-study-history-item-details';
    const label = document.createElement('strong');
    label.textContent = version.label;
    const date = document.createElement('time');
    date.dateTime = version.createdAt;
    date.textContent = new Date(version.createdAt).toLocaleString('vi-VN');
    details.append(label, date);

    const actions = document.createElement('div');
    actions.className = 'summary-study-history-item-actions';
    const previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.dataset.historyAction = 'preview';
    previewButton.dataset.versionId = version.id;
    previewButton.textContent = 'Xem trước';
    const restoreButton = document.createElement('button');
    restoreButton.type = 'button';
    restoreButton.dataset.historyAction = 'restore';
    restoreButton.dataset.versionId = version.id;
    restoreButton.textContent = 'Khôi phục';
    actions.append(previewButton, restoreButton);
    item.append(details, actions);
    list.append(item);
  });
}
function createSummaryStudyVersion(label, html = null) {
  const currentHtml = html ?? (_summaryStudyRichTextEditor
    ? prepareRichTextDocument(_summaryStudyRichTextEditor)
    : getSummaryStudyState().editedHtml);
  const result = createSummaryDocumentVersion(
    localStorage,
    summaryStudyHistoryStorageKey(),
    currentHtml,
    label
  );
  renderSummaryStudyVersionHistory();
  if (result.removed) {
    showToast(`Đã lưu phiên bản; tự xóa ${result.removed} phiên bản cũ để tiết kiệm dung lượng.`, 'warning', 5000);
  } else {
    showToast(`Đã lưu phiên bản “${result.version.label}”.`, 'success');
  }
  return result.version;
}
function openSummaryStudyVersionHistory() {
  const dialog = document.getElementById('summary-study-history-dialog');
  if (!dialog) return;
  renderSummaryStudyVersionHistory();
  if (!dialog.open) dialog.showModal();
}
async function restoreSummaryStudyVersion(versionId) {
  if (!_summaryStudyRichTextEditor) {
    await setSummaryStudyEditing(true);
    if (_summaryStudyEditorMountPromise && !_summaryStudyRichTextEditor) await _summaryStudyEditorMountPromise;
  }
  const editor = _summaryStudyRichTextEditor;
  if (!editor) return;
  let version;
  try {
    version = readSummaryDocumentHistory(localStorage, summaryStudyHistoryStorageKey())
      .find(item => item.id === versionId);
    if (!version) throw new Error('Không tìm thấy phiên bản cần khôi phục.');
    createSummaryStudyVersion('Trước khi khôi phục');
  } catch (error) {
    console.error('[SummaryStudyHistory] Không thể tạo bản dự phòng trước khi khôi phục:', error);
    showToast(error.message || 'Không thể khôi phục phiên bản vì không lưu được bản dự phòng.', 'error', 6500);
    return;
  }
  summaryStudyPushUndo();
  try {
    editor.undoManager.transact(() => editor.setContent(sanitizeRichTextHtml(version.html)));
    editor.nodeChanged();
    scheduleSummaryStudyEditorSave(editor);
    document.getElementById('summary-study-history-dialog')?.close();
    showToast(`Đã khôi phục “${version.label}”. Bản hiện tại đã được lưu thành phiên bản dự phòng.`, 'success', 6000);
  } catch (error) {
    console.error('[SummaryStudyHistory] Không thể áp dụng phiên bản:', error);
    showToast('Không thể áp dụng phiên bản đã chọn. Nội dung hiện tại vẫn đang mở.', 'error');
  }
}
function closeSummaryStudyRichTextEditor() {
  if (_summaryStudyEditorSaveTimer !== null) clearTimeout(_summaryStudyEditorSaveTimer);
  _summaryStudyEditorSaveTimer = null;
  const activeEditor = _summaryStudyRichTextEditor || window.tinymce?.get('summary-study-editor-source');
  activeEditor?.remove();
  _summaryStudyRichTextEditor = null;
  _summaryStudyEditorMountPromise = null;
  _summaryStudyEditorInitialState = null;
  const shell = document.getElementById('summary-study-editor-shell');
  const body = document.getElementById('summary-study-document-body');
  const documentPane = document.querySelector('.summary-study-document');
  if (shell) shell.hidden = true;
  if (body) body.hidden = false;
  documentPane?.classList.remove('is-editing');
  document.querySelector('.summary-study-shell')?.classList.remove('is-editing', 'is-advanced-tools');
  _summaryStudyEditing = false;
  _summaryStudyEditorDirty = false;
  hideSummaryStudySelectionToolbar();
  document.querySelectorAll('[data-summary-editor-action]').forEach(control => { control.disabled = false; });
  const button = document.querySelector('[data-summary-action="edit"]');
  if (button) button.innerHTML = '<i class="fa-solid fa-pen-to-square"></i><span>Chỉnh sửa</span>';
  const cancelButton = document.querySelector('.summary-study-cancel-edit');
  if (cancelButton) cancelButton.hidden = true;
  const hint = document.getElementById('summary-study-document-hint');
  if (hint) hint.textContent = 'Chế độ đọc · Chọn “Chỉnh sửa” để biên tập nội dung';
  summaryStudyUpdateWordCount();
}
function scheduleSummaryStudyEditorSave(editor) {
  _summaryStudyEditorDirty = true;
  summaryStudySetEditorStatus('Có thay đổi chưa lưu', 'dirty');
  summaryStudyUpdateWordCount();
  if (_summaryStudyEditorSaveTimer !== null) clearTimeout(_summaryStudyEditorSaveTimer);
  _summaryStudyEditorSaveTimer = setTimeout(() => {
    _summaryStudyEditorSaveTimer = null;
    if (!_summaryStudyEditing || _summaryStudyRichTextEditor !== editor) return;
    saveSummaryStudyEditorContent(editor, { close: false });
  }, 900);
}
function saveSummaryStudyEditorContent(editor = _summaryStudyRichTextEditor, { close = true } = {}) {
  if (!editor) return false;
  if (_summaryStudyEditorSaveTimer !== null) clearTimeout(_summaryStudyEditorSaveTimer);
  _summaryStudyEditorSaveTimer = null;
  summaryStudySetEditorStatus('Đang lưu...', 'saving');
  let html;
  try {
    html = prepareRichTextDocument(editor);
    const template = document.createElement('template');
    template.innerHTML = html;
    if (!template.content.textContent.trim() && !template.content.querySelector('img,table')) {
      summaryStudySetEditorStatus('Thêm nội dung trước khi lưu', 'error');
      showToast('Bản tóm tắt không thể để trống.', 'warning');
      return false;
    }
    saveSummaryStudyState({ editedHtml: html });
  } catch (error) {
    console.error('[SummaryStudyEditor] Không thể lưu nội dung:', error);
    summaryStudySetEditorStatus('Lưu thất bại — nội dung vẫn đang mở', 'error');
    showToast('Không lưu được nội dung. Hãy sao chép phần vừa sửa và kiểm tra dung lượng bộ nhớ trình duyệt.', 'error', 6500);
    return false;
  }
  const annotationDocument = document.createElement('div');
  annotationDocument.innerHTML = html;
  let detachedAnnotations = 0;
  try {
    detachedAnnotations = reanchorSummaryStudyAnnotations(annotationDocument, { removeMissing: close });
  } catch (error) {
    console.warn('[SummaryStudyEditor] Không thể cập nhật vị trí chú thích:', error);
    if (close) showToast('Đã lưu nội dung, nhưng không thể cập nhật một số vị trí ghi chú. Hãy kiểm tra lại chú thích.', 'warning');
  }
  _summaryStudyEditorDirty = false;
  summaryStudySetEditorStatus(`Đã lưu trên thiết bị lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`, 'saved');
  if (!close) return true;

  const body = document.getElementById('summary-study-document-body');
  if (!body) return false;
  body.innerHTML = html;
  closeSummaryStudyRichTextEditor();
  restoreSummaryStudyHighlights();
  renderSummaryStudyNotes();
  mountSummaryStudyDrawingLayer();
  if (detachedAnnotations) {
    showToast(`Đã lưu nội dung; ${detachedAnnotations} đánh dấu hoặc ghi chú không còn đoạn văn bản tương ứng nên đã được gỡ.`, 'warning', 6000);
  } else {
    showToast('Đã lưu nội dung chỉnh sửa.', 'success');
  }
  return true;
}
async function cancelSummaryStudyEditing() {
  if (!_summaryStudyEditing) return;
  if (_summaryStudyEditorMountPromise && !_summaryStudyRichTextEditor) await _summaryStudyEditorMountPromise;
  if (!_summaryStudyEditing) return;
  const initialState = _summaryStudyEditorInitialState;
  try {
    if (initialState?.hasEditedHtml) {
      saveSummaryStudyState({ editedHtml: initialState.editedHtml });
    }
    else {
      localStorage.removeItem(summaryStudyDocumentStorageKey(window._summaryStudyTitle));
      saveSummaryStudyState({});
    }
  } catch (error) {
    console.error('[SummaryStudyEditor] Không thể khôi phục nội dung trước khi hủy:', error);
    summaryStudySetEditorStatus('Không thể hủy — bản nháp vẫn được giữ', 'error');
    showToast('Không thể khôi phục nội dung trước khi sửa. Bản nháp vẫn được giữ an toàn.', 'error');
    return;
  }
  closeSummaryStudyRichTextEditor();
  summaryStudySetEditorStatus('Bản lưu trên thiết bị', 'saved');
  _summaryStudyUndoStack.pop();
  showToast('Đã hủy các thay đổi trong phiên soạn thảo.', 'info');
}
let _summaryStudyEditorInitialState = null;
async function setSummaryStudyEditing(enabled) {
  const body = document.getElementById('summary-study-document-body');
  const shell = document.getElementById('summary-study-editor-shell');
  const textarea = document.getElementById('summary-study-editor-source');
  const documentPane = document.querySelector('.summary-study-document');
  if (!body || !shell || !textarea || _summaryStudyReadOnly) return;
  const button = document.querySelector('[data-summary-action="edit"]');
  if (!enabled) {
    if (_summaryStudyEditorMountPromise && !_summaryStudyRichTextEditor) await _summaryStudyEditorMountPromise;
    return saveSummaryStudyEditorContent(_summaryStudyRichTextEditor);
  }
  if (_summaryStudyEditing) return _summaryStudyEditorMountPromise;

  _summaryStudyEditorInitialState = getSummaryStudyState();
  _summaryStudyEditorOriginalHtml = sanitizeRichTextHtml(summaryStudyContentWithoutHighlights(body));
  summaryStudyPushUndo();
  _summaryStudyEditing = true;
  body.hidden = true;
  shell.hidden = false;
  documentPane?.classList.add('is-editing');
  document.querySelector('.summary-study-shell')?.classList.add('is-editing');
  const cancelButton = document.querySelector('.summary-study-cancel-edit');
  if (cancelButton) cancelButton.hidden = false;
  const hint = document.getElementById('summary-study-document-hint');
  if (hint) hint.textContent = 'Đang chỉnh sửa · thay đổi tự lưu trên thiết bị';
  textarea.value = _summaryStudyEditorOriginalHtml;
  summaryStudySetEditorStatus('Đang tải trình soạn thảo…', 'loading');
  if (button) {
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang mở…';
  }
  document.querySelectorAll('[data-summary-editor-action]').forEach(control => { control.disabled = true; });

  _summaryStudyEditorMountPromise = (async () => {
    try {
      await ensureTinyMCE();
      _summaryStudyRichTextEditor = await mountRichTextEditor({
        target: textarea,
        initialHtml: _summaryStudyEditorOriginalHtml,
        onChange: editor => scheduleSummaryStudyEditorSave(editor),
        onTableContextChange: (isInsideTable, context) => summaryStudySetTableContext(isInsideTable, context),
        onImageContextChange: (isInsideImage, context) => summaryStudySetImageContext(isInsideImage, context),
        onChartContextChange: (isInsideChart, context) => summaryStudySetChartContext(isInsideChart, context),
        onDiagramContextChange: (isInsideDiagram, context) => summaryStudySetDiagramContext(isInsideDiagram, context),
        onShapeContextChange: (isInsideShape, context) => summaryStudySetShapeContext(isInsideShape, context)
      });
      _summaryStudyRichTextEditor.on('SelectionChange', updateSummaryStudySelectionToolbar);
      _summaryStudyRichTextEditor.on('mouseup', updateSummaryStudySelectionToolbar);
      _summaryStudyRichTextEditor.on('keyup', updateSummaryStudySelectionToolbar);
      summaryStudySetEditorStatus('Tự lưu trên thiết bị sau khi ngừng nhập', 'ready');
      if (button) {
        button.disabled = false;
        button.innerHTML = '<i class="fa-solid fa-floppy-disk"></i><span>Hoàn tất chỉnh sửa</span>';
      }
      document.querySelectorAll('[data-summary-editor-action]').forEach(control => { control.disabled = false; });
      _summaryStudyRichTextEditor.focus();
      return _summaryStudyRichTextEditor;
    } catch (error) {
      console.error('[SummaryStudyEditor] Không thể mở trình soạn thảo:', error);
      closeSummaryStudyRichTextEditor();
      _summaryStudyUndoStack.pop();
      showToast('Không thể mở trình soạn thảo. Bản tóm tắt hiện tại vẫn được giữ nguyên.', 'error');
      return null;
    } finally {
      if (button) button.disabled = false;
    }
  })();
  return _summaryStudyEditorMountPromise;
}
function showSummaryStudyContextMenu(event) {
  if (_summaryStudyReadOnly) return;
  event.preventDefault();
  const menu = document.getElementById('summary-study-context-menu');
  const highlight = summaryStudyHighlightFromTarget(event.target);
  const picked = summaryStudySelection();
  if (!menu || (!picked && !highlight)) return;
  _summaryStudyContextHighlight = highlight;
  _summaryStudyContextSelection = picked && highlight && picked.range.intersectsNode(highlight)
    ? picked.range.cloneRange()
    : null;
  menu.dataset.highlightTarget = highlight ? 'true' : 'false';
  menu.querySelector('[data-summary-context-action="remove-highlight"]').hidden = !highlight;
  menu.querySelector('[data-summary-context-action="highlight"]').hidden = Boolean(highlight);
  menu.hidden = false; menu.style.left = `${Math.min(event.clientX, window.innerWidth - 250)}px`; menu.style.top = `${Math.min(event.clientY, window.innerHeight - 100)}px`;
}
function closeSummaryStudyInteractionMenu() {
  const menu = document.querySelector('.summary-study-interaction-menu');
  const trigger = document.querySelector('.summary-study-interaction-trigger');
  if (menu) menu.hidden = true;
  trigger?.setAttribute('aria-expanded', 'false');
}
function closeSummaryStudyInteractionOnOutside(event) {
  const wrap = document.querySelector('.summary-study-interaction-wrap');
  if (wrap && !wrap.contains(event.target)) closeSummaryStudyInteractionMenu();
}
function openSummaryStudyTermDialog() {
  const dialog = document.getElementById('summary-study-term-dialog');
  const status = document.getElementById('summary-study-term-status');
  const result = document.getElementById('summary-study-term-result');
  if (!dialog || !status || !result) return;
  if (!_summaryStudyInteractionQuote) return showToast('Hãy bôi đen một từ hoặc thuật ngữ trước.', 'info');
  dialog.hidden = false;
  status.textContent = `Đang giải thích “${_summaryStudyInteractionQuote}”…`;
  result.innerHTML = '';
  AIPool.explainFoodTechnologyTerm(_summaryStudyInteractionQuote).then(data => {
    showSummaryStudyTermResult(data);
  }).catch(error => {
    console.error('[SummaryStudy Term Explanation] Lỗi:', error);
    status.textContent = 'Không thể giải thích thuật ngữ lúc này.';
    result.innerHTML = `<p class="summary-study-term-error">${escapeHtml(error.message || 'Vui lòng thử lại sau.')}</p>`;
  });
}
function saveCurrentSummaryStudyTerm() {
  if (!_summaryStudyTermResult) return;
  const terms = getSummaryStudySavedTerms();
  const existing = terms.findIndex(item => item.term === _summaryStudyTermResult.term);
  if (existing >= 0) {
    terms.splice(existing, 1);
    saveSummaryStudySavedTerms(terms);
    showSummaryStudyTermResult(_summaryStudyTermResult, false);
    showToast('Đã bỏ thuật ngữ khỏi kho lưu trữ.', 'info');
  } else {
    terms.unshift({ ..._summaryStudyTermResult, savedAt: new Date().toISOString() });
    saveSummaryStudySavedTerms(terms);
    showSummaryStudyTermResult(_summaryStudyTermResult, true);
    showToast('Đã lưu thuật ngữ vào kho.', 'success');
  }
  renderSummaryStudySavedTerms();
  if (existing < 0) setSummaryStudyOutlinePanelOpen(true);
}
function openSummaryStudyInteraction() {
  const picked = summaryStudySelection();
  if (!picked) return showToast('Hãy bôi đen một từ hoặc thuật ngữ trước khi chọn Tương tác.', 'info');
  _summaryStudyInteractionQuote = picked.quote.trim();
  const menu = document.querySelector('.summary-study-interaction-menu');
  const trigger = document.querySelector('.summary-study-interaction-trigger');
  if (menu && trigger) {
    menu.hidden = false;
    const triggerBox = trigger.getBoundingClientRect();
    const menuBox = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(triggerBox.left, window.innerWidth - menuBox.width - 8));
    const above = triggerBox.top - menuBox.height - 8;
    menu.style.left = `${left}px`;
    menu.style.top = `${above >= 8 ? above : Math.min(window.innerHeight - menuBox.height - 8, triggerBox.bottom + 8)}px`;
  }
  trigger?.setAttribute('aria-expanded', 'true');
}

function renderSummaryStudyPage(result, title, { readOnly = false } = {}) {
  const body = document.getElementById('summary-study-document-body');
  const outline = document.getElementById('summary-study-outline-list');
  const fileTitle = document.getElementById('summary-study-file-title');
  const documentTitle = document.getElementById('summary-study-doc-title');
  if (!body || !result) return;
  _summaryStudyFinishDrawing?.();
  _summaryStudyReadOnly = readOnly;
  document.querySelector('.summary-study-shell')?.classList.toggle('is-shared', readOnly);
  const sharedBanner = document.getElementById('summary-study-shared-banner');
  if (sharedBanner) sharedBanner.hidden = !readOnly;
  const back = document.getElementById('summary-study-back');
  if (back) back.innerHTML = readOnly
    ? '<i class="fa-solid fa-arrow-left"></i> Quay lại trang chủ'
    : '<i class="fa-solid fa-arrow-left"></i> Quay lại bản tóm tắt';
  back?.setAttribute('aria-label', readOnly ? 'Quay lại trang chủ' : 'Quay lại bản tóm tắt');
  if (readOnly) {
    _summaryStudyDrawing = false;
    _summaryStudyErasing = false;
    document.querySelectorAll('#summary-study-term-dialog, #summary-study-note-dialog, #summary-study-self-explain-dialog, #summary-study-shared-dialog')
      .forEach(dialog => { dialog.hidden = true; });
  }
  const nextChatTitle = title || 'Tài liệu tóm tắt';
  if (_summaryStudyChatDocumentTitle !== nextChatTitle) {
    _summaryStudyChatHistory = [];
    _summaryStudyChatDocumentTitle = nextChatTitle;
    document.querySelectorAll('#summary-study-chat .summary-study-chat-turn').forEach(turn => turn.remove());
  }
  renderSummaryStudySavedTerms();
  const chapters = Array.isArray(result.chapters) ? result.chapters : [];
  if (fileTitle) fileTitle.textContent = title || 'Tài liệu tóm tắt';
  if (documentTitle) documentTitle.textContent = title || 'Tài liệu tóm tắt';
  const previousTitle = window._summaryStudyTitle;
  window._summaryStudyTitle = nextChatTitle;
  if (previousTitle && previousTitle !== nextChatTitle) {
    _summaryStudyUndoStack = [];
    _summaryStudyRedoStack = [];
  }
  const generatedHtml = `<div class="summary-study-page"><header class="summary-study-cover"><span>TÓM TẮT KIẾN THỨC</span><h1>${escapeHtml(title || 'Tài liệu tóm tắt')}</h1><p>${_csMarkdown(result.overview || '')}</p></header>${chapters.map((chapter, index) => `<section class="summary-study-section" id="summary-study-section-${index}"><div class="summary-study-section-label">PHẦN ${String(index + 1).padStart(2, '0')}</div><h2>${escapeHtml(chapter.title || `Chương ${index + 1}`)}</h2><div class="summary-study-richtext">${_csMarkdown(chapter.content || '')}</div></section>`).join('') || `<section class="summary-study-section"><div class="summary-study-richtext">${_csMarkdown(result.overview || 'Chưa có nội dung tóm tắt.')}</div></section>`}</div>`;
  const savedState = readOnly ? null : getSummaryStudyState(window._summaryStudyTitle);
  body.innerHTML = readOnly ? generatedHtml : savedState.hasEditedHtml
    ? sanitizeRichTextHtml(savedState.editedHtml)
    : generatedHtml;
  summaryStudyUpdateWordCount();
  summaryStudySetEditorStatus(readOnly ? 'Chế độ chỉ đọc' : 'Bản lưu trên thiết bị', 'saved');
  document.querySelector('.summary-study-shell')?.classList.remove('is-editing', 'is-advanced-tools');
  _summaryStudyEditing = false;
  body.contentEditable = 'false';
  if (!readOnly) {
    restoreSummaryStudyHighlights();
    renderSummaryStudyNotes();
  }
  mountSummaryStudyDrawingLayer();
  if (outline) {
    outline.innerHTML = `<button type="button" class="active" data-summary-anchor="top">Tổng quan</button>${chapters.map((chapter, index) => `<button type="button" data-summary-anchor="${index}">${escapeHtml(chapter.title || `Chương ${index + 1}`)}</button>`).join('')}`;
    outline.querySelectorAll('[data-summary-anchor]').forEach(button => button.addEventListener('click', () => {
      const target = button.dataset.summaryAnchor === 'top' ? body : document.getElementById(`summary-study-section-${button.dataset.summaryAnchor}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      outline.querySelectorAll('button').forEach(item => item.classList.toggle('active', item === button));
    }));
  }
}

async function openSharedSummary(shareId) {
  const id = String(shareId || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    _summaryStudyReadOnly = true;
    document.querySelector('.summary-study-shell')?.classList.add('is-shared');
    const back = document.getElementById('summary-study-back');
    if (back) back.innerHTML = '<i class="fa-solid fa-arrow-left"></i> Quay lại trang chủ';
    const banner = document.getElementById('summary-study-shared-banner');
    if (banner) banner.hidden = false;
    const body = document.getElementById('summary-study-document-body');
    if (body) body.textContent = 'Liên kết bản tóm tắt không hợp lệ.';
    return;
  }
  if (_summaryStudyLoadedShareId === id) return;
  _summaryStudyLoadedShareId = id;
  _summaryStudyReadOnly = true;
  window._summaryStudyResult = null;
  document.querySelector('.summary-study-shell')?.classList.add('is-shared');
  const back = document.getElementById('summary-study-back');
  if (back) back.innerHTML = '<i class="fa-solid fa-arrow-left"></i> Quay lại trang chủ';
  const banner = document.getElementById('summary-study-shared-banner');
  if (banner) banner.hidden = false;
  NavController.navigateToPage('summary-study', null, { 'share-summary': id });
  const body = document.getElementById('summary-study-document-body');
  if (body) body.innerHTML = '<div class="summary-study-share-loading"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải bản tóm tắt được chia sẻ…</div>';
  try {
    const response = await fetch(`/api/summary-share?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok || !payload.summary?.result) {
      throw Object.assign(new Error(payload.reason || 'summary-share-not-found'), { status: response.status });
    }
    window._summaryStudyResult = payload.summary.result;
    window._summaryStudyTitle = payload.summary.title || 'Bản tóm tắt được chia sẻ';
    _csCurrentResult = payload.summary.result;
    _csCurrentSummaryId = '';
    renderSummaryStudyPage(payload.summary.result, window._summaryStudyTitle, { readOnly: true });
    if (typeof payload.summary.documentHtml === 'string') {
      const sharedBody = document.getElementById('summary-study-document-body');
      if (sharedBody) sharedBody.innerHTML = sanitizeRichTextHtml(payload.summary.documentHtml);
    }
  } catch (error) {
    console.error('[SummaryShare] Không thể tải bản tóm tắt:', error);
    _summaryStudyLoadedShareId = '';
    document.querySelector('.summary-study-shell')?.classList.add('is-shared');
    const banner = document.getElementById('summary-study-shared-banner');
    if (banner) banner.hidden = false;
    const unavailable = error.status === 404
      ? ['Không tìm thấy bản tóm tắt', 'Liên kết có thể đã bị xóa cùng với bản tóm tắt gốc hoặc không còn khả dụng.']
      : error.status === 503
        ? ['Dịch vụ chia sẻ chưa sẵn sàng', 'Máy chủ chưa được cấu hình để lưu trữ bản tóm tắt được chia sẻ. Vui lòng thử lại sau.']
        : error.status === 429
          ? ['Đang có quá nhiều yêu cầu', 'Vui lòng chờ một chút rồi mở lại liên kết.']
          : ['Không thể tải bản tóm tắt', 'Đã xảy ra lỗi kết nối khi mở liên kết. Vui lòng thử lại sau.'];
    if (body) body.innerHTML = `<div class="summary-study-share-unavailable"><i class="fa-solid fa-link-slash"></i><h2>${escapeHtml(unavailable[0])}</h2><p>${escapeHtml(unavailable[1])}</p></div>`;
  }
}
window.openSharedSummary = openSharedSummary;
window.leaveSharedSummary = () => {
  _summaryStudyLoadedShareId = '';
  _summaryStudyReadOnly = false;
  document.querySelector('.summary-study-shell')?.classList.remove('is-shared');
  const banner = document.getElementById('summary-study-shared-banner');
  if (banner) banner.hidden = true;
};

function initSummaryStudyMascot() {
  const mascots = document.querySelectorAll('.summary-study-mascot');
  const directions = ['up-left', 'up', 'up-right', 'left', 'center', 'right', 'down-left', 'down', 'down-right'];
  const reactions = ['blink', 'heart', 'sparkle', 'surprised', 'wink', 'bashful', 'sleepy', 'dizzy', 'delighted'];
  const clockwise = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
  const sectorSize = (Math.PI * 2) / 8;
  const payoffReactions = ['heart', 'sparkle', 'delighted'];
  const spriteVersion = '20260924';
  const directionsUrl = `mascots/skater-directions.webp?v=${spriteVersion}`;
  const reactionsUrl = `mascots/skater-reactions.webp?v=${spriteVersion}`;
  let pointer = null;

  const cell = index => `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%`;
  const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

  mascots.forEach((mascot, mascotIndex) => {
    if (mascot.dataset.mascotReady === 'true') return;
    mascot.dataset.mascotReady = 'true';
    const bubble = mascot.querySelector('.summary-study-mascot-bubble');
    const squash = mascot.querySelector('.summary-study-mascot-squash');
    const directionLayer = mascot.querySelector('.summary-study-mascot-directions');
    const reactionLayer = mascot.querySelector('.summary-study-mascot-reactions');
    const lines = ['Mình đang nhìn bạn đó!', 'Bạn muốn hỏi Lumi điều gì?', 'Cùng học phần này nhé!', 'Bấm vào mình để tương tác nè!'];
    let lineIndex = mascotIndex;
    let bubbleTimer;
    let currentDirection = 'center';
    let currentReaction = null;
    let reactionTimers = [];
    let lastSector = -1;
    let boopCount = 0;
    let lastBoop = 0;

    if (!directionLayer || !reactionLayer) return;
    directionLayer.style.backgroundImage = `url("${directionsUrl}")`;
    reactionLayer.style.backgroundImage = `url("${reactionsUrl}")`;

    const updateVisuals = () => {
      directionLayer.style.backgroundPosition = cell(Math.max(0, directions.indexOf(currentDirection)));
      directionLayer.style.opacity = currentReaction ? '0' : '1';
      if (currentReaction) {
        reactionLayer.style.backgroundPosition = cell(Math.max(0, reactions.indexOf(currentReaction)));
        reactionLayer.style.opacity = '1';
      } else {
        reactionLayer.style.opacity = '0';
      }
    };

    const aim = () => {
      if (!pointer || currentReaction) return;
      const rect = mascot.getBoundingClientRect();
      const dx = pointer.x - (rect.left + rect.width / 2);
      const dy = pointer.y - (rect.top + rect.height / 2);
      if (Math.hypot(dx, dy) < 70) {
        lastSector = -1;
        currentDirection = 'center';
        updateVisuals();
        return;
      }
      const angle = Math.atan2(dy, dx);
      if (lastSector !== -1 && Math.abs(wrapAngle(angle - lastSector * sectorSize)) < sectorSize / 2 + 0.12) return;
      lastSector = (Math.round(angle / sectorSize) + 8) % 8;
      currentDirection = clockwise[lastSector];
      updateVisuals();
    };

    const showBubble = () => {
      if (!bubble) return;
      bubble.textContent = lines[lineIndex++ % lines.length];
      bubble.classList.add('is-visible');
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => bubble.classList.remove('is-visible'), 2400);
    };

    const boop = () => {
      reactionTimers.forEach(clearTimeout);
      reactionTimers = [];
      const later = (delay, reaction) => reactionTimers.push(setTimeout(() => {
        currentReaction = reaction;
        updateVisuals();
      }, delay));
      const now = Date.now();
      boopCount = now - lastBoop < 1600 ? boopCount + 1 : 1;
      lastBoop = now;
      currentReaction = boopCount >= 4 ? 'dizzy' : 'blink';
      if (boopCount >= 4) {
        boopCount = 0;
        later(1100, null);
      } else {
        later(120, payoffReactions[(boopCount - 1) % payoffReactions.length]);
        later(560, null);
      }
      if (squash?.animate) squash.animate([
        { transform: 'scale(1, 1)', easing: 'ease-in' },
        { transform: 'scale(1.1, .86)', offset: .18, easing: 'ease-out' },
        { transform: 'scale(.95, 1.08)', offset: .45, easing: 'ease-in-out' },
        { transform: 'scale(1.03, .97)', offset: .72, easing: 'ease-in-out' },
        { transform: 'scale(1, 1)' }
      ], { duration: 420, easing: 'linear' });
      updateVisuals();
      showBubble();
    };

    mascot.addEventListener('pointermove', event => {
      pointer = { x: event.clientX, y: event.clientY };
      aim();
    });
    mascot.addEventListener('click', () => {
      boop();
    });
    updateVisuals();
  });
  window.addEventListener('pointermove', event => {
    pointer = { x: event.clientX, y: event.clientY };
    mascots.forEach(mascot => mascot.dataset.mascotReady === 'true' && mascot.dispatchEvent(new PointerEvent('pointermove', { clientX: event.clientX, clientY: event.clientY })));
  }, { passive: true });
  window.addEventListener('scroll', () => {
    if (!pointer) return;
    mascots.forEach(mascot => {
      if (mascot.dataset.mascotReady !== 'true') return;
      mascot.dispatchEvent(new PointerEvent('pointermove', { clientX: pointer.x, clientY: pointer.y }));
    });
  }, { passive: true });
}

function initSummaryStudyPage() {
  try {
    const savedColor = localStorage.getItem(SUMMARY_STUDY_COLOR_KEY);
    if (/^#[\da-f]{6}$/i.test(savedColor || '')) _summaryStudyColor = savedColor;
    const picker = document.querySelector('[data-summary-color-picker]');
    if (picker) picker.value = _summaryStudyColor;
    let colorMatched = false;
    document.querySelectorAll('[data-summary-color]').forEach(swatch => {
      const isSelected = swatch.dataset.summaryColor?.toLowerCase() === _summaryStudyColor.toLowerCase();
      swatch.classList.toggle('active', isSelected);
      colorMatched ||= isSelected;
    });
    document.querySelector('.summary-study-custom-color')?.classList.toggle('active', !colorMatched);
    const highContrast = localStorage.getItem(SUMMARY_STUDY_HIGH_CONTRAST_KEY) === 'true';
    const highContrastToggle = document.querySelector('[data-summary-high-contrast]');
    if (highContrastToggle) {
      highContrastToggle.checked = highContrast;
      document.querySelectorAll('[data-summary-contrast]').forEach(swatch => {
        swatch.hidden = highContrast && swatch.dataset.summaryContrast !== 'true';
      });
    }
  } catch (error) {
    console.warn('[SummaryStudy] Không đọc được tùy chọn màu đánh dấu:', error);
  }
  const back = document.getElementById('summary-study-back');
  back?.addEventListener('click', async () => {
    if (_summaryStudyEditing && _summaryStudyEditorMountPromise && !_summaryStudyRichTextEditor) await _summaryStudyEditorMountPromise;
    if (_summaryStudyEditing && !saveSummaryStudyEditorContent(_summaryStudyRichTextEditor)) return;
    NavController.navigateToPage(_summaryStudyReadOnly ? 'home' : 'curriculum-summary');
  });
  document.querySelector('[data-summary-editor-action="save"]')?.addEventListener('click', () => {
    saveSummaryStudyEditorContent(_summaryStudyRichTextEditor);
  });
  const docxInput = document.getElementById('summary-study-docx-file');
  document.querySelector('[data-summary-editor-action="import-docx"]')?.addEventListener('click', () => docxInput?.click());
  docxInput?.addEventListener('change', () => {
    handleSummaryStudyDocxImport(docxInput.files?.[0], docxInput);
  });
  document.querySelector('[data-summary-editor-action="export-docx"]')?.addEventListener('click', exportSummaryStudyDocx);
  document.querySelector('[data-summary-editor-action="cancel"]')?.addEventListener('click', cancelSummaryStudyEditing);
  document.querySelector('[data-summary-editor-action="create-version"]')?.addEventListener('click', () => {
    const input = document.getElementById('summary-study-history-name');
    try {
      createSummaryStudyVersion(input?.value || '');
      if (input) input.value = '';
    } catch (error) {
      console.error('[SummaryStudyHistory] Không thể lưu phiên bản:', error);
      showToast(error.message || 'Không thể lưu phiên bản vào bộ nhớ trình duyệt.', 'error', 6500);
    }
  });
  document.querySelector('[data-summary-editor-action="open-history"]')?.addEventListener('click', openSummaryStudyVersionHistory);
  document.querySelector('[data-summary-history-close]')?.addEventListener('click', () => {
    document.getElementById('summary-study-history-dialog')?.close();
  });
  document.getElementById('summary-study-history-list')?.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('[data-history-action]') : null;
    if (!button) return;
    const { historyAction, versionId } = button.dataset;
    if (historyAction === 'preview') {
      let version;
      try {
        version = readSummaryDocumentHistory(localStorage, summaryStudyHistoryStorageKey())
          .find(item => item.id === versionId);
        if (!version) throw new Error('Không tìm thấy phiên bản cần xem.');
      } catch (error) {
        console.error('[SummaryStudyHistory] Không thể xem phiên bản:', error);
        showToast(error.message || 'Không thể đọc phiên bản đã chọn.', 'error');
        return;
      }
      const preview = document.getElementById('summary-study-history-preview');
      const title = document.getElementById('summary-study-history-preview-title');
      const content = document.getElementById('summary-study-history-preview-content');
      if (preview && title && content) {
        title.textContent = version.label;
        content.innerHTML = sanitizeRichTextHtml(version.html);
        preview.hidden = false;
        preview.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      return;
    }
    if (historyAction === 'restore' && window.confirm('Khôi phục phiên bản này? Nội dung đang mở sẽ được lưu làm bản dự phòng trước khi áp dụng.')) {
      restoreSummaryStudyVersion(versionId);
    }
  });
  window.addEventListener('beforeunload', () => {
    if (!_summaryStudyRichTextEditor || !_summaryStudyEditorDirty) return;
    try {
      saveSummaryStudyState({ editedHtml: sanitizeRichTextHtml(_summaryStudyRichTextEditor.getContent()) });
    } catch (error) {
      console.error('[SummaryStudyEditor] Không thể lưu trước khi rời trang:', error);
    }
  });
  document.getElementById('summary-study-theme-toggle')?.addEventListener('click', () => {
    if (typeof toggleTheme === 'function') toggleTheme();
  });
  setSummaryStudyLumiPanelOpen(getSummaryStudyLumiPanelOpen(), { persist: false });
  setSummaryStudyOutlinePanelOpen(getSummaryStudyOutlinePanelOpen(), { persist: false });
  initSummaryStudySelectionToolbar();
  window.addEventListener('resize', () => {
    const shell = document.querySelector('.summary-study-shell');
    if (shell) setSummaryStudyOutlinePanelOpen(!shell.classList.contains('is-outline-hidden'), { persist: false });
  });
  document.getElementById('summary-study-ai-backdrop')?.addEventListener('click', () => {
    setSummaryStudyLumiPanelOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.querySelector('.summary-study-shell')?.classList.contains('is-ai-visible')) {
      setSummaryStudyLumiPanelOpen(false);
    }
  });
  document.querySelectorAll('[data-summary-action]').forEach(button => button.addEventListener('click', () => {
    const action = button.dataset.summaryAction;
    if (_summaryStudyReadOnly && !['zoom-out', 'zoom-in', 'fullscreen', 'export', 'export-docx', 'find', 'outline', 'toggle-ai'].includes(action)) return;
    if (action === 'share-summary') return shareCurrentCurriculumSummary();
    if (action === 'export') return exportSummaryStudyDocument();
    if (action === 'export-docx') return exportSummaryStudyDocx();
    if (action === 'import-docx') {
      if (!_summaryStudyRichTextEditor) return showToast('Bấm “Chỉnh sửa” trước khi nhập DOCX.', 'info');
      return document.querySelector('[data-summary-editor-action="import-docx"]')?.click();
    }
    if (action === 'find') return summaryStudyFind();
    if (action === 'history') return openSummaryStudyVersionHistory();
    if (action === 'save-version') {
      const defaultLabel = `Phiên bản ${new Date().toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}`;
      const label = window.prompt('Đặt tên cho phiên bản này:', defaultLabel);
      if (label === null) return;
      try {
        const html = _summaryStudyRichTextEditor
          ? prepareRichTextDocument(_summaryStudyRichTextEditor)
          : summaryStudyContentWithoutHighlights(document.getElementById('summary-study-document-body'));
        createSummaryStudyVersion(label, html);
      } catch (error) {
        console.error('[SummaryStudyHistory] Không thể lưu phiên bản:', error);
        showToast(error.message || 'Không thể lưu phiên bản vào bộ nhớ trình duyệt.', 'error', 6500);
      }
      return;
    }
    if (action === 'outline') {
      const isOpen = !document.querySelector('.summary-study-shell')?.classList.contains('is-outline-hidden');
      setSummaryStudyOutlinePanelOpen(!isOpen);
      return;
    }
    if (action === 'toggle-ai') {
      setSummaryStudyLumiPanelOpen(!document.querySelector('.summary-study-shell')?.classList.contains('is-ai-visible'));
      return;
    }
    if (action === 'zoom-in' || action === 'zoom-out') {
      _summaryStudyZoom = Math.max(60, Math.min(160, _summaryStudyZoom + (action === 'zoom-in' ? 10 : -10)));
      const body = document.getElementById('summary-study-document-body');
      if (body) body.style.zoom = `${_summaryStudyZoom}%`;
      const editorBody = _summaryStudyRichTextEditor?.getBody();
      if (editorBody) editorBody.style.zoom = `${_summaryStudyZoom}%`;
      const zoom = document.getElementById('summary-study-zoom');
      if (zoom) zoom.textContent = `${_summaryStudyZoom}%`;
      return;
    }
    if (action === 'fullscreen') {
      const shell = document.querySelector('.summary-study-shell');
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(error => console.error('[SummaryStudy] Không thoát được chế độ toàn màn hình:', error));
      } else {
        shell?.requestFullscreen?.().catch(error => {
          console.error('[SummaryStudy] Không mở được chế độ toàn màn hình:', error);
          showToast('Trình duyệt không cho phép mở toàn màn hình.', 'error');
        });
      }
      return;
    }
    if (action === 'advanced-tools') {
      document.querySelector('.summary-study-shell')?.classList.toggle('is-advanced-tools');
      return;
    }
    if (action === 'highlight') return applySummaryStudyHighlight();
    if (action === 'remove-highlight') return removeSummaryStudyHighlight();
    if (action === 'draw') { _summaryStudyFinishDrawing?.(); _summaryStudyDrawing = !_summaryStudyDrawing; _summaryStudyErasing = false; mountSummaryStudyDrawingLayer(); button.classList.toggle('active', _summaryStudyDrawing); document.querySelector('[data-summary-action="erase"]')?.classList.remove('active'); return showToast(_summaryStudyDrawing ? 'Chế độ vẽ đã bật.' : 'Chế độ vẽ đã tắt.', 'info'); }
    if (action === 'erase') { _summaryStudyFinishDrawing?.(); _summaryStudyDrawing = true; _summaryStudyErasing = !_summaryStudyErasing; mountSummaryStudyDrawingLayer(); button.classList.toggle('active', _summaryStudyErasing); document.querySelector('[data-summary-action="draw"]')?.classList.toggle('active', !_summaryStudyErasing); return showToast(_summaryStudyErasing ? 'Gôm đã bật. Kéo qua nét vẽ để xóa.' : 'Gôm đã tắt.', 'info'); }
    if (action === 'undo') return summaryStudyUndo();
    if (action === 'redo') return summaryStudyRedo();
    if (action === 'interaction') return openSummaryStudyInteraction();
    if (action === 'edit') return setSummaryStudyEditing(!_summaryStudyEditing);
    if (action === 'self-explain') return openSummaryStudySelfExplain();
    if (action === 'share-selection') return shareSummaryStudySelection();
    if (action === 'explain') document.getElementById('summary-study-chat-input')?.focus();
    if (action === 'note') {
      const picked = summaryStudySelection();
      if (!picked) return showToast('Hãy bôi đen đoạn văn trước khi tạo ghi chú.', 'info');
      openSummaryStudyNoteDialog(null, picked);
    }
  }));
  const ribbonTabs = [...document.querySelectorAll('[data-summary-ribbon-tab]')];
  ribbonTabs.forEach(tab => {
    tab.addEventListener('click', () => summaryStudyActivateRibbonTab(tab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const visibleTabs = ribbonTabs.filter(item => !item.hidden);
      const visibleIndex = visibleTabs.indexOf(tab);
      let nextTab;
      if (event.key === 'Home') nextTab = visibleTabs[0];
      else if (event.key === 'End') nextTab = visibleTabs[visibleTabs.length - 1];
      else nextTab = visibleTabs[(visibleIndex + (event.key === 'ArrowRight' ? 1 : -1) + visibleTabs.length) % visibleTabs.length];
      if (!nextTab) return;
      nextTab.focus();
      summaryStudyActivateRibbonTab(nextTab);
    });
  });
  const tableGrid = document.querySelector('.summary-study-table-grid');
  const tableGridStatus = document.getElementById('summary-study-table-grid-status');
  if (tableGrid && !tableGrid.childElementCount) {
    for (let row = 1; row <= 8; row += 1) {
      for (let column = 1; column <= 10; column += 1) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', `${row} hàng, ${column} cột`);
        cell.title = `${row} hàng × ${column} cột`;
        cell.dataset.editorTool = 'insert-table';
        cell.dataset.tableRows = String(row);
        cell.dataset.tableColumns = String(column);
        cell.addEventListener('pointerenter', () => {
          tableGrid.dataset.previewIndex = String((row - 1) * 10 + column);
          tableGrid.style.setProperty('--summary-table-preview-index', String((row - 1) * 10 + column));
          if (tableGridStatus) tableGridStatus.textContent = `${row} hàng × ${column} cột`;
        });
        cell.addEventListener('focus', () => {
          tableGrid.dataset.previewIndex = String((row - 1) * 10 + column);
          tableGrid.style.setProperty('--summary-table-preview-index', String((row - 1) * 10 + column));
          if (tableGridStatus) tableGridStatus.textContent = `${row} hàng × ${column} cột`;
        });
        tableGrid.append(cell);
      }
    }
    tableGrid.addEventListener('keydown', event => {
      const current = event.target.closest('[role="gridcell"]');
      if (!current) return;
      const index = [...tableGrid.children].indexOf(current);
      const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 }[event.key];
      if (!move) return;
      event.preventDefault();
      const next = tableGrid.children[Math.max(0, Math.min(tableGrid.children.length - 1, index + move))];
      next.focus();
    });
  }
  const tableMenuToggle = document.querySelector('[data-summary-table-menu-toggle]');
  const tableInsertMenu = document.getElementById('summary-study-table-insert-menu');
  tableMenuToggle?.addEventListener('click', () => {
    const opening = tableInsertMenu?.hidden ?? false;
    if (tableInsertMenu) tableInsertMenu.hidden = !opening;
    tableMenuToggle.setAttribute('aria-expanded', String(opening));
    if (opening) tableGrid?.querySelector('[role="gridcell"]')?.focus();
  });
  tableInsertMenu?.addEventListener('click', event => {
    if (event.target.closest('[data-editor-tool]')) {
      tableInsertMenu.hidden = true;
      tableMenuToggle?.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('pointerdown', event => {
    if (!tableInsertMenu?.hidden && !event.target.closest('.summary-study-table-insert')) {
      tableInsertMenu.hidden = true;
      tableMenuToggle?.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && tableInsertMenu && !tableInsertMenu.hidden) {
      tableInsertMenu.hidden = true;
      tableMenuToggle?.setAttribute('aria-expanded', 'false');
      tableMenuToggle?.focus();
    }
  });
  document.querySelectorAll('[data-editor-command]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunEditorCommand(button.dataset.editorCommand));
  });
  document.querySelectorAll('[data-editor-insert]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyInsert(button.dataset.editorInsert));
  });
  document.querySelectorAll('[data-editor-tool]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunEditorTool(button.dataset.editorTool, {
      rows: Number(button.dataset.tableRows),
      columns: Number(button.dataset.tableColumns)
    }));
  });
  const shapeLayout = document.querySelector('[data-summary-shape-layout]');
  if (shapeLayout && !shapeLayout.dataset.shapeLayoutBound) {
    shapeLayout.dataset.shapeLayoutBound = 'true';
    shapeLayout.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    shapeLayout.addEventListener('change', event => summaryStudyRunShapeTool('shape-layout', {
      layout: event.currentTarget.value
    }));
  }
  document.querySelectorAll('[data-summary-table-command]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunTableCommand(button.dataset.summaryTableCommand));
  });
  document.querySelectorAll('[data-summary-image-action]').forEach(button => {
    if (button.dataset.imageActionBound) return;
    button.dataset.imageActionBound = 'true';
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunEditorTool(button.dataset.summaryImageAction));
  });
  document.querySelectorAll('[data-summary-image-size]').forEach(input => {
    if (input.dataset.imageSizeBound) return;
    input.dataset.imageSizeBound = 'true';
    input.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    input.addEventListener('change', () => summaryStudyRunEditorTool('image-size', {
      dimension: input.dataset.summaryImageSize,
      value: input.value
    }));
  });
  const imageLayoutSelect = document.querySelector('[data-summary-image-layout-select]');
  if (imageLayoutSelect && !imageLayoutSelect.dataset.imageLayoutBound) {
    imageLayoutSelect.dataset.imageLayoutBound = 'true';
    imageLayoutSelect.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    imageLayoutSelect.addEventListener('change', event => {
      summaryStudyRunEditorTool('set-image-layout', { layout: event.currentTarget.value });
    });
  }
  const imageBorderSelect = document.querySelector('[data-summary-image-border]');
  if (imageBorderSelect && !imageBorderSelect.dataset.imageBorderBound) {
    imageBorderSelect.dataset.imageBorderBound = 'true';
    imageBorderSelect.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    imageBorderSelect.addEventListener('change', event => {
      summaryStudyRunEditorTool('image-border', { value: event.currentTarget.value });
    });
  }
  for (const [selector, setting] of [
    ['[data-summary-chart-type]', 'type'],
    ['[data-summary-chart-palette]', 'palette']
  ]) {
    const control = document.querySelector(selector);
    if (!control || control.dataset.chartControlBound) continue;
    control.dataset.chartControlBound = 'true';
    control.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    control.addEventListener('change', event => {
      summaryStudyRunChartTool('chart-config', { setting, value: event.currentTarget.value });
    });
  }
  for (const [selector, setting] of [
    ['[data-summary-diagram-layout]', 'layout'],
    ['[data-summary-diagram-palette]', 'palette']
  ]) {
    const control = document.querySelector(selector);
    if (!control || control.dataset.diagramControlBound) continue;
    control.dataset.diagramControlBound = 'true';
    control.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    control.addEventListener('change', event => {
      summaryStudyRunDiagramTool('diagram-config', { setting, value: event.currentTarget.value });
    });
  }
  for (const [selector, setting] of [
    ['[data-summary-shape-type]', 'type'],
    ['[data-summary-shape-fill]', 'fill'],
    ['[data-summary-shape-outline]', 'outline']
  ]) {
    const control = document.querySelector(selector);
    if (!control || control.dataset.shapeControlBound) continue;
    control.dataset.shapeControlBound = 'true';
    control.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    control.addEventListener('change', event => {
      summaryStudyRunShapeTool('shape-config', { setting, value: event.currentTarget.value });
    });
  }
  document.querySelectorAll('[data-summary-shape-size]').forEach(input => {
    if (input.dataset.shapeSizeBound) return;
    input.dataset.shapeSizeBound = 'true';
    input.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    input.addEventListener('change', event => {
      summaryStudyRunShapeTool('shape-size', {
        dimension: event.currentTarget.dataset.summaryShapeSize,
        value: event.currentTarget.value
      });
    });
  });
  document.querySelectorAll('[data-summary-shape-transform]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunShapeTool('shape-rotate', {
      operation: button.dataset.summaryShapeTransform
    }));
  });
  document.querySelectorAll('[data-summary-shape-align]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunShapeTool('shape-align', {
      alignment: button.dataset.summaryShapeAlign
    }));
  });
  document.querySelectorAll('[data-summary-table-style]').forEach(button => {
    button.addEventListener('mousedown', event => {
      summaryStudyRememberRibbonSelection();
      event.preventDefault();
    });
    button.addEventListener('click', () => summaryStudyRunTableCommand(`style:${button.dataset.summaryTableStyle}`));
  });
  document.querySelectorAll('[data-summary-table-option]').forEach(control => {
    control.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    control.addEventListener('keydown', summaryStudyRememberRibbonSelection);
    control.addEventListener('change', () => summaryStudyRunTableCommand(
      `option:${control.dataset.summaryTableOption}`,
      control.checked
    ));
  });
  document.querySelector('[data-summary-table-shading]')?.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
  document.querySelector('[data-summary-table-shading]')?.addEventListener('change', event => {
    summaryStudyRunTableCommand('shading', event.currentTarget.value);
  });
  document.querySelector('[data-summary-table-borders]')?.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
  document.querySelector('[data-summary-table-borders]')?.addEventListener('change', event => {
    summaryStudyRunTableCommand('borders', event.currentTarget.value);
  });
  [
    ['[data-summary-table-autofit]', 'autofit'],
    ['[data-summary-table-cell-align]', 'cell-align'],
    ['[data-summary-table-cell-padding]', 'cell-padding'],
    ['[data-summary-table-size="row-height"]', 'row-height'],
    ['[data-summary-table-size="column-width"]', 'column-width']
  ].forEach(([selector, command]) => {
    document.querySelector(selector)?.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    document.querySelector(selector)?.addEventListener('change', event => {
      summaryStudyRunTableCommand(command, event.currentTarget.value);
    });
  });
  const formatSelect = document.querySelector('[data-summary-editor-format]');
  formatSelect?.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
  formatSelect?.addEventListener('keydown', summaryStudyRememberRibbonSelection);
  formatSelect?.addEventListener('change', event => summaryStudyRunEditorCommand('FormatBlock', event.currentTarget.value));
  document.querySelectorAll('[data-editor-command-select]').forEach(control => {
    control.addEventListener('pointerdown', summaryStudyRememberRibbonSelection);
    control.addEventListener('keydown', summaryStudyRememberRibbonSelection);
    control.addEventListener('change', event => {
      const target = event.currentTarget;
      if (target.value) summaryStudyRunEditorCommand(target.dataset.editorCommandSelect, target.value);
    });
  });
  document.getElementById('summary-study-find')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      summaryStudyFind();
    }
  });
  document.querySelectorAll('[data-summary-action="note"], [data-summary-action="self-explain"], [data-summary-action="share-selection"]').forEach(button => {
    button.addEventListener('mousedown', event => event.preventDefault());
  });
  document.querySelectorAll('[data-summary-action="highlight"], [data-summary-action="remove-highlight"]').forEach(button => {
    button.addEventListener('mousedown', event => event.preventDefault());
  });
  document.querySelector('.summary-study-interaction-trigger')?.addEventListener('mousedown', event => {
    const picked = summaryStudySelection();
    if (picked) _summaryStudyInteractionQuote = picked.quote.trim();
    event.preventDefault();
  });
  document.querySelectorAll('[data-interaction-action]').forEach(button => button.addEventListener('click', () => {
    const action = button.dataset.interactionAction;
    closeSummaryStudyInteractionMenu();
    if (action === 'define-term') return openSummaryStudyTermDialog();
    if (action === 'discuss') {
      const input = document.getElementById('summary-study-chat-input');
      if (input) { input.value = `Thảo luận về “${_summaryStudyInteractionQuote}”: `; input.focus(); }
    }
  }));
  document.addEventListener('pointerdown', closeSummaryStudyInteractionOnOutside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeSummaryStudyInteractionMenu();
      document.querySelectorAll('#summary-study-term-dialog, #summary-study-note-dialog, #summary-study-self-explain-dialog, #summary-study-shared-dialog')
        .forEach(dialog => { dialog.hidden = true; });
    }
  });
  window.addEventListener('hashchange', showSharedSummaryStudyExcerpt);
  showSharedSummaryStudyExcerpt();
  document.querySelector('.summary-study-term-close')?.addEventListener('click', () => { document.getElementById('summary-study-term-dialog').hidden = true; });
  document.getElementById('summary-study-term-dialog')?.addEventListener('click', event => { if (event.target.id === 'summary-study-term-dialog') event.currentTarget.hidden = true; });
  document.getElementById('summary-study-term-save')?.addEventListener('click', saveCurrentSummaryStudyTerm);
  document.querySelector('.summary-study-note-close')?.addEventListener('click', () => { document.getElementById('summary-study-note-dialog').hidden = true; });
  document.getElementById('summary-study-note-save')?.addEventListener('click', saveSummaryStudyNote);
  document.getElementById('summary-study-note-delete')?.addEventListener('click', deleteSummaryStudyNote);
  document.querySelector('.summary-study-self-explain-close')?.addEventListener('click', () => { document.getElementById('summary-study-self-explain-dialog').hidden = true; });
  document.getElementById('summary-study-self-explain-submit')?.addEventListener('click', compareSummaryStudySelfExplanation);
  document.querySelector('.summary-study-shared-close')?.addEventListener('click', () => { document.getElementById('summary-study-shared-dialog').hidden = true; });
  document.getElementById('summary-study-shared-copy')?.addEventListener('click', async () => {
    const text = document.getElementById('summary-study-shared-excerpt')?.textContent || '';
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép đoạn tóm tắt.', 'success');
    } catch (error) {
      console.error('[SummaryStudy] Không sao chép được đoạn chia sẻ:', error);
      showToast('Không thể sao chép đoạn trích.', 'error');
    }
  });
  document.querySelectorAll('#summary-study-note-dialog, #summary-study-self-explain-dialog, #summary-study-shared-dialog').forEach(dialog => {
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.hidden = true; });
  });
  document.querySelectorAll('[data-summary-color]').forEach(button => button.addEventListener('click', event => {
    event.stopPropagation();
    _summaryStudyColor = button.dataset.summaryColor || '#fde68a';
    document.querySelectorAll('[data-summary-color]').forEach(item => item.classList.toggle('active', item === button));
    const picker = document.querySelector('[data-summary-color-picker]');
    if (picker) picker.value = _summaryStudyColor;
    try {
      localStorage.setItem(SUMMARY_STUDY_COLOR_KEY, _summaryStudyColor);
    } catch (error) {
      console.warn('[SummaryStudy] Không thể lưu màu đánh dấu:', error);
    }
  }));
  document.querySelector('[data-summary-color-picker]')?.addEventListener('input', event => {
    const color = event.currentTarget.value;
    if (!/^#[\da-f]{6}$/i.test(color)) return;
    _summaryStudyColor = color;
    document.querySelectorAll('[data-summary-color]').forEach(item => item.classList.remove('active'));
    document.querySelector('.summary-study-custom-color')?.classList.add('active');
    event.currentTarget.closest('.summary-study-custom-color')?.classList.add('active');
    try {
      localStorage.setItem(SUMMARY_STUDY_COLOR_KEY, color);
    } catch (error) {
      console.warn('[SummaryStudy] Không thể lưu màu đánh dấu:', error);
    }
  });
  document.querySelector('[data-summary-high-contrast]')?.addEventListener('change', event => {
    const enabled = event.currentTarget.checked;
    document.querySelectorAll('[data-summary-contrast]').forEach(swatch => {
      swatch.hidden = enabled && swatch.dataset.summaryContrast !== 'true';
    });
    try {
      localStorage.setItem(SUMMARY_STUDY_HIGH_CONTRAST_KEY, String(enabled));
    } catch (error) {
      console.warn('[SummaryStudy] Không thể lưu tùy chọn tương phản màu:', error);
    }
  });
  const body = document.getElementById('summary-study-document-body');
  body?.addEventListener('contextmenu', showSummaryStudyContextMenu);
  body?.addEventListener('click', event => {
    const marker = event.target.closest('.summary-study-note-marker');
    if (marker) openSummaryStudyNoteById(marker.dataset.summaryNoteId);
  });
  document.querySelectorAll('[data-summary-context-action]').forEach(button => button.addEventListener('click', () => {
    document.getElementById('summary-study-context-menu').hidden = true;
    if (button.dataset.summaryContextAction === 'highlight') applySummaryStudyHighlight();
    else if (button.dataset.summaryContextAction === 'remove-highlight') {
      removeSummaryStudyHighlight(_summaryStudyContextHighlight, _summaryStudyContextSelection);
      _summaryStudyContextHighlight = null;
      _summaryStudyContextSelection = null;
    }
    else document.querySelector('[data-summary-action="note"]')?.click();
  }));
  document.addEventListener('pointerdown', event => {
    const menu = document.getElementById('summary-study-context-menu');
    if (menu && !menu.contains(event.target)) menu.hidden = true;
  });
  document.getElementById('summary-study-chat-form')?.addEventListener('submit', submitSummaryStudyChat);
}

async function submitSummaryStudyChat(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const input = document.getElementById('summary-study-chat-input');
  const chat = document.getElementById('summary-study-chat');
  const body = document.getElementById('summary-study-document-body');
  const question = input?.value.trim();
  if (!question || !chat || !body) return;

  const submitButton = form.querySelector('button[type="submit"]');
  const userMessage = document.createElement('div');
  userMessage.className = 'summary-study-user-message summary-study-chat-turn';
  userMessage.textContent = question;
  chat.appendChild(userMessage);
  input.value = '';
  input.disabled = true;
  if (submitButton) submitButton.disabled = true;

  const scene = document.createElement('div');
  scene.className = 'summary-study-comic-scene summary-study-chat-turn';
  const message = document.createElement('div');
  message.className = 'summary-study-ai-message';
  const author = document.createElement('b');
  author.textContent = 'Lumi';
  const answer = document.createElement('span');
  answer.textContent = 'Đang đọc tài liệu và tìm câu trả lời…';
  message.append(author, answer);
  scene.appendChild(message);
  chat.appendChild(scene);
  chat.scrollTop = chat.scrollHeight;

  try {
    const selectedText = _summaryStudyPendingQuote || window.getSelection()?.toString().trim() || '';
    _summaryStudyPendingQuote = '';
    const result = await AIPool.answerSummaryStudyQuestion({
      question,
      documentTitle: window._summaryStudyTitle || 'Tài liệu học tập',
      summary: body.innerText.slice(0, 24000),
      history: _summaryStudyChatHistory,
      selectedText
    });
    answer.textContent = result.answer;
    const sourceLabel = document.createElement('small');
    sourceLabel.className = 'summary-study-ai-source-label';
    sourceLabel.textContent = result.mode === 'web' ? 'Tham khảo từ Internet' : 'Dựa trên bản tóm tắt';
    message.appendChild(sourceLabel);

    if (result.mode === 'web' && result.sources?.length) {
      const sources = document.createElement('div');
      sources.className = 'summary-study-ai-sources';
      const label = document.createElement('small');
      label.textContent = 'Nguồn tham khảo';
      sources.appendChild(label);
      result.sources.forEach((source, index) => {
        const link = document.createElement('a');
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `[${index + 1}] ${source.title}`;
        sources.appendChild(link);
      });
      message.appendChild(sources);
    }
    _summaryStudyChatHistory.push(
      { role: 'user', content: question },
      { role: 'assistant', content: result.answer }
    );
    _summaryStudyChatHistory = _summaryStudyChatHistory.slice(-8);
  } catch (error) {
    console.error('[Lumi] Không thể trả lời câu hỏi:', error);
    const errorMessage = String(error?.message || '');
    if (errorMessage === 'web-search-no-results') {
      answer.textContent = 'Mình chưa tìm được nguồn phù hợp trên Internet. Bạn thử đặt câu hỏi cụ thể hơn nhé.';
    } else if (errorMessage.startsWith('Web search failed')) {
      answer.textContent = 'Dịch vụ tìm kiếm Internet đang gặp sự cố. Bạn có thể thử lại sau nhé.';
    } else if (errorMessage.includes('status 401') || errorMessage.includes('status 403')) {
      answer.textContent = 'Groq chưa cấp quyền cho yêu cầu này. Vui lòng kiểm tra cấu hình AI.';
    } else if (errorMessage.includes('status 429')) {
      answer.textContent = 'Groq đang giới hạn lượt dùng. Bạn chờ một chút rồi thử lại nhé.';
    } else if (errorMessage.includes('status 5')) {
      answer.textContent = 'Dịch vụ Groq đang tạm thời gặp sự cố. Bạn thử lại sau nhé.';
    } else if (errorMessage.includes('invalid routing response')) {
      answer.textContent = 'AI chưa trả lời đúng định dạng. Bạn thử gửi lại câu hỏi nhé.';
    } else {
      answer.textContent = 'Mình chưa thể kết nối với AI lúc này. Hãy thử lại sau một chút nhé.';
    }
    message.classList.add('is-error');
  } finally {
    input.disabled = false;
    if (submitButton) submitButton.disabled = false;
    input.focus();
    chat.scrollTop = chat.scrollHeight;
  }
}
window.renderSummaryStudyPage = renderSummaryStudyPage;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initSummaryStudyPage);
else initSummaryStudyPage();

function _csSyncRunBtn() {
  const btn = document.getElementById('curriculum-run-btn');
  if (btn && !btn.disabled) btn.innerHTML = _csRunBtnHTML();
}

function _csParseError(err) {
  const msg = String(err?.message || err || '');
  if (msg.includes('text-too-short') || msg.includes('empty')) return 'Tài liệu quá ngắn hoặc trống rỗng.';
  if (msg.includes('pdf-no-text')) return 'PDF này không chứa văn bản (có thể là file scan). Vui lòng thử dán nội dung thủ công.';
  if (msg.includes('pdf-lib-not-loaded')) return 'Không thể tải thư viện đọc PDF. Vui lòng kiểm tra kết nối mạng và thử lại.';
  if (msg.includes('mammoth-lib-not-loaded')) return 'Không thể tải thư viện đọc DOCX. Vui lòng kiểm tra kết nối mạng và thử lại.';
  if (msg.includes('file-too-large')) return `File quá lớn. Giới hạn 20MB.`;
  if (msg.includes('timeout')) return 'Quá thời gian chờ AI (30s). Vui lòng thử tài liệu ngắn hơn hoặc thử lại.';
  if (msg.includes('429') || msg.includes('rate-limited')) return 'API AI đang bận (rate-limit). Vui lòng đợi 30s rồi thử lại.';
  if (msg.includes('all-keys-failed')) return 'Tất cả API keys đang bị giới hạn. Vui lòng thử lại sau vài phút.';
  return `Lỗi: ${msg.slice(0, 120)}`;
}

// ─ Robust Markdown → HTML renderer (tránh lộ kí tự thô **) ─────
function _csMarkdown(md) {
  if (!md) return '';
  let str = escapeHtml(String(md || '').trim());

  // Remove raw horizontal rules (---, ***, ___)
  str = str.replace(/^[\-\*_]{3,}$/gm, '');
  str = str.replace(/([.!?。！？])\s+(#{1,4}\s+)/g, '$1\n$2');

  // Bold & Italic (***text*** -> <strong><em>text</em></strong>)
  str = str.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold (**text** -> <strong>text</strong>)
  str = str.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic (*text* -> <em>text</em>)
  str = str.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Headings: #### -> h5, ### -> h4, ## -> h3, # -> h2
  str = str.replace(/^####\s*(.+)$/gm, '<h5 class="cs-markdown-h5">$1</h5>');
  str = str.replace(/^###\s*(.+)$/gm, '<h4 class="cs-markdown-h4">$1</h4>');
  str = str.replace(/^##\s*(.+)$/gm, '<h3 class="cs-markdown-h3">$1</h3>');
  str = str.replace(/^#\s*(.+)$/gm, '<h2 class="cs-markdown-h2">$1</h2>');

  // Bullet list items: - item or * item
  str = str.replace(/^[\-\*]\s+(.+)$/gm, '<li class="cs-markdown-li">$1</li>');
  str = str.replace(/(<li[^>]*>.*<\/li>\n?)+/g, m => `<ul class="cs-markdown-ul">${m}</ul>`);

  // Numbered list items: 1. item
  str = str.replace(/^(\d+)\.\s+(.+)$/gm, '<div class="cs-markdown-numbered"><span>$1</span>$2</div>');

  // Strip leftover double or triple asterisks just in case
  str = str.replace(/\*{2,}/g, '');
  str = renderMarkdownTables(str);

  // Paragraph breaks
  const paragraphs = str.split(/\n\n+/).filter(Boolean);
  return paragraphs.map(p => {
    const trimmed = p.trim();
    if (/^<(h[1-6]|ul|ol|div|li|section)/i.test(trimmed)) {
      return trimmed;
    }
    const formatted = trimmed.replace(/\n/g, '<br>');
    return `<p style="margin:0 0 10px;line-height:1.75;font-size:14px;color:#334155;">${formatted}</p>`;
  }).join('');
}

// ─ Render Deep Study UI (Học Sâu Engine Interface) ───────────────────
function _renderDeepStudyResultHTML(result, titleLabel) {
  // NOTE: This function uses CSS classes exclusively — no inline styles — for full design consistency.
  let html = '';

  // Warning Banner
  if (result.warning) {
    html += `
      <div class="cs-deep-warning">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span><b>Cảnh báo:</b> ${escapeHtml(result.warning)}</span>
      </div>`;
  }

  const memoryLayer = result.memory_layer || {};
  const memoryRemember = Array.isArray(memoryLayer.remember) ? memoryLayer.remember : [];
  const memoryMistakes = Array.isArray(memoryLayer.common_mistakes) ? memoryLayer.common_mistakes : [];
  const memoryApplications = Array.isArray(memoryLayer.industry_connection) ? memoryLayer.industry_connection : [];
  const memoryQuestions = Array.isArray(memoryLayer.exam_questions) ? memoryLayer.exam_questions : (Array.isArray(result.questions) ? result.questions : []);

  if (memoryRemember.length || memoryMistakes.length || memoryApplications.length || memoryQuestions.length) {
    html += `
      <section class="cs-memory-card cs-section-card">
        <div class="cs-memory-header"><i class="fa-solid fa-lightbulb"></i><span>Hồ sơ ghi nhớ &amp; ôn thi chuyên ngành</span></div>
        <div class="cs-memory-grid">
          ${memoryRemember.length ? `<div class="cs-memory-item cs-memory-item--remember"><h5>Ý cốt lõi cần nhớ</h5><ul>${memoryRemember.map(item => `<li>${escapeHtml(String(item))}</li>`).join('')}</ul></div>` : ''}
          ${memoryMistakes.length ? `<div class="cs-memory-item cs-memory-item--mistakes"><h5>Cảnh báo lỗi nhầm kinh điển</h5><ul>${memoryMistakes.map(item => `<li>${escapeHtml(String(item))}</li>`).join('')}</ul></div>` : ''}
          ${memoryApplications.length ? `<div class="cs-memory-item cs-memory-item--applications"><h5>Thực tế sản xuất &amp; nhà máy CNTP</h5><ul>${memoryApplications.map(item => `<li>${escapeHtml(String(item))}</li>`).join('')}</ul></div>` : ''}
          ${memoryQuestions.length ? `<div class="cs-memory-item cs-memory-item--questions"><h5>Câu hỏi ôn thi trọng tâm</h5><ul>${memoryQuestions.map(item => `<li>${escapeHtml(String(item))}</li>`).join('')}</ul></div>` : ''}
        </div>
      </section>`;
  }

  // 1B. CHAPTER HERO BANNER (MATCHING MOCKUP DESIGN)
  const mainChapterTitle = (result.chapters && result.chapters[0]?.title)
    ? result.chapters[0].title
    : (titleLabel || 'Sinh tổng hợp mevalonate từ acetyl-CoA');

  html += `
    <div class="cs-chapter-hero-banner">
      <div class="cs-chapter-hero-icon">
        <i class="fa-solid fa-seedling"></i>
      </div>
      <div class="cs-chapter-hero-text">
        <div class="cs-chapter-hero-label">Chương 1</div>
        <h2 class="cs-chapter-hero-title">${escapeHtml(mainChapterTitle)}</h2>
      </div>
    </div>`;

  // OVERVIEW SECTION
  if (result.overview) {
    html += `
      <div class="cs-overview-card">
        <div class="cs-overview-header">
          <b><i class="fa-solid fa-brain" style="color:#059669;"></i> Tổng Quan Tri Thức</b>
          <span class="cs-badge-count">Học Sâu</span>
        </div>
        <p class="cs-overview-text">${escapeHtml(result.overview)}</p>
      </div>`;
  }

  // 3. STRUCTURED NUMBERED ITEMS LIST (1, 2, 3, 4 FORMAT MATCHING MOCKUP)
  let itemCounter = 1;
  html += `<div class="cs-numbered-list">`;

  // Item 1: Khái niệm
  if (result.concepts && result.concepts.length > 0) {
    const mainConcept = result.concepts[0];
    const otherConcepts = result.concepts.slice(1);
    const mainExplain = mainConcept.definition || mainConcept.explain || '';
    html += `
      <div class="cs-numbered-item">
        <div class="cs-number-badge">${itemCounter++}</div>
        <div class="cs-numbered-body">
          <h3 class="cs-numbered-title">Khái niệm</h3>
          <p class="cs-numbered-text">${escapeHtml(mainExplain || `${mainConcept.name} là một hợp chất sinh học quan trọng trong con đường sinh tổng hợp.`)}</p>
          ${otherConcepts.length > 0 ? `
            <ul class="cs-numbered-bullets">
              ${otherConcepts.map(c => `<li><b>${escapeHtml(c.name)}:</b> ${escapeHtml(c.definition || c.explain || '')}</li>`).join('')}
            </ul>
          ` : ''}
        </div>
      </div>`;
  }

  // Item 2: Bản chất khoa học
  if ((result.principles && result.principles.length > 0) || (result.chapters && result.chapters.length > 0)) {
    const principleText = result.principles?.[0]?.explain || '';
    html += `
      <div class="cs-numbered-item">
        <div class="cs-number-badge">${itemCounter++}</div>
        <div class="cs-numbered-body">
          <h3 class="cs-numbered-title">Bản chất khoa học</h3>
          <div class="cs-numbered-text">${_csMarkdown(principleText || 'Trong con đường sinh tổng hợp, các phân tử kết hợp với nhau dưới tác dụng của enzyme xúc tác để tạo thành sản phẩm trung gian.')}</div>
        </div>
      </div>`;
  }

  // Item 3: Thành phần / Cấu tạo / Cơ chế
  if ((result.formulas && result.formulas.length > 0) || (result.classifications && result.classifications.length > 0)) {
    html += `
      <div class="cs-numbered-item">
        <div class="cs-number-badge">${itemCounter++}</div>
        <div class="cs-numbered-body">
          <h3 class="cs-numbered-title">Thành phần / Cấu tạo / Cơ chế</h3>
          <ul class="cs-numbered-bullets">
            ${(result.formulas || []).map(f => `<li><b>Phản ứng / Công thức:</b> <code>${escapeHtml(f.formula)}</code> ${f.meaning ? `— ${escapeHtml(f.meaning)}` : ''}</li>`).join('')}
            ${(result.classifications || []).map(c => `<li><b>${escapeHtml(c.name)}:</b> ${escapeHtml((c.items || []).join(', '))}</li>`).join('')}
          </ul>
        </div>
      </div>`;
  }

  // Item 4: Ý nghĩa sinh học / Ứng dụng
  if ((result.food_apps && result.food_apps.length > 0) || (result.memory_layer && result.memory_layer.remember?.length)) {
    const rememberItem = result.memory_layer?.remember?.[0] || result.food_apps?.[0]?.text || '';
    html += `
      <div class="cs-numbered-item">
        <div class="cs-number-badge">${itemCounter++}</div>
        <div class="cs-numbered-body">
          <h3 class="cs-numbered-title">Ý nghĩa sinh học</h3>
          <p class="cs-numbered-text">${escapeHtml(rememberItem || 'Là cầu nối quan trọng giữa quá trình chuyển hóa năng lượng và sinh tổng hợp các chất tiền tố.')}</p>
          ${(result.food_apps || []).length > 1 ? `
            <ul class="cs-numbered-bullets">
              ${result.food_apps.slice(1).map(fa => `<li>${escapeHtml(fa.text)}</li>`).join('')}
            </ul>
          ` : ''}
        </div>
      </div>`;
  }

  html += `</div><!-- /.cs-numbered-list -->`;

  // DETAILED CHAPTER STRUCTURE
  if (result.chapters && result.chapters.length > 0 && result.chapters.some(chapter => chapter?.content)) {
    html += `
      <div class="cs-section-card cs-deep-section">
        <h4><i class="fa-solid fa-layer-group"></i> Cấu Trúc Giáo Trình Chi Tiết</h4>
        <div class="cs-deep-chapter-list">
          ${result.chapters.map((ch, idx) => `
            <div class="cs-deep-chapter-item">
              <div class="cs-deep-chapter-title">${escapeHtml(ch.title || `Chương ${idx + 1}`)}</div>
              <div class="cs-chapter-content">${_csMarkdown(ch.content || '')}</div>
            </div>
          `).join('')}
        </div>
      </div>`;
  }

  // 4. CONCEPTS SECTION
  if (result.concepts && result.concepts.length > 0) {
    html += `
      <div class="cs-section-card" style="margin-bottom:22px;">
        <h4 style="color:#334155;margin-bottom:16px;"><i class="fa-solid fa-book-bookmark" style="color:#4f46e5;"></i> Hệ Thống Khái Niệm & Diễn Giải Bản Chất</h4>
        <div style="display:flex;flex-direction:column;gap:16px;">
          ${result.concepts.map(c => {
            const explain = c.definition || c.explain || '';
            const attrs = Array.isArray(c.attributes) && c.attributes.length > 0 ? '**Đặc điểm:**\n' + c.attributes.map(a => '- ' + a).join('\n') : '';
            const conds = Array.isArray(c.conditions_exceptions) && c.conditions_exceptions.length > 0 ? '**Điều kiện / Ngoại lệ:**\n' + c.conditions_exceptions.map(x => '- ' + x).join('\n') : '';
            const nums = Array.isArray(c.numbers) && c.numbers.length > 0 ? '**Thông số:**\n' + c.numbers.map(n => '- ' + n).join('\n') : '';
            const appStr = c.applications ? `**Ứng dụng CNTP:** ${c.applications}` : '';
            const exStr = c.real_world_example ? `**Ví dụ thực tế:** ${c.real_world_example}` : '';
            const mistStr = c.common_mistakes ? `**Cảnh báo lỗi nhầm:** ${c.common_mistakes}` : '';
            
            const fullText = [explain, attrs, conds, nums, appStr, exStr, mistStr].filter(Boolean).join('\n\n');
            return `
            <div class="cs-concept-detail">
              <div class="cs-concept-detail-title">
                ${escapeHtml(c.name)}
                ${c.tier === 'A' ? '<span class="cs-focus-badge">TRỌNG TÂM</span>' : ''}
              </div>
              <div class="cs-concept-detail-content">${_csMarkdown(fullText || '[Đang bổ sung...]')}</div>
            </div>
          `}).join('')}
        </div>
      </div>`;
  }

  // 5. PRINCIPLES SECTION
  if (result.principles && result.principles.length > 0) {
    html += `
      <div class="cs-section-card" style="margin-bottom:22px;">
        <h4 style="color:#334155;margin-bottom:16px;"><i class="fa-solid fa-gears" style="color:#0891b2;"></i> Nguyên Lý & Cơ Chế Hoạt Động</h4>
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${result.principles.map(p => `
            <div style="padding:16px;border-radius:14px;background:#f0f9ff;border:1px solid #bae6fd;">
              <div style="font-weight:800;font-size:14px;color:#0369a1;margin-bottom:6px;">⚙️ ${escapeHtml(p.name)}</div>
              <div style="font-size:13px;line-height:1.75;color:#0f172a;">${_csMarkdown(p.explain)}</div>
            </div>
          `).join('')}
        </div>
      </div>`;
  }

  // FORMULAS SECTION
  if (result.formulas && result.formulas.length > 0) {
    html += `
      <div class="cs-section-card cs-deep-section">
        <h4><i class="fa-solid fa-square-root-variable" style="color:#059669;"></i> Công Thức &amp; Thông Số Kỹ Thuật</h4>
        <div class="cs-formula-list">
          ${result.formulas.map(f => `
            <div class="cs-formula-item">
              <code class="cs-formula-code">${escapeHtml(f.formula)}</code>
              ${f.meaning ? `<div class="cs-formula-meaning"><b>Ý nghĩa:</b> ${escapeHtml(f.meaning)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>`;
  }

  // CLASSIFICATIONS SECTION
  if (result.classifications && result.classifications.length > 0) {
    html += `
      <div class="cs-section-card cs-deep-section">
        <h4><i class="fa-solid fa-sitemap" style="color:#d97706;"></i> Phân Loại &amp; Hệ Thống Đặc Tính</h4>
        <div class="cs-classification-grid">
          ${result.classifications.map(c => `
            <div class="cs-classification-item">
              <div class="cs-classification-name"><i class="fa-solid fa-diagram-project"></i> ${escapeHtml(c.name)}</div>
              <ul class="cs-classification-list">
                ${c.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
              </ul>
            </div>
          `).join('')}
        </div>
      </div>`;
  }

  // FOOD TECHNOLOGY APPLICATIONS
  if (result.food_apps && result.food_apps.length > 0) {
    html += `
      <div class="cs-section-card cs-deep-section cs-section-card--apps">
        <h4><i class="fa-solid fa-utensils" style="color:#16a34a;"></i> Minh Họa Ứng Dụng Công Nghệ Thực Phẩm</h4>
        <div class="cs-app-list">
          ${result.food_apps.map(fa => `
            <div class="cs-app-item">
              <span class="cs-app-badge${fa.ai_generated ? ' cs-app-badge--ai' : ' cs-app-badge--source'}">
                ${fa.ai_generated ? 'AI Minh họa' : 'Trích giáo trình'}
              </span>
              <div class="cs-app-text">${escapeHtml(fa.text)}</div>
            </div>
          `).join('')}
        </div>
      </div>`;
  }

  // COMPARISONS TABLE
  if (result.comparisons && result.comparisons.length > 0) {
    html += `
      <div class="cs-section-card cs-deep-section">
        <h4><i class="fa-solid fa-code-compare" style="color:#9333ea;"></i> Bảng So Sánh &amp; Phân Biệt Khái Niệm</h4>
        ${result.comparisons.map(comp => `
          <div class="cs-comparison-block">
            <div class="cs-comparison-title">${escapeHtml(comp.title)}</div>
            <div class="cs-table-wrap">
              <table class="cs-comparison-table">
                <thead>
                  <tr>
                    <th>Khái niệm</th>
                    <th>Bản chất</th>
                    <th>Điểm khác biệt</th>
                    <th>Khi nào dùng</th>
                  </tr>
                </thead>
                <tbody>
                  ${(comp.rows || []).map(row => `
                    <tr>
                      <td class="cs-cmp-concept">${escapeHtml(row.concept || '')}</td>
                      <td>${escapeHtml(row.essence || '')}</td>
                      <td class="cs-cmp-diff">${escapeHtml(row.diff || '')}</td>
                      <td class="cs-cmp-when">${escapeHtml(row.when || '')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `).join('')}
      </div>`;
  }

  // RELATIONS SECTION
  if (result.relations && result.relations.length > 0) {
    html += `
      <div class="cs-section-card cs-deep-section">
        <h4><i class="fa-solid fa-link" style="color:#2563eb;"></i> Mối Quan Hệ Giữa Các Kiến Thức</h4>
        <ul class="cs-relations-list">
          ${result.relations.map(rel => `<li>${escapeHtml(rel)}</li>`).join('')}
        </ul>
      </div>`;
  }

  // REMOVED TRANSPARENCY CHECK
  if (result.removed && result.removed.length > 0) {
    html += `
      <div class="cs-removed-block">
        <div class="cs-removed-title"><i class="fa-solid fa-filter"></i> Báo Cáo Loại Bỏ Dư Thừa</div>
        <div class="cs-removed-body">
          ${result.removed.map(rem => `<div class="cs-removed-item">• <b>${escapeHtml(rem.item)}</b>: ${escapeHtml(rem.reason)}</div>`).join('')}
        </div>
      </div>`;
  }

  return html;
}

// ─ Render kết quả v2 (với Quality Badge + Final Summary prose) ─────
function renderCurriculumSummaryResultV2(result, titleLabel) {
  // Chuyển sang stage kết quả
  document.getElementById('cs-input-stage')?.classList.add('hidden');
  document.getElementById('cs-result-stage')?.classList.remove('hidden');
  const isQuick = _csMode === 'quick';
  const tabBar = document.querySelector('.cs-tab-bar');
  const exportButton = document.getElementById('cs-btn-export-pdf');
  const mindmapPane = document.getElementById('cs-pane-mindmap');
  tabBar?.classList.toggle('hidden', isQuick);
  if (exportButton) exportButton.classList.toggle('hidden', isQuick);
  if (mindmapPane) mindmapPane.classList.toggle('hidden', isQuick);

  // Document banner
  const activeTitle = document.getElementById('cs-active-doc-title');
  if (activeTitle) activeTitle.textContent = titleLabel || 'Tài liệu học tập';

  const timestampEl = document.getElementById('cs-doc-timestamp');
  if (timestampEl) {
    const now = new Date();
    timestampEl.textContent = `${isQuick ? 'Tóm tắt nhanh' : 'Học sâu'} lúc ${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} - ${now.toLocaleDateString('vi-VN')}`;
  }

  const isDeep = !isQuick && (result.schema === 'deep' || _csMode === 'study'); // ✅ THAY 'exam' → 'study'
  const mainCol = document.getElementById('cs-summary-main-col');

  if (isDeep && mainCol) {
    // 🧠 RENDER DEEP STUDY INTERFACE (cho mode 'study')
    mainCol.classList.add('cs-result-content');
    mainCol.innerHTML = _renderDeepStudyResultHTML(result, titleLabel);
  } else if (mainCol) {
    mainCol.classList.add('cs-result-content');
    // 📝 STANDARD SUMMARY RENDER (cho mode 'quick')
    const quality = result.quality || { avg_confidence: 0.75, avg_clarity: 7, badge: 'good' };
    const isGood = quality.badge === 'good';
    const mainPoints = result.mainPoints || [];
    const finalSummary = result.finalSummary || '';

    let html = '';

    // Quality Badge Banner
    html += `
      <div class="cs-quality-badge cs-quality-badge--${isGood ? 'good' : 'warn'}">
        <span class="cs-quality-icon">${isGood ? '✅' : '⚠️'}</span>
        <div class="cs-quality-text">
          <div class="cs-quality-label">
            ${isGood ? 'Chất lượng TỐT — AI tự đánh giá đáng tin cậy' : 'Cần kiểm tra lại — Độ chính xác chưa cao'}
          </div>
          <div class="cs-quality-meta">
            Độ tự tin: <b>${Math.round((quality.avg_confidence || 0.8) * 100)}%</b>
            &nbsp;&middot;&nbsp; Độ rõ ràng: <b>${quality.avg_clarity || 8}/10</b>
            &nbsp;&middot;&nbsp; Số đoạn: <b>${result.meta?.chunksCount || 1}</b>
          </div>
        </div>
        ${result.cached ? '<span class="cs-cache-tag">⚡ Cache</span>' : ''}
      </div>`;

    if (result.warning) {
      html += `
        <div class="cs-deep-warning">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span><b>Cảnh báo:</b> ${escapeHtml(result.warning)}</span>
        </div>`;
    }

    if (finalSummary) {
      html += `
        <div class="cs-overview-card">
          <div class="cs-overview-header">
            <b><i class="fa-solid fa-file-circle-check"></i> Bản tóm tắt tổng hợp</b>
            <span class="cs-badge-count">${result.meta?.mode === 'study' ? 'Chi tiết' : 'Nhanh'}</span>
          </div>
          <p class="cs-overview-text">${escapeHtml(finalSummary)}</p>
        </div>`;
    }

    if (mainPoints.length > 0) {
      const chunkSize = 3;
      const sectionTitles = [
        'Khái niệm & Nội dung chính',
        'Các yếu tố & Quy trình quan trọng',
        'Tổng hợp & Ứng dụng thực tế',
        'Nội dung bổ sung'
      ];
      for (let i = 0; i < mainPoints.length; i += chunkSize) {
        const chunk = mainPoints.slice(i, i + chunkSize);
        const secNum = Math.floor(i / chunkSize) + 1;
        html += `
          <div class="cs-section-card">
            <h4>${secNum}. ${sectionTitles[secNum - 1] || `Phần ${secNum}`}</h4>
            <ul>${chunk.map(pt => `<li>${escapeHtml(String(pt))}</li>`).join('')}</ul>
          </div>`;
      }
    }

    mainCol.innerHTML = html;
  }

  // ── RIGHT WIDGETS ──
  const keyPoints = result.key_points || result.mainPoints || [];
  const pitfalls = result.pitfalls || [];
  const keywords = result.keywords || (result.concepts ? result.concepts.map(c => c.name) : []);

  const greenList = document.getElementById('cs-widget-green-list');
  if (greenList) {
    greenList.innerHTML = keyPoints.length > 0
      ? keyPoints.slice(0, 5).map(p => `<li>${escapeHtml(String(p))}</li>`).join('')
      : '<li>Đã tổng hợp toàn bộ nội dung cốt lõi của tài liệu.</li>';
  }

  const pinkList = document.getElementById('cs-widget-pink-list');
  if (pinkList) {
    pinkList.innerHTML = pitfalls.length > 0
      ? pitfalls.map(p => `<li>${escapeHtml(String(p))}</li>`).join('')
      : '<li>Chú ý phân biệt các định nghĩa và công thức dễ nhầm lẫn.</li>';
  }

  const purpleTags = document.getElementById('cs-widget-purple-tags');
  if (purpleTags) {
    purpleTags.innerHTML = keywords.length > 0
      ? keywords.slice(0, 8).map(k => `<span class="cs-pill-tag">${escapeHtml(String(k))}</span>`).join('')
      : '<span class="cs-pill-tag">Giáo trình</span>';
  }

  // ── TAB 2: MINDMAP & DOC ASSISTANT ──
  const mindmapContainer = document.getElementById('cs-mindmap-container');
  if (mindmapContainer && !isQuick) {
    const mindmapData = buildCurriculumMindmapData(result, titleLabel, keyPoints, pitfalls);
    const renderMindmapResult = mindmapData.__renderer || renderStructuredMindmap;
    renderMindmapResult(mindmapContainer, mindmapData);
  }

  function buildCurriculumMindmapData(result, titleLabel, keyPoints, pitfalls) {
    const memory = result.memory_layer || {};
    const chapters = Array.isArray(result.chapters) ? result.chapters : [];
    const concepts = Array.isArray(result.concepts)
      ? result.concepts.map(item => item?.name).filter(Boolean)
      : [];
    const formulas = Array.isArray(result.formulas)
      ? result.formulas.map(item => item?.formula || item?.meaning).filter(Boolean)
      : [];
    const industry = Array.isArray(memory.industry_connection) ? memory.industry_connection : [];
    const mistakes = pitfalls.length ? pitfalls : (memory.common_mistakes || []);
    const processItems = chapters
      .map(chapter => chapter?.title)
      .filter(Boolean)
      .slice(0, 4);
    const fallbackProcess = [...concepts, ...keyPoints]
      .filter(Boolean)
      .slice(0, 4);
    const sourceText = JSON.stringify(result).toLowerCase();
    const isMevalonateTopic = /mevalonate|acetyl-?coa|isoprenoid|hmg-?coa/.test(sourceText);

    if (!isMevalonateTopic) {
      const chapterItems = chapters.slice(0, 6).map(chapter => ({
        title: chapter.title || 'Mục kiến thức',
        details: String(chapter.content || '').split('\n').filter(Boolean).slice(0, 2)
      }));
      return {
        title: titleLabel || 'Nội dung tài liệu',
        sections: [
          { title: 'I. Khái niệm & bản chất', color: '#2563eb', items: concepts.slice(0, 4).map(item => ({ title: item, details: [] })) },
          { title: 'II. Cơ chế / quá trình', color: '#7c3aed', items: chapterItems.length ? chapterItems.slice(0, 3) : fallbackProcess.map(item => ({ title: item, details: [] })) },
          { title: 'III. Thành phần & thông số', color: '#0891b2', items: formulas.slice(0, 4).map(item => ({ title: item, details: [] })) },
          { title: 'IV. Ý nghĩa', color: '#059669', items: (memory.remember?.length ? memory.remember : keyPoints).slice(0, 4).map(item => ({ title: item, details: [] })) },
          { title: 'V. Điểm trọng tâm thi', color: '#d97706', items: mistakes.slice(0, 4).map(item => ({ title: item, details: [] })) },
          { title: 'VI. Ứng dụng', color: '#db2777', items: industry.slice(0, 4).map(item => ({ title: item, details: [] })) }
        ].filter(section => section.items.length),
        __renderer: renderStructuredMindmap
      };
    }

    function escapeMindmapSvgText(value) {
      return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderBiochemicalFlowchart(container, data) {
      if (!container || !Array.isArray(data?.flow) || !data.flow.length) {
        renderStructuredMindmap(container, data);
        return;
      }

      const height = 940;
      const nodeWidth = 210;
      const nodeHeight = 132;
      const gap = 150;
      const startX = 50;
      const y = 116;
      const flow = data.flow;
      const wrapSvgText = (value, maxChars) => {
        const words = String(value || '').split(/([\s-]+)/).filter(Boolean);
        const lines = [];
        let line = '';
        words.forEach(word => {
          if (line && (line.length + word.length > maxChars || /^[\s-]+$/.test(word) && line.length + word.length > maxChars - 2)) {
            lines.push(line.trim());
            line = '';
          }
          line += word;
        });
        if (line.trim()) lines.push(line.trim());
        return lines.length ? lines : [''];
      };
      const svgTextLines = (value, maxChars, x, yPosition, lineHeight, attributes) => (
        wrapSvgText(value, maxChars)
          .slice(0, 3)
          .map((line, lineIndex) => `<tspan x="${x}" dy="${lineIndex ? lineHeight : 0}" ${attributes}>${escapeMindmapSvgText(line)}</tspan>`)
          .join('')
      );
      const width = Math.max(
        1640,
        startX * 2 + flow.length * nodeWidth + Math.max(0, flow.length - 1) * gap
      );
      const appItems = [
        { title: 'Lên men bia / bánh mì', text: 'Acetyl-CoA hỗ trợ sterol và sức bền màng men', color: '#059669' },
        { title: 'Mevalonate / IPP', text: 'Tiền chất cho CoQ10 và hương terpenoid', color: '#db2777' },
        { title: 'Điều khiển NADPH', text: 'Pentose phosphate → tăng lực khử cho mevalonate', color: '#d97706' }
      ];

      let svg = `
        <div class="cs-mindmap-wrapper cs-biochemical-flowchart">
          <div class="cs-mindmap-controls">
            <button type="button" class="cs-mm-btn" id="cs-mm-zoom-in" title="Phóng to"><i class="fa-solid fa-plus"></i></button>
            <button type="button" class="cs-mm-btn" id="cs-mm-zoom-out" title="Thu nhỏ"><i class="fa-solid fa-minus"></i></button>
            <button type="button" class="cs-mm-btn" id="cs-mm-reset" title="Về giữa"><i class="fa-solid fa-house"></i></button>
            <button type="button" class="cs-mm-btn" id="cs-mm-fullscreen" title="Mở toàn màn hình" aria-label="Mở sơ đồ toàn màn hình"><i class="fa-solid fa-expand"></i></button>
          </div>
          <div class="cs-mindmap-canvas-viewport">
            <svg viewBox="0 0 ${width} ${height}" class="cs-mindmap-svg" id="cs-mm-svg" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <filter id="bio-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.14"/></filter>
                <marker id="bio-arrow" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L9,4 z" fill="#475569"/></marker>
                <marker id="bio-arrow-red" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L9,4 z" fill="#dc2626"/></marker>
              </defs>
              <g id="cs-mm-zoom-group">
                <text x="${width / 2}" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#0f172a">${escapeMindmapSvgText(data.title || 'Biochemical pathway')}</text>
                <text x="${width / 2}" y="55" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#64748b">TRỤC CHUYỂN HÓA · ENZYME · COFACTOR · ỨNG DỤNG CNTP</text>
      `;

      flow.forEach((node, index) => {
        const x = startX + index * (nodeWidth + gap);
        const highlight = Boolean(node.highlight);
        const nextX = x + nodeWidth + gap;
        if (index < flow.length - 1) {
          const next = flow[index + 1];
          svg += `
            <line x1="${x + nodeWidth}" y1="${y + 56}" x2="${nextX - 8}" y2="${y + 56}" stroke="${highlight ? '#dc2626' : '#475569'}" stroke-width="${highlight ? 3 : 2.5}" marker-end="url(#${highlight ? 'bio-arrow-red' : 'bio-arrow'})"/>
            <text x="${x + nodeWidth + gap / 2}" y="${y + 18}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="700" fill="${highlight ? '#b91c1c' : '#475569'}">${svgTextLines(next.reaction || 'phản ứng', 25, x + nodeWidth + gap / 2, y + 18, 13, 'text-anchor="middle"')}</text>
            <text x="${x + nodeWidth + gap / 2}" y="${y + 73}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#64748b">${svgTextLines(next.enzyme || '', 28, x + nodeWidth + gap / 2, y + 73, 12, 'text-anchor="middle"')}</text>
          `;
        }
        svg += `
          <g transform="translate(${x}, ${y})" filter="url(#bio-shadow)">
            <rect width="${nodeWidth}" height="${nodeHeight}" rx="14" fill="${highlight ? '#fff7ed' : '#ffffff'}" stroke="${highlight ? '#dc2626' : '#2563eb'}" stroke-width="${highlight ? 3 : 2}"/>
            <circle cx="23" cy="23" r="15" fill="${highlight ? '#dc2626' : '#2563eb'}"/>
            <text x="23" y="28" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#ffffff">${escapeMindmapSvgText(node.step)}</text>
            <text x="48" y="28" font-family="Arial, sans-serif" font-size="12.5" font-weight="700" fill="#0f172a">${svgTextLines(node.title, 19, 48, 28, 15, '')}</text>
            <text x="16" y="75" font-family="Arial, sans-serif" font-size="10.5" fill="#475569">${svgTextLines(node.summary, 27, 16, 75, 13, '')}</text>
            ${highlight ? `<text x="16" y="113" font-family="Arial, sans-serif" font-size="9.5" font-weight="700" fill="#b91c1c">⚠ RATE-LIMITING · 2 NADPH</text>` : ''}
          </g>
        `;
      });

      svg += `
        <text x="50" y="315" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#334155">Nhánh ứng dụng và điều hòa</text>
        <line x1="50" y1="330" x2="${width - 50}" y2="330" stroke="#cbd5e1" stroke-width="1"/>
      `;
      appItems.forEach((item, index) => {
        const x = 50 + index * 520;
        svg += `
          <path d="M ${x + 100} ${y + nodeHeight} C ${x + 100} 260, ${x + 100} 275, ${x + 100} 360" fill="none" stroke="${item.color}" stroke-width="2" stroke-dasharray="6 5"/>
          <g transform="translate(${x}, 370)" filter="url(#bio-shadow)">
            <rect width="430" height="104" rx="14" fill="#ffffff" stroke="${item.color}" stroke-width="2"/>
            <text x="18" y="28" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="${item.color}">${escapeMindmapSvgText(item.title)}</text>
            <text x="18" y="55" font-family="Arial, sans-serif" font-size="12" fill="#475569">${escapeMindmapSvgText(item.text)}</text>
          </g>
        `;
      });
      svg += `
        <g transform="translate(50, 555)">
          <rect width="${width - 100}" height="230" rx="16" fill="#f8fafc" stroke="#cbd5e1"/>
          <text x="22" y="34" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#1e293b">High-yield facts</text>
          <text x="22" y="70" font-family="Arial, sans-serif" font-size="13" fill="#334155">• HMG-CoA reductase là bước giới hạn tốc độ của đường mevalonate.</text>
          <text x="22" y="102" font-family="Arial, sans-serif" font-size="13" fill="#334155">• Phản ứng khử tiêu thụ 2 NADPH và tạo 2 NADP⁺.</text>
          <text x="22" y="134" font-family="Arial, sans-serif" font-size="13" fill="#334155">• Hai bước phosphoryl hóa tiêu thụ ATP; bước tạo IPP giải phóng CO₂.</text>
          <text x="22" y="166" font-family="Arial, sans-serif" font-size="13" fill="#334155">• IPP ⇄ DMAPP là phản ứng đồng phân hóa, không phải cùng một phân tử.</text>
          <text x="22" y="198" font-family="Arial, sans-serif" font-size="13" fill="#334155">• Có thể liên hệ nguồn NADPH từ pentose phosphate với hiệu suất lên men.</text>
        </g>
              </g>
            </svg>
          </div>
        </div>
      `;
      container.innerHTML = svg;
      initMindmapControls(container);
    }

    return {
      title: titleLabel || 'Nội dung tài liệu',
      sections: [
        {
          title: 'I. Nguyên liệu đầu',
          color: '#2563eb',
          items: [
            { title: 'Acetyl-CoA', details: ['Nguồn carbon đầu vào', 'Tham gia phản ứng thiolase'] }
          ]
        },
        {
          title: 'II. Giai đoạn 1: Tạo mevalonate',
          color: '#7c3aed',
          items: [
            { title: 'Acetoacetyl-CoA', details: ['2 Acetyl-CoA → Acetoacetyl-CoA', 'Enzyme: thiolase'] },
            { title: 'HMG-CoA', details: ['+ Acetyl-CoA → HMG-CoA', 'Enzyme: HMG-CoA synthase'] },
            { title: 'Mevalonate', details: ['HMG-CoA → Mevalonate', 'HMG-CoA reductase · 2 NADPH'], highlight: '⚠ BƯỚC GIỚI HẠN TỐC ĐỘ' }
          ]
        },
        {
          title: 'III. Giai đoạn 2: Tạo isoprenoid',
          color: '#0891b2',
          items: [
            { title: '5-Phosphomevalonate', details: ['Mevalonate + ATP → ADP', 'Enzyme: Mevalonate kinase (MVK)'] },
            { title: 'Mevalonate-5-diphosphate', details: ['+ ATP → ADP', 'Enzyme: Phosphomevalonate kinase (PMK)'] },
            { title: 'IPP', details: ['Khử carboxyl: CO₂ thoát', 'Enzyme: Mevalonate-5-diphosphate decarboxylase'] },
            { title: 'IPP ⇄ DMAPP', details: ['Đồng phân hóa thuận nghịch', 'Enzyme: IPP isomerase (IDI)'] }
          ]
        },
        {
          title: 'IV. Sản phẩm cuối',
          color: '#059669',
          items: [
            { title: 'IPP + DMAPP', details: ['Sterol', 'Carotenoid · terpenoid · hợp chất hương'] }
          ]
        },
        {
          title: 'V. Điểm trọng tâm thi',
          color: '#d97706',
          items: [
            { title: 'HMG-CoA reductase', details: ['Bước giới hạn tốc độ'], highlight: 'THI: RATE-LIMITING' },
            { title: '2 NADPH', details: ['Dễ nhầm thành 1 NADPH'], highlight: '⚠ HIGH-YIELD' },
            { title: 'IPP ≠ DMAPP', details: ['Hai đồng phân có vai trò khác nhau'], highlight: 'DỄ NHẦM' },
            { title: 'CO₂', details: ['Bị loại ở bước tạo IPP'], highlight: 'NHỚ BƯỚC NÀY' }
          ]
        },
        {
          title: 'VI. Ứng dụng CNTP',
          color: '#db2777',
          items: [
            { title: 'Lên men bia', details: ['Sterol bảo vệ màng tế bào'] },
            { title: 'Bánh mì', details: ['Acetyl-CoA hỗ trợ hoạt động men'] },
            { title: 'Sterol thực vật', details: ['Ứng dụng trong thực phẩm chức năng'] },
            { title: 'Isoprenoid', details: ['Hương liệu tự nhiên · CoQ10'] }
          ]
        }
      ],
      source: { processItems, fallbackProcess, concepts, formulas, mistakes, industry },
      flow: [
        { step: '1', title: 'Acetyl-CoA', summary: 'Nguồn carbon đầu vào' },
        { step: '2', title: 'Acetoacetyl-CoA', summary: 'Ngưng tụ 2 Acetyl-CoA', reaction: '2 Acetyl-CoA → Acetoacetyl-CoA', enzyme: 'Thiolase · EC 2.3.1.9' },
        { step: '3', title: 'HMG-CoA', summary: 'Bổ sung 1 Acetyl-CoA', reaction: 'Acetoacetyl-CoA + Acetyl-CoA → HMG-CoA', enzyme: 'HMG-CoA synthase · EC 2.3.3.10' },
        { step: '4', title: 'Mevalonate', summary: 'Khử · tiêu thụ 2 NADPH', reaction: 'HMG-CoA + 2 NADPH → Mevalonate + 2 NADP⁺', enzyme: 'HMG-CoA reductase · EC 1.1.1.34', highlight: 'RATE-LIMITING' },
        { step: '5', title: '5-Phosphomevalonate', summary: 'Phosphoryl hóa lần 1 · ATP', reaction: 'Mevalonate + ATP → 5-Phosphomevalonate + ADP', enzyme: 'Mevalonate kinase (MVK) · EC 2.7.1.36' },
        { step: '6', title: 'Mevalonate-5-diphosphate', summary: 'Phosphoryl hóa lần 2 · ATP', reaction: '5-Phosphomevalonate + ATP → Diphosphomevalonate + ADP', enzyme: 'Phosphomevalonate kinase (PMK) · EC 2.7.4.2' },
        { step: '7', title: 'IPP', summary: 'Khử carboxyl · CO₂ thoát', reaction: 'Diphosphomevalonate → IPP + CO₂', enzyme: 'Mevalonate-5-diphosphate decarboxylase · EC 4.1.1.33' },
        { step: '8', title: 'DMAPP', summary: 'Đồng phân hóa thuận nghịch', reaction: 'IPP ⇄ DMAPP', enzyme: 'IPP isomerase (IDI) · EC 5.3.3.2' }
      ],
      __renderer: renderBiochemicalFlowchart
    };
  }

  // ── TAB 3: QUESTIONS (TỰ KIỂM TRA) ──
  const questionsBody = document.getElementById('cs-questions-body');
  if (questionsBody) {
    const qs = result.questions || result.quickQuestions || [];
    if (qs.length > 0) {
      questionsBody.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${qs.map((q, qIdx) => {
            const question = typeof q === 'string' ? q : (q.question || q.text || '');
            const hint = typeof q === 'object' ? (q.hint || q.answer || '') : '';
            return `
            <article class="cs-question-card">
          <div class="cs-question-heading">
            <span class="cs-question-number">Câu ${qIdx + 1}</span>
            <span>${escapeHtml(String(question))}</span>
          </div>
          ${hint ? `<details class="cs-question-hint">
            <summary>Gợi ý tư duy</summary>
            <div>${escapeHtml(String(hint))}</div>
          </details>` : ''}
            </article>`;
          }).join('')}
        </div>`;
    } else {
      questionsBody.innerHTML = '<p style="color:var(--text-muted);font-size:13px;">Chưa có câu hỏi tự kiểm tra cho tài liệu này.</p>';
    }
  }

  // ── TAB 4: SOURCE TEXT ──
  const sourceBody = document.getElementById('cs-source-body');
  if (sourceBody) {
    sourceBody.textContent = _csCurrentSourceText || result.overview || result.finalSummary || 'Không có nguồn văn bản được lưu trữ.';
  }

  // Về tab đầu
  document.getElementById('cs-tab-btn-summary')?.click();
}

function exportSummaryStudyDocument() {
  const state = getSummaryStudyState();
  const activeContent = _summaryStudyRichTextEditor
    ? prepareRichTextDocument(_summaryStudyRichTextEditor)
    : (state.hasEditedHtml ? sanitizeRichTextHtml(state.editedHtml) : '');
  if (!state.hasEditedHtml && !_summaryStudyRichTextEditor) {
    return exportCurriculumSummaryPdf(window._summaryStudyResult, window._summaryStudyTitle || 'Tài liệu ôn tập');
  }
  if (!activeContent) return showToast('Không có nội dung đã lưu để xuất.', 'warning');
  const layout = document.createElement('div');
  layout.innerHTML = activeContent;
  const page = layout.querySelector('.summary-study-page');
  const paperSizes = { A4: [210, 297], Letter: [216, 279], Legal: [216, 356] };
  const paper = paperSizes[page?.dataset.summaryPageSize] || paperSizes.A4;
  const landscape = page?.dataset.summaryPageOrientation === 'landscape';
  const pageWidth = landscape ? paper[1] : paper[0];
  const pageHeight = landscape ? paper[0] : paper[1];
  const pageMargins = ['top', 'right', 'bottom', 'left'].map(side => {
    const amount = Number(page?.dataset[`summaryPageMargin${side[0].toUpperCase()}${side.slice(1)}`]);
    return Number.isInteger(amount) && amount >= 5 && amount <= 50 ? amount : 18;
  });
  const pageGutterValue = Number(page?.dataset.summaryPageGutter);
  const pageGutter = Number.isInteger(pageGutterValue) && pageGutterValue >= 0 && pageGutterValue <= 50
    ? pageGutterValue
    : 0;
  const pageColumns = Math.min(3, Math.max(1, Number(page?.dataset.summaryPageColumns) || 1));
  const pageColumnGap = Number(page?.dataset.summaryPageColumnGap);
  const columnGap = Number.isInteger(pageColumnGap) && pageColumnGap >= 5 && pageColumnGap <= 50 ? pageColumnGap : 10;
  const popup = window.open('', '_blank', 'width=1000,height=800');
  if (!popup) return showToast('Trình duyệt đã chặn cửa sổ xuất. Hãy cho phép popup cho trang này.', 'warning');
  const title = escapeHtml(window._summaryStudyTitle || 'Tài liệu ôn tập');
  popup.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${title}</title>
    <style>
      @page{size:${pageWidth}mm ${pageHeight}mm;margin:${pageMargins[0]}mm ${pageMargins[1]}mm ${pageMargins[2]}mm ${pageMargins[3] + pageGutter}mm}*{box-sizing:border-box}body{font-family:Arial,"Segoe UI",sans-serif;color:#1f2937;font-size:11pt;line-height:1.7}.summary-study-page{width:auto!important;max-width:none!important;min-height:0!important;margin:0!important;padding:0!important;box-shadow:none!important;column-count:${pageColumns};column-gap:${columnGap}mm;column-fill:auto}h1,h2,h3,h4,h5{color:#163b5c;line-height:1.3;break-after:avoid}p,li{orphans:3;widows:3}img{max-width:100%;height:auto}table{width:100%;border-collapse:collapse;break-inside:avoid}th,td{border:1px solid #94a3b8;padding:6px;text-align:left;vertical-align:top}blockquote{border-left:3px solid #168c71;padding:8px 14px;margin:12px 0;color:#334155}pre{white-space:pre-wrap;background:#f1f5f9;padding:10px}a{color:#075985;text-decoration:underline}.summary-study-page-break{break-before:page;page-break-before:always;height:0!important;margin:0!important;border:0!important}.summary-study-page-break span{display:none}.summary-study-figure,.summary-study-chart,.summary-study-diagram{margin:18px auto;text-align:center;break-inside:avoid;page-break-inside:avoid}.summary-study-figure img,.summary-study-chart img,.summary-study-diagram img{display:block;width:100%;max-width:100%;height:auto;margin:0 auto}.summary-study-image-layout--inline{float:none!important;display:inline-block!important;vertical-align:middle;margin:4px 6px!important}.summary-study-image-layout--center{float:none!important;display:block!important;margin:12px auto!important}.summary-study-image-layout--float-left{float:left!important;width:42%!important;max-width:320px!important;margin:4px 18px 10px 0!important}.summary-study-image-layout--float-right{float:right!important;width:42%!important;max-width:320px!important;margin:4px 0 10px 18px!important}figure.summary-study-image-layout--float-left,figure.summary-study-image-layout--float-right{display:block!important;text-align:left!important}.summary-study-figure figcaption,.summary-study-chart figcaption,.summary-study-diagram figcaption{clear:both;margin-top:6px;color:#475569;font-size:10pt;text-align:center}.summary-study-toc{break-inside:avoid}.summary-study-toc li{margin:3px 0}.summary-study-toc-level-2{margin-left:18px}.summary-study-toc-level-3{margin-left:36px}.summary-study-footnote{margin:4px 0 14px;padding:5px 9px;border-left:1px solid #64748b;font-size:9pt;line-height:1.5;break-inside:avoid;page-break-inside:avoid}.summary-study-endnotes{margin-top:24px;padding-top:10px;border-top:1px solid #64748b}.summary-study-endnote{padding:2px 0 5px;break-inside:avoid;page-break-inside:avoid}
    </style></head><body><h1>${title}</h1>${activeContent}<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));</script></body></html>`);
  const printDetails = popup.document.createElement('style');
  printDetails.textContent = '.summary-study-page-number::after{content:counter(page)}.summary-study-text-box{border:1px solid #94a3b8;border-radius:6px;padding:12px 16px;margin:12px 0}.summary-study-shape{margin:18px auto;text-align:center;break-inside:avoid;page-break-inside:avoid}.summary-study-shape img{display:block;width:100%;max-width:640px;height:auto;margin:0 auto}.summary-study-shape.summary-study-image-layout--float-left img,.summary-study-shape.summary-study-image-layout--float-right img{max-width:100%!important}.summary-study-document-header,.summary-study-document-footer{border-bottom:1px solid #cbd5e1;padding:4px 0;color:#52677c;font-size:9pt}.summary-study-document-footer{border-top:1px solid #cbd5e1;border-bottom:0}';
  popup.document.head.append(printDetails);
  const textEffectStyles = popup.document.createElement('style');
  textEffectStyles.textContent = '.summary-study-text-effect--outline{-webkit-text-stroke:1px #2563eb;color:transparent;-webkit-print-color-adjust:exact;print-color-adjust:exact}.summary-study-text-effect--shadow{text-shadow:2px 2px 3px #64748b;-webkit-print-color-adjust:exact;print-color-adjust:exact}.summary-study-text-effect--reflection{display:inline-block;-webkit-box-reflect:below 1px linear-gradient(transparent,rgba(0,0,0,.24));-webkit-print-color-adjust:exact;print-color-adjust:exact}.summary-study-text-effect--glow{text-shadow:0 0 5px #38bdf8,0 0 12px #38bdf8;-webkit-print-color-adjust:exact;print-color-adjust:exact}';
  popup.document.head.append(textEffectStyles);
  popup.document.close();
  popup.focus();
}

async function exportSummaryStudyDocx() {
  const state = getSummaryStudyState();
  const documentBody = document.getElementById('summary-study-document-body');
  const activeContent = _summaryStudyRichTextEditor
    ? prepareRichTextDocument(_summaryStudyRichTextEditor)
    : (state.hasEditedHtml ? sanitizeRichTextHtml(state.editedHtml) : sanitizeRichTextHtml(
      documentBody ? summaryStudyContentWithoutHighlights(documentBody) : ''
    ));
  if (!activeContent) return showToast('Không có nội dung để xuất.', 'warning');

  const title = window._summaryStudyTitle || 'Tài liệu ôn tập';
  try {
    const blob = await exportSummaryHtmlToDocx(activeContent, title);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'tai-lieu-on-tap'}.docx`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    showToast('Đã tạo tệp DOCX.', 'success');
  } catch (error) {
    console.error('[SummaryStudyDocx] Không thể xuất DOCX:', error);
    showToast(error.message || 'Không thể tạo tệp DOCX. Hãy kiểm tra ảnh và thử lại.', 'error', 6500);
  }
}

async function handleSummaryStudyDocxImport(file, input) {
  if (!file || !_summaryStudyRichTextEditor) return;
  const importButton = document.querySelector('[data-summary-editor-action="import-docx"]');
  if (file.size > 20 * 1024 * 1024) {
    showToast('Tệp DOCX vượt quá giới hạn 20 MB.', 'error');
    input.value = '';
    return;
  }
  if (!/\.docx$/i.test(file.name)) {
    showToast('Vui lòng chọn tệp .docx.', 'error');
    input.value = '';
    return;
  }
  if (!window.confirm('Nhập DOCX sẽ thay thế toàn bộ nội dung đang soạn. Trình soạn thảo có thể hoàn tác thao tác này. Tiếp tục?')) {
    input.value = '';
    return;
  }

  const contentBeforeImport = _summaryStudyRichTextEditor.getContent();
  if (importButton) importButton.disabled = true;
  summaryStudySetEditorStatus('Đang nhập DOCX…', 'loading');
  try {
    const { html, warnings } = await importSummaryStudyDocx(file);
    if (_summaryStudyRichTextEditor.getContent() !== contentBeforeImport) {
      throw new Error('Nội dung đã thay đổi trong lúc nhập. Hãy chọn lại tệp để tránh ghi đè chỉnh sửa mới.');
    }
    summaryStudyPushUndo();
    _summaryStudyRichTextEditor.undoManager.transact(() => _summaryStudyRichTextEditor.setContent(html));
    _summaryStudyRichTextEditor.nodeChanged();
    scheduleSummaryStudyEditorSave(_summaryStudyRichTextEditor);
    showToast(
      warnings.length
        ? `Đã nhập DOCX. Mammoth báo ${warnings.length} nội dung/định dạng không thể chuyển đổi.`
        : 'Đã nhập nội dung DOCX vào trình soạn thảo.',
      warnings.length ? 'warning' : 'success',
      warnings.length ? 6500 : 3500
    );
  } catch (error) {
    console.error('[SummaryStudyDocx] Không thể nhập DOCX:', error);
    summaryStudySetEditorStatus('Nhập DOCX thất bại; nội dung chưa thay đổi', 'error');
    showToast(error.message || 'Không thể đọc tệp DOCX. Nội dung hiện tại vẫn được giữ nguyên.', 'error', 6500);
  } finally {
    if (importButton) importButton.disabled = false;
    input.value = '';
  }
}

function exportCurriculumSummaryPdf(result, title) {
  if (!result) {
    showToast('Chưa có nội dung tóm tắt để xuất PDF.', 'warning');
    return;
  }

  const safeTitle = escapeHtml(title || 'Tài liệu học tập');
  const overview = result.overview || result.finalSummary || result.summary || '';
  const chapters = Array.isArray(result.chapters) ? result.chapters : [];
  const concepts = Array.isArray(result.concepts) ? result.concepts : [];
  const mechanisms = Array.isArray(result.mechanisms) ? result.mechanisms : [];
  const domainApps = Array.isArray(result.domain_apps) ? result.domain_apps : [];
  const questions = Array.isArray(result.questions) ? result.questions : [];
  const memory = result.memory_layer || {};
  const remember = Array.isArray(memory.remember) ? memory.remember : [];
  const mistakes = Array.isArray(memory.common_mistakes) ? memory.common_mistakes : [];
  const applications = Array.isArray(memory.industry_connection) ? memory.industry_connection : [];
  const formulaItems = Array.isArray(result.formulas) ? result.formulas : [];
  const logoUrl = new URL('fteca.webp', window.location.href).href;
  const topicText = `${title} ${overview}`.toLowerCase();
  const accent = /kinh tế|marketing|quản trị|tài chính/.test(topicText)
    ? { main: '#b86127', soft: '#fff4e8', line: '#e8c9aa' }
    : /kỹ thuật|tin học|công nghệ/.test(topicText)
    ? { main: '#087568', soft: '#eff8f5', line: '#c8e2dc' }
      : /sinh học|vi sinh|sinh hóa/.test(topicText)
        ? { main: '#7652a8', soft: '#f5f0ff', line: '#d8c8ee' }
        : { main: '#16756b', soft: '#eff8f5', line: '#c8e2dc' };
  const exportDate = new Date().toLocaleDateString('vi-VN');
  const formatPdfText = value => {
    const lines = String(value || '')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);
    let html = '';
    let listItems = [];
    const flushList = () => {
      if (!listItems.length) return;
      html += `<ul>${listItems.join('')}</ul>`;
      listItems = [];
    };
    lines.forEach(line => {
      const cleanLine = line.replace(/^\s*[-_*]{3,}\s*$/, '').trim();
      if (!cleanLine) return;
      const bullet = cleanLine.match(/^(?:[-•*]|\d+[.)])\s+(.+)$/);
      if (bullet) {
        listItems.push(`<li>${formatPdfInline(bullet[1])}</li>`);
        return;
      }
      flushList();
      const heading = cleanLine.match(/^#{1,3}\s+(.+)$/);
      if (heading) {
        html += `<h3>${formatPdfInline(heading[1])}</h3>`;
      } else {
        html += `<p>${formatPdfInline(cleanLine)}</p>`;
      }
    });
    flushList();
    return html;
  };
  const formatPdfInline = value => escapeHtml(String(value || ''))
    .replace(/\*{2}([^*]+)\*{2}/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*{2,}/g, '');
  const getPdfItemText = item => typeof item === 'string'
    ? item
    : (item?.text || item?.title || item?.name || item?.formula || item?.meaning || item?.content || item?.description || '');
  const list = items => items.filter(Boolean).map(item => {
    const text = getPdfItemText(item);
    return text ? `<li>${formatPdfInline(text)}</li>` : '';
  }).filter(Boolean).join('');
  const page = (number, content, extraClass = '') => `
    <section class="pdf-page ${extraClass}">
      <div class="pdf-page-header"><img class="pdf-brand-logo" src="${logoUrl}" alt="FTECA 24"><span>Digital Study Document</span></div>
      <div class="pdf-page-anchor">${String(number).padStart(2, '0')}</div>
      <main>${content}</main>
      <div class="pdf-page-footer"><span>Knowledge for a better future</span><span>${number}</span></div>
    </section>`;

  const splitPdfContent = value => {
    const source = String(value || '')
      .replace(/\r\n?/g, '\n')
      .replace(/^\s*[-_*]{3,}\s*$/gm, '')
      .trim();
    const blocks = source
      .split(/\n\s*\n/)
      .map(block => block.trim())
      .filter(Boolean);
    const chunks = [];
    let chunk = [];
    let length = 0;
    const addBlock = block => {
      const nextLength = length + block.length + 2;
      if (chunk.length && nextLength > 1300) {
        chunks.push(chunk.join('\n'));
        chunk = [];
        length = 0;
      }
      chunk.push(block);
      length += block.length + 2;
    };
    blocks.forEach(block => {
      if (block.length <= 1500) {
        addBlock(block);
        return;
      }
      block.split(/(?<=[.!?。！？])\s+/).forEach(sentence => addBlock(sentence));
    });
    if (chunk.length) chunks.push(chunk.join('\n'));
    for (let index = 0; index < chunks.length - 1;) {
      if (chunks[index].length < 260) {
        chunks[index] += `\n\n${chunks[index + 1]}`;
        chunks.splice(index + 1, 1);
      } else {
        index += 1;
      }
    }
    return chunks.length ? chunks : [''];
  };
  const chapterChunks = chapters.flatMap(chapter => splitPdfContent(chapter.summary || chapter.content || ''));
  const chapterPages = chapters.length
    ? chapters.flatMap((chapter, index) => {
      const chapterTitle = chapter.title || `Chủ đề ${index + 1}`;
      const chunks = splitPdfContent(chapter.summary || chapter.content || '');
      const chapterApplications = Array.isArray(chapter.applications) ? chapter.applications : [];
      const chapterApplicationItems = chapterApplications.filter(item => getPdfItemText(item));
      const previousPageCount = chapters
        .slice(0, index)
        .reduce((total, item) => total + splitPdfContent(item.summary || item.content || '').length, 0);
      return chunks.map((chapterContent, chunkIndex) => page(3 + previousPageCount + chunkIndex, `
        <div class="pdf-kicker">PHẦN ${String(index + 1).padStart(2, '0')}</div>
        <h1>${escapeHtml(String(chapterTitle))}${chunks.length > 1 ? ` <small>(${chunkIndex + 1}/${chunks.length})</small>` : ''}</h1>
        <div class="pdf-rule"></div>
        <div class="pdf-body">${formatPdfText(chapterContent)}</div>
        ${chunkIndex === chunks.length - 1 && chapterApplicationItems.length ? `<section class="pdf-card"><h2>Ứng dụng của phần này</h2><ul>${list(chapterApplicationItems)}</ul></section>` : ''}
      `));
    }).join('')
    : page(4, `<div class="pdf-kicker">NỘI DUNG</div><h1>Nội dung tóm tắt</h1><div class="pdf-body">${formatPdfText(overview)}</div>`);

  const chapterPageCount = chapterChunks.length || 1;
  const conceptDetails = concepts.map(concept => {
    const name = concept.name || concept.title || '';
    const definition = concept.definition || '';
    const facts = Array.isArray(concept.key_facts) ? concept.key_facts : [];
    const application = concept.applications || '';
    if (!name && !definition && !facts.length && !application) return '';
    return `<section class="pdf-card"><h2>${formatPdfInline(name || 'Khái niệm')}</h2>${definition ? `<p class="pdf-body">${formatPdfInline(definition)}</p>` : ''}${facts.length ? `<ul>${list(facts)}</ul>` : ''}${application ? `<p class="pdf-caption"><strong>Ứng dụng:</strong> ${formatPdfInline(application)}</p>` : ''}</section>`;
  }).join('');
  const supplementalBlocks = [
    concepts.length ? {
      title: 'Khái niệm cốt lõi',
      kicker: 'CORE CONCEPTS',
      items: conceptDetails
    } : null,
    mechanisms.length ? {
      title: 'Cơ chế và quy trình',
      kicker: 'MECHANISMS',
      items: mechanisms.map(item => {
        const name = item.name || 'Cơ chế';
        const steps = Array.isArray(item.steps) ? item.steps : [];
        return `<h2>${formatPdfInline(name)}</h2>${steps.length ? `<ol>${steps.map(step => `<li>${formatPdfInline(step)}</li>`).join('')}</ol>` : ''}`;
      }).join('')
    } : null,
    domainApps.length ? {
      title: 'Mở rộng và ứng dụng theo lĩnh vực',
      kicker: 'DOMAIN APPLICATIONS',
      items: domainApps.map(item => `<div class="pdf-card"><div class="pdf-memory-label">${formatPdfInline(item.expansion_type || 'APPLICATION')}</div><p class="pdf-body">${formatPdfInline(item.content || item.source_fact_summary)}</p></div>`).join('')
    } : null
  ].filter(Boolean);
  const supplementalPages = supplementalBlocks.flatMap(block => {
    const chunks = splitPdfContent(block.items.replace(/<[^>]+>/g, ' '));
    return chunks.map((chunk, index) => ({ ...block, content: chunk, index, count: chunks.length }));
  });
  const supplementalPageStart = 3 + chapterPageCount;
  const supplementalPageHtml = supplementalPages.map((block, index) => page(
    supplementalPageStart + index,
    `<div class="pdf-kicker">${block.kicker}${block.count > 1 ? ` · ${block.index + 1}/${block.count}` : ''}</div><h1>${escapeHtml(block.title)}</h1><div class="pdf-rule"></div><div class="pdf-body">${formatPdfText(block.content)}</div>`
  )).join('');
  const supplementalPageCount = supplementalPages.length;
  const comparisons = Array.isArray(result.comparisons) ? result.comparisons : [];
  const comparisonRowChunks = rows => {
    const chunks = [];
    let chunk = [];
    let length = 0;
    rows.filter(Boolean).forEach(row => {
      const rowLength = Object.values(row).join(' ').length + 40;
      if (chunk.length && length + rowLength > 900) {
        chunks.push(chunk);
        chunk = [];
        length = 0;
      }
      chunk.push(row);
      length += rowLength;
    });
    if (chunk.length) chunks.push(chunk);
    return chunks.length ? chunks : [[]];
  };
  const comparisonPages = comparisons.flatMap((comparison, comparisonIndex) =>
    comparisonRowChunks(comparison.rows || []).map((rows, chunkIndex) => ({
      title: comparison.title || `Nhóm khái niệm ${comparisonIndex + 1}`,
      rows,
      chunkIndex,
      chunkCount: comparisonRowChunks(comparison.rows || []).length
    }))
  );
  const comparisonPageCount = comparisonPages.length;
  const comparisonPageStart = supplementalPageStart + supplementalPageCount;
  const memoryPage = comparisonPageStart + comparisonPageCount;
  const comparisonTocEntries = comparisonPageCount
    ? comparisonPages.map((comparison, index) => `<li><span>03 · So sánh${comparisonPages.length > 1 ? ` ${index + 1}` : ''}</span><span>${String(comparisonPageStart + index).padStart(2, '0')}</span></li>`).join('')
    : '';
  const supplementalTocEntries = supplementalPages.map((block, index) => `<li><span>${block.kicker === 'MECHANISMS' ? '03' : '04'} · ${escapeHtml(block.title)}${block.count > 1 ? ` ${block.index + 1}` : ''}</span><span>${String(supplementalPageStart + index).padStart(2, '0')}</span></li>`).join('');
  const formulasBlock = formulaItems.length
    ? `<section class="pdf-card"><h2>Công thức và điểm kỹ thuật</h2><ul>${list(formulaItems)}</ul></section>` : '';
  const splitListItems = (items, maxLength = 780) => {
    const chunks = [];
    let chunk = [];
    let length = 0;
    items.filter(Boolean).forEach(item => {
      const text = typeof item === 'string'
        ? item
        : (item.title || item.name || item.formula || item.meaning || item.content || '');
      const nextLength = length + String(text).length + 20;
      if (chunk.length && nextLength > maxLength) {
        chunks.push(chunk);
        chunk = [];
        length = 0;
      }
      chunk.push(item);
      length += String(text).length + 20;
    });
    if (chunk.length) chunks.push(chunk);
    return chunks.length ? chunks : [[]];
  };
  const applicationChunks = splitListItems(applications);
  const memoryPageCount = 1 + (applications.length ? applicationChunks.length : 0);
  const memoryPages = [
    page(memoryPage, `<div class="pdf-kicker">MEMORY LAYER</div><h1>Ghi nhớ nhanh — Hiểu sâu — Dễ áp dụng</h1><div class="pdf-grid"><div class="pdf-note pdf-memory"><div class="pdf-memory-label">${String(remember.length).padStart(2, '0')} KEY POINTS</div><h2>Ý cốt lõi cần nhớ</h2><ul>${list(remember)}</ul></div><div class="pdf-note pdf-warning pdf-memory"><div class="pdf-memory-label">${String(mistakes.length).padStart(2, '0')} THINGS TO AVOID</div><h2>Cảnh báo lỗi nhầm</h2><ul>${list(mistakes)}</ul></div></div>${formulasBlock}`)
  ];
  const comparisonPageHtml = comparisonPages.map((comparison, index) => {
    const pageNumber = comparisonPageStart + index;
    const continuation = comparison.chunkCount > 1 ? ` <small>(${comparison.chunkIndex + 1}/${comparison.chunkCount})</small>` : '';
    const rows = comparison.rows.map(row => `
      <tr>
        <td>${formatPdfInline(row.concept)}</td>
        <td>${formatPdfInline(row.essence)}</td>
        <td>${formatPdfInline(row.diff)}</td>
        <td>${formatPdfInline(row.when)}</td>
      </tr>`).join('');
    return page(pageNumber, `<div class="pdf-kicker">COMPARISON</div><h1>Bảng so sánh &amp; phân biệt${continuation}</h1><div class="pdf-rule"></div><h2 class="pdf-comparison-title">${formatPdfInline(comparison.title)}</h2><div class="pdf-comparison-wrap"><table class="pdf-comparison"><thead><tr><th>Khái niệm</th><th>Bản chất</th><th>Điểm khác biệt</th><th>Khi nào dùng</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  }).join('');
  if (applications.length) {
    applicationChunks.forEach((items, index) => {
      const pageNumber = memoryPage + 1 + index;
      memoryPages.push(page(pageNumber, `<div class="pdf-kicker">MEMORY LAYER${applicationChunks.length > 1 ? ` · ${index + 1}/${applicationChunks.length}` : ''}</div><h1>Liên hệ thực tế</h1><section class="pdf-card pdf-memory"><div class="pdf-memory-label">${String(applications.length).padStart(2, '0')} REAL-WORLD LINKS</div><ul>${list(items)}</ul></section>`));
    });
  }
  const reviewPage = memoryPage + memoryPageCount;
  const mindmapPageNumber = reviewPage + 1;
  const backPage = mindmapPageNumber + 1;
  const currentMindmapSvg = document.querySelector('#cs-mindmap-container #cs-mm-svg');
  const mindmapSvg = currentMindmapSvg
    ? currentMindmapSvg.outerHTML
      .replace(/\s(width|height)="[^"]*"/g, '')
      .replace('<svg ', '<svg preserveAspectRatio="xMidYMid meet" ')
    : '<div class="pdf-mindmap-empty">Sơ đồ tư duy chưa được tạo cho tài liệu này.</div>';
  const popup = window.open('', '_blank', 'width=1100,height=800');
  if (!popup) {
    showToast('Trình duyệt đã chặn cửa sổ xuất PDF. Hãy cho phép popup cho trang này.', 'warning');
    return;
  }
  popup.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${safeTitle}</title>
    <style>
      @page{size:A4;margin:0}@page landscape{size:A4 landscape;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#e9eeed;color:#263d3b;font-family:Arial,"Segoe UI",sans-serif}
      .pdf-page{position:relative;width:210mm;height:297mm;margin:12mm auto;background:#fff;overflow:hidden;padding:22mm 20mm 18mm;page-break-after:always}
      .pdf-page:before{content:"";position:absolute;inset:0;border:1px solid ${accent.line};pointer-events:none}.pdf-page-anchor{position:absolute;right:20mm;top:31mm;color:${accent.line};font-size:30px;font-weight:800;letter-spacing:-2px;line-height:1}
      .pdf-page-header{position:absolute;top:10mm;left:20mm;right:20mm;display:flex;align-items:center;justify-content:space-between;color:${accent.main};font-size:9pt;border-bottom:1px solid ${accent.line};padding-bottom:4mm;letter-spacing:.2px}.pdf-brand-logo{width:25mm;height:auto;max-height:8mm;object-fit:contain;object-position:left center;filter:grayscale(1) opacity(.28)}
      .pdf-page-footer{position:absolute;bottom:9mm;left:20mm;right:20mm;display:flex;justify-content:space-between;color:#82918f;font-size:9pt;border-top:1px solid #e1e8e6;padding-top:3mm}
      .pdf-cover,.pdf-back{background:#fff}.pdf-cover:after,.pdf-back:after{content:"";position:absolute;width:45mm;height:45mm;right:18mm;top:22mm;border:1px solid ${accent.line};border-radius:50%;box-shadow:0 0 0 10mm ${accent.soft},0 0 0 20mm #fafcfb}
      .pdf-cover main,.pdf-back main{position:relative;z-index:1;height:100%;display:flex;flex-direction:column;justify-content:center}
      .pdf-logo{width:48mm;height:auto;max-height:18mm;object-fit:contain;object-position:left center}
      .pdf-cover h1{font-size:32pt;line-height:1.12;max-width:155mm;margin:25mm 0 8mm;color:#203b39}.pdf-cover .pdf-subtitle{font-size:15pt;color:#60716e;max-width:145mm}.pdf-page h1 small{font-size:10pt;font-weight:400;color:#82918f}
      .pdf-pill{display:inline-block;border:1px solid ${accent.main};border-radius:2px;padding:3mm 6mm;color:${accent.main};font-size:9.5pt;font-weight:700;width:max-content;margin-top:12mm;letter-spacing:.8px}
      .pdf-cover .pdf-page-footer,.pdf-back .pdf-page-footer{z-index:2}.pdf-back main{align-items:center;text-align:center}.pdf-back h1{font-size:25px;color:#203b39}.pdf-back p{color:#60716e}
      .pdf-kicker{font-size:10pt;letter-spacing:1.4px;color:${accent.main};font-weight:800;margin-bottom:3mm}.pdf-page h1{font-size:24pt;line-height:1.15;font-weight:700;margin:0 0 4mm;color:#203b39}.pdf-page h2{font-size:18pt;line-height:1.2;font-weight:600;color:${accent.main};margin:0 0 4mm}.pdf-rule{height:2px;width:22mm;background:${accent.main};margin-bottom:5mm}.pdf-body{font-size:12pt;line-height:1.65;font-weight:400;color:#405553;overflow-wrap:anywhere;text-align:justify}.pdf-body p{margin:0 0 4mm;text-align:justify}.pdf-body h3{font-size:14pt;line-height:1.25;font-weight:600;letter-spacing:-.1px;color:#203b39;margin:6mm 0 3mm;padding-left:4mm;border-left:2px solid ${accent.main};text-align:left}.pdf-body h3:first-child{margin-top:3mm}.pdf-body ul{margin:2mm 0 5mm;padding-left:6mm}.pdf-body li{margin:1.5mm 0;text-align:justify}.pdf-body strong{font-weight:700}.pdf-body code{font-family:Consolas,monospace;font-size:13pt;background:#f1f4f3;padding:1px 3px}.pdf-card{border:1px solid ${accent.line};border-radius:2mm;padding:6mm;margin:7mm 0;background:${accent.soft}}.pdf-card ul,.pdf-toc{margin:0;padding-left:6mm}.pdf-card li,.pdf-toc li{font-size:12pt;line-height:1.55;margin:2mm 0}.pdf-grid{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.pdf-note{border-top:2px solid ${accent.main};background:${accent.soft};padding:5mm;font-size:12pt;line-height:1.55}.pdf-warning{border-top-color:#c66e43;background:#fff8f2}.pdf-memory{border-top:3px solid ${accent.main};padding-top:5mm}.pdf-memory-label{font-size:9.5pt;letter-spacing:1.3px;color:${accent.main};font-weight:800;margin-bottom:2mm}.pdf-metadata{font-size:8.5pt;color:#82918f}.pdf-caption{font-size:10pt;color:#60716e}.pdf-toc li{display:flex;justify-content:space-between;border-bottom:1px dotted #b8c7c3;padding-bottom:2mm}
      .pdf-mindmap-page{page:landscape;width:297mm;height:210mm;padding:16mm 14mm 14mm}.pdf-mindmap-page .pdf-page-header{left:14mm;right:14mm}.pdf-mindmap-page .pdf-page-footer{left:14mm;right:14mm}.pdf-mindmap-page .pdf-page-anchor{right:14mm;top:25mm}.pdf-mindmap-title{font-size:18pt;font-weight:700;color:#203b39;margin:0 0 3mm}.pdf-mindmap-shell{height:166mm;width:269mm;display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid ${accent.line};background:#f8fbfa}.pdf-mindmap-shell svg{display:block;width:100%;height:100%;min-width:0!important;min-height:0!important}.pdf-mindmap-empty{font-size:12pt;color:#60716e}
      .pdf-comparison-title{font-size:14pt!important;color:${accent.main}!important;margin:0 0 4mm!important}.pdf-comparison-wrap{border:1px solid ${accent.line};border-radius:2mm;overflow:hidden}.pdf-comparison{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11.5pt;line-height:1.4}.pdf-comparison th{padding:3mm 3mm;text-align:left;background:${accent.soft};color:${accent.main};font-size:9.5pt}.pdf-comparison td{padding:3mm;vertical-align:top;border-top:1px solid ${accent.line};color:#405553;overflow-wrap:anywhere}.pdf-comparison tbody tr:nth-child(odd){background:${accent.soft}}.pdf-comparison td:first-child{width:19%;font-weight:700;color:${accent.main}}.pdf-comparison td:nth-child(2){width:27%}.pdf-comparison td:nth-child(3){width:31%;color:${accent.main}}.pdf-comparison td:nth-child(4){width:23%;color:#176b91}
      @media print{html,body{background:#fff}.pdf-page{margin:0;box-shadow:none}.pdf-page:not(.pdf-cover):not(.pdf-back){page-break-after:always}}
    </style></head><body>
    ${page(1, `<img class="pdf-logo" src="${logoUrl}" alt="FTECA 24"><div class="pdf-pill">TÓM TẮT KIẾN THỨC</div><h1>${safeTitle}</h1><p class="pdf-subtitle">Digital Study Document · Tài liệu học tập được hệ thống hóa.</p><p class="pdf-metadata">${exportDate}</p>`, 'pdf-cover')}
    ${page(2, `<div class="pdf-kicker">CONTENTS</div><h1>Mục lục</h1><div class="pdf-rule"></div><ol class="pdf-toc"><li><span>01 · Tổng quan</span><span>03</span></li><li><span>02 · Kiến thức trọng tâm</span><span>04</span></li>${supplementalTocEntries}${comparisonTocEntries}<li><span>05 · Memory Layer</span><span>${String(memoryPage).padStart(2, '0')}</span></li><li><span>06 · Ôn tập nhanh</span><span>${String(reviewPage).padStart(2, '0')}</span></li><li><span>07 · Sơ đồ tư duy</span><span>${String(mindmapPageNumber).padStart(2, '0')}</span></li><li><span>08 · Bìa sau</span><span>${String(backPage).padStart(2, '0')}</span></li></ol>`, 'pdf-toc-page')}
    ${page(3, `<div class="pdf-kicker">01 · TỔNG QUAN</div><h1>Tổng quan</h1><div class="pdf-rule"></div><div class="pdf-body">${formatPdfText(overview)}</div>`)}
    ${chapterPages}
    ${supplementalPageHtml}
    ${comparisonPageHtml}
    ${memoryPages.join('')}
    ${page(reviewPage, `<div class="pdf-kicker">REVIEW</div><h1>Ôn tập nhanh</h1><div class="pdf-rule"></div><div class="pdf-note"><h2>Checklist trước khi làm bài</h2><ul>${list(remember.length ? remember : concepts)}</ul></div>${questions.length ? `<section class="pdf-card"><h2>Câu hỏi tự kiểm tra</h2><ol>${questions.map(question => `<li>${formatPdfInline(question)}</li>`).join('')}</ol></section>` : ''}<p class="pdf-body">Hãy dùng tài liệu này như một bản ôn tập nhanh, sau đó quay lại nguồn tài liệu gốc để kiểm tra các chi tiết chuyên sâu.</p>`)}
    ${page(mindmapPageNumber, `<div class="pdf-kicker">VISUAL SUMMARY</div><h1 class="pdf-mindmap-title">Sơ đồ tư duy</h1><div class="pdf-mindmap-shell">${mindmapSvg}</div>`, 'pdf-mindmap-page')}
    ${page(backPage, `<img class="pdf-logo" src="${logoUrl}" alt="FTECA 24"><h1>KNOWLEDGE MADE CLEAR.<br>PROGRESS MADE POSSIBLE.</h1><div class="pdf-rule"></div><p class="pdf-body">Generated by<br><strong>FTECA Study Document</strong></p>`, 'pdf-back')}
    </body></html>`);
  popup.document.close();
  popup.focus();
  setTimeout(() => popup.print(), 450);
}

// ─ Alias cho backward compat ───────────────────────────────────────
function renderCurriculumSummaryResult(result, titleLabel) {
  renderCurriculumSummaryResultV2(result, titleLabel);
}

// ─ History v2 ─────────────────────────────────────────────────────
function createSummaryShareId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readCurriculumSummaryHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CS_HISTORY_KEY) || '[]');
    if (!Array.isArray(parsed)) throw new Error('Summary history is not an array');
    let migrated = false;
    const history = parsed.map(entry => {
      if (entry.summaryId) return entry;
      migrated = true;
      return { ...entry, summaryId: createSummaryShareId() };
    });
    if (migrated) localStorage.setItem(CS_HISTORY_KEY, JSON.stringify(history));
    return history;
  } catch (error) {
    console.error('[CurriculumSummary] Không thể đọc lịch sử tóm tắt:', error);
    return [];
  }
}

function saveCurriculumSummaryHistory(history) {
  localStorage.setItem(CS_HISTORY_KEY, JSON.stringify(history));
}

async function callSummaryShareApi(method, body = {}, shareId = '') {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    const token = await AuthModule.getIdToken();
    if (!token) throw new Error('authentication-required');
    headers.Authorization = `Bearer ${token}`;
    headers['Content-Type'] = 'application/json';
  }
  const url = new URL('/api/summary-share', location.origin);
  if (method === 'GET') url.searchParams.set('id', shareId);
  const response = await fetch(url, {
    method,
    headers,
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
    cache: 'no-store'
  });
  let payload;
  try { payload = await response.json(); } catch { throw new Error(`summary-share-invalid-response-${response.status}`); }
  if (!response.ok || !payload.ok) {
    const error = new Error(payload.reason || `summary-share-${response.status}`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function shareCurrentCurriculumSummary() {
  const title = document.getElementById('cs-active-doc-title')?.textContent?.trim() || window._summaryStudyTitle || 'Bản tóm tắt';
  const result = _csCurrentResult || window._summaryStudyResult;
  if (!result) return showToast('Chưa có bản tóm tắt để chia sẻ.', 'info');
  const documentState = !_summaryStudyReadOnly && window._summaryStudyTitle === title
    ? getSummaryStudyState(title)
    : null;
  const documentHtml = !_summaryStudyReadOnly && window._summaryStudyTitle === title
    ? (_summaryStudyRichTextEditor
      ? prepareRichTextDocument(_summaryStudyRichTextEditor)
      : documentState?.hasEditedHtml ? sanitizeRichTextHtml(documentState.editedHtml) : null)
    : null;
  if (!_csCurrentSummaryId) {
    const history = readCurriculumSummaryHistory();
    const matching = history.find(entry => entry.result === result || (entry.title === title && entry.mode === _csMode));
    _csCurrentSummaryId = matching?.summaryId || '';
  }
  if (!_csCurrentSummaryId) {
    _csCurrentSummaryId = createSummaryShareId();
    const history = readCurriculumSummaryHistory();
    history.unshift({ summaryId: _csCurrentSummaryId, title, mode: _csMode, result, savedAt: new Date().toISOString() });
    saveCurriculumSummaryHistory(history.slice(0, CS_MAX_HISTORY));
    renderCurriculumSummaryHistory();
  }

  const button = document.getElementById('cs-btn-share-summary');
  if (button) button.disabled = true;
  try {
    await callSummaryShareApi('POST', { shareId: _csCurrentSummaryId, title, result, documentHtml });
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('page', 'summary-study');
    url.searchParams.set('share-summary', _csCurrentSummaryId);
    const history = readCurriculumSummaryHistory();
    const entry = history.find(item => item.summaryId === _csCurrentSummaryId);
    if (entry) {
      entry.shareUrl = url.href;
      entry.sharedAt = new Date().toISOString();
      saveCurriculumSummaryHistory(history);
      renderCurriculumSummaryHistory();
    }
    if (navigator.share) {
      await navigator.share({ title: `${title} — FTECA 24`, text: `Bản tóm tắt: ${title}`, url: url.href });
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url.href);
      showToast('Đã tạo và sao chép URL riêng cho bản tóm tắt.', 'success');
    } else {
      throw new Error('clipboard-unavailable');
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
    console.error('[CurriculumSummary] Không thể chia sẻ bản tóm tắt:', error);
    if (error.message === 'authentication-required') {
      showToast('Bạn cần đăng nhập để tạo liên kết chia sẻ.', 'error');
    } else if (error.status === 503) {
      showToast('Vercel chưa cấu hình FIREBASE_SERVICE_ACCOUNT_JSON. Thêm biến này trong Project Settings → Environment Variables rồi deploy lại.', 'error', 6500);
    } else {
      showToast('Không thể tạo URL chia sẻ. Vui lòng thử lại.', 'error');
    }
  } finally {
    if (button) button.disabled = false;
  }
}

async function deleteSharedSummaryEntries(entries) {
  const ids = [...new Set(entries.filter(entry => entry.shareUrl).map(entry => entry.summaryId).filter(Boolean))];
  if (!ids.length) return;
  await callSummaryShareApi('DELETE', { sourceIds: ids });
}

async function deleteCurriculumHistoryEntries(entries) {
  await deleteSharedSummaryEntries(entries);
  localStorage.removeItem(CS_HISTORY_KEY);
  if (_csCurrentSummaryId && entries.some(entry => entry.summaryId === _csCurrentSummaryId)) {
    _csCurrentSummaryId = '';
    _csCurrentResult = null;
  }
}

async function csDeleteHistoryEntry(summaryId) {
  const history = readCurriculumSummaryHistory();
  const entry = history.find(item => item.summaryId === summaryId);
  if (!entry) return;
  if (!confirm(`Xóa bản tóm tắt “${entry.title || 'Tài liệu'}” và vô hiệu hóa URL chia sẻ của nó?`)) return;
  try {
    await deleteSharedSummaryEntries([entry]);
    saveCurriculumSummaryHistory(history.filter(item => item.summaryId !== summaryId));
    if (_csCurrentSummaryId === summaryId) {
      _csCurrentSummaryId = '';
      _csCurrentResult = null;
    }
    renderCurriculumSummaryHistory();
    showToast('Đã xóa bản tóm tắt và URL chia sẻ tương ứng.', 'success');
  } catch (error) {
    console.error('[CurriculumSummary] Không thể xóa bản tóm tắt:', error);
    showToast(error.message === 'authentication-required'
      ? 'Đăng nhập đúng tài khoản đã tạo URL để xóa bản tóm tắt này.'
      : 'Không thể vô hiệu hóa URL chia sẻ. Bản tóm tắt chưa bị xóa.', 'error');
  }
}
window.csDeleteHistoryEntry = csDeleteHistoryEntry;

function csv2SaveHistory(entry) {
  try {
    const history = readCurriculumSummaryHistory();
    const savedEntry = { ...entry, summaryId: createSummaryShareId(), savedAt: new Date().toISOString() };
    history.unshift(savedEntry);
    while (history.length > CS_MAX_HISTORY) {
      const removableIndex = history.findLastIndex(item => !item.shareUrl);
      if (removableIndex < 0) break;
      history.splice(removableIndex, 1);
    }
    localStorage.setItem(CS_HISTORY_KEY, JSON.stringify(history));
    renderCurriculumSummaryHistory();
    return savedEntry.summaryId;
  } catch (e) {
    console.warn('[CurriculumSummary v2] Không lưu được lịch sử:', e);
    return '';
  }
}

function renderCurriculumSummaryHistory() {
  const list = document.getElementById('curriculum-history-list');
  if (!list) return;

  const history = readCurriculumSummaryHistory();

  if (!history.length) {
    // Render seed documents matching the reference design screenshot when history is empty
    const seedDocs = [
      { title: 'Công nghệ thực phẩm - Chương 3', fmt: 'PDF', time: '2 ngày trước', icon: 'fa-file-pdf', color: '#ef4444' },
      { title: 'Tự động hóa trong sản xuất thực phẩm', fmt: 'PDF', time: '4 ngày trước', icon: 'fa-file-pdf', color: '#ef4444' },
      { title: 'Vi sinh vật thực phẩm', fmt: 'DOCX', time: '6 ngày trước', icon: 'fa-file-word', color: '#2563eb' }
    ];

    list.innerHTML = seedDocs.map(doc => `
      <div class="curriculum-history-item" onclick="csLoadSeedDoc('${escapeHtml(doc.title)}')">
        <div class="curriculum-history-item-icon">
          <i class="fa-solid ${doc.icon}" style="color:${doc.color};"></i>
        </div>
        <div class="curriculum-history-item-body">
          <div class="curriculum-history-item-title" title="${escapeHtml(doc.title)}">${escapeHtml(doc.title)}</div>
          <div class="curriculum-history-item-meta">${doc.fmt} · ${doc.time}</div>
        </div>
        <div class="curriculum-history-item-more">
          <i class="fa-solid fa-ellipsis"></i>
        </div>
      </div>
    `).join('');
    return;
  }

  const modeLabels = { quick: 'Nhanh', study: 'Chi tiết' };
  list.innerHTML = history.map((entry, idx) => {
    const date = entry.savedAt ? new Date(entry.savedAt).toLocaleDateString('vi-VN') : '';
    const isDocx = (entry.title || '').toLowerCase().endsWith('.docx');
    const iconClass = isDocx ? 'fa-file-word' : 'fa-file-pdf';
    const iconColor = isDocx ? '#2563eb' : '#ef4444';
    const fmt = isDocx ? 'DOCX' : 'PDF';

    return `<div class="curriculum-history-item" onclick="csLoadHistoryEntry(${idx})">
      <div class="curriculum-history-item-icon">
        <i class="fa-solid ${iconClass}" style="color:${iconColor};"></i>
      </div>
      <div class="curriculum-history-item-body">
        <div class="curriculum-history-item-title" title="${escapeHtml(entry.title)}">${escapeHtml(entry.title)}</div>
        <div class="curriculum-history-item-meta">${fmt} · ${date || 'Gần đây'}${entry.shareUrl ? ' · <i class="fa-solid fa-link" title="Có URL chia sẻ"></i>' : ''}</div>
      </div>
      <button type="button" class="curriculum-history-item-delete" aria-label="Xóa bản tóm tắt ${escapeHtml(entry.title)}" title="Xóa bản tóm tắt và URL chia sẻ" onclick="event.stopPropagation(); csDeleteHistoryEntry('${entry.summaryId}')"><i class="fa-solid fa-trash-can"></i></button>
    </div>`;
  }).join('');
}

function csLoadSeedDoc(title) {
  const titleInput = document.getElementById('curriculum-doc-title');
  if (titleInput) titleInput.value = title;
  const textarea = document.getElementById('curriculum-text-input');
  if (textarea && !textarea.value.trim()) {
    textarea.value = `Nội dung tài liệu học tập: ${title}\nTổng quan về các khái niệm cốt lõi, quy trình công nghệ và kiến thức quan trọng...`;
    textarea.dispatchEvent(new Event('input'));
  }
  showToast(`Đã chọn tài liệu: ${title}`, 'info');
}

window.csLoadSeedDoc = csLoadSeedDoc;
window.csUpdateProgress = _csUpdateProgress;

function csLoadHistoryEntry(index) {
  const history = readCurriculumSummaryHistory();
  const entry = history[index];
  if (!entry) return;

  _csCurrentSummaryId = entry.summaryId;
  _csCurrentResult = entry.result;
  _csMode = entry.mode;
  _csCurrentSourceText = '';

  document.querySelectorAll('[data-cs-mode]').forEach(b => b.classList.toggle('active', b.dataset.csMode === _csMode));
  const titleInput = document.getElementById('curriculum-doc-title');
  if (titleInput) titleInput.value = entry.title;

  renderCurriculumSummaryResultV2(entry.result, entry.title);
  showToast(`Đã tải: ${entry.title}`, 'info');
}

window.initCurriculumSummaryPage = initCurriculumSummaryPage;
window.csLoadHistoryEntry = csLoadHistoryEntry;

/* ═══════════════════════════════════════════════════════════════════
   NOTIFICATIONS PAGE FUNCTIONS
   ═══════════════════════════════════════════════════════════════════ */

const NotificationCenterState = { filter: 'all', selectedId: null };
let notifLastRenderedState = { filter: null, listKey: null, detailKey: null };
// Thư/Thông báo giữ bộ ảnh cũ. Trang nâng cấp dùng bộ ảnh riêng trong Downloads đã đưa vào project.
const NOTIFICATION_CHARACTER_ASSETS = {
  male: 'notification-character-1.webp',
  female: 'notification-character-2.webp'
};
const UPGRADE_CHARACTER_ASSETS = {
  male: 'upgrade-character-male.webp',
  female: 'upgrade-character-female.webp'
};
function studySpaceCharacterAsset() {
  return notificationCharacterGender === 'male'
    ? 'assets/study-space/banner-student-male.webp?v=20261229-pair1'
    : 'assets/study-space/banner-student-2.webp?v=20261229-hero7';
}
let notificationCharacterAsset = null;
let notificationCharacterGender = null;
const notificationCharacterEntries = Object.entries(NOTIFICATION_CHARACTER_ASSETS);
Promise.all(notificationCharacterEntries.map(([, src]) => new Promise(resolve => { const image = new Image(); image.onload = () => resolve(src); image.onerror = () => resolve(null); image.src = src; }))).then(results => {
  if (results.every(Boolean)) {
    const [illustrationGender, illustrationAsset] = notificationCharacterEntries[Math.floor(Math.random() * notificationCharacterEntries.length)];
    notificationCharacterGender = illustrationGender;
    notificationCharacterAsset = illustrationAsset;
    const upgradeCharacter = document.getElementById('upgrade-contact-character');
    if (upgradeCharacter) {
      upgradeCharacter.src = UPGRADE_CHARACTER_ASSETS[notificationCharacterGender];
      upgradeCharacter.dataset.gender = notificationCharacterGender;
    }
    const studySpaceCharacter = document.querySelector('#page-study-space .ss-hero-img');
    if (studySpaceCharacter) studySpaceCharacter.src = studySpaceCharacterAsset();
    if (document.getElementById('notification-center-shell')) renderNotificationCenter();
  }
});

function notificationUser() {
  const user = NavController.currentUser || { email: 'guest', role: 'NEWBIE', name: 'Khách' };
  return { ...user, email: String(user.email || 'guest').trim().toLowerCase() };
}

function updateNotificationBadge() {
  const badge = document.querySelector('#btn-notifications-top .badge-dot') || document.querySelector('#snav-notifications .badge-dot');
  if (!badge) return 0;
  const user = notificationUser();
  const read = DB.getNotificationReadState(user.email || user.id || 'guest');
  const unreadCount = DB.getVisibleAnnouncements(user).filter(item => !read[item.id]).length;
  badge.hidden = unreadCount === 0;
  badge.setAttribute('aria-label', unreadCount ? `${unreadCount} thông báo chưa đọc` : 'Không có thông báo chưa đọc');
  // Số thông báo chưa đọc (hiển thị ở header trang ôn tập bản mới; các trang khác vẫn dùng chấm đỏ cũ)
  const countBadge = document.querySelector('#btn-notifications-top .badge-count');
  if (countBadge) {
    countBadge.hidden = unreadCount === 0;
    countBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
  }
  return unreadCount;
}

window.refreshAnnouncementsFromServer = async function() {
  try {
    const feed = await pullAnnouncementsFromServer();
    if (feed.ok) DB.mergeAnnouncementsFromServer(feed.announcements, feed.deletedIds);
    const unreadCount = updateNotificationBadge();
    if (document.getElementById('notification-center-shell')) renderNotificationCenter();
    return { synced: feed.ok, unreadCount };
  } catch (error) {
    console.warn('[Announcements] Không thể làm mới dữ liệu cloud:', error);
    return { synced: false, unreadCount: updateNotificationBadge() };
  }
};

function notificationIcon(type) { return ({ info: 'fa-bell', update: 'fa-code-branch', alert: 'fa-triangle-exclamation', success: 'fa-circle-check' })[type] || 'fa-bell'; }
function notificationText(html = '') { const el = document.createElement('div'); el.innerHTML = html; return (el.textContent || '').trim(); }
function notificationTime(value) { return value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }) : ''; }

function renderNotificationCenter() {
  const shell = document.getElementById('notification-center-shell');
  if (!shell) return;
  const user = notificationUser();
  const key = user.email || user.id || 'guest';
  const read = DB.getNotificationReadState(key);
  const all = DB.getVisibleAnnouncements(user);
  const items = NotificationCenterState.filter === 'unread' ? all.filter(a => !read[a.id]) : NotificationCenterState.filter === 'read' ? all.filter(a => read[a.id]) : all;
  if (!NotificationCenterState.selectedId || !all.some(a => a.id === NotificationCenterState.selectedId)) NotificationCenterState.selectedId = all[0]?.id || null;
  const selected = all.find(a => a.id === NotificationCenterState.selectedId);
  const counts = { all: all.length, unread: all.filter(a => !read[a.id]).length, read: all.filter(a => read[a.id]).length };
  const prevList = shell.querySelector('.notification-center-list');
  const prevListScroll = prevList ? prevList.scrollTop : 0;
  // So với lần render trước để chỉ chạy hiệu ứng cho phần thực sự thay đổi
  const prevRender = shell.firstElementChild ? notifLastRenderedState : { filter: null, listKey: null, detailKey: null };
  const filterOrder = ['all', 'unread', 'read'];
  const prevFilterIdx = filterOrder.indexOf(prevRender.filter);
  const nextFilterIdx = filterOrder.indexOf(NotificationCenterState.filter);
  const listKey = NotificationCenterState.filter + '|' + items.map(a => a.id).join(',');
  const detailKey = selected ? `${selected.id}|${selected.updatedAt || selected.createdAt || ''}|${selected.title || ''}` : '';
  const animateList = prevRender.listKey !== listKey;
  const animateDetail = prevRender.detailKey !== detailKey;
  notifLastRenderedState = { filter: NotificationCenterState.filter, listKey, detailKey };
  const pillSlide = prevFilterIdx >= 0 && prevFilterIdx !== nextFilterIdx;
  const pillAttrs = pillSlide ? ` pill-slide" style="--pill-from: calc(${prevFilterIdx * 100}% + ${prevFilterIdx * 4}px)` : '';
  const listClass = animateList ? 'notification-center-list' : 'notification-center-list no-stagger';
  const paneClass = animateList ? 'notification-center-list-pane' : 'notification-center-list-pane no-enter';
  const footClass = animateList ? 'notification-center-list-foot' : 'notification-center-list-foot no-enter';
  const detailPaneClass = animateDetail ? 'notification-center-detail-pane' : 'notification-center-detail-pane no-enter';
  const popClass = (animateDetail || animateList) ? ' just-selected' : '';
  shell.innerHTML = `<div class="${paneClass}"><div class="notification-center-heading"><div><h1>Thông báo</h1><p>Các thông báo và thư từ quản trị viên</p></div><span class="notification-count">${counts.unread} mới</span></div><div class="notification-center-tabs${pillAttrs}" data-filter="${NotificationCenterState.filter}">${['all','unread','read'].map(f => `<button class="notification-center-tab ${NotificationCenterState.filter === f ? 'active' : ''}" aria-pressed="${NotificationCenterState.filter === f}" onclick="filterNotifications('${f}')">${f === 'all' ? 'Tất cả' : f === 'unread' ? 'Chưa đọc' : 'Đã đọc'} <b>${counts[f]}</b></button>`).join('')}</div><div class="${listClass}">${items.length ? items.map((a, i) => `<button class="notification-center-item ${a.id === selected?.id ? 'selected' + popClass : ''} ${read[a.id] ? 'is-read' : 'is-unread'}"${animateList ? ` style="--i:${i}"` : ''} onclick="openNotificationDetail(event, '${escapeAttr(a.id)}')"><span class="notification-center-item-icon"><i class="fa-solid ${notificationIcon(a.type)}"></i></span><span class="notification-center-item-copy"><strong>${escapeHtml(a.title)}</strong><small>${escapeHtml(a.excerpt || notificationText(a.content).slice(0, 92))}</small></span><time>${notificationTime(a.createdAt)}</time></button>`).join('') : '<div class="notification-center-empty">Không có thông báo phù hợp.</div>'}</div><div class="${footClass}"><span class="notification-center-list-foot-icon"><i class="fa-solid fa-circle-check"></i></span><span>${items.length ? 'Bạn đã xem hết danh sách thông báo' : 'Chưa có thông báo nào'}</span></div></div><div class="${detailPaneClass}">${selected ? `<div class="notification-detail-toolbar"><button onclick="toggleAnnouncementRead('${escapeAttr(selected.id)}')"><i class="fa-solid fa-check"></i> ${read[selected.id] ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc'}</button></div><div class="notification-detail-content-card"><div class="notification-detail-eyebrow"><i class="fa-solid ${notificationIcon(selected.type)}"></i><span>${escapeHtml(selected.category || selected.type || 'Thông báo hệ thống')}</span></div><h2>${escapeHtml(selected.title)}</h2><p class="notification-detail-byline">Quản trị viên ${escapeHtml(selected.author || 'FTECA 24')} · ${notificationTime(selected.createdAt)}</p><article>${sanitizeDisplayHtml(selected.content || '<p>Chưa có nội dung chi tiết.</p>')}</article>${notificationCharacterAsset ? `<div class="notification-detail-art" aria-hidden="true"><span class="notification-art-orb notification-art-orb-one"></span><span class="notification-art-orb notification-art-orb-two"></span><span class="notification-art-dots notification-art-dots-top"></span><span class="notification-art-dots notification-art-dots-bottom"></span><img class="notification-detail-character" src="${notificationCharacterAsset}" alt=""></div>` : ''}</div>` : '<div class="notification-center-empty">Chọn một thông báo để xem nội dung.</div>'}</div>`;
  const nextList = shell.querySelector('.notification-center-list');
  if (nextList) nextList.scrollTop = prevListScroll;
}
function filterNotifications(filter) { NotificationCenterState.filter = filter; renderNotificationCenter(); }
function openNotificationDetail(event, notificationId) { event?.preventDefault(); NotificationCenterState.selectedId = notificationId; const user = notificationUser(); DB.setAnnouncementRead(user.email || user.id || 'guest', notificationId, true); updateNotificationBadge(); renderNotificationCenter(); }
function toggleAnnouncementRead(id) { const user = notificationUser(); const key = user.email || user.id || 'guest'; const read = DB.getNotificationReadState(key); DB.setAnnouncementRead(key, id, !read[id]); updateNotificationBadge(); renderNotificationCenter(); }
function markAsRead(btn) { const id = btn?.dataset?.notificationId; if (id) toggleAnnouncementRead(id); }
function showMoreFilters() { filterNotifications('all'); }
Object.assign(window, { filterNotifications, showMoreFilters, markAsRead, openNotificationDetail, toggleAnnouncementRead, renderNotificationCenter, updateNotificationBadge });


/* ================================================
   ADMIN SUBJECT CONFIG (THIET LAP TRANG MON HOC)
================================================= */

var _introCanvasItems = [];
var _introCanvasSelectedId = null;
var _introCanvasDrag = null;
var _introCanvasHeight = 620;
function adminIntroCanvasLoad(details) { _introCanvasItems = JSON.parse(JSON.stringify(details?.introCanvas || [])); _introCanvasHeight = Math.min(2400, Math.max(360, Number(details?.introCanvasHeight) || 620)); var heightInput=document.getElementById('admin-intro-canvas-height'); if(heightInput) heightInput.value=_introCanvasHeight; _introCanvasSelectedId = null; adminIntroCanvasRender(); }
function adminIntroCanvasSetHeight(value) { _introCanvasHeight = Math.min(2400, Math.max(360, Number(value) || 620)); var heightInput=document.getElementById('admin-intro-canvas-height'); if(heightInput) heightInput.value=_introCanvasHeight; adminIntroCanvasRender(); }
function adminIntroCanvasHeightPointerDown(event) { event.preventDefault(); event.stopPropagation(); var startY=event.clientY, startHeight=_introCanvasHeight; function move(e) { adminIntroCanvasSetHeight(startHeight + e.clientY - startY); } function up() { window.removeEventListener('pointermove',move); } window.addEventListener('pointermove',move); window.addEventListener('pointerup',up,{once:true}); }
function _introItem(id) { return _introCanvasItems.find(function(item) { return item.id === id; }); }
function _introClamp(value, min, max) { return Math.min(max, Math.max(min, Number(value) || min)); }
function adminIntroCanvasAdd(type) { var count = _introCanvasItems.length; var item = { id:'intro_' + Date.now(), type:type, content:type === 'text' ? 'Nhập nội dung tại đây' : '', src:'', alt:'', x:8 + (count % 3) * 12, y:8 + (count % 4) * 12, width:type === 'text' ? 42 : 36, height:type === 'text' ? 18 : 28, zIndex:count + 1, settings:{ fontSize:18, textAlign:'left' } }; _introCanvasItems.push(item); _introCanvasSelectedId=item.id; adminIntroCanvasRender(); }
function adminIntroCanvasRender() { var canvas=document.getElementById('admin-intro-canvas'), properties=document.getElementById('admin-intro-canvas-properties'); if(!canvas||!properties)return; canvas.style.minHeight=_introCanvasHeight+'px'; if(!_introCanvasItems.length) canvas.innerHTML='<div class="subject-canvas-empty">Thêm Text, Ảnh hoặc Video để bắt đầu bố cục.</div>'; else canvas.innerHTML=_introCanvasItems.map(function(item){ var selected=item.id===_introCanvasSelectedId?' selected':''; var content=item.type==='text'?'<div class="subject-canvas-text">'+escapeHtml(item.content||'Text')+'</div>':item.type==='image'?(item.src?'<img src="'+escapeHtml(item.src)+'" alt="'+escapeHtml(item.alt)+'">':'<span>Nhập URL ảnh</span>'):(item.src?'<span class="subject-canvas-video-label"><i class="fa-solid fa-video"></i> Video đã liên kết</span>':'<span>Nhập URL video</span>'); return '<div class="subject-canvas-item '+item.type+selected+'" data-id="'+item.id+'" style="left:'+item.x+'%;top:'+item.y+'%;width:'+item.width+'%;height:'+item.height+'%;z-index:'+item.zIndex+'" onpointerdown="adminIntroCanvasPointerDown(event,\''+item.id+'\')">'+content+'<span class="subject-canvas-resize" onpointerdown="adminIntroCanvasPointerDown(event,\''+item.id+'\',true)"></span></div>'; }).join(''); canvas.insertAdjacentHTML('beforeend','<button type="button" class="subject-canvas-height-resize" aria-label="Kéo để đổi chiều cao canvas" title="Kéo để đổi chiều cao canvas" onpointerdown="adminIntroCanvasHeightPointerDown(event)"><i class="fa-solid fa-up-down"></i></button>'); var selected=_introItem(_introCanvasSelectedId); properties.innerHTML=selected?'<h5>Thuộc tính</h5><label>Nội dung / URL<textarea oninput="adminIntroCanvasUpdate(\''+selected.id+'\',\''+(selected.type==='text'?'content':'src')+'\',this.value)">'+escapeHtml(selected.type==='text'?selected.content:selected.src)+'</textarea></label>' +(selected.type==='image'?'<label>Alt text<input value="'+escapeHtml(selected.alt)+'" oninput="adminIntroCanvasUpdate(\''+selected.id+'\',\'alt\',this.value)"></label>':'')+'<div class="subject-canvas-size"><label>Rộng %<input type="number" min="12" max="100" value="'+selected.width+'" oninput="adminIntroCanvasUpdate(\''+selected.id+'\',\'width\',this.value)"></label><label>Cao %<input type="number" min="8" max="100" value="'+selected.height+'" oninput="adminIntroCanvasUpdate(\''+selected.id+'\',\'height\',this.value)"></label></div>':'<p>Chọn một phần tử để chỉnh thuộc tính.</p>'; }
function adminIntroCanvasUpdate(id,key,value){var item=_introItem(id);if(!item)return;if(['x','y','width','height'].includes(key)){item[key]=_introClamp(value,key==='width'?12:8,100);adminIntroCanvasRender();return;}item[key]=value;if(key==='content'){var preview=document.querySelector('#admin-intro-canvas .subject-canvas-item[data-id="'+id+'"] .subject-canvas-text');if(preview)preview.textContent=value;return;}if(key==='alt'){var image=document.querySelector('#admin-intro-canvas .subject-canvas-item[data-id="'+id+'"] img');if(image)image.alt=value;}}
function adminIntroCanvasPointerDown(event,id,resize){event.stopPropagation();var item=_introItem(id),canvas=document.getElementById('admin-intro-canvas');if(!item||!canvas)return;_introCanvasSelectedId=id;var rect=canvas.getBoundingClientRect();_introCanvasDrag={id:id,resize:!!resize,startX:event.clientX,startY:event.clientY,x:item.x,y:item.y,width:item.width,height:item.height,rect:rect};window.addEventListener('pointermove',adminIntroCanvasPointerMove);window.addEventListener('pointerup',adminIntroCanvasPointerUp,{once:true});adminIntroCanvasRender();}
function adminIntroCanvasPointerMove(event){if(!_introCanvasDrag)return;var d=_introCanvasDrag,item=_introItem(d.id),dx=(event.clientX-d.startX)/d.rect.width*100,dy=(event.clientY-d.startY)/d.rect.height*100;if(d.resize){item.width=_introClamp(d.width+dx,12,100-item.x);item.height=_introClamp(d.height+dy,8,100-item.y)}else{item.x=_introClamp(d.x+dx,0,100-item.width);item.y=_introClamp(d.y+dy,0,100-item.height)}adminIntroCanvasRender();}
function adminIntroCanvasPointerUp(){window.removeEventListener('pointermove',adminIntroCanvasPointerMove);_introCanvasDrag=null;}
function adminIntroCanvasDelete(){if(!_introCanvasSelectedId)return;_introCanvasItems=_introCanvasItems.filter(function(item){return item.id!==_introCanvasSelectedId});_introCanvasSelectedId=null;adminIntroCanvasRender();}
function adminIntroCanvasAlign(mode){var items=_introCanvasItems.filter(function(item){return item.id===_introCanvasSelectedId});if(!items.length)return;items.forEach(function(item){if(mode==='left')item.x=0;if(mode==='center')item.x=(100-item.width)/2;if(mode==='right')item.x=100-item.width;if(mode==='top')item.y=0;if(mode==='middle')item.y=(100-item.height)/2;if(mode==='bottom')item.y=100-item.height});adminIntroCanvasRender();}
function adminIntroCanvasDistribute(axis){var items=_introCanvasItems.slice().sort(function(a,b){return axis==='horizontal'?a.x-b.x:a.y-b.y});if(items.length<3)return;var first=items[0],last=items[items.length-1],start=axis==='horizontal'?first.x:first.y,end=axis==='horizontal'?last.x:last.y,step=(end-start)/(items.length-1);items.forEach(function(item,index){item[axis==='horizontal'?'x':'y']=start+step*index});adminIntroCanvasRender();}

function _initSubjectConfigTab() {
  var select = document.getElementById('admin-subject-config-select');
  if (!select) return;
  var subjects = getAllSubjects();
  select.innerHTML = subjects.map(function(s) { return '<option value="' + s.id + '">' + s.code + ' - ' + (s.name || 'Mon hoc') + '</option>'; }).join('');
  renderAdminSubjectConfig();
}

function renderAdminSubjectConfig() {
  var select = document.getElementById('admin-subject-config-select');
  if (!select) return;
  var subjectId = select.value;
  if (!subjectId) return;
  var d = DB.getSubjectDetails(subjectId);
  if (!d) return;
  function setVal(id, val) { var el = document.getElementById(id); if (el) el.value = val || ''; }
  setVal('cfg-code', d.code || subjectId);
  setVal('cfg-banner', d.banner);
  setVal('cfg-shortDesc', d.shortDesc);
  setVal('cfg-credits', d.credits);
  setVal('cfg-semester', d.semester);
  setVal('cfg-program', d.program);
  setVal('cfg-intro', d.intro);
  setVal('cfg-instructor-name', d.instructor && d.instructor.name);
  setVal('cfg-instructor-role', d.instructor && d.instructor.role);
  setVal('cfg-instructor-avatar', d.instructor && d.instructor.avatar);
  setVal('cfg-instructor-email', d.instructor && d.instructor.email);
  var cards = d.cards || {};
  var cardMap = [
    { key: 'objectives', t: 'cfg-card-obj-title', c: 'cfg-card-obj-content' },
    { key: 'mainContent', t: 'cfg-card-main-title', c: 'cfg-card-main-content' },
    { key: 'targetAudience', t: 'cfg-card-target-title', c: 'cfg-card-target-content' },
    { key: 'learningFormat', t: 'cfg-card-format-title', c: 'cfg-card-format-content' },
  ];
  cardMap.forEach(function(cm) { setVal(cm.t, cards[cm.key] && cards[cm.key].title); setVal(cm.c, cards[cm.key] && cards[cm.key].content); });
  _renderSubjectConfigChapters(subjectId, d.chapters || []);
  adminIntroCanvasLoad(d);
}

function _renderSubjectConfigChapters(subjectId, chapters) {
  var container = document.getElementById('admin-chapters-container');
  if (!container) return;
  if (!chapters || chapters.length === 0) {
    container.innerHTML = '<div class="text-xs text-muted text-center p-4">Chua co chuong nao. Bam "Them Chuong Moi" de bat dau.</div>';
    return;
  }
  var html = '';
  chapters.forEach(function(chap, ci) {
    var lessonsHtml = '';
    if (chap.lessons && chap.lessons.length > 0) {
      chap.lessons.forEach(function(les, li) {
        var safeTitle = (les.title || '').replace(/"/g, '&quot;');
        lessonsHtml += '<div class="flex items-center gap-2 p-2 rounded" style="background:var(--bg-subtle);">' +
          '<span class="text-xs text-muted">' + (ci+1) + '.' + (li+1) + '</span>' +
          '<input type="text" class="form-input text-xs" style="flex:1;" value="' + safeTitle + '" ' +
          'onchange="_scUpdateLessonTitle(\'' + subjectId + '\',\'' + chap.id + '\',\'' + les.id + '\',this.value)" placeholder="Ten bai hoc...">' +
          '<button class="block-btn delete" onclick="_scDeleteLesson(\'' + subjectId + '\',\'' + chap.id + '\',\'' + les.id + '\')">' +
          '<i class="fa-solid fa-xmark"></i></button></div>';
      });
    } else {
      lessonsHtml = '<div class="text-xs text-muted italic pl-2">Chua co bai hoc</div>';
    }
    var safeChapTitle = (chap.title || '').replace(/"/g, '&quot;');
    html += '<div class="card p-3" style="border-left:3px solid var(--primary);">' +
      '<div class="flex justify-between items-center mb-2">' +
      '<input type="text" class="form-input text-xs font-bold" style="max-width:70%;" value="' + safeChapTitle + '" ' +
      'onchange="_scUpdateChapterTitle(\'' + subjectId + '\',\'' + chap.id + '\',this.value)" placeholder="Ten chuong...">' +
      '<div class="flex gap-2">' +
      '<button class="btn btn-primary btn-xs" onclick="_scAddLesson(\'' + subjectId + '\',\'' + chap.id + '\')">' +
      '<i class="fa-solid fa-plus"></i> Bai hoc</button>' +
      '<button class="btn btn-danger btn-xs" onclick="_scDeleteChapter(\'' + subjectId + '\',\'' + chap.id + '\')">' +
      '<i class="fa-solid fa-trash"></i></button>' +
      '</div></div>' +
      '<div class="space-y-1 pl-2">' + lessonsHtml + '</div></div>';
  });
  container.innerHTML = html;
}

const _adminSubjectSaveQueues = new Map();

function _saveAdminSubjectDetails(subjectId, details) {
  const previous = _adminSubjectSaveQueues.get(subjectId) || Promise.resolve();
  const save = previous
    .catch(() => {})
    .then(async () => {
      const status = details.status || 'draft';
      const idToken = status === 'published' ? await AuthModule.getIdToken() : '';
      const result = await DB.saveSubjectDetails(subjectId, details, status !== 'published', idToken);
      if (status === 'published' && !result.ok) {
        const reason = result.sync?.reason ? ` (${result.sync.reason})` : '';
        showToast(`Chưa thể đồng bộ nội dung môn học${reason}. Dữ liệu vẫn được lưu trên thiết bị Admin.`, 'error');
      }
      return result;
    })
    .catch((error) => {
      console.error('[Admin subject details] Không thể lưu nội dung:', error);
      showToast('Không thể lưu nội dung môn học. Vui lòng thử lại.', 'error');
      return { ok: false, reason: error?.message || 'subject-details-save-failed' };
    });
  _adminSubjectSaveQueues.set(subjectId, save);
  save.finally(() => {
    if (_adminSubjectSaveQueues.get(subjectId) === save) _adminSubjectSaveQueues.delete(subjectId);
  });
  return save;
}

function adminAddChapter() {
  var select = document.getElementById('admin-subject-config-select');
  if (!select || !select.value) { showToast('Vui long chon mon hoc truoc!', 'error'); return; }
  var subjectId = select.value;
  var title = prompt('Nhap ten chuong moi:');
  if (!title) return;
  var details = DB.getSubjectDetails(subjectId);
  if (!details.chapters) details.chapters = [];
  details.chapters.push({ id: 'chap_' + Date.now(), title: title.trim(), lessons: [] });
  _saveAdminSubjectDetails(subjectId, details);
  _renderSubjectConfigChapters(subjectId, details.chapters);
  showToast('Da them chuong moi!', 'success');
}

function _scAddLesson(subjectId, chapId) {
  var title = prompt('Nhap ten bai hoc moi:');
  if (!title) return;
  var details = DB.getSubjectDetails(subjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapId; });
  if (!chap) return;
  if (!chap.lessons) chap.lessons = [];
  chap.lessons.push({ id: 'les_' + Date.now(), title: title.trim(), duration: '10:00', status: 'published', type: 'editor', blocks: [], content: '' });
  _saveAdminSubjectDetails(subjectId, details);
  _renderSubjectConfigChapters(subjectId, details.chapters);
  showToast('Da them bai hoc!', 'success');
}

function _scDeleteChapter(subjectId, chapId) {
  if (!confirm('Xoa chuong nay va tat ca bai hoc ben trong?')) return;
  var details = DB.getSubjectDetails(subjectId);
  details.chapters = details.chapters.filter(function(c) { return c.id !== chapId; });
  _saveAdminSubjectDetails(subjectId, details);
  _renderSubjectConfigChapters(subjectId, details.chapters);
  showToast('Da xoa chuong!', 'success');
}

function _scDeleteLesson(subjectId, chapId, lesId) {
  if (!confirm('Xoa bai hoc nay?')) return;
  var details = DB.getSubjectDetails(subjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapId; });
  if (chap) chap.lessons = chap.lessons.filter(function(l) { return l.id !== lesId; });
  _saveAdminSubjectDetails(subjectId, details);
  _renderSubjectConfigChapters(subjectId, details.chapters);
  showToast('Da xoa bai hoc!', 'success');
}

function _scUpdateChapterTitle(subjectId, chapId, newTitle) {
  var details = DB.getSubjectDetails(subjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapId; });
  if (chap) chap.title = newTitle.trim();
  _saveAdminSubjectDetails(subjectId, details);
}

function _scUpdateLessonTitle(subjectId, chapId, lesId, newTitle) {
  var details = DB.getSubjectDetails(subjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapId; });
  if (chap) { var les = chap.lessons.find(function(l) { return l.id === lesId; }); if (les) les.title = newTitle.trim(); }
  _saveAdminSubjectDetails(subjectId, details);
}

async function adminSaveSubjectConfig(status) {
  var select = document.getElementById('admin-subject-config-select');
  if (!select || !select.value) { showToast('Vui long chon mon hoc!', 'error'); return; }
  var subjectId = select.value;
  var details = DB.getSubjectDetails(subjectId);
  function getVal(id) { var el = document.getElementById(id); return el ? (el.value || '').trim() : ''; }
  details.banner = getVal('cfg-banner');
  details.shortDesc = getVal('cfg-shortDesc');
  details.credits = parseInt(getVal('cfg-credits')) || 0;
  details.semester = parseInt(getVal('cfg-semester')) || 0;
  details.program = getVal('cfg-program');
  details.intro = getVal('cfg-intro');
  details.introCanvas = JSON.parse(JSON.stringify(_introCanvasItems));
  details.introCanvasHeight = _introCanvasHeight;
  details.instructor = { name: getVal('cfg-instructor-name'), role: getVal('cfg-instructor-role'), avatar: getVal('cfg-instructor-avatar'), email: getVal('cfg-instructor-email') };
  details.cards = {
    objectives:     { title: getVal('cfg-card-obj-title'),    content: getVal('cfg-card-obj-content') },
    mainContent:    { title: getVal('cfg-card-main-title'),   content: getVal('cfg-card-main-content') },
    targetAudience: { title: getVal('cfg-card-target-title'), content: getVal('cfg-card-target-content') },
    learningFormat: { title: getVal('cfg-card-format-title'), content: getVal('cfg-card-format-content') },
  };
  details.status = status || 'draft';
  // Bản nháp chỉ lưu tại phiên Admin; chỉ bản xuất bản mới được phép đồng bộ công khai.
  const result = await _saveAdminSubjectDetails(subjectId, details);
  if (details.status === 'published' && !result.ok) {
    const reason = result.sync?.reason ? ` (${result.sync.reason})` : '';
    showToast(`Chưa thể đăng công khai vì đồng bộ dữ liệu thất bại${reason}. Bản lưu cục bộ vẫn còn.`, 'error');
    return result;
  }
  showToast(result.localFileSaved
    ? `Đã lưu ${details.status === 'published' ? 'bản công khai' : 'bản nháp'} vào data/subject_details.json. Commit/push để cập nhật cho người dùng.`
    : details.status === 'published' ? 'Đã đăng công khai và đồng bộ dữ liệu.' : 'Đã lưu nháp trên thiết bị Admin.', 'success');
  return result;
}

async function adminPreviewSubjectConfig() {
  var select = document.getElementById('admin-subject-config-select');
  if (!select || !select.value) { showToast('Vui long chon mon hoc!', 'error'); return; }
  const result = await adminSaveSubjectConfig('draft');
  if (!result?.details) return;
  window._adminSubjectPreview = { subjectId: select.value, details: result.details };
  NavController.openSubjectDetail(select.value);
}

Object.assign(window, {
  adminAddChapter, adminSaveSubjectConfig, adminPreviewSubjectConfig,
  renderAdminSubjectConfig, adminIntroCanvasAdd, adminIntroCanvasUpdate, adminIntroCanvasPointerDown, adminIntroCanvasDelete, adminIntroCanvasAlign, adminIntroCanvasDistribute, adminIntroCanvasSetHeight, adminIntroCanvasHeightPointerDown,
  _scAddLesson, _scDeleteChapter, _scDeleteLesson,
  _scUpdateChapterTitle, _scUpdateLessonTitle,
});

/* ================================================
   ADMIN INTERACTIVE LESSONS (3-COLUMN LAYOUT)
================================================= */

var _interactiveCurrentSubjectId = null;
var _interactiveCurrentChapterId = null;
var _interactiveCurrentLessonId = null;
var _interactiveBlocks = [];

function adminLoadInteractiveLessons() {
  var select = document.getElementById('admin-interactive-subject-select');
  if (!select) return;
  var subjects = getAllSubjects();
  if (subjects.length === 0) { select.innerHTML = '<option value="">Khong co mon hoc</option>'; return; }
  select.innerHTML = subjects.map(function(s) { return '<option value="' + s.id + '">' + s.code + ' - ' + (s.name || 'Mon hoc') + '</option>'; }).join('');
  adminOnInteractiveSubjectChange(subjects[0].id);
}

function adminOnInteractiveSubjectChange(subjectId) {
  _interactiveCurrentSubjectId = subjectId;
  _interactiveCurrentLessonId = null;
  adminRenderInteractiveChaptersTree();
  adminHideInteractiveEditor();
}

function adminRenderInteractiveChaptersTree() {
  var treeContainer = document.getElementById('admin-interactive-chapters-tree');
  if (!treeContainer) return;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  if (!details || !details.chapters || details.chapters.length === 0) {
    treeContainer.innerHTML = '<div class="text-xs text-muted text-center p-4">Chua co chuong nao. Hay them chuong moi.</div>';
    return;
  }
  var html = '';
  details.chapters.forEach(function(chap, cIndex) {
    var lessHtml = '';
    if (chap.lessons && chap.lessons.length > 0) {
      chap.lessons.forEach(function(les) {
        var isActive = _interactiveCurrentLessonId === les.id ? 'active' : '';
        var badge = les.status === 'draft' ? '<span class="badge badge-warning" style="font-size:9px;padding:2px 4px;">Nhap</span>' : '';
        lessHtml += '<div class="lesson-item ' + isActive + '" onclick="adminSelectInteractiveLesson(\'' + chap.id + '\',\'' + les.id + '\')">' +
          '<span><i class="fa-regular fa-file-lines text-muted mr-1"></i> ' + les.title + '</span>' +
          '<div class="flex gap-1 items-center">' + badge +
          '<button class="block-btn delete" onclick="event.stopPropagation(); adminDeleteLesson(\'' + chap.id + '\',\'' + les.id + '\')"><i class="fa-solid fa-xmark"></i></button>' +
          '</div></div>';
      });
    } else { lessHtml = '<div class="text-xs text-muted pl-4 italic">Chua co bai hoc</div>'; }
    html += '<div class="chapter-item">' +
      '<div class="chapter-header"><span>' + (chap.title || ('Chuong ' + (cIndex+1))) + '</span>' +
      '<div class="flex gap-1">' +
      '<button class="block-btn" onclick="adminOpenAddLessonModal(\'' + chap.id + '\')" title="Them bai hoc"><i class="fa-solid fa-plus"></i></button>' +
      '<button class="block-btn delete" onclick="adminDeleteChapter(\'' + chap.id + '\')"><i class="fa-solid fa-trash"></i></button>' +
      '</div></div><div class="lesson-list">' + lessHtml + '</div></div>';
  });
  treeContainer.innerHTML = html;
}

function adminHideInteractiveEditor() {
  var emptyHint = document.getElementById('admin-interactive-empty-hint');
  var editorForm = document.getElementById('admin-interactive-editor-form');
  var settingsPanel = document.getElementById('admin-block-settings-panel');
  if (emptyHint) emptyHint.style.display = 'block';
  if (editorForm) editorForm.classList.add('hidden');
  if (settingsPanel) settingsPanel.innerHTML = '<div class="text-center text-muted py-8 text-xs"><i class="fa-solid fa-hand-pointer text-xl mb-2"></i><p>Chon mot khoi noi dung de xem va chinh sua.</p></div>';
}

async function adminLessonAiSettings(lesson, chapter, hostId = 'admin-ai-summary-settings') {
  if (!lesson) return;
  const ai = lesson.aiSummary || (lesson.aiSummary = { enabled: false, contentHash: '', status: 'none', cache: {} });
  const currentHash = lessonSummaryHash(chapter || {}, lesson);
  const host = document.getElementById(hostId);
  if (!host) return;

  const subjectId = (_reviewLessonSubjectId && hostId === 'admin-review-ai-summary-settings') ? _reviewLessonSubjectId : _interactiveCurrentSubjectId;
  const existingSummary = await readSummary(subjectId, lesson.id);
  const isComplete = summaryIsComplete(existingSummary);
  const stale = summaryIsStale(existingSummary, currentHash);

  let label = 'AI đang tắt cho bài này.';
  let badgeClass = '';
  if (!ai.enabled) {
    label = 'AI đang tắt cho bài này.';
  } else if (!existingSummary || !isComplete) {
    label = 'Chưa có đủ 3 bản tóm tắt.';
    badgeClass = 'warning';
  } else if (stale) {
    label = 'Bài học đã thay đổi, cần tạo lại.';
    badgeClass = 'stale';
  } else {
    label = '✅ Đã có 3 bản tóm tắt (Firestore).';
    badgeClass = 'ready';
  }

  const btnText = (existingSummary && isComplete && !stale) ? 'Tạo lại 3 bản tóm tắt AI' : 'Tạo 3 bản tóm tắt AI';

  host.innerHTML = `
    <div class="admin-ai-summary-heading">
      <b><i class="fa-solid fa-sparkles"></i> Thiết lập AI Tóm Tắt</b>
      <span class="admin-ai-summary-status ${badgeClass}" id="admin-ai-status-badge">${label}</span>
    </div>
    <label class="admin-ai-summary-switch" style="display:flex;align-items:center;gap:8px;margin:10px 0;font-weight:600;cursor:pointer;">
      <input type="checkbox" ${ai.enabled ? 'checked' : ''} onchange="adminToggleLessonAi(this.checked, '${hostId}')">
      <span>Cho phép AI tóm tắt bài này</span>
    </label>
    <div class="admin-ai-summary-actions">
      <button type="button" id="admin-generate-summary-btn" class="btn btn-primary btn-sm" ${ai.enabled ? '' : 'disabled'} onclick="adminGenerateLessonAiSummaries('${hostId}')">
        <i class="fa-solid fa-wand-magic-sparkles"></i> ${btnText}
      </button>
      <small style="display:block; margin-top:4px; color:var(--text-muted);">Admin chọn bài giảng và bấm nút này để sinh 3 bản tóm tắt đẩy lên Firestore cho sinh viên.</small>
    </div>
  `;
}

function adminToggleLessonAi(enabled, hostId = 'admin-ai-summary-settings') {
  let subjectId = _interactiveCurrentSubjectId;
  let chapterId = _interactiveCurrentChapterId;
  let lessonId = _interactiveCurrentLessonId;

  if (hostId === 'admin-review-ai-summary-settings' || (!lessonId && _reviewLessonId)) {
    subjectId = _reviewLessonSubjectId;
    chapterId = _reviewLessonChapterId;
    lessonId = _reviewLessonId;
  }

  const details = DB.getSubjectDetails(subjectId), chapter = details?.chapters?.find(item => item.id === chapterId), lesson = chapter?.lessons?.find(item => item.id === lessonId);
  if (!lesson) return;
  lesson.aiSummary = { ...(lesson.aiSummary || {}), enabled: Boolean(enabled), status: enabled ? (lesson.aiSummary?.contentHash ? 'ready' : 'none') : 'none' };
  DB.saveSubjectDetails(subjectId, details, true);
  adminLessonAiSettings(lesson, chapter, hostId);
}

async function adminGenerateLessonAiSummaries(hostId = 'admin-ai-summary-settings') {
  let subjectId = _interactiveCurrentSubjectId;
  let chapterId = _interactiveCurrentChapterId;
  let lessonId = _interactiveCurrentLessonId;

  if (hostId === 'admin-review-ai-summary-settings') {
    subjectId = _reviewLessonSubjectId;
    chapterId = _reviewLessonChapterId;
    lessonId = _reviewLessonId;
  }

  const details = DB.getSubjectDetails(subjectId), chapter = details?.chapters?.find(item => item.id === chapterId), lesson = chapter?.lessons?.find(item => item.id === lessonId);
  if (!lesson) return showToast('Vui lòng chọn bài giảng trước!', 'error');
  if (!lesson?.aiSummary?.enabled) return showToast('Vui lòng bật "Cho phép AI tóm tắt" trước!', 'info');

  const source = getLessonSummarySource(lesson);
  if (source.length < 40) return showToast('Bài học chưa có đủ nội dung để tạo tóm tắt.', 'info');
  const hash = lessonSummaryHash(chapter, lesson);

  const statusBadge = document.getElementById('admin-ai-status-badge');
  const btn = document.getElementById('admin-generate-summary-btn');
  if (btn) btn.disabled = true;

  const modes = [
    { key: 'quick', label: '1 phút' },
    { key: 'study', label: 'Học kỹ' },
    { key: 'exam', label: 'Ôn thi' }
  ];

  const summaryResult = {
    subjectId: subjectId,
    lessonId: lesson.id,
    contentHash: hash,
    updatedAt: new Date().toISOString(),
    updatedBy: AuthModule.getCurrentUser()?.email || 'admin'
  };

  let successCount = 0;
  for (let i = 0; i < modes.length; i++) {
    const m = modes[i];
    if (statusBadge) statusBadge.textContent = `⏳ Đang tạo bản ${i + 1}/3 (${m.label})…`;
    try {
      const result = await AIPool.generateLessonSummary({
        mode: m.key,
        chapterTitle: chapter.title || 'Chương học',
        lessonTitle: lesson.title || 'Bài học',
        source
      });
      summaryResult[m.key] = result;
      successCount++;
    } catch (e) {
      console.warn(`[Admin AI Summary] Lỗi mode ${m.key}:`, e);
    }
  }

  if (successCount === 3) {
    if (statusBadge) statusBadge.textContent = '⏳ Đang lưu vào Firestore…';
    const writeRes = await writeSummary(subjectId, lesson.id, summaryResult);
    if (writeRes.ok) {
      lesson.aiSummary = lesson.aiSummary || { enabled: true };
      lesson.aiSummary.contentHash = hash;
      lesson.aiSummary.status = 'ready';
      lesson.aiSummary.updatedAt = new Date().toISOString();
      DB.saveSubjectDetails(subjectId, details, true);
      clearSessionCache(subjectId, lesson.id);
      showToast('🎉 Đã tạo và lưu thành công 3 bản tóm tắt lên Firestore!', 'success');
    } else {
      showToast(`⚠️ Không thể lưu Firestore (${writeRes.reason}). Vui lòng kiểm tra Firebase!`, 'error');
    }
  } else {
    showToast(`❌ Chỉ tạo được ${successCount}/3 bản tóm tắt. Vui lòng thử lại!`, 'error');
  }

  await adminLessonAiSettings(lesson, chapter, hostId);
}

function adminSelectInteractiveLesson(chapterId, lessonId) {
  _interactiveCurrentChapterId = chapterId;
  _interactiveCurrentLessonId = lessonId;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapterId; });
  var les = chap.lessons.find(function(l) { return l.id === lessonId; });
  adminRenderInteractiveChaptersTree();
  document.getElementById('admin-interactive-empty-hint').style.display = 'none';
  document.getElementById('admin-interactive-editor-form').classList.remove('hidden');
  document.getElementById('admin-edit-chapter-id').value = chapterId;
  document.getElementById('admin-edit-lesson-id').value = lessonId;
  document.getElementById('admin-lesson-title-input').value = les.title || '';
  document.getElementById('admin-lesson-duration-input').value = les.duration || '';
  document.getElementById('admin-lesson-status-select').value = les.status || 'published';
  var form = document.getElementById('admin-interactive-editor-form'); if (form && !document.getElementById('admin-ai-summary-settings')) { var aiHost = document.createElement('div'); aiHost.id = 'admin-ai-summary-settings'; aiHost.className = 'admin-ai-summary-settings'; form.appendChild(aiHost); } adminLessonAiSettings(les, chap);
  var badge = document.getElementById('admin-lesson-status-badge');
  badge.style.display = 'inline-block';
  if (les.status === 'draft') { badge.className = 'badge badge-sm badge-warning'; badge.textContent = 'Nhap'; }
  else { badge.className = 'badge badge-sm badge-success'; badge.textContent = 'Cong khai'; }
  if (les.blocks && Array.isArray(les.blocks)) {
    _interactiveBlocks = JSON.parse(JSON.stringify(les.blocks));
  } else if (les.content) {
    var parsedBlocks = []; var div = document.createElement('div'); div.innerHTML = les.content;
    var canParse = true;
    for (var node of div.childNodes) {
      if (node.nodeType === 3 && node.textContent.trim() === '') continue;
      var tag = (node.tagName || '').toLowerCase();
      if (!['p','h2','h3'].includes(tag)) { canParse = false; break; }
    }
    if (canParse && div.childNodes.length > 0) {
      div.childNodes.forEach(function(node) {
        if (node.nodeType === 3 && node.textContent.trim() === '') return;
        var tag2 = (node.tagName || '').toLowerCase();
        var bid = 'block_' + Date.now() + Math.random().toString().slice(2,8);
        if (tag2 === 'h2' || tag2 === 'h3') parsedBlocks.push({ id: bid, type: 'heading', content: node.innerHTML, settings: { level: tag2.toUpperCase() } });
        else if (tag2 === 'p') parsedBlocks.push({ id: bid, type: 'text', content: node.innerHTML, settings: {} });
      });
      _interactiveBlocks = parsedBlocks;
    } else { _interactiveBlocks = [{ id: 'block_' + Date.now(), type: 'legacyHtml', content: les.content, settings: {} }]; }
  } else { _interactiveBlocks = []; }
  adminRenderBlocks();
}

function adminRenderBlocks() {
  var container = document.getElementById('admin-block-editor-container');
  if (!container) return;
  if (_interactiveBlocks.length === 0) {
    container.innerHTML = '<div class="text-center text-muted text-xs p-4 border border-dashed rounded">Chua co noi dung. Bam them tieu de hoac doan van ben duoi.</div>';
    return;
  }
  var html = '';
  _interactiveBlocks.forEach(function(block, index) {
    var blockContentHtml = '';
    if (block.type === 'heading') {
      var level = (block.settings && block.settings.level) || 'H2';
      var htag = level.toLowerCase();
      blockContentHtml = '<div class="block-content block-heading-' + htag + '" contenteditable="true" data-placeholder="Nhap tieu de..." onblur="adminUpdateBlockContent(\'' + block.id + '\',this.innerText)" style="text-align:' + ((block.settings && block.settings.align) || 'left') + ';color:' + ((block.settings && block.settings.color) || 'inherit') + '">' + (block.content || '') + '</div>';
    } else if (block.type === 'text') {
      blockContentHtml = '<div class="block-content block-text" contenteditable="true" data-placeholder="Nhap doan van..." onblur="adminUpdateBlockContent(\'' + block.id + '\',this.innerText)" style="text-align:' + ((block.settings && block.settings.align) || 'left') + ';color:' + ((block.settings && block.settings.color) || 'inherit') + '">' + (block.content || '') + '</div>';
    } else if (block.type === 'legacyHtml') {
      blockContentHtml = '<div class="block-legacy-html"><strong>Noi dung cu (HTML):</strong><br>' + (block.content || '') + '</div>';
    } else {
      blockContentHtml = '<div class="text-muted text-xs p-2">Block type ' + block.type + ' chua duoc ho tro</div>';
    }
    html += '<div class="lesson-block" id="interactive-block-' + block.id + '" onclick="adminSelectBlock(\'' + block.id + '\')">' +
      '<div class="lesson-block-controls">' +
      '<button class="block-btn" onclick="event.stopPropagation();adminMoveBlock(' + index + ',-1)" ' + (index === 0 ? 'disabled' : '') + '><i class="fa-solid fa-arrow-up"></i></button>' +
      '<button class="block-btn" onclick="event.stopPropagation();adminMoveBlock(' + index + ',1)" ' + (index === _interactiveBlocks.length - 1 ? 'disabled' : '') + '><i class="fa-solid fa-arrow-down"></i></button>' +
      '<button class="block-btn" onclick="event.stopPropagation();adminDuplicateBlock(\'' + block.id + '\')"><i class="fa-solid fa-copy"></i></button>' +
      '<button class="block-btn delete" onclick="event.stopPropagation();adminDeleteBlock(\'' + block.id + '\')"><i class="fa-solid fa-trash"></i></button>' +
      '</div>' + blockContentHtml + '</div>';
  });
  container.innerHTML = html;
}

function adminAddBlock(type) {
  var newBlock = { id: 'block_' + Date.now() + Math.floor(Math.random()*1000), type: type, content: '', settings: type === 'heading' ? { level: 'H2' } : {} };
  _interactiveBlocks.push(newBlock);
  adminRenderBlocks();
  adminSelectBlock(newBlock.id);
  setTimeout(function() { var el = document.querySelector('#interactive-block-' + newBlock.id + ' .block-content'); if (el) el.focus(); }, 50);
}

function adminUpdateBlockContent(id, text) {
  var block = _interactiveBlocks.find(function(b) { return b.id === id; });
  if (block) block.content = text.trim();
}

function adminDeleteBlock(id) {
  _interactiveBlocks = _interactiveBlocks.filter(function(b) { return b.id !== id; });
  adminRenderBlocks();
  var panel = document.getElementById('admin-block-settings-panel');
  if (panel) panel.innerHTML = '<div class="text-center text-muted py-8 text-xs"><p>Chon mot khoi noi dung de chinh sua cai dat.</p></div>';
}

function adminDuplicateBlock(id) {
  var idx = _interactiveBlocks.findIndex(function(b) { return b.id === id; });
  if (idx !== -1) {
    var newBlock = JSON.parse(JSON.stringify(_interactiveBlocks[idx]));
    newBlock.id = 'block_' + Date.now() + Math.floor(Math.random()*1000);
    _interactiveBlocks.splice(idx + 1, 0, newBlock);
    adminRenderBlocks();
  }
}

function adminMoveBlock(index, direction) {
  if (index + direction < 0 || index + direction >= _interactiveBlocks.length) return;
  var temp = _interactiveBlocks[index];
  _interactiveBlocks[index] = _interactiveBlocks[index + direction];
  _interactiveBlocks[index + direction] = temp;
  adminRenderBlocks();
}

function adminSelectBlock(id) {
  document.querySelectorAll('.lesson-block').forEach(function(el) { el.classList.remove('active'); });
  var el = document.getElementById('interactive-block-' + id);
  if (el) el.classList.add('active');
  var block = _interactiveBlocks.find(function(b) { return b.id === id; });
  if (!block) return;
  var panel = document.getElementById('admin-block-settings-panel');
  var html = '<div class="font-bold text-xs mb-3 text-primary uppercase border-b pb-2">Cai dat khoi ' + block.type + '</div>';
  if (block.type === 'heading') {
    var selH2 = (block.settings && block.settings.level === 'H2') ? 'selected' : '';
    var selH3 = (block.settings && block.settings.level === 'H3') ? 'selected' : '';
    html += '<div class="form-group mb-3"><label class="text-xs font-bold">Cap do tieu de</label><select class="form-select text-xs" onchange="adminUpdateBlockSetting(\'' + id + '\',\'level\',this.value)"><option value="H2" ' + selH2 + '>Heading 2</option><option value="H3" ' + selH3 + '>Heading 3</option></select></div>';
  }
  if (block.type === 'heading' || block.type === 'text') {
    var aLeft = (block.settings && block.settings.align === 'left') ? 'selected' : '';
    var aCenter = (block.settings && block.settings.align === 'center') ? 'selected' : '';
    var aRight = (block.settings && block.settings.align === 'right') ? 'selected' : '';
    html += '<div class="form-group mb-3"><label class="text-xs font-bold">Can le</label><select class="form-select text-xs" onchange="adminUpdateBlockSetting(\'' + id + '\',\'align\',this.value)"><option value="left" ' + aLeft + '>Trai</option><option value="center" ' + aCenter + '>Giua</option><option value="right" ' + aRight + '>Phai</option></select></div>';
    html += '<div class="form-group mb-3"><label class="text-xs font-bold">Mau chu</label><input type="color" value="' + ((block.settings && block.settings.color) || '#000000') + '" onchange="adminUpdateBlockSetting(\'' + id + '\',\'color\',this.value)" style="width:100%;height:32px;border:none;cursor:pointer;background:transparent;"></div>';
  }
  if (block.type === 'legacyHtml') html += '<div class="text-xs text-muted">Khoi nay chua ma HTML cu. Se duoc ho tro chinh sua nang cao o cac ban cap nhat sau.</div>';
  panel.innerHTML = html;
}

function adminUpdateBlockSetting(id, key, value) {
  var block = _interactiveBlocks.find(function(b) { return b.id === id; });
  if (block) { if (!block.settings) block.settings = {}; block.settings[key] = value; adminRenderBlocks(); adminSelectBlock(id); }
}

function adminSaveInteractiveLesson(status) {
  if (!_interactiveCurrentSubjectId || !_interactiveCurrentChapterId || !_interactiveCurrentLessonId) return;
  var title = document.getElementById('admin-lesson-title-input').value.trim();
  if (!title) { showToast('Vui long nhap ten bai hoc!', 'error'); return; }
  var duration = document.getElementById('admin-lesson-duration-input').value.trim();
  var formStatus = status || document.getElementById('admin-lesson-status-select').value;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  var chap = details.chapters.find(function(c) { return c.id === _interactiveCurrentChapterId; });
  var les = chap.lessons.find(function(l) { return l.id === _interactiveCurrentLessonId; });
  les.title = title; les.duration = duration; les.status = formStatus;
  les.blocks = JSON.parse(JSON.stringify(_interactiveBlocks));
  var genHtml = '';
  _interactiveBlocks.forEach(function(b) {
    if (b.type === 'heading') { var htag = (b.settings && b.settings.level && b.settings.level.toLowerCase()) || 'h2'; genHtml += '<' + htag + ' style="text-align:' + ((b.settings && b.settings.align) || 'left') + ';color:' + ((b.settings && b.settings.color) || 'inherit') + '">' + (b.content || '') + '</' + htag + '>'; }
    else if (b.type === 'text') genHtml += '<p style="text-align:' + ((b.settings && b.settings.align) || 'left') + ';color:' + ((b.settings && b.settings.color) || 'inherit') + '">' + (b.content || '') + '</p>';
    else if (b.type === 'legacyHtml') genHtml += b.content || '';
  });
  les.content = genHtml; les.type = 'editor';
  var ai = les.aiSummary || (les.aiSummary = { enabled:false, cache:{} }); if (ai.contentHash) ai.status = 'stale';
  DB.saveSubjectDetails(_interactiveCurrentSubjectId, details).then(function(result) {
    if (!result.ok) {
      showToast('Không thể lưu bài giảng: ' + (result.sync?.reason || 'lỗi ghi dữ liệu'), 'error');
    } else if (result.localFileSaved) {
      showToast('Đã lưu bài giảng vào data/subject_details.json. Commit/push để cập nhật cho người dùng.', 'success');
    } else {
      showToast('Da luu bai hoc (' + formStatus + ')!', 'success');
    }
  });
  adminRenderInteractiveChaptersTree();
  document.getElementById('admin-lesson-status-select').value = formStatus;
  var badge = document.getElementById('admin-lesson-status-badge');
  if (formStatus === 'draft') { badge.className = 'badge badge-sm badge-warning'; badge.textContent = 'Nhap'; }
  else { badge.className = 'badge badge-sm badge-success'; badge.textContent = 'Cong khai'; }
}

function adminOpenAddChapterModal() {
  var title = prompt('Nhap ten chuong moi:');
  if (!title) return;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  if (!details.chapters) details.chapters = [];
  details.chapters.push({ id: 'chap_' + Date.now(), title: title, lessons: [] });
  DB.saveSubjectDetails(_interactiveCurrentSubjectId, details);
  adminRenderInteractiveChaptersTree();
  showToast('Da them chuong moi', 'success');
}

function adminDeleteChapter(chapterId) {
  if (!confirm('Ban co chac chan muon xoa chuong nay?')) return;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  details.chapters = details.chapters.filter(function(c) { return c.id !== chapterId; });
  if (_interactiveCurrentChapterId === chapterId) { adminHideInteractiveEditor(); _interactiveCurrentChapterId = null; _interactiveCurrentLessonId = null; }
  DB.saveSubjectDetails(_interactiveCurrentSubjectId, details);
  adminRenderInteractiveChaptersTree();
}

function adminOpenAddLessonModal(chapterId) {
  var title = prompt('Nhap ten bai hoc moi:');
  if (!title) return;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapterId; });
  if (!chap) return;
  if (!chap.lessons) chap.lessons = [];
  var newLesson = { id: 'les_' + Date.now(), title: title, duration: '10:00', status: 'draft', type: 'editor', blocks: [], content: '' };
  chap.lessons.push(newLesson);
  DB.saveSubjectDetails(_interactiveCurrentSubjectId, details);
  adminRenderInteractiveChaptersTree();
  adminSelectInteractiveLesson(chapterId, newLesson.id);
  showToast('Da them bai hoc moi', 'success');
}

function adminDeleteLesson(chapterId, lessonId) {
  if (!confirm('Ban co chac chan muon xoa bai hoc nay?')) return;
  var details = DB.getSubjectDetails(_interactiveCurrentSubjectId);
  var chap = details.chapters.find(function(c) { return c.id === chapterId; });
  if (!chap) return;
  chap.lessons = chap.lessons.filter(function(l) { return l.id !== lessonId; });
  if (_interactiveCurrentLessonId === lessonId) { adminHideInteractiveEditor(); _interactiveCurrentLessonId = null; }
  DB.saveSubjectDetails(_interactiveCurrentSubjectId, details);
  adminRenderInteractiveChaptersTree();
}

function adminPreviewLessonAsStudent() {
  if (!_interactiveCurrentSubjectId || !_interactiveCurrentLessonId) { showToast('Vui long chon bai hoc de xem truoc.', 'error'); return; }
  adminSaveInteractiveLesson('draft');
  NavController.openSubjectDetail(_interactiveCurrentSubjectId);
  var lesId = _interactiveCurrentLessonId;
  setTimeout(function() { if (typeof studySelectLesson === 'function') studySelectLesson(_interactiveCurrentSubjectId, null, lesId); }, 300);
}

Object.assign(window, {
  adminLoadInteractiveLessons, adminOnInteractiveSubjectChange, adminOpenAddChapterModal,
  adminOpenAddLessonModal, adminSelectInteractiveLesson, adminDeleteChapter, adminDeleteLesson,
  adminAddBlock, adminUpdateBlockContent, adminUpdateBlockSetting, adminDeleteBlock,
  adminDuplicateBlock, adminMoveBlock, adminSelectBlock, adminSaveInteractiveLesson,
  adminPreviewLessonAsStudent,
});


/* --- ADMIN REVIEW LESSON SETTINGS --- */
var _reviewLessonSubjectId=null,_reviewLessonChapterId=null,_reviewLessonId=null,_reviewLessonDocumentEditor=null,_reviewLessonMediaItems=[],_reviewLessonSelectedMediaId=null,_reviewLessonDocumentTimer=null,_reviewLessonMediaDrag=null;
function _reviewActive(){var d=DB.getSubjectDetails(_reviewLessonSubjectId),c=d&&(d.chapters||[]).find(function(x){return x.id===_reviewLessonChapterId}),l=c&&(c.lessons||[]).find(function(x){return x.id===_reviewLessonId});return{details:d,chapter:c,lesson:l};}
function _reviewClamp(v,f,min,max){v=Number(v);return Math.min(max,Math.max(min,Number.isFinite(v)?v:f));}
function _reviewMediaId(){return'review_media_'+Date.now()+'_'+Math.random().toString(36).slice(2,7);}
function _reviewDoc(l,create){var b=(l.blocks||[]).find(function(x){return x.type==='lessonDocument'});if(!b&&create){b={type:'lessonDocument',content:''};l.blocks=Array.isArray(l.blocks)?l.blocks:[];l.blocks.unshift(b)}return b;}
function initReviewLessonAdmin(subjectId){var select=document.getElementById('review-lesson-subject-select'),subjects=getAllSubjects();if(!select)return;if(!subjects.length){select.innerHTML='<option value="">Không có môn học</option>';return}var selected=subjectId||_reviewLessonSubjectId||select.value||subjects[0].id;if(!subjects.some(function(x){return x.id===selected}))selected=subjects[0].id;select.innerHTML=subjects.map(function(x){return'<option value="'+escapeHtml(x.id)+'">'+escapeHtml((x.code||x.id)+' - '+(x.name||'Môn học'))+'</option>'}).join('');select.value=selected;if(selected!==_reviewLessonSubjectId){destroyReviewLessonDocumentEditor();_reviewLessonChapterId=_reviewLessonId=null}_reviewLessonSubjectId=selected;_reviewLessonMediaItems=[];_reviewLessonSelectedMediaId=null;renderReviewLessonTree();}
function renderReviewLessonTree(){var tree=document.getElementById('review-lesson-tree'),d=DB.getSubjectDetails(_reviewLessonSubjectId),chapters=d&&d.chapters||[];if(!tree)return;tree.innerHTML=chapters.length?chapters.map(function(c,i){var lessons=c.lessons||[];return'<section class="review-lesson-admin-chapter"><h5>'+escapeHtml(c.title||('Chương '+(i+1)))+'</h5>'+(lessons.length?lessons.map(function(l){return'<button type="button" class="review-lesson-admin-tree-item'+(l.id===_reviewLessonId?' active':'')+'" onclick="selectReviewLesson(\''+escapeHtml(c.id)+'\',\''+escapeHtml(l.id)+'\')"><span>'+escapeHtml(l.title||'Bài giảng chưa đặt tên')+'</span><small>'+(l.status==='published'?'Công khai':'Nháp')+'</small></button>'}).join(''):'<p class="text-xs text-muted">Chưa có bài giảng.</p>')+'</section>'}).join(''):'<p class="text-xs text-muted">Môn học chưa có chương.</p>';}
function _reviewLegacyMediaHtml(blocks){return (blocks||[]).filter(function(b){return b.type==='image'||b.type==='video'}).map(function(b){if(b.type==='image'&&/^https?:\/\//i.test(b.src||''))return '<p><img src="'+escapeHtml(b.src)+'" alt="'+escapeHtml(b.alt||'')+'" style="width:'+Math.min(100,Math.max(12,Number(b.width)||36))+'%"></p>';if(b.type==='video'&&/^https?:\/\//i.test(b.src||''))return '<p><a href="'+escapeHtml(b.src)+'" target="_blank" rel="noopener noreferrer">Mở video bài giảng</a></p>';return ''}).join('');}
function selectReviewLesson(chapterId,lessonId){destroyReviewLessonDocumentEditor();_reviewLessonChapterId=chapterId;_reviewLessonId=lessonId;var a=_reviewActive();if(!a.lesson)return;document.getElementById('review-lesson-title').value=a.lesson.title||'';document.getElementById('review-lesson-status').value=a.lesson.status||'draft';var doc=_reviewDoc(a.lesson,true),legacy=_reviewLegacyMediaHtml(a.lesson.blocks);if(legacy&&doc.content.indexOf('data-review-inline-migrated')<0){doc.content+=(doc.content?'<p><br></p>':'')+'<div data-review-inline-migrated="true">'+legacy+'</div>';a.lesson.blocks=[doc];}_reviewLessonMediaItems=[];_reviewLessonSelectedMediaId=null;renderReviewLessonTree();initReviewLessonDocumentEditor(doc.content||'');var mediaPanel=document.querySelector('.review-lesson-admin-media');if(mediaPanel){var aiHost=document.getElementById('admin-review-ai-summary-settings');if(!aiHost){aiHost=document.createElement('div');aiHost.id='admin-review-ai-summary-settings';aiHost.className='admin-ai-summary-settings';aiHost.style.marginTop='16px';mediaPanel.appendChild(aiHost);}adminLessonAiSettings(a.lesson,a.chapter,'admin-review-ai-summary-settings');}}
function createReviewLesson(){var a=_reviewActive(),cs=a.details&&a.details.chapters||[],c=cs.find(function(x){return x.id===_reviewLessonChapterId})||cs[0];if(!c)return showToast('Hãy tạo ít nhất một chương trước.','error');var title=prompt('Tên bài giảng mới:','Bài giảng ôn tập mới');if(!title)return;c.lessons=c.lessons||[];var l={id:'les_review_'+Date.now(),title:title.trim(),duration:'10:00',status:'draft',type:'editor',blocks:[{type:'lessonDocument',content:''}],content:''};c.lessons.push(l);_reviewLessonChapterId=c.id;_reviewLessonId=l.id;DB.saveSubjectDetails(_reviewLessonSubjectId,a.details).then(function(){selectReviewLesson(c.id,l.id)});}
function updateReviewLessonMetadata(key,value){var l=_reviewActive().lesson;if(!l||!['title','status'].includes(key))return;l[key]=key==='status'?(value==='published'?'published':'draft'):String(value||'');renderReviewLessonTree();}
async function initReviewLessonDocumentEditor(content){var textarea=document.getElementById('admin-review-lesson-document-editor');if(!textarea||!_reviewLessonId)return;try{await ensureTinyMCE();}catch(e){textarea.value=content||'';return showToast('Không thể tải thư viện TinyMCE. Vui lòng kiểm tra kết nối mạng.','error');}tinymce.init({selector:'#admin-review-lesson-document-editor',height:520,menubar:false,plugins:'lists link image media table wordcount',toolbar:'undo redo | blocks | bold italic underline forecolor backcolor | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | link image media reviewFloatingMedia table | removeformat | wordcount',branding:false,entity_encoding:'raw',convert_urls:false,images_upload_handler:function(blobInfo){return new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result)};reader.onerror=function(){reject('Không đọc được ảnh')};reader.readAsDataURL(blobInfo.blob())})},content_style:'body { position: relative; min-height: 500px; margin: 0; padding: 18px 24px; font-family: Inter, sans-serif; font-size: 15px; line-height: 1.8; } p { margin: 0 0 14px; } h2,h3,h4 { margin: 26px 0 10px; line-height: 1.3; } ul,ol { margin: 0 0 16px; padding-left: 1.5em; } img:not(.review-floating-media) { display: block; max-width: 100%; height: auto; margin: 18px auto; } img.review-floating-media { max-width: min(70%, 560px); height: auto; box-sizing: border-box; } table { border-collapse: collapse; width: 100%; margin: 16px 0; } th,td { border:1px solid #9ca3af; padding:8px; }',setup:function(editor){editor.ui.registry.addButton('reviewFloatingMedia',{icon:'image',tooltip:'Bật/tắt ảnh nổi kéo tự do',onAction:function(){reviewLessonToggleFloatingMedia(editor)}});editor.on('init',function(){_reviewLessonDocumentEditor=editor;editor.setContent(content||'');scheduleReviewLessonMathPreview()});bindReviewLessonFloatingMedia(editor);editor.on('input change undo redo',function(){syncReviewLessonDocumentContent();scheduleReviewLessonMathPreview()})}}).catch(function(){showToast('Không thể khởi tạo TinyMCE.','error')});}
function reviewLessonToggleFloatingMedia(editor) { var image = editor.selection.getNode(); if (!image || image.nodeName !== 'IMG') return showToast('Chọn một ảnh trước khi bật ảnh nổi.', 'info'); image.classList.toggle('review-floating-media'); if (image.classList.contains('review-floating-media')) { var body = editor.getBody(), parent = image.parentNode; if (parent && parent !== body && parent.childNodes.length === 1) { parent.removeChild(image); body.appendChild(image); parent.remove(); } image.setAttribute('data-review-float-x', image.getAttribute('data-review-float-x') || '12'); image.setAttribute('data-review-float-y', image.getAttribute('data-review-float-y') || '12'); image.setAttribute('contenteditable', 'false'); image.style.position = 'absolute'; image.style.left = image.getAttribute('data-review-float-x') + 'px'; image.style.top = image.getAttribute('data-review-float-y') + 'px'; image.style.cursor = 'move'; var textTarget = body.querySelector('p:not(:empty)') || body.appendChild(editor.getDoc().createElement('p')); editor.selection.select(textTarget, true); editor.selection.collapse(false); editor.focus(); } else { image.removeAttribute('data-review-float-x'); image.removeAttribute('data-review-float-y'); image.removeAttribute('contenteditable'); image.style.removeProperty('position'); image.style.removeProperty('left'); image.style.removeProperty('top'); image.style.removeProperty('cursor'); } syncReviewLessonDocumentContent(); }
function bindReviewLessonFloatingMedia(editor) { var drag = null; editor.on('init', function() { editor.getBody().addEventListener('pointerdown', function(event) { var image = event.target; if (!image.matches || !image.matches('img.review-floating-media')) return; event.preventDefault(); var startX = event.clientX, startY = event.clientY, left = Number(image.getAttribute('data-review-float-x') || 0), top = Number(image.getAttribute('data-review-float-y') || 0); drag = { image: image, startX: startX, startY: startY, left: left, top: top }; image.setPointerCapture(event.pointerId); }); editor.getBody().addEventListener('pointermove', function(event) { if (!drag) return; var x = Math.max(-240, Math.min(900, drag.left + event.clientX - drag.startX)), y = Math.max(-240, Math.min(1600, drag.top + event.clientY - drag.startY)); drag.image.setAttribute('data-review-float-x', String(x)); drag.image.setAttribute('data-review-float-y', String(y)); drag.image.style.left = x + 'px'; drag.image.style.top = y + 'px'; }); editor.getBody().addEventListener('pointerup', function() { if (!drag) return; drag = null; syncReviewLessonDocumentContent(); }); }); }
function getReviewLessonDocumentContent(){var live=window.tinymce&&window.tinymce.get('admin-review-lesson-document-editor');if(live)return live.getContent();if(_reviewLessonDocumentEditor)return _reviewLessonDocumentEditor.getContent();return(document.getElementById('admin-review-lesson-document-editor')||{}).value||'';}
function syncReviewLessonDocumentContent(flush){clearTimeout(_reviewLessonDocumentTimer);var sync=function(){var l=_reviewActive().lesson;if(l)_reviewDoc(l,true).content=getReviewLessonDocumentContent();};if(flush)sync();else _reviewLessonDocumentTimer=setTimeout(sync,300);}
function destroyReviewLessonDocumentEditor(){clearTimeout(_reviewLessonDocumentTimer);clearTimeout(_reviewMathPreviewTimer);syncReviewLessonDocumentContent(true);var mathPanel=document.getElementById('review-lesson-math-preview');if(mathPanel){mathPanel.classList.add('hidden');mathPanel.innerHTML='';}if(_reviewLessonDocumentEditor){_reviewLessonDocumentEditor.remove();_reviewLessonDocumentEditor=null;}}
function addReviewLessonMedia(type){if(!_reviewLessonId)return showToast('Hãy chọn bài giảng trước.','info');var item={id:_reviewMediaId(),type:type,src:'',alt:'',x:8+(_reviewLessonMediaItems.length%4)*8,y:8+(_reviewLessonMediaItems.length%4)*8,width:36,height:28,zIndex:_reviewLessonMediaItems.length+1};_reviewLessonMediaItems.push(item);_reviewLessonSelectedMediaId=item.id;renderReviewLessonMediaCanvas();}
function renderReviewLessonMediaCanvas(){var canvas=document.getElementById('review-lesson-media-canvas'),props=document.getElementById('review-lesson-media-properties');if(!canvas||!props)return;canvas.innerHTML=_reviewLessonMediaItems.length?_reviewLessonMediaItems.map(function(item){var p=item.type==='image'&&item.src?'<img src="'+escapeHtml(item.src)+'" alt="'+escapeHtml(item.alt)+'">':'<span><i class="fa-solid fa-'+(item.type==='image'?'image':'video')+'"></i> '+(item.src?'Đã liên kết':'Nhập URL')+'</span>';return'<div class="review-lesson-media-item '+item.type+(item.id===_reviewLessonSelectedMediaId?' selected':'')+'" data-id="'+item.id+'" style="left:'+item.x+'%;top:'+item.y+'%;width:'+item.width+'%;height:'+item.height+'%;z-index:'+item.zIndex+'" onpointerdown="startReviewLessonMediaDrag(event,\''+item.id+'\',false)">'+p+'<button type="button" class="review-lesson-media-resize" aria-label="Đổi kích thước" onpointerdown="startReviewLessonMediaDrag(event,\''+item.id+'\',true)"></button></div>'}).join(''):'<p class="review-lesson-admin-empty">Thêm ảnh hoặc video để bố cục.</p>';var item=_reviewLessonMediaItems.find(function(x){return x.id===_reviewLessonSelectedMediaId});props.innerHTML=item?'<h5>Thuộc tính</h5><label>URL<input value="'+escapeHtml(item.src)+'" oninput="updateReviewLessonMedia(\''+item.id+'\',\'src\',this.value)"></label><label>Alt / mô tả<input value="'+escapeHtml(item.alt)+'" oninput="updateReviewLessonMedia(\''+item.id+'\',\'alt\',this.value)"></label><div class="review-lesson-admin-media-grid"><label>X %<input type="number" value="'+item.x+'" oninput="updateReviewLessonMedia(\''+item.id+'\',\'x\',this.value)"></label><label>Y %<input type="number" value="'+item.y+'" oninput="updateReviewLessonMedia(\''+item.id+'\',\'y\',this.value)"></label><label>Rộng %<input type="number" value="'+item.width+'" oninput="updateReviewLessonMedia(\''+item.id+'\',\'width\',this.value)"></label><label>Cao %<input type="number" value="'+item.height+'" oninput="updateReviewLessonMedia(\''+item.id+'\',\'height\',this.value)"></label></div><button type="button" class="btn btn-danger btn-sm" onclick="deleteReviewLessonMedia(\''+item.id+'\')">Xóa media</button>':'<p>Chọn ảnh hoặc video để chỉnh thuộc tính.</p>';}
function selectReviewLessonMedia(id){_reviewLessonSelectedMediaId=id;renderReviewLessonMediaCanvas();}
function updateReviewLessonMedia(id,key,value){var item=_reviewLessonMediaItems.find(function(x){return x.id===id});if(!item)return;if(['x','y','width','height','zIndex'].includes(key)){var min=key==='width'?12:key==='height'?8:key==='zIndex'?1:0;item[key]=_reviewClamp(value,item[key],min,key==='zIndex'?99:100);if(key==='x')item.x=Math.min(item.x,100-item.width);if(key==='y')item.y=Math.min(item.y,100-item.height)}else item[key]=String(value||'');renderReviewLessonMediaCanvas();}
function startReviewLessonMediaDrag(event,id,resize){var canvas=document.getElementById('review-lesson-media-canvas'),item=_reviewLessonMediaItems.find(function(x){return x.id===id});if(!canvas||!item)return;event.preventDefault();event.stopPropagation();_reviewLessonSelectedMediaId=id;_reviewLessonMediaDrag={id:id,resize:resize,startX:event.clientX,startY:event.clientY,x:item.x,y:item.y,width:item.width,height:item.height,rect:canvas.getBoundingClientRect()};canvas.setPointerCapture&&canvas.setPointerCapture(event.pointerId);canvas.onpointermove=moveReviewLessonMediaDrag;canvas.onpointerup=endReviewLessonMediaDrag;canvas.onpointercancel=endReviewLessonMediaDrag;renderReviewLessonMediaCanvas();}
function moveReviewLessonMediaDrag(event){var d=_reviewLessonMediaDrag,item=d&&_reviewLessonMediaItems.find(function(x){return x.id===d.id});if(!item)return;var dx=(event.clientX-d.startX)/d.rect.width*100,dy=(event.clientY-d.startY)/d.rect.height*100;if(d.resize){item.width=_reviewClamp(d.width+dx,12,12,100-item.x);item.height=_reviewClamp(d.height+dy,8,8,100-item.y)}else{item.x=_reviewClamp(d.x+dx,0,0,100-item.width);item.y=_reviewClamp(d.y+dy,0,0,100-item.height)}renderReviewLessonMediaCanvas();}
function endReviewLessonMediaDrag(){var canvas=document.getElementById('review-lesson-media-canvas');if(canvas)canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null;_reviewLessonMediaDrag=null;}
function deleteReviewLessonMedia(id){_reviewLessonMediaItems=_reviewLessonMediaItems.filter(function(x){return x.id!==id});_reviewLessonSelectedMediaId=_reviewLessonMediaItems[0]&&_reviewLessonMediaItems[0].id;renderReviewLessonMediaCanvas();}
async function saveReviewLesson(status){var a=_reviewActive();if(!a.lesson)return false;syncReviewLessonDocumentContent(true);var publishing=status==='published',localEditor=DB.isLocalSubjectDetailsEditor(),idToken=publishing&&!localEditor?await AuthModule.getIdToken():'';if(publishing&&!localEditor&&!idToken){showToast('Không thể đăng công khai: chưa có phiên Firebase hợp lệ. Hãy đăng nhập Google thật bằng tài khoản được cấp quyền quản trị trên máy chủ.','error');return false;}a.lesson.title=(document.getElementById('review-lesson-title').value||a.lesson.title||'Bài giảng ôn tập').trim();a.lesson.status=publishing?'published':'draft';var doc=_reviewDoc(a.lesson,true),html=getReviewLessonDocumentContent();doc.content=html;a.lesson.blocks=[doc];a.lesson.content=html;a.lesson.type='editor';if(publishing)a.details.status='published';var result=await DB.saveSubjectDetails(_reviewLessonSubjectId,a.details,!publishing,idToken);renderReviewLessonTree();if(!result.ok){showToast('Chưa thể lưu bài giảng: '+(result.sync&&result.sync.reason||'không thể ghi dữ liệu')+'. Bản cục bộ trên trình duyệt vẫn còn.','error');}else if(result.localFileSaved){showToast('Đã lưu bài giảng vào data/subject_details.json. Commit/push để cập nhật cho người dùng.','success');}else if(publishing){showToast('Đã đăng công khai bài giảng.','success');}else{showToast('Đã lưu nháp trên thiết bị này. Dùng “Đăng công khai” để sinh viên xem.','success');}return result;}
function previewReviewLesson(){if(!_reviewLessonId)return showToast('Hãy chọn bài giảng để xem trước.','info');saveReviewLesson('draft').then(function(){if(window.renderStudyReader)window.renderStudyReader({subjectId:_reviewLessonSubjectId,chapterId:_reviewLessonChapterId,lessonId:_reviewLessonId,returnPage:'admin'})});}
var _reviewMathPreviewTimer=null;
function scheduleReviewLessonMathPreview(){clearTimeout(_reviewMathPreviewTimer);var panel=document.getElementById('review-lesson-math-preview');if(!panel||panel.classList.contains('hidden'))return;_reviewMathPreviewTimer=setTimeout(function(){renderReviewLessonMathPreview()},350);}
function toggleReviewLessonMathPreview(){var panel=document.getElementById('review-lesson-math-preview');if(!panel)return;var show=panel.classList.contains('hidden');panel.classList.toggle('hidden',!show);if(show)renderReviewLessonMathPreview();}
async function renderReviewLessonMathPreview(){var panel=document.getElementById('review-lesson-math-preview');if(!panel||panel.classList.contains('hidden'))return;var source=getReviewLessonDocumentContent();panel.innerHTML=safeStudyReaderRichText(source)||'<p class="text-muted">Chưa có nội dung để xem.</p>';if(!containsMath(source)){panel.insertAdjacentHTML('afterbegin','<p class="review-lesson-math-preview-hint">Bài giảng này không có công thức LaTeX.</p>');return;}var rendered=await renderMathIn(panel);if(!rendered)panel.insertAdjacentHTML('afterbegin','<p class="review-lesson-math-preview-hint">Không tải được thư viện công thức. Nội dung LaTeX vẫn giữ nguyên.</p>');}
Object.assign(window, {
  adminToggleLessonAi,
  adminGenerateLessonAiSummaries,
  adminLessonAiSettings,
  initCurriculumSummaryPage,
  runCurriculumSummary,
  initReviewLessonAdmin,
  renderReviewLessonTree,
  selectReviewLesson,
  createReviewLesson,
  updateReviewLessonMetadata,
  initReviewLessonDocumentEditor,
  syncReviewLessonDocumentContent,
  destroyReviewLessonDocumentEditor,
  addReviewLessonMedia,
  renderReviewLessonMediaCanvas,
  selectReviewLessonMedia,
  updateReviewLessonMedia,
  startReviewLessonMediaDrag,
  moveReviewLessonMediaDrag,
  endReviewLessonMediaDrag,
  deleteReviewLessonMedia,
  saveReviewLesson,
  previewReviewLesson,
  toggleReviewLessonMathPreview
});


// AI Generation Tab Management
document.addEventListener('DOMContentLoaded', () => {
  // Tab switching
  document.querySelectorAll('.ai-gen-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      
      // Update tab buttons
      document.querySelectorAll('.ai-gen-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      // Update tab content
      document.querySelectorAll('.ai-gen-tab-content').forEach(content => {
        content.classList.remove('active');
      });
      document.querySelector(`[data-tab-content="${tabName}"]`)?.classList.add('active');
    });
  });

  // Difficulty level selection
  document.querySelectorAll('.ai-difficulty').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
    });
  });

  // Chip selection
  document.querySelectorAll('.ai-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      if (!chip.disabled) {
        chip.classList.toggle('active');
      }
    });
  });

  // File upload drag & drop
  const dropzone = document.getElementById('file-upload-dropzone');
  if (dropzone) {
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
      e.preventDefault();
      e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
      dropzone.addEventListener(eventName, () => {
        dropzone.classList.add('drag-active');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, () => {
        dropzone.classList.remove('drag-active');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files.length) {
        document.getElementById('source-file-upload').files = files;
        handleFileUpload({ target: { files } });
      }
    });
  }

  // Cấu hình chỉ mở khi đã có nội dung tài liệu dùng được
  syncSourceConfigVisibility();
  document.getElementById('source-content')?.addEventListener('input', syncSourceConfigVisibility);
});
