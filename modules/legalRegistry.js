/**
 * legalRegistry.js — registry pháp lý tối thiểu + validator trích dẫn cho CERA.
 *
 * Mục tiêu không phải thay thế cơ sở dữ liệu pháp luật, mà là:
 *   1. Chặn model bịa số hiệu văn bản hoặc dùng văn bản đã hết hiệu lực.
 *   2. Chặn trích đúng số hiệu nhưng sai phạm vi (ví dụ QCVN 8-2 cho histamine).
 *   3. Chặn nêu ngưỡng sai (ví dụ histamine 50–200 mg/kg thay vì 400 mg/kg).
 *   4. Nhắc rõ khi một tuyên bố cần đối chiếu phụ lục/nhóm thực phẩm.
 *
 * Snapshot ngày 06/12/2026. Khi có văn bản mới, cập nhật LEGAL_DOCUMENTS và
 * LEGAL_SNAPSHOT_DATE; không sửa rải rác trong prompt.
 */

export const LEGAL_SNAPSHOT_DATE = '2026-12-06';

export const LEGAL_DOCUMENTS = [
  {
    id: 'nd-37-2026',
    code: 'NĐ 37/2026/NĐ-CP',
    aliases: ['37/2026/NĐ-CP', 'Nghị định 37/2026/NĐ-CP'],
    title: 'Quy định chi tiết một số điều và biện pháp thi hành Luật Chất lượng sản phẩm, hàng hóa',
    issuer: 'Chính phủ',
    type: 'decree',
    scope: 'Ghi nhãn hàng hóa nói chung (bao gồm thực phẩm); nội dung bắt buộc theo nhóm hàng tại Phụ lục',
    effectiveFrom: '2026-01-23',
    effectiveTo: null,
    status: 'active',
    replaces: ['nd-43-2017', 'nd-111-2021'],
    notes: [
      'Hiệu lực từ ngày ký 23/01/2026; bãi bỏ NĐ 43/2017/NĐ-CP và NĐ 111/2021/NĐ-CP.',
      'Hàng đã ghi nhãn trước 23/01/2026 được lưu thông đến hết hạn sử dụng; bao bì/nhãn in sẵn được dùng tiếp tối đa 2 năm (đến khoảng 01/2028).'
    ]
  },
  {
    id: 'nd-43-2017',
    code: 'NĐ 43/2017/NĐ-CP',
    aliases: ['43/2017/NĐ-CP', 'Nghị định 43/2017/NĐ-CP'],
    title: 'Quy định về nhãn hàng hóa',
    issuer: 'Chính phủ',
    type: 'decree',
    scope: 'Nhãn hàng hóa (văn bản cũ)',
    effectiveFrom: null,
    effectiveTo: '2026-01-23',
    status: 'replaced',
    replacedBy: 'nd-37-2026',
    notes: ['Đã bị bãi bỏ bởi NĐ 37/2026/NĐ-CP từ 23/01/2026.']
  },
  {
    id: 'nd-111-2021',
    code: 'NĐ 111/2021/NĐ-CP',
    aliases: ['111/2021/NĐ-CP', 'Nghị định 111/2021/NĐ-CP'],
    title: 'Sửa đổi, bổ sung một số điều của NĐ 43/2017/NĐ-CP về nhãn hàng hóa',
    issuer: 'Chính phủ',
    type: 'decree',
    scope: 'Nhãn hàng hóa (văn bản sửa đổi cũ)',
    effectiveFrom: null,
    effectiveTo: '2026-01-23',
    status: 'replaced',
    replacedBy: 'nd-37-2026',
    notes: ['Đã bị bãi bỏ bởi NĐ 37/2026/NĐ-CP từ 23/01/2026.']
  },
  {
    id: 'nd-15-2018',
    code: 'NĐ 15/2018/NĐ-CP',
    aliases: ['15/2018/NĐ-CP', 'Nghị định 15/2018/NĐ-CP'],
    title: 'Quy định chi tiết thi hành một số điều của Luật An toàn thực phẩm',
    issuer: 'Chính phủ',
    type: 'decree',
    scope: 'An toàn thực phẩm: tự công bố, đăng ký, kiểm tra, thu hồi, xử lý vi phạm',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
    notes: ['Đã được sửa đổi, bổ sung bởi NĐ 155/2018/NĐ-CP; cần đối chiếu bản hợp nhất.']
  },
  {
    id: 'luat-attp-55-2010',
    code: 'Luật 55/2010/QH12',
    aliases: ['55/2010/QH12', 'Luật An toàn thực phẩm', 'Luật số 55/2010/QH12'],
    title: 'Luật An toàn thực phẩm',
    issuer: 'Quốc hội',
    type: 'law',
    scope: 'Khung pháp lý chung về an toàn thực phẩm',
    effectiveFrom: '2011-07-01',
    effectiveTo: null,
    status: 'active',
    notes: []
  },
  {
    id: 'tt-24-2019',
    code: 'TT 24/2019/TT-BYT',
    aliases: ['24/2019/TT-BYT', 'Thông tư 24/2019/TT-BYT'],
    title: 'Quy định về quản lý và sử dụng phụ gia thực phẩm',
    issuer: 'Bộ Y tế',
    type: 'circular',
    scope: 'Danh mục phụ gia thực phẩm được phép dùng, nhóm thực phẩm và mức tối đa',
    effectiveFrom: '2019-10-16',
    effectiveTo: null,
    status: 'active',
    notes: [
      'Được sửa đổi, bổ sung bởi TT 17/2023/TT-BYT (hiệu lực 09/11/2023).',
      'INS 392 — Chiết xuất hương thảo (Rosemary extract) là chất chống oxy hóa có trong danh mục, nhưng chỉ được dùng cho nhóm thực phẩm và mức tối đa ghi tại Phụ lục 2B. Không mặc định được phép cho mọi nhóm (ví dụ bánh quy) nếu nhóm đó không có trong phụ lục.'
    ],
    contradictions: [
      {
        pattern: /(rosemary|huong thao)[^.\n]{0,140}(khong\s*(?:duoc\s*)?phep|khong\s*co\s*trong\s*danh\s*muc|cam|khong\s*cho\s*phep)/i,
        message: 'INS 392 (chiết xuất hương thảo) có trong danh mục phụ gia của TT 24/2019/TT-BYT; không thể kết luận "không có trong danh mục".'
      },
      {
        pattern: /(khong\s*(?:duoc\s*)?phep|khong\s*co\s*trong\s*danh\s*muc|cam|khong\s*cho\s*phep)[^.\n]{0,140}(rosemary|huong thao)/i,
        message: 'INS 392 (chiết xuất hương thảo) có trong danh mục phụ gia của TT 24/2019/TT-BYT; không thể kết luận "không có trong danh mục".'
      }
    ]
  },
  {
    id: 'qcvn-8-2-2011',
    code: 'QCVN 8-2:2011/BYT',
    aliases: ['QCVN 8-2:2011/BYT', 'QCVN 8-2/2011/BYT'],
    title: 'Giới hạn ô nhiễm kim loại nặng trong thực phẩm',
    issuer: 'Bộ Y tế',
    type: 'qcvn',
    scope: 'Kim loại nặng: As, Cd, Pb, Hg, methyl thủy ngân, Sn',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
    notFor: ['histamine', 'histamin', 'độc tố sinh học', 'vi sinh vật'],
    notes: ['Chỉ quy định kim loại nặng; không quy định histamine hay độc tố sinh học.']
  },
  {
    id: 'qcvn-8-1-2011',
    code: 'QCVN 8-1:2011/BYT',
    aliases: ['QCVN 8-1:2011/BYT'],
    title: 'Giới hạn ô nhiễm độc tố vi nấm trong thực phẩm',
    issuer: 'Bộ Y tế',
    type: 'qcvn',
    scope: 'Độc tố vi nấm (mycotoxin)',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
    notFor: ['histamine', 'histamin', 'kim loại nặng'],
    notes: ['Không quy định histamine.']
  },
  {
    id: 'codex-cxs-302-2011',
    code: 'Codex CXS 302-2011',
    aliases: ['CXS 302-2011', 'CODEX STAN 302-2011', 'Codex Stan 302-2011'],
    title: 'Standard for Fish Sauce',
    issuer: 'Codex Alimentarius',
    type: 'codex',
    scope: 'Nước mắm sản xuất bằng lên men cá + muối (không áp dụng cho thủy phân acid)',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
    limits: [
      { keyword: 'histamine', value: 400, unit: 'mg/kg', display: '40 mg/100 g = 400 mg/kg trong mỗi đơn vị mẫu' }
    ],
    notes: ['Phương pháp histamine: AOAC 977.13.']
  },
  {
    id: 'codex-stan-247-2005',
    code: 'Codex STAN 247-2005',
    aliases: ['STAN 247-2005', 'Codex Stan 247-2005'],
    title: 'General Standard for Fruit Juices and Nectars',
    issuer: 'Codex Alimentarius',
    type: 'codex',
    scope: 'Nước quả và nectar',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
    notFor: ['histamine', 'histamin', 'nước mắm', 'fish sauce'],
    notes: ['Không áp dụng cho nước mắm/histamine.']
  },
  {
    id: 'tcvn-12607-2019',
    code: 'TCVN 12607:2019',
    aliases: ['TCVN 12607-2019'],
    title: 'Nước mắm — Tiêu chuẩn quốc gia (tự nguyện)',
    issuer: 'Bộ Khoa học và Công nghệ',
    type: 'tcvn',
    scope: 'Nước mắm',
    effectiveFrom: null,
    effectiveTo: null,
    status: 'active',
    voluntary: true,
    notes: ['Tiêu chuẩn tự nguyện; không phải ngưỡng bắt buộc thay cho Codex/QCVN.']
  }
];

const LIMITED_DOC_KEYS = new Map();

function normalizeCode(value) {
  return String(value ?? '')
    .toLocaleUpperCase('vi-VN')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Z0-9]/g, '');
}

function addKey(map, key, doc) {
  const normalized = normalizeCode(key);
  if (normalized && !map.has(normalized)) map.set(normalized, doc);
}

for (const doc of LEGAL_DOCUMENTS) {
  addKey(LIMITED_DOC_KEYS, doc.code, doc);
  (doc.aliases || []).forEach(alias => addKey(LIMITED_DOC_KEYS, alias, doc));

  // Khoá "rút gọn" để model viết thiếu năm/đuôi vẫn nhận ra văn bản.
  if (doc.id === 'tcvn-12607-2019') addKey(LIMITED_DOC_KEYS, 'TCVN 12607', doc);
  if (doc.id === 'codex-cxs-302-2011') addKey(LIMITED_DOC_KEYS, 'Codex CXS 302', doc);
  if (doc.id === 'codex-stan-247-2005') addKey(LIMITED_DOC_KEYS, 'Codex STAN 247', doc);
}

const DOC_BY_ID = new Map(LEGAL_DOCUMENTS.map(doc => [doc.id, doc]));

function foldWords(value) {
  return String(value ?? '')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sentenceAround(text, index, length) {
  const before = Math.max(
    text.lastIndexOf('.', index),
    text.lastIndexOf('\n', index),
    text.lastIndexOf(';', index),
    text.lastIndexOf('!', index),
    text.lastIndexOf('?', index)
  );
  const start = before === -1 ? 0 : before + 1;
  let end = text.length;
  for (const mark of ['.', '\n', ';', '!', '?']) {
    const next = text.indexOf(mark, index + length);
    if (next !== -1 && next < end) end = next;
  }
  return text.slice(start, Math.min(text.length, end + 1)).trim();
}

function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?;])\s+|\n+/)
    .map(part => part.trim())
    .filter(Boolean);
}

const PATTERNS = [
  {
    type: 'decree',
    re: /(?:NGHỊ\s*ĐỊNH|NGHI\s*DINH|NĐ|ND)\s*(?:SỐ|SO)?\s*(\d{1,3})\s*[/\-]\s*(\d{4})\s*[/\-]\s*(?:NĐ|ND)\s*[-–]?\s*CP/giu,
    build: match => `NĐ ${match[1]}/${match[2]}/NĐ-CP`
  },
  {
    type: 'decree',
    re: /\b(\d{1,3})\s*[/\-]\s*(\d{4})\s*[/\-]\s*(?:NĐ|ND)\s*[-–]?\s*CP/giu,
    build: match => `NĐ ${match[1]}/${match[2]}/NĐ-CP`
  },
  {
    type: 'circular',
    re: /(?:THÔNG\s*TƯ|THONG\s*TU|TT)\s*(?:SỐ|SO)?\s*(\d{1,3})\s*[/\-]\s*(\d{4})\s*[/\-]\s*(?:TT\s*[-–]?\s*)?(BYT|BCT|BNNPTNT|BTC|BGDĐT|BGD-DT|BKHCN|BTNMT)/giu,
    build: match => `TT ${match[1]}/${match[2]}/TT-${match[3].toUpperCase()}`
  },
  {
    type: 'circular',
    re: /\b(\d{1,3})\s*[/\-]\s*(\d{4})\s*[/\-]\s*TT\s*[-–]?\s*(BYT|BCT|BNNPTNT|BTC|BGDĐT|BGD-DT|BKHCN|BTNMT)/giu,
    build: match => `TT ${match[1]}/${match[2]}/TT-${match[3].toUpperCase()}`
  },
  {
    type: 'qcvn',
    re: /\bQCVN\s*(\d{1,2}(?:\s*[-–]\s*\d{1,2})?)\s*[:\-–]\s*(\d{4})\s*[/\-]\s*([A-ZĐ]{2,12})\b/giu,
    build: match => `QCVN ${match[1].replace(/\s+/g, '')}:${match[2]}/${match[3].toUpperCase()}`
  },
  {
    type: 'tcvn',
    re: /\bTCVN\s*(\d{4,5})(?:\s*[:\-–]\s*(\d{4}))?/giu,
    build: match => `TCVN ${match[1]}${match[2] ? `:${match[2]}` : ''}`
  },
  {
    type: 'codex',
    re: /\b(?:CODEX\s*)?(STAN|CXS)\s*(\d{2,4})\s*[:\-–]\s*(\d{4})/giu,
    build: match => `Codex ${match[1].toUpperCase()} ${match[2]}-${match[3]}`
  },
  {
    type: 'ins',
    re: /\bINS\s*(\d{2,4})\b/giu,
    build: match => `INS ${match[1]}`
  },
  {
    type: 'law',
    re: /\bLUẬT\s*(?:SỐ|SO)?\s*(\d{1,3})\s*[/\-]\s*(\d{4})\s*[/\-]\s*QH\s*(\d{1,2})/giu,
    build: match => `Luật ${match[1]}/${match[2]}/QH${match[3]}`
  }
];

export function extractLegalCitations(text) {
  const source = String(text || '');
  const found = [];
  const seen = new Set();
  for (const item of PATTERNS) {
    for (const match of source.matchAll(item.re)) {
      const code = item.build(match);
      const index = match.index ?? 0;
      const key = `${normalizeCode(code)}|${index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({
        code,
        type: item.type,
        index,
        sentence: sentenceAround(source, index, match[0].length)
      });
      if (found.length >= 40) return found;
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

function findDocument(code) {
  return LIMITED_DOC_KEYS.get(normalizeCode(code)) || null;
}

function isExpired(doc, snapshotDate) {
  if (doc.status === 'expired') return true;
  if (doc.status === 'replaced') return !doc.effectiveTo || doc.effectiveTo <= snapshotDate;
  return Boolean(doc.effectiveTo && doc.effectiveTo <= snapshotDate);
}

function isNotYetEffective(doc, snapshotDate) {
  return Boolean(doc.effectiveFrom && doc.effectiveFrom > snapshotDate);
}

const HISTORICAL_MARKERS = /(thay the|thay boi|duoc thay|het hieu luc|khong con hieu luc|van ban cu|nhan cu|truoc day|da bi bai bo|bai bo)/;
const LIMIT_WORDS = /(nguong|gioi han|toi da|toi thieu|khong qua|nho hon|duoi|chi|quy dinh|muc|<=|≤|<)/;
const NEGATED_SCOPE = /(khong\s*(?:phai|quy\s*dinh|ap\s*dung|de\s*cap)|khong\s*phai\s*la|khong\s*co\s*quy\s*dinh)/;

function parseLimitValues(sentence) {
  const values = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(mg\s*\/\s*kg|mg\s*\/\s*l|mg\s*\/\s*100\s*g|ppm)/giu;
  for (const match of String(sentence || '').matchAll(re)) {
    let value = Number(String(match[1]).replace(',', '.'));
    if (!Number.isFinite(value)) continue;
    const unit = match[2].toLowerCase().replace(/\s+/g, '');
    if (unit === 'mg/100g') value *= 10;
    values.push({ value, unit: unit === 'ppm' ? 'mg/kg' : unit });
  }
  return values;
}

/**
 * Tìm văn bản khác trong cùng câu thật sự quy định từ khóa này (ví dụ Codex
 * CXS 302 quy định histamine). Dùng để tránh cảnh báo sai khi câu nhắc QCVN
 * kim loại nặng rồi mới nêu histamine theo Codex.
 */
function findOwningDoc(sentence, keyword, excludeDocId = '') {
  const folded = foldWords(sentence);
  const foldedKeyword = foldWords(keyword);
  if (!foldedKeyword || !folded.includes(foldedKeyword)) return null;
  for (const citation of extractLegalCitations(sentence)) {
    const doc = findDocument(citation.code);
    if (!doc || doc.id === excludeDocId) continue;
    if (Array.isArray(doc.notFor) && doc.notFor.some(item => folded.includes(foldWords(item)))) continue;
    if (Array.isArray(doc.limits) && doc.limits.some(limit => folded.includes(foldWords(limit.keyword)))) {
      return doc;
    }
  }
  return null;
}

function checkDocumentLimits(doc, citation) {
  const issues = [];
  if (!Array.isArray(doc.limits) || !doc.limits.length) return issues;
  const foldedSentence = foldWords(citation.sentence);
  if (!LIMIT_WORDS.test(foldedSentence)) return issues;

  for (const limit of doc.limits) {
    if (limit.keyword && !foldedSentence.includes(foldWords(limit.keyword))) continue;
    const values = parseLimitValues(citation.sentence);
    if (!values.length) continue;
    const sameUnit = values.filter(item => item.unit === limit.unit);
    if (!sameUnit.length) continue;
    const matches = sameUnit.some(item => Math.abs(item.value - limit.value) <= Math.max(1, limit.value * 0.01));
    if (!matches) {
      issues.push({
        code: doc.code,
        type: 'limit-mismatch',
        severity: 'warn',
        message: `Ngưỡng nêu trong câu không khớp ${doc.code}: ${limit.display}.`
      });
    }
  }
  return issues;
}

function checkDocumentScope(doc, citation) {
  const issues = [];
  if (!Array.isArray(doc.notFor) || !doc.notFor.length) return issues;
  const foldedSentence = foldWords(citation.sentence);
  if (NEGATED_SCOPE.test(foldedSentence)) return issues;
  for (const keyword of doc.notFor) {
    if (foldedSentence.includes(foldWords(keyword))) {
      // Câu có thể nhắc QCVN 8-2 rồi mới nói histamine do Codex quy định;
      // không coi đó là gán sai phạm vi nếu đã có văn bản đúng trong câu.
      if (findOwningDoc(citation.sentence, keyword, doc.id)) continue;
      issues.push({
        code: doc.code,
        type: 'scope-mismatch',
        severity: 'warn',
        message: `${doc.code} không quy định "${keyword}" (phạm vi: ${doc.scope}).`
      });
    }
  }
  return issues;
}

function checkDocumentContradictions(doc, citation) {
  const issues = [];
  if (!Array.isArray(doc.contradictions)) return issues;
  const foldedSentence = foldWords(citation.sentence);
  for (const contradiction of doc.contradictions) {
    if (contradiction.pattern.test(foldedSentence)) {
      issues.push({
        code: doc.code,
        type: 'contradiction',
        severity: 'warn',
        message: contradiction.message
      });
    }
  }
  return issues;
}

function scanKnownClaims(text) {
  const issues = [];
  const sentences = splitSentences(text);

  for (const sentence of sentences) {
    const folded = foldWords(sentence);
    if (!folded) continue;

    // Histamine: nếu câu nêu ngưỡng nhưng không có 400 mg/kg thì cảnh báo.
    if (/\bhistamine\b|\bhistamin\b/.test(folded) && LIMIT_WORDS.test(folded)) {
      const values = parseLimitValues(sentence);
      if (values.length && !values.some(item => Math.abs(item.value - 400) <= 4)) {
        issues.push({
          code: 'Codex CXS 302-2011',
          type: 'limit-mismatch',
          severity: 'warn',
          message: 'Với nước mắm, Codex CXS 302-2011 quy định histamine tối đa 400 mg/kg; ngưỡng nêu trong câu cần kiểm tra lại.'
        });
      }
    }

    // Rosemary: khẳng định "không có trong danh mục" là trái TT 24/2019.
    if (/(rosemary|huong thao)/.test(folded) &&
      /(khong\s*(?:duoc\s*)?phep|khong\s*co\s*trong\s*danh\s*muc|cam|khong\s*cho\s*phep)/.test(folded)) {
      issues.push({
        code: 'TT 24/2019/TT-BYT',
        type: 'contradiction',
        severity: 'warn',
        message: 'INS 392 (chiết xuất hương thảo) có trong danh mục phụ gia của TT 24/2019/TT-BYT; không thể kết luận "không có trong danh mục".'
      });
    }

    // Rosemary trong bánh quy: có trong danh mục nhưng phải đối chiếu nhóm.
    if (/(rosemary|huong thao)/.test(folded) &&
      /(banh quy|biscuit|cookie)/.test(folded) &&
      /(duoc phep|hop phap|an toan|khong phai chat bao quan)/.test(folded) &&
      !/(khong|chua)\s*(duoc\s*)?phep/.test(folded)) {
      issues.push({
        code: 'TT 24/2019/TT-BYT',
        type: 'category-check',
        severity: 'warn',
        message: 'INS 392 có trong danh mục nhưng phải đối chiếu đúng nhóm "bánh quy" và mức tối đa tại Phụ lục 2B; không nên khẳng định "hoàn toàn được phép" khi chưa thấy nhóm này.'
      });
    }

    // Trích sai phạm vi ngay trong cùng câu (trừ khi câu đã nói rõ "không quy định"
    // hoặc đã chỉ đúng văn bản quy định histamine như Codex CXS 302).
    if (/(histamine|histamin)/.test(folded) && !NEGATED_SCOPE.test(folded)) {
      const hasHistamineOwner = Boolean(findOwningDoc(sentence, 'histamine'));
      if (/qcvn\s*8\s*2/.test(folded) && !hasHistamineOwner) {
        issues.push({
          code: 'QCVN 8-2:2011/BYT',
          type: 'scope-mismatch',
          severity: 'warn',
          message: 'QCVN 8-2:2011/BYT chỉ quy định kim loại nặng, không quy định histamine.'
        });
      }
      if (/stan\s*247/.test(folded) && !hasHistamineOwner) {
        issues.push({
          code: 'Codex STAN 247-2005',
          type: 'scope-mismatch',
          severity: 'warn',
          message: 'Codex STAN 247-2005 là tiêu chuẩn nước quả/nectar, không dùng cho histamine trong nước mắm.'
        });
      }
    }
  }

  return issues;
}

function dedupeIssues(issues) {
  const seen = new Set();
  return issues.filter(issue => {
    // Một văn bản chỉ cần một cảnh báo cho mỗi loại lỗi; giữ cảnh báo cụ thể
    // xuất hiện trước (từ ngữ cảnh trích dẫn) thay vì lặp lại bản chung.
    const key = `${normalizeCode(issue.code)}|${issue.type}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function validateLegalText(text, { snapshotDate = LEGAL_SNAPSHOT_DATE } = {}) {
  const source = String(text || '');
  const citations = extractLegalCitations(source).map(citation => {
    const doc = findDocument(citation.code);
    return {
      ...citation,
      doc,
      status: doc ? doc.status : 'unverified'
    };
  });

  const issues = [];
  for (const citation of citations) {
    if (!citation.doc) {
      // INS chỉ là mã phụ gia, không phải văn bản pháp lý; không cảnh báo "bịa văn bản".
      if (citation.type !== 'ins') {
        issues.push({
          code: citation.code,
          type: 'unverified',
          docType: citation.type,
          severity: 'warn',
          message: `Chưa có "${citation.code}" trong registry hiện tại; cần đối chiếu văn bản gốc trước khi khẳng định.`
        });
      }
      continue;
    }
    const doc = citation.doc;
    if (isExpired(doc, snapshotDate)) {
      const foldedSentence = foldWords(citation.sentence);
      if (!HISTORICAL_MARKERS.test(foldedSentence)) {
        const replacement = doc.replacedBy ? DOC_BY_ID.get(doc.replacedBy)?.code : '';
        issues.push({
          code: doc.code,
          type: 'expired',
          severity: 'warn',
          message: `${doc.code} đã hết hiệu lực${replacement ? `, thay bằng ${replacement}` : ''}; không dùng làm căn cứ hiện hành.`
        });
      }
    }
    if (isNotYetEffective(doc, snapshotDate)) {
      issues.push({
        code: doc.code,
        type: 'not-yet-effective',
        severity: 'warn',
        message: `${doc.code} chưa có hiệu lực tại snapshot ${snapshotDate}.`
      });
    }
    issues.push(...checkDocumentScope(doc, citation));
    issues.push(...checkDocumentLimits(doc, citation));
    issues.push(...checkDocumentContradictions(doc, citation));
  }

  issues.push(...scanKnownClaims(source));
  const uniqueIssues = dedupeIssues(issues);

  return {
    snapshotDate,
    ok: uniqueIssues.length === 0,
    citations,
    issues: uniqueIssues
  };
}

const SHORT_NOTES = {
  'nd-37-2026': 'nhãn hàng hóa/thực phẩm; thay NĐ 43/2017 & 111/2021; nhãn in sẵn dùng đến ~01/2028',
  'nd-15-2018': 'an toàn thực phẩm: tự công bố, đăng ký, thu hồi',
  'luat-attp-55-2010': 'khung Luật ATTP',
  'tt-24-2019': 'phụ gia; INS 392 rosemary extract có trong danh mục nhưng phải đúng nhóm tại Phụ lục 2B',
  'qcvn-8-2-2011': 'kim loại nặng; KHÔNG phải histamine',
  'qcvn-8-1-2011': 'độc tố vi nấm; KHÔNG phải histamine',
  'codex-cxs-302-2011': 'nước mắm; histamine ≤ 400 mg/kg',
  'codex-stan-247-2005': 'nước quả/nectar; KHÔNG dùng cho histamine',
  'tcvn-12607-2019': 'nước mắm; tiêu chuẩn tự nguyện'
};

export function buildLegalContext({ snapshotDate = LEGAL_SNAPSHOT_DATE } = {}) {
  const active = LEGAL_DOCUMENTS.filter(doc => doc.status === 'active' && !isNotYetEffective(doc, snapshotDate));
  const expired = LEGAL_DOCUMENTS.filter(doc => isExpired(doc, snapshotDate));
  const lines = [
    `[LEGAL REGISTRY — SNAPSHOT ${snapshotDate}]`,
    'Chỉ được trích các văn bản dưới đây khi đúng phạm vi. Nếu không có trong danh sách, ghi "cần đối chiếu văn bản hiện hành" và KHÔNG khẳng định số hiệu/điều khoản.',
    ...active.map(doc => `- ${doc.code}: ${SHORT_NOTES[doc.id] || doc.scope}.`),
    expired.length
      ? `Đã hết hiệu lực (không dùng làm căn cứ): ${expired.map(doc => doc.code).join(', ')}.`
      : '',
    'Khi nêu ngưỡng pháp lý, phải ghi rõ văn bản + đơn vị + phạm vi; nếu chưa chắc, ghi "cần đối chiếu".'
  ].filter(Boolean);
  return lines.join('\n');
}

export function applyLegalGuardrails(text, options = {}) {
  const source = String(text || '');
  if (!source.trim()) return { text: source, validation: null };
  const validation = validateLegalText(source, options);
  if (validation.ok) return { text: source, validation };
  if (source.includes('Kiểm tra pháp lý tự động')) return { text: source, validation };

  // Văn bản lạ nhưng không phải nghị định/thông tư/luật (TCVN, Codex, QCVN…)
  // được ghi nhận trong validation nhưng không làm nhiễu câu trả lời: registry
  // cố ý tối giản nên không thể liệt kê mọi tiêu chuẩn hợp lệ.
  const displayIssues = validation.issues.filter(issue =>
    issue.type !== 'unverified' || ['decree', 'circular', 'law'].includes(issue.docType)
  );
  if (!displayIssues.length) return { text: source, validation };

  const shown = displayIssues.slice(0, 6);
  const remaining = displayIssues.length - shown.length;
  const lines = shown.map(issue => `- ${issue.message}`);
  if (remaining > 0) lines.push(`- … và ${remaining} cảnh báo khác.`);
  const block = [
    '',
    '---',
    `⚠️ **Kiểm tra pháp lý tự động (snapshot ${validation.snapshotDate}):**`,
    ...lines,
    '',
    'Các điểm trên cần được đối chiếu văn bản hiện hành trước khi dùng cho quyết định QC/nhãn.'
  ].join('\n');

  return { text: `${source}${block}`, validation };
}
