import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CERA_INTENTS,
  DEFAULT_PREMIUM_MODEL_ID,
  classifyCeraIntent
} from '../modules/ceraIntent.js';

const WITH_QUESTION = { hasCurrentQuestion: true, isExamReview: false };

test('văn bản thường rơi vào nhánh chat', () => {
  assert.deepEqual(classifyCeraIntent('xin chào bạn'), { intent: CERA_INTENTS.CHAT });
  assert.deepEqual(classifyCeraIntent('  '), { intent: CERA_INTENTS.CHAT });
});

test('Premium đứng đầu bảng ưu tiên và giữ model mặc định deepseek-r1', () => {
  const state = { isPremium: true, hasCurrentQuestion: true, isExamReview: false };
  assert.deepEqual(
    classifyCeraIntent('câu này sai rồi, giải thích tại sao giúp mình', state),
    { intent: CERA_INTENTS.PREMIUM, modelId: DEFAULT_PREMIUM_MODEL_ID }
  );
  assert.deepEqual(
    classifyCeraIntent('câu 15', { premiumModelId: 'gpt-4o', hasCurrentQuestion: true }),
    { intent: CERA_INTENTS.PREMIUM, modelId: 'gpt-4o' }
  );
});

test('báo câu sai cần có câu hỏi hiện tại và không ở màn xem lại bài thi', () => {
  for (const text of ['câu này sai', 'Câu 15 bị sai rồi', 'câu đó không đúng', 'câu này nhầm rồi']) {
    assert.equal(classifyCeraIntent(text, WITH_QUESTION).intent, CERA_INTENTS.VERIFY_QUESTION, text);
  }
  assert.equal(classifyCeraIntent('câu này sai', {}).intent, CERA_INTENTS.CHAT);
  assert.equal(
    classifyCeraIntent('câu này sai', { hasCurrentQuestion: true, isExamReview: true }).intent,
    CERA_INTENTS.CHAT
  );
});

test('xác minh câu hỏi ưu tiên hơn thao tác văn bản và hỏi câu hiện tại', () => {
  const state = { hasCurrentQuestion: true, isExamReview: false };
  assert.equal(
    classifyCeraIntent('câu này sai rồi, tóm tắt và phân tích lại giúp mình', state).intent,
    CERA_INTENTS.VERIFY_QUESTION
  );
  assert.equal(
    classifyCeraIntent('câu 15 bị sai, giải thích tại sao', state).intent,
    CERA_INTENTS.VERIFY_QUESTION
  );
});

test('thao tác văn bản đứng trước tìm câu theo ID và câu hiện tại', () => {
  assert.equal(classifyCeraIntent('tóm tắt bài này giúp mình').intent, CERA_INTENTS.ACTION);
  assert.equal(classifyCeraIntent('DỊCH sang tiếng Anh').intent, CERA_INTENTS.ACTION);
  assert.equal(classifyCeraIntent('giải thích tại sao histamine bị giới hạn').intent, CERA_INTENTS.ACTION);
  assert.equal(classifyCeraIntent('so sánh QCVN và Codex').intent, CERA_INTENTS.ACTION);
  assert.equal(
    classifyCeraIntent('câu này', { hasCurrentQuestion: true, isExamReview: true, isPremium: false }).intent,
    CERA_INTENTS.CHAT
  );
  // "dịch câu này" chứa cả thao tác lẫn từ khóa câu hiện tại → thao tác thắng.
  assert.equal(classifyCeraIntent('dịch câu này', WITH_QUESTION).intent, CERA_INTENTS.ACTION);
});

test('tìm câu theo ID nhận đúng định dạng và trả về số câu', () => {
  assert.deepEqual(classifyCeraIntent('câu 15'), { intent: CERA_INTENTS.QUESTION_BY_ID, questionId: 15 });
  assert.deepEqual(classifyCeraIntent('  Câu số 8 '), { intent: CERA_INTENTS.QUESTION_BY_ID, questionId: 8 });
  assert.deepEqual(classifyCeraIntent('câu #7'), { intent: CERA_INTENTS.QUESTION_BY_ID, questionId: 7 });
  // Hành vi cũ: phải có chữ "câu" mở đầu, "#12" đứng một mình không phải truy vấn theo ID.
  assert.equal(classifyCeraIntent('#12').intent, CERA_INTENTS.CHAT);
  // Có chữ "sai" phía sau thì không còn là truy vấn theo ID.
  assert.equal(classifyCeraIntent('câu 15 sai', {}).intent, CERA_INTENTS.CHAT);
});

test('câu hiện tại chỉ nhận khi có ngữ cảnh và không phải màn xem lại bài thi', () => {
  for (const text of ['câu này', 'câu trên', 'câu đó', 'câu hiện tại', 'cho tớ hỏi câu này nha']) {
    assert.equal(classifyCeraIntent(text, WITH_QUESTION).intent, CERA_INTENTS.CURRENT_QUESTION, text);
  }
  assert.equal(classifyCeraIntent('câu này', {}).intent, CERA_INTENTS.CHAT);
  assert.equal(
    classifyCeraIntent('câu này', { hasCurrentQuestion: true, isExamReview: true }).intent,
    CERA_INTENTS.CHAT
  );
});

test('hàm phân loại là thuần, không đụng mạng, DOM hay dữ liệu', () => {
  const oldFetch = globalThis.fetch;
  const oldWindow = globalThis.window;
  const oldLocalStorage = globalThis.localStorage;
  const state = Object.freeze({ hasCurrentQuestion: true, isExamReview: false });
  let touched = 0;
  globalThis.fetch = () => { touched++; throw new Error('không được gọi mạng'); };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    get() { touched++; throw new Error('không được đụng DOM'); }
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { touched++; throw new Error('không được đụng dữ liệu'); }
  });
  try {
    assert.equal(classifyCeraIntent('câu này', state).intent, CERA_INTENTS.CURRENT_QUESTION);
    assert.equal(classifyCeraIntent('câu 3', state).intent, CERA_INTENTS.QUESTION_BY_ID);
    assert.equal(classifyCeraIntent('xin chào', state).intent, CERA_INTENTS.CHAT);
    assert.equal(touched, 0);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
    if (oldLocalStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldLocalStorage;
  }
});
