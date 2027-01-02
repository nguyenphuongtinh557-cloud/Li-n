import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeConversationMessages,
  normalizeConversationRole
} from '../modules/ceraMessages.js';

test('role bot, assistant, model được chuẩn hóa thành assistant', () => {
  for (const role of ['bot', 'assistant', 'model', ' Bot ', 'ASSISTANT', 'Model']) {
    assert.equal(normalizeConversationRole(role), 'assistant', role);
  }
});

test('role user được giữ nguyên, role lạ bị loại bỏ an toàn', () => {
  assert.equal(normalizeConversationRole('user'), 'user');
  assert.equal(normalizeConversationRole(' USER '), 'user');
  for (const role of ['system', 'tool', 'developer', 'function', '', '   ', null, undefined, 123, {}]) {
    assert.equal(normalizeConversationRole(role), null, String(role));
  }
});

test('chuẩn hóa lịch sử giữ nguyên nội dung, thứ tự và bỏ tin không hợp lệ', () => {
  const history = [
    { role: 'user', content: 'Câu hỏi một' },
    { role: 'bot', content: 'Trả lời bot' },
    { role: 'assistant', content: 'Trả lời assistant' },
    { role: 'model', content: 'Trả lời model' },
    { role: 'system', content: 'SYSTEM_INJECT' },
    { role: 'tool', content: 'TOOL_DATA' },
    null,
    'không phải object',
    { content: 'Thiếu role' }
  ];
  assert.deepEqual(normalizeConversationMessages(history), [
    { role: 'user', content: 'Câu hỏi một' },
    { role: 'assistant', content: 'Trả lời bot' },
    { role: 'assistant', content: 'Trả lời assistant' },
    { role: 'assistant', content: 'Trả lời model' }
  ]);
});

test('limit lấy N tin hợp lệ cuối cùng sau khi lọc; đầu vào không phải mảng trả rỗng', () => {
  const history = [
    { role: 'user', content: '1' },
    { role: 'bot', content: '2' },
    { role: 'tool', content: 'bỏ' },
    { role: 'user', content: '3' },
    { role: 'model', content: '4' }
  ];
  assert.deepEqual(normalizeConversationMessages(history, { limit: 2 }), [
    { role: 'user', content: '3' },
    { role: 'assistant', content: '4' }
  ]);
  assert.deepEqual(normalizeConversationMessages(null), []);
  assert.deepEqual(normalizeConversationMessages(undefined), []);
});
