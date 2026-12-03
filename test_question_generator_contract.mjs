/**
 * AI Question Generation Contract Tests (mocked AI provider)
 *
 * Verifies the unified result contract of QuestionGenerator.generate():
 * - status: 'completed' | 'partial' | 'failed'
 * - success: true only when the requested number of questions was produced
 * - requestedCount vs actualCount / shortfall
 * - stable error codes for failed turns
 *
 * AI provider is mocked via global.fetch — no real API key / network call.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { QuestionGenerator, resolveQuestionGenerationStatus } from './modules/questionGeneratorCore.js';

const SOURCE_CONTENT = 'Nội dung kiểm định an toàn thực phẩm FTECA 24: tiêu chuẩn HACCP, ISO 22000 và phản ứng Maillard.';

const SOURCE_CONTENT_TWO_CHUNKS = [
  'MARK-AI-FAIL Đoạn 1 về an toàn thực phẩm: tiêu chuẩn HACCP và ISO 22000 trong chế biến. ',
  'A'.repeat(1200),
  'Đoạn 2 về vận hành máy sản xuất: quy trình kiểm nghiệm chất lượng. ',
  'B'.repeat(1200)
].join('\n\n');

function makeQuestions(count) {
  return Array.from({ length: count }, (_, i) => ({
    q: `Câu hỏi ${i + 1} về tiêu chuẩn an toàn thực phẩm FTECA?`,
    options: ['Lớp kiểm soát 1', 'Lớp kiểm soát 2', 'Lớp kiểm soát 3', 'Lớp kiểm soát 4'],
    correct: i % 4,
    difficulty: 1,
    chapter: 1,
    exp: `Giải thích ngắn cho câu hỏi ${i + 1}.`
  }));
}

function fetchOk(content) {
  return {
    ok: true,
    json: async () => ({
      ok: true,
      content,
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite'
    })
  };
}

function stubFetch(handler) {
  globalThis.fetch = async (url, options = {}) => handler(url, options);
}

async function runGeneration(content, config) {
  const { QuestionGenerator } = await import('./modules/questionGeneratorCore.js');
  return QuestionGenerator.generate(content, config, () => {});
}

function requestedCountFromMessage(userMessage) {
  const match = userMessage.match(/sinh ĐÚNG (\d+) câu/);
  return match ? parseInt(match[1], 10) : 1;
}

describe('AI Question Generation Contract', () => {
  test('Thành công đủ số câu: status completed, đủ câu hợp lệ', async () => {
    stubFetch(async (url, options) => {
      const body = JSON.parse(options.body || '{}');
      const userMessage = body.messages?.[1]?.content || '';
      const count = requestedCountFromMessage(userMessage);
      return fetchOk(JSON.stringify({ questions: makeQuestions(Math.min(count, 3)) }));
    });

    const result = await runGeneration(SOURCE_CONTENT, {
      targetCount: 3,
      mode: 'standard',
      difficulty: 'easy',
      useProxy: true,
      firebaseToken: 'mock-token'
    });

    assert.equal(result.status, 'completed');
    assert.equal(result.success, true);
    assert.equal(result.actualCount, 3);
    assert.equal(result.questions.length, 3);
    assert.equal(result.error, null);
    assert.equal(result.shortfall, 0);
    assert.equal(result.failedChunks.length, 0);
  });

  test('Thiếu câu: AI chỉ trả về ít hơn số câu yêu cầu -> status partial, success false', async () => {
    stubFetch(async (url, options) => {
      const body = JSON.parse(options.body || '{}');
      const userMessage = body.messages?.[1]?.content || '';
      const count = requestedCountFromMessage(userMessage);
      return fetchOk(JSON.stringify({ questions: makeQuestions(Math.min(count - 1, 2)) }));
    });

    const result = await runGeneration(SOURCE_CONTENT, {
      targetCount: 3,
      mode: 'standard',
      difficulty: 'easy',
      useProxy: true,
      firebaseToken: 'mock-token'
    });

    assert.equal(result.status, 'partial');
    assert.equal(result.success, false);
    assert.equal(result.actualCount, 2);
    assert.equal(result.questions.length, 2);
    assert.equal(result.shortfall, 1);
    assert.equal(result.error, null);
  });

  test('Đầu ra AI sai cấu trúc: không có mảng questions -> status failed, error code invalid-ai-response', async () => {
    stubFetch(async () => fetchOk(JSON.stringify({ unexpected: true })));

    const result = await runGeneration(SOURCE_CONTENT, {
      targetCount: 2,
      mode: 'standard',
      difficulty: 'easy',
      useProxy: true,
      firebaseToken: 'mock-token'
    });

    assert.equal(result.status, 'failed');
    assert.equal(result.success, false);
    assert.deepEqual(result.questions, []);
    assert.equal(result.error?.code, 'invalid-ai-response');
  });

  test('Toàn bộ lượt gọi thất bại: mọi chunk đều lỗi -> status failed, error generation-failed', async () => {
    stubFetch(async () => {
      throw new Error('Mock AI provider unavailable');
    });

    const result = await runGeneration(SOURCE_CONTENT_TWO_CHUNKS, {
      targetCount: 2,
      mode: 'standard',
      difficulty: 'easy',
      useProxy: true,
      firebaseToken: 'mock-token'
    });

    assert.equal(result.status, 'failed');
    assert.equal(result.success, false);
    assert.deepEqual(result.questions, []);
    assert.equal(result.error?.code, 'generation-failed');
    assert.equal(result.failedChunks.length, 2);
  });

  test('Có chunk lỗi nhưng tổng số câu hợp lệ vẫn đủ -> completed, chunk lỗi vẫn được báo', () => {
    const generation = {
      success: true,
      questions: makeQuestions(3),
      requestedCount: 3,
      chunkResults: [
        { chunkIndex: 0, ok: false, error: 'Mock AI provider unavailable', errorCode: 'generation-failed' }
      ]
    };

    const status = resolveQuestionGenerationStatus(generation, 3);
    assert.equal(status, 'completed');
  });

  test('UI fallback: kết quả legacy success=true nhưng thiếu câu -> partial', () => {
    const legacyGeneration = {
      success: true,
      questions: makeQuestions(2),
      stats: { requested: 5 }
    };

    const status = resolveQuestionGenerationStatus(legacyGeneration, 5);
    assert.equal(status, 'partial');
  });

  test('UI fallback: kết quả legacy đủ số câu -> completed', () => {
    const legacyGeneration = {
      success: true,
      questions: makeQuestions(5),
      stats: { requested: 5 }
    };

    const status = resolveQuestionGenerationStatus(legacyGeneration, 5);
    assert.equal(status, 'completed');
  });

  test('Một đoạn lỗi nhưng đoạn khác thành công: trả về câu hợp lệ của đoạn tốt, cảnh báo lỗi', async () => {
    stubFetch(async (url, options) => {
      const body = JSON.parse(options.body || '{}');
      const userMessage = body.messages?.[1]?.content || '';
      if (userMessage.includes('MARK-AI-FAIL')) {
        throw new Error('Mock AI provider unavailable');
      }
      const count = requestedCountFromMessage(userMessage);
      return fetchOk(JSON.stringify({ questions: makeQuestions(Math.min(count, 1)) }));
    });

    const result = await runGeneration(SOURCE_CONTENT_TWO_CHUNKS, {
      targetCount: 2,
      mode: 'standard',
      difficulty: 'easy',
      useProxy: true,
      firebaseToken: 'mock-token'
    });

    assert.equal(result.status, 'partial');
    assert.equal(result.success, false);
    assert.equal(result.questions.length, 1);
    assert.equal(result.failedChunks.length, 1);
    assert.equal(result.failedChunks[0].chunkIndex, 0);
    assert.ok(result.failedChunks[0].error);
    assert.equal(result.failedChunks[0].errorCode, 'generation-failed');
  });
});
