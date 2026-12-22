/**
 * retrievalRanker.js — xếp hạng nguồn QLCL cho CERA.
 *
 * Module thuần, không phụ thuộc DOM/localStorage để có thể test bằng Node.
 * Cải thiện so với cách chấm "đếm token trùng" cũ:
 *   1. Query plan: bỏ từ chức năng, giữ cụm nội dung (bigram/trigram) để
 *      "nước mắm", "vi sinh", "histamine 480" không bị cắt rời.
 *   2. BM25 + chuẩn hoá độ dài tài liệu: bài giảng dài không còn thắng chỉ vì
 *      chứa nhiều từ chung.
 *   3. Coverage theo IDF: bắt buộc khớp một tỷ lệ từ "hiếm" mới được coi là
 *      liên quan, tránh nguồn chỉ trùng vài từ phổ biến.
 *   4. Bonus có kiểm soát cho tiêu đề, cụm chính xác, môn/bài đang mở.
 */

const K1 = 1.2;
const B = 0.72;
const MAX_TERMS = 16;
const MAX_PHRASES = 12;

// Từ chức năng / khung câu hỏi: không giúp phân biệt nội dung.
const QUERY_STOPWORDS = new Set([
  'cua', 'va', 'la', 'cho', 'voi', 'cac', 'nhung', 'khi', 'de', 'khong', 'mot', 'nay', 'thi', 'ma',
  'nhu', 'hay', 'hoac', 'boi', 'vi', 'nen', 'se', 'dang', 'duoc', 'cung', 'rat', 'hon', 'nhat',
  'minh', 'gi', 'ai', 'sao', 'the', 'vay', 'nhe', 'nha', 'nhi', 'roi', 'vua', 'moi', 'giup', 'dum',
  'cau', 'hoi', 'bai', 'mon', 'phan', 'chuong', 'noi', 'dung', 'trinh', 'giang', 'tai', 'lieu',
  'trac', 'nghiem', 'dap', 'an', 'giai', 'thich', 'thong', 'tin', 'kien', 'thuc', 'hoc', 'on',
  'tap', 'thi', 'thu', 'ban', 'muon', 'can', 'tim', 'xem', 'biet', 'ra', 'nao', 'do', 'day',
  'co', 'phai', 'nen', 'da', 'se', 'dang', 'vua', 'moi', 'nua', 'chi', 'con', 'lai', 'bang',
  'cach', 'bao', 'nhieu', 'o', 'trong', 'tren', 'duoi', 'tu', 'den', 've', 'theo', 'qua', 'lam',
  'kia', 'ay', 'no', 'ho', 'chung', 'ta', 'toi', 'em', 'anh', 'chi', 'ong', 'ba', 'chu', 'bac',
  'thay', 'roi', 'a', 'a', 'nhe', 'nha', 'nhi', 'vay', 'day', 'dum', 'giup', 'hoi', 'cau'
]);

export function foldWords(value) {
  return String(value ?? '')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function informativeWord(word) {
  return word.length >= 2 && !QUERY_STOPWORDS.has(word);
}

/**
 * Tạo query plan: term để chấm BM25 + phrase để thưởng khi khớp nguyên cụm.
 * Phrase được lấy từ chuỗi đã fold (giữ cả từ chức năng) nên "vi sinh" vẫn
 * còn nguyên dù "vi" nằm trong stopword.
 */
export function buildRetrievalQuery(query) {
  const folded = foldWords(query);
  const words = folded.split(' ').filter(Boolean);
  const terms = [];
  const seenTerms = new Set();
  for (const word of words) {
    if (!informativeWord(word) || seenTerms.has(word)) continue;
    seenTerms.add(word);
    terms.push(word);
  }

  const phraseSeen = new Set();
  const phraseCandidates = [];
  for (let size = 2; size <= 3; size += 1) {
    for (let i = 0; i + size <= words.length; i += 1) {
      const gram = words.slice(i, i + size);
      const informativeCount = gram.filter(informativeWord).length;
      if (!informativeCount) continue;
      // Cụm toàn số/1 ký tự không đủ nghĩa.
      const phrase = gram.join(' ');
      if (phrase.length < 5 || phraseSeen.has(phrase)) continue;
      if (!gram.some(word => word.length >= 3 && informativeWord(word))) continue;
      phraseSeen.add(phrase);
      phraseCandidates.push({
        phrase,
        weight: size === 2 ? 0.5 : 0.8,
        informativeCount,
        length: phrase.length
      });
    }
  }
  phraseCandidates.sort((a, b) =>
    b.informativeCount - a.informativeCount || b.length - a.length
  );

  return {
    folded,
    words,
    terms: terms.slice(0, MAX_TERMS),
    phrases: phraseCandidates.slice(0, MAX_PHRASES)
  };
}

function ensureIndex(source) {
  if (source.haystack && source.titleHaystack && Number.isFinite(source.tokenCount)) {
    return source;
  }
  const haystack = ` ${foldWords(source.text)} `;
  const titleHaystack = ` ${foldWords(source.title)} `;
  const tokenCount = Math.max(1, (haystack.match(/[a-z0-9]+/g) || []).length);
  return { ...source, haystack, titleHaystack, tokenCount };
}

function countToken(haystack, token) {
  const needle = ` ${token} `;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length - 1);
  }
  return count;
}

function countPhrase(haystack, phrase) {
  return countToken(haystack, phrase);
}

/**
 * Xếp hạng nguồn đã chuẩn bị (có text/title). Trả về score ~0..15 và
 * relevance ~0..1 để nơi gọi quyết định có cần tra học thuật hay không.
 */
export function rankKnowledgeSources(query, sources, {
  limit = 5,
  focusSubjectId = '',
  focusLessonId = '',
  restrictSubjectId = ''
} = {}) {
  const list = Array.isArray(sources) ? sources : [];
  const plan = buildRetrievalQuery(query);
  if (!plan.terms.length && !plan.phrases.length) return [];

  let scanned = 0;
  let totalLength = 0;
  const docFreq = new Map();
  const candidates = [];

  for (const raw of list) {
    if (restrictSubjectId && raw.subjectId !== restrictSubjectId) continue;
    const source = ensureIndex(raw);
    scanned += 1;
    totalLength += source.tokenCount;

    const termFreq = new Map();
    for (const term of plan.terms) {
      const tf = countToken(source.haystack, term);
      if (!tf) continue;
      termFreq.set(term, tf);
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }

    const phraseHits = [];
    for (const entry of plan.phrases) {
      if (countPhrase(source.haystack, entry.phrase) > 0) phraseHits.push(entry);
    }
    if (!termFreq.size && !phraseHits.length) continue;

    let titleHits = 0;
    for (const term of plan.terms) {
      if (source.titleHaystack.includes(` ${term} `)) titleHits += 1;
    }

    candidates.push({ source, termFreq, phraseHits, titleHits });
  }

  if (!candidates.length) return [];

  const totalDocs = Math.max(1, scanned);
  const avgLength = Math.max(1, totalLength / totalDocs);
  const idf = new Map();
  for (const term of plan.terms) {
    const df = docFreq.get(term) || 0;
    idf.set(term, Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5)));
  }
  const matchedTerms = plan.terms.filter(term => (docFreq.get(term) || 0) > 0);
  const scoredTerms = matchedTerms.length ? matchedTerms : plan.terms;
  const idfSum = scoredTerms.reduce((sum, term) => sum + (idf.get(term) || 0), 0) || 1;
  const maxBm25 = idfSum * (K1 + 1);
  const exactPhrase = plan.folded.length >= 8 ? plan.folded : '';

  const results = [];
  for (const candidate of candidates) {
    const { source, termFreq, phraseHits, titleHits } = candidate;
    let bm25 = 0;
    let matchedIdf = 0;
    for (const [term, tf] of termFreq) {
      const weight = idf.get(term) || 0;
      const norm = 1 - B + B * (source.tokenCount / avgLength);
      bm25 += weight * ((tf * (K1 + 1)) / (tf + K1 * norm));
      matchedIdf += weight;
    }

    const relevance = Math.min(1, bm25 / maxBm25);
    const coverage = Math.min(1, matchedIdf / idfSum);
    const phraseBonus = Math.min(1.2, phraseHits.reduce((sum, entry) => sum + entry.weight, 0));
    const titleBonus = Math.min(0.5, titleHits * 0.12);
    const focusBonus =
      (focusSubjectId && source.subjectId === focusSubjectId ? 1.1 : 0) +
      (focusLessonId && source.readerContext?.lessonId === focusLessonId ? 1.1 : 0);
    const exactBonus = exactPhrase && source.haystack.includes(` ${exactPhrase} `) ? 0.8 : 0;

    results.push({
      source,
      relevance,
      coverage,
      phraseHits: phraseHits.length,
      score: relevance * 10 + phraseBonus * 2 + titleBonus * 2 + focusBonus + exactBonus
    });
  }

  const shortQuery = plan.terms.length <= 2;
  const minRelevance = shortQuery ? 0.06 : 0.12;
  const minCoverage = shortQuery ? 0.08 : 0.3;

  return results
    .filter(result =>
      (result.relevance >= minRelevance && result.coverage >= minCoverage) ||
      // Truy vấn ngắn ("nước mắm", "pH") có thể chỉ khớp một cụm; truy vấn dài
      // không được bypass coverage chỉ vì có cụm phủ định kiểu "không áp dụng
      // cho nước mắm".
      (shortQuery && result.phraseHits > 0)
    )
    .sort((a, b) =>
      b.score - a.score ||
      b.relevance - a.relevance ||
      a.source.title.localeCompare(b.source.title, 'vi')
    )
    .slice(0, Math.max(1, limit))
    .map(({ source, relevance, coverage, score }) => {
      const { haystack, titleHaystack, tokenCount, ...rest } = source;
      return {
        ...rest,
        score: Number(score.toFixed(2)),
        relevance: Number(relevance.toFixed(3)),
        coverage: Number(coverage.toFixed(3))
      };
    });
}

export const RETRIEVAL_RANKER_VERSION = '20261206-rag2';
