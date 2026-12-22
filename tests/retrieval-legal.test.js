import test from 'node:test';
import assert from 'node:assert/strict';

import { buildRetrievalQuery, rankKnowledgeSources } from '../modules/retrievalRanker.js';
import {
  applyLegalGuardrails,
  extractLegalCitations,
  validateLegalText
} from '../modules/legalRegistry.js';

const sources = [
  {
    id: 'long-generic',
    title: 'Bài giảng nhập môn quản lý chất lượng thực phẩm',
    subjectId: 'FT4058',
    text: 'Chất lượng thực phẩm là tập hợp các thuộc tính của sản phẩm. Quản lý chất lượng thực phẩm gồm nhiều nội dung: nguyên liệu, sản xuất, bảo quản, vận chuyển, tiêu chuẩn, quy định, an toàn thực phẩm, kiểm nghiệm, đánh giá, giới hạn, ngưỡng, thành phần, dinh dưỡng. '
      .repeat(30)
  },
  {
    id: 'histamine-fish-sauce',
    title: 'Histamine trong nước mắm và giới hạn Codex',
    subjectId: 'FT4498',
    text: 'Histamine là amin sinh học hình thành khi cá bị ướt. Codex CXS 302-2011 quy định histamine trong nước mắm tối đa 400 mg/kg (40 mg/100 g). QCVN 8-2:2011/BYT chỉ quy định kim loại nặng, không quy định histamine.'
  },
  {
    id: 'packaging-label',
    title: 'Ghi nhãn thực phẩm theo Nghị định 37/2026/NĐ-CP',
    subjectId: 'FT4498',
    text: 'Nghị định 37/2026/NĐ-CP thay thế Nghị định 43/2017/NĐ-CP và Nghị định 111/2021/NĐ-CP. Nhãn phải ghi thành phần, hạn sử dụng, xuất xứ.'
  },
  {
    id: 'unrelated-juice',
    title: 'Tiêu chuẩn nước quả Codex STAN 247-2005',
    subjectId: 'FT4498',
    text: 'Codex STAN 247-2005 áp dụng cho nước quả và nectar, không áp dụng cho nước mắm.'
  }
];

test('query plan giữ cụm "nước mắm" và bỏ từ chức năng', () => {
  const plan = buildRetrievalQuery('Cho mình hỏi histamine trong nước mắm giới hạn bao nhiêu?');
  assert.ok(plan.terms.includes('histamine'));
  assert.ok(plan.terms.includes('nuoc'));
  assert.ok(plan.terms.includes('mam'));
  assert.ok(plan.phrases.some(entry => entry.phrase === 'nuoc mam'));
  assert.ok(!plan.terms.includes('cua'));
});

test('BM25 + coverage chọn đúng nguồn histamine thay vì bài giảng dài', () => {
  const results = rankKnowledgeSources('histamine trong nước mắm giới hạn bao nhiêu mg/kg', sources, { limit: 3 });
  assert.ok(results.length > 0);
  assert.equal(results[0].id, 'histamine-fish-sauce');
  assert.ok(!results.some(item => item.id === 'unrelated-juice'));
});

test('ưu tiên môn đang mở nhưng không chặn nguồn liên quan', () => {
  const results = rankKnowledgeSources('nhãn thực phẩm nghị định 37/2026', sources, {
    limit: 3,
    focusSubjectId: 'FT4058'
  });
  assert.equal(results[0].id, 'packaging-label');
});

test('restrictSubjectId lọc đúng môn', () => {
  const results = rankKnowledgeSources('histamine nước mắm', sources, {
    limit: 5,
    restrictSubjectId: 'FT4058'
  });
  assert.ok(results.every(item => item.subjectId === 'FT4058'));
});

test('trích được số hiệu văn bản có dấu tiếng Việt', () => {
  const citations = extractLegalCitations(
    'Theo Nghị định 37/2026/NĐ-CP, Thông tư 24/2019/TT-BYT và QCVN 8-2:2011/BYT, Codex CXS 302-2011 quy định histamine ≤ 400 mg/kg.'
  );
  const codes = citations.map(item => item.code);
  assert.ok(codes.includes('NĐ 37/2026/NĐ-CP'));
  assert.ok(codes.includes('TT 24/2019/TT-BYT'));
  assert.ok(codes.includes('QCVN 8-2:2011/BYT'));
  assert.ok(codes.includes('Codex CXS 302-2011'));
});

test('chặn NĐ 43/2017 khi dùng như văn bản hiện hành', () => {
  const result = validateLegalText('Nhãn hàng hóa thực hiện theo Nghị định 43/2017/NĐ-CP.');
  assert.equal(result.ok, false);
  assert.ok(result.issues.some(issue => issue.type === 'expired' && issue.code === 'NĐ 43/2017/NĐ-CP'));
});

test('không báo hết hiệu lực khi câu đã nói rõ bị thay thế', () => {
  const result = validateLegalText('Nghị định 43/2017/NĐ-CP đã bị bãi bỏ và thay thế bởi Nghị định 37/2026/NĐ-CP.');
  assert.ok(!result.issues.some(issue => issue.type === 'expired'));
});

test('chặn QCVN 8-2 dùng cho histamine nhưng cho phép câu phủ định đúng', () => {
  const wrong = validateLegalText('QCVN 8-2:2011/BYT quy định giới hạn histamine trong nước mắm là 400 mg/kg.');
  assert.ok(wrong.issues.some(issue => issue.type === 'scope-mismatch' && issue.code === 'QCVN 8-2:2011/BYT'));

  const correct = validateLegalText('QCVN 8-2:2011/BYT không quy định histamine; chỉ quy định kim loại nặng.');
  assert.ok(!correct.issues.some(issue => issue.type === 'scope-mismatch'));

  const owned = validateLegalText('QCVN 8-2:2011/BYT quy định kim loại nặng, còn histamine theo Codex CXS 302-2011 tối đa 400 mg/kg.');
  assert.ok(!owned.issues.some(issue => issue.type === 'scope-mismatch'));

  const twoSentences = validateLegalText('QCVN 8-2:2011/BYT quy định kim loại nặng. Histamine trong nước mắm theo Codex CXS 302-2011 tối đa 400 mg/kg.');
  assert.ok(!twoSentences.issues.some(issue => issue.type === 'scope-mismatch'));
});

test('chặn ngưỡng histamine sai so với Codex 400 mg/kg', () => {
  const wrong = validateLegalText('Theo Codex CXS 302-2011, histamine trong nước mắm tối đa 200 mg/kg.');
  assert.ok(wrong.issues.some(issue => issue.type === 'limit-mismatch'));

  const range = validateLegalText('Histamine trong nước mắm chỉ 50-200 mg/kg.');
  assert.ok(range.issues.some(issue => issue.type === 'limit-mismatch'));

  const correct = validateLegalText('Theo Codex CXS 302-2011, histamine trong nước mắm tối đa 400 mg/kg.');
  assert.ok(!correct.issues.some(issue => issue.type === 'limit-mismatch'));
});

test('chặn khẳng định rosemary không có trong danh mục', () => {
  const result = validateLegalText('Chiết xuất hương thảo (rosemary) không có trong danh mục phụ gia được phép của Việt Nam.');
  assert.ok(result.issues.some(issue => issue.type === 'contradiction' && issue.code === 'TT 24/2019/TT-BYT'));
});

test('applyLegalGuardrails nối cảnh báo và không lặp block', () => {
  const first = applyLegalGuardrails('Theo Nghị định 43/2017/NĐ-CP, nhãn phải có xuất xứ.');
  assert.match(first.text, /Kiểm tra pháp lý tự động/);
  const second = applyLegalGuardrails(first.text);
  assert.equal(second.text, first.text);
});

test('TCVN hợp lệ ngoài registry không bị chèn cảnh báo gây nhiễu', () => {
  const result = applyLegalGuardrails('Có thể tham khảo TCVN 5603:2008 về thực hành vệ sinh trong sản xuất thực phẩm.');
  assert.equal(result.text, 'Có thể tham khảo TCVN 5603:2008 về thực hành vệ sinh trong sản xuất thực phẩm.');
  assert.equal(result.validation.ok, false);
  assert.ok(result.validation.issues.every(issue => issue.type === 'unverified'));
});
