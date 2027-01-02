/**
 * Test bộ đếm mức sử dụng tối thiểu của vòng học tập CERA.
 * Module thuần: không UID, email, nội dung chat hay câu hỏi.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CERA_LEARNING_METRIC_EVENTS,
  normalizeLearningMetrics,
  recordLearningMetric
} from '../modules/ceraLearningMetrics.js';

test('danh sách sự kiện cố định gồm đúng 3 bộ đếm', () => {
  assert.deepEqual([...CERA_LEARNING_METRIC_EVENTS], [
    'suggestion_open_material',
    'suggestion_practice_start',
    'suggestion_practice_complete'
  ]);
  assert.ok(Object.isFrozen(CERA_LEARNING_METRIC_EVENTS));
});

test('normalizeLearningMetrics trả cấu trúc mặc định với dữ liệu rỗng/hỏng', () => {
  const empty = { version: 1, counts: { suggestion_open_material: 0, suggestion_practice_start: 0, suggestion_practice_complete: 0 } };
  assert.deepEqual(normalizeLearningMetrics(null), empty);
  assert.deepEqual(normalizeLearningMetrics(undefined), empty);
  assert.deepEqual(normalizeLearningMetrics('rác'), empty);
  assert.deepEqual(normalizeLearningMetrics({ counts: null }), empty);
  assert.deepEqual(normalizeLearningMetrics({ counts: { suggestion_open_material: -3, suggestion_practice_start: 'abc' } }),
    { version: 1, counts: { suggestion_open_material: 0, suggestion_practice_start: 0, suggestion_practice_complete: 0 } });
});

test('normalizeLearningMetrics chỉ giữ đúng 3 khóa, bỏ UID/email/nội dung lạ', () => {
  const raw = {
    version: 99,
    uid: 'uid-bi-mat',
    email: 'a@example.test',
    counts: {
      suggestion_open_material: 2.9,
      suggestion_practice_start: '4',
      suggestion_practice_complete: 1,
      suggestion_extra: 50,
      ownerUid: 'uid-x'
    },
    chat: 'nội dung tin nhắn'
  };
  const normalized = normalizeLearningMetrics(raw);
  assert.deepEqual(normalized, {
    version: 1,
    counts: { suggestion_open_material: 2, suggestion_practice_start: 4, suggestion_practice_complete: 1 }
  });
  const text = JSON.stringify(normalized);
  assert.doesNotMatch(text, /uid|email|example|nội dung|suggestion_extra/i);
});

test('recordLearningMetric tăng đúng bộ đếm, không sửa đối tượng gốc', () => {
  const before = normalizeLearningMetrics(null);
  const snapshot = JSON.stringify(before);
  const r1 = recordLearningMetric(before, 'suggestion_open_material');
  assert.equal(r1.recorded, true);
  assert.equal(r1.metrics.counts.suggestion_open_material, 1);
  assert.equal(r1.metrics.counts.suggestion_practice_start, 0);
  assert.equal(r1.metrics.counts.suggestion_practice_complete, 0);
  assert.equal(JSON.stringify(before), snapshot, 'không được sửa đối tượng đầu vào');

  const r2 = recordLearningMetric(r1.metrics, 'suggestion_practice_start');
  const r3 = recordLearningMetric(r2.metrics, 'suggestion_practice_start');
  const r4 = recordLearningMetric(r3.metrics, 'suggestion_practice_complete');
  assert.deepEqual(r4.metrics.counts, {
    suggestion_open_material: 1,
    suggestion_practice_start: 2,
    suggestion_practice_complete: 1
  });
});

test('recordLearningMetric từ chối sự kiện lạ và không làm thay đổi bộ đếm', () => {
  const base = normalizeLearningMetrics({ counts: { suggestion_open_material: 3 } });
  for (const bad of ['suggestion_extra', 'open_material', '', null, undefined, 123, 'toString', '__proto__']) {
    const res = recordLearningMetric(base, bad);
    assert.equal(res.recorded, false);
    assert.deepEqual(res.metrics, base);
  }
});

test('recordLearningMetric chuẩn hóa dữ liệu hỏng và giới hạn số đếm', () => {
  const res = recordLearningMetric({ counts: { suggestion_open_material: 1e15 } }, 'suggestion_open_material');
  assert.equal(res.recorded, true);
  assert.equal(res.metrics.counts.suggestion_open_material, 1_000_000_000);
  const fromGarbage = recordLearningMetric('hỏng', 'suggestion_practice_complete');
  assert.equal(fromGarbage.recorded, true);
  assert.equal(fromGarbage.metrics.counts.suggestion_practice_complete, 1);
});
