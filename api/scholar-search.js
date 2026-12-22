/**
 * api/scholar-search.js — scholarly lookup for CERA.
 *
 * Google Scholar has no public API and blocks server-side scraping with a
 * browser verification redirect, so this endpoint uses free scholarly indexes:
 * OpenAlex + DOAJ in parallel, Crossref only as a last resort. Results keep
 * DOI/URL for citation.
 */

const OPENALEX_URL = 'https://api.openalex.org/works';
const DOAJ_URL = 'https://doaj.org/api/search/articles';
const EUROPEPMC_URL = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const CROSSREF_URL = 'https://api.crossref.org/works';
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ITEMS = 100;
const MAX_QUERY_CHARS = 220;
const DEFAULT_LIMIT = 4;
const MAX_LIMIT = 5;
const cache = new Map();

function json(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.end(JSON.stringify(body));
}

const LATIN_ENTITIES = {
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', auml: 'ä', aring: 'å', aelig: 'æ',
  ccedil: 'ç', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', iacute: 'í', igrave: 'ì',
  icirc: 'î', iuml: 'ï', ntilde: 'ñ', oacute: 'ó', ograve: 'ò', ocirc: 'ô', otilde: 'õ',
  ouml: 'ö', oslash: 'ø', uacute: 'ú', ugrave: 'ù', ucirc: 'û', uuml: 'ü', yacute: 'ý',
  yuml: 'ÿ', szlig: 'ß', times: '×', divide: '÷', deg: '°', plusmn: '±', micro: 'µ',
  para: '¶', sect: '§', middot: '·', laquo: '«', raquo: '»', iexcl: '¡', iquest: '¿',
  cent: '¢', pound: '£', yen: '¥', euro: '€', copy: '©', reg: '®', trade: '™',
  hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  bull: '•', dagger: '†', permil: '‰', prime: '′', minus: '−', le: '≤', ge: '≥',
  ne: '≠', asymp: '≈', equiv: '≡', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ',
  mu: 'μ', sigma: 'σ', omega: 'ω', sup2: '²', sup3: '³', frac12: '½', frac14: '¼', frac34: '¾'
};

function cleanText(value, maxChars = 600) {
  const text = String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (entity, name) => LATIN_ENTITIES[name.toLowerCase()] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}

function normalizeDoi(value) {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

function reconstructAbstract(index) {
  if (!index || typeof index !== 'object') return '';
  const words = [];
  Object.entries(index).forEach(([word, positions]) => {
    if (!Array.isArray(positions)) return;
    positions.forEach(position => {
      if (Number.isInteger(position) && position >= 0) words[position] = word;
    });
  });
  return words.filter(Boolean).join(' ');
}

function normalizeOpenAlex(item) {
  const authors = (Array.isArray(item.authorships) ? item.authorships : [])
    .map(authorship => cleanText(authorship?.author?.display_name, 120))
    .filter(Boolean)
    .slice(0, 4);
  const doi = normalizeDoi(item.doi);
  return {
    title: cleanText(item.title, 300),
    authors,
    year: Number.isInteger(item.publication_year) ? item.publication_year : null,
    venue: cleanText(item.primary_location?.source?.display_name, 180),
    doi,
    url: doi ? `https://doi.org/${doi}` : String(item.id || ''),
    citations: Number(item.cited_by_count) || 0,
    abstract: cleanText(reconstructAbstract(item.abstract_inverted_index), 560),
    provider: 'OpenAlex'
  };
}

function crossrefAuthors(item) {
  return (Array.isArray(item.author) ? item.author : [])
    .map(author => cleanText(
      author?.family
        ? [author.given, author.family].filter(Boolean).join(' ')
        : author?.name,
      120
    ))
    .filter(Boolean)
    .slice(0, 4);
}

function normalizeCrossref(item) {
  const doi = normalizeDoi(item.DOI);
  const title = Array.isArray(item.title) ? item.title[0] : item.title;
  const issued = item.issued?.['date-parts']?.[0]?.[0];
  const venue = Array.isArray(item['container-title']) ? item['container-title'][0] : item['container-title'];
  return {
    title: cleanText(title, 300),
    authors: crossrefAuthors(item),
    year: Number.isInteger(issued) ? issued : null,
    venue: cleanText(venue, 180),
    doi,
    url: doi ? `https://doi.org/${doi}` : String(item.URL || ''),
    citations: Number(item['is-referenced-by-count']) || 0,
    abstract: cleanText(item.abstract, 560),
    provider: 'Crossref'
  };
}

function normalizeQuery(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_CHARS);
}

// Vietnamese food-science terms mapped to English so OpenAlex (mostly English
// metadata) can retrieve international papers; DOAJ still gets the Vietnamese
// query for local journals.
const VI_EN_TERMS = [
  ['xử lý nhiệt', 'thermal treatment'], ['chống oxy hóa', 'antioxidant activity'],
  ['axit ascorbic', 'ascorbic acid'], ['acid ascorbic', 'ascorbic acid'],
  ['vitamin c', 'vitamin C'], ['đun nóng', 'heating'], ['gia nhiệt', 'heating'],
  ['phân hủy', 'degradation'], ['phân huỷ', 'degradation'], ['tổn thất', 'loss'],
  ['bị mất', 'loss'], ['mất', 'loss'], ['suy giảm', 'reduction'], ['biến đổi', 'change'],
  ['thay đổi', 'change'], ['hoạt tính', 'activity'], ['hàm lượng', 'content'],
  ['nước cam', 'orange juice'], ['nước ép', 'juice'], ['nhiệt độ', 'temperature'],
  ['ảnh hưởng', 'effect'], ['bảo quản', 'preservation'], ['vi sinh vật', 'microorganisms'],
  ['vi sinh', 'microbial'], ['chỉ thị', 'indicator'], ['thực phẩm', 'food'],
  ['bao bì', 'packaging'], ['bao gói', 'packaging'], ['màng', 'film'], ['sấy', 'drying'],
  ['chất lượng', 'quality'], ['oxy hóa', 'oxidation'], ['lên men', 'fermentation'],
  ['tinh bột', 'starch'], ['sữa', 'milk'], ['thịt', 'meat'], ['cá', 'fish'],
  ['rau quả', 'fruits vegetables'], ['kháng khuẩn', 'antibacterial'], ['độ ẩm', 'moisture'],
  ['nồng độ', 'concentration'], ['thời gian', 'time'], ['điều kiện', 'conditions'],
  ['hàm lượng', 'content'], ['tối ưu', 'optimization'], ['giảm', 'reduction'], ['tăng', 'increase'],
  ['nhiệt', 'thermal'], ['dinh dưỡng', 'nutrition'], ['an toàn', 'safety']
].sort((a, b) => b[0].length - a[0].length);

function foldTerm(value) {
  return String(value || '')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function buildOpenAlexQuery(query) {
  if (!isVietnameseQuery(query)) return query;
  let folded = ` ${foldTerm(query).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const mapped = [];
  VI_EN_TERMS.forEach(([vi, en]) => {
    const key = foldTerm(vi).replace(/[^a-z0-9]+/g, ' ').trim();
    const matcher = new RegExp(` ${key.replace(/\s+/g, '\\s+')} `);
    if (!matcher.test(folded)) return;
    mapped.push(en);
    folded = folded.replace(new RegExp(matcher.source, 'g'), ' ');
  });
  const rest = (folded.match(/[a-z0-9]{2,}/g) || []).filter(token => !MATCH_STOPWORDS.has(token));
  const expanded = [...new Set([...mapped, ...rest])].join(' ').trim();
  if (mapped.length) return expanded.length >= 4 ? expanded : query;
  // Không có thuật ngữ nào được ánh xạ: bỏ từ để hỏi nhưng giữ nguyên dấu của
  // thuật ngữ gốc (HACCP, chỉ số peroxit...) thay vì gửi cả câu hỏi đi.
  const cleaned = (String(query).match(/[\p{L}\p{N}]{2,}/gu) || [])
    .filter(token => !MATCH_STOPWORDS.has(foldForMatch(token)))
    .join(' ')
    .trim();
  return cleaned.length >= 2 ? cleaned : query;
}

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry;
}

function cacheSet(key, value) {
  if (cache.size >= CACHE_MAX_ITEMS) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { ...value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function fetchJson(url, headers = {}, timeoutMs = 5000, signal = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', forwardAbort, { once: true });
  }
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'FTECA24-Scholar/1.0 (https://qlclvaluatattpcntp24adthu.vercel.app)',
        ...headers
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`upstream-${response.status}`);
    return response.json();
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', forwardAbort);
  }
}

async function searchOpenAlex(query, limit, signal = null) {
  const url = new URL(OPENALEX_URL);
  url.searchParams.set('search', query);
  url.searchParams.set('per-page', String(limit));
  url.searchParams.set('select', 'id,doi,title,publication_year,cited_by_count,authorships,primary_location,abstract_inverted_index');
  if (process.env.OPENALEX_API_KEY) url.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
  if (process.env.OPENALEX_EMAIL) url.searchParams.set('mailto', process.env.OPENALEX_EMAIL);
  const payload = await fetchJson(url, {}, 4500, signal);
  return (Array.isArray(payload?.results) ? payload.results : [])
    .map(normalizeOpenAlex)
    .filter(item => item.title);
}

function normalizeDoaj(item) {
  const bib = item.bibjson || {};
  const doi = normalizeDoi((Array.isArray(bib.identifier) ? bib.identifier : [])
    .find(identifier => identifier?.type === 'doi')?.id);
  const fulltext = (Array.isArray(bib.link) ? bib.link : [])
    .find(link => link?.type === 'fulltext')?.url;
  return {
    title: cleanText(bib.title, 300),
    authors: (Array.isArray(bib.author) ? bib.author : [])
      .map(author => cleanText(author?.name, 120))
      .filter(Boolean)
      .slice(0, 4),
    year: Number.parseInt(bib.year, 10) || null,
    venue: cleanText(bib.journal?.title, 180),
    doi,
    url: doi ? `https://doi.org/${doi}` : String(fulltext || ''),
    citations: 0,
    abstract: cleanText(bib.abstract, 560),
    provider: 'DOAJ'
  };
}

async function searchDoaj(query, limit, signal = null) {
  const fetchDoaj = async value => {
    const url = `${DOAJ_URL}/${encodeURIComponent(value)}?pageSize=${limit}`;
    const payload = await fetchJson(url, {}, 1800, signal);
    return (Array.isArray(payload?.results) ? payload.results : [])
      .map(normalizeDoaj)
      .filter(item => item.title);
  };
  // DOAJ matches loosely on Vietnamese terms; a quoted phrase keeps the
  // multi-word concept together, then unquoted is retried only if empty.
  const quoted = query.includes(' ') ? `"${query.replace(/"/g, '')}"` : query;
  if (quoted !== query) {
    const results = await fetchDoaj(quoted);
    if (results.length) return results;
  }
  return fetchDoaj(query);
}

function normalizeEuropePmc(item) {
  const doi = normalizeDoi(item.doi);
  const authors = String(item.authorString || '')
    .split(',')
    .map(name => cleanText(name, 120))
    .filter(Boolean)
    .slice(0, 4);
  const journal = item.journalInfo?.journal?.title || item.journalTitle;
  const fallbackUrl = item.pmid
    ? `https://europepmc.org/article/MED/${item.pmid}`
    : `https://europepmc.org/article/${item.source || 'MED'}/${item.id}`;
  return {
    title: cleanText(item.title, 300),
    authors,
    year: Number.parseInt(item.pubYear, 10) || null,
    venue: cleanText(journal, 180),
    doi,
    url: doi ? `https://doi.org/${doi}` : fallbackUrl,
    citations: Number(item.citedByCount) || 0,
    abstract: cleanText(item.abstractText, 560),
    provider: 'Europe PMC'
  };
}

async function searchEuropePmc(query, limit, signal = null) {
  const url = new URL(EUROPEPMC_URL);
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('pageSize', String(limit));
  url.searchParams.set('resultType', 'core');
  const payload = await fetchJson(url, {}, 4500, signal);
  return (Array.isArray(payload?.resultList?.result) ? payload.resultList.result : [])
    .map(normalizeEuropePmc)
    .filter(item => item.title);
}

async function searchCrossref(query, limit, signal = null) {
  const url = new URL(CROSSREF_URL);
  url.searchParams.set('query', query);
  url.searchParams.set('rows', String(limit));
  const headers = process.env.CROSSREF_MAILTO
    ? { 'User-Agent': `FTECA24-Scholar/1.0 (mailto:${process.env.CROSSREF_MAILTO})` }
    : {};
  const payload = await fetchJson(url, headers, 2500, signal);
  return (Array.isArray(payload?.message?.items) ? payload.message.items : [])
    .map(normalizeCrossref)
    .filter(item => item.title);
}

const MATCH_STOPWORDS = new Set([
  'cua', 'va', 'la', 'cho', 'voi', 'cac', 'nhung', 'khi', 'de', 'khong',
  'mot', 'nay', 'thi', 'ma', 'nhu', 'hay', 'hoac', 'boi', 'nen', 'se', 'dang',
  'duoc', 'cung', 'rat', 'hon', 'nhat', 'trong', 'tren', 'den', 'tu',
  'vi', 'sao', 'tai', 'the', 'nao', 'ra', 'lam', 'cach', 'gi', 'bi',
  'and', 'for', 'with', 'from', 'into', 'using', 'based', 'study', 'effect', 'effects'
]);

function foldForMatch(value) {
  return String(value ?? '')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchText(value, exact) {
  const lower = String(value ?? '').toLocaleLowerCase('vi-VN').normalize('NFC');
  return exact
    ? lower.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    : foldForMatch(value);
}

function relevanceScore(item, query) {
  // Giữ dấu khi truy vấn có dấu: bỏ dấu làm "mất" khớp nhầm với "mặt".
  const exact = isVietnameseQuery(query);
  const queryText = matchText(query, exact);
  const tokens = [...new Set(queryText.match(/[\p{L}\p{N}]{2,}/gu) || [])]
    .filter(token => !MATCH_STOPWORDS.has(foldForMatch(token)));
  if (!tokens.length) return 0;
  const title = ` ${matchText(item.title, exact)} `;
  const body = ` ${matchText(item.abstract, exact)} `;
  let score = 0;
  tokens.forEach(token => {
    if (title.includes(` ${token} `)) score += 3;
    else if (body.includes(` ${token} `)) score += 1;
  });
  if (queryText.includes(' ') && title.includes(` ${queryText} `)) score += 4;
  return score;
}

function mergeResults(groups, limit, query = '') {
  const expandedQuery = buildOpenAlexQuery(query);
  const entries = [];
  const seen = new Set();
  groups.forEach((group, groupIndex) => {
    group.forEach(item => {
      const doiKey = item.doi ? `doi:${item.doi.toLowerCase()}` : '';
      const titleKey = `title:${item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120)}`;
      if ((doiKey && seen.has(doiKey)) || seen.has(titleKey)) return;
      seen.add(titleKey);
      if (doiKey) seen.add(doiKey);
      entries.push({
        item,
        groupIndex,
        score: Math.max(relevanceScore(item, query), relevanceScore(item, expandedQuery)),
        citations: Number(item.citations) || 0
      });
    });
  });
  const bestScore = entries.reduce((max, entry) => Math.max(max, entry.score), 0);
  const usable = bestScore > 0 ? entries.filter(entry => entry.score > 0) : entries;
  return usable
    .sort((a, b) =>
      b.score - a.score
      || a.groupIndex - b.groupIndex
      || b.citations - a.citations
    )
    .slice(0, limit)
    .map(entry => entry.item);
}

function isVietnameseQuery(query) {
  return /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(query);
}

const FULL_DEADLINE_MS = 6000;
const FAST_DEADLINE_MS = 3500;

/**
 * Chạy song song các nguồn nhưng trả về ngay khi đủ nguồn chính (OpenAlex +
 * DOAJ). Trước đây Promise.allSettled chờ cả Europe PMC; khi upstream này treo,
 * mọi câu hỏi phải đợi trọn timeout dù đã có kết quả dùng được.
 */
function settleSources(tasks, { deadlineMs, enough, graceMs = 0 }) {
  return new Promise(resolve => {
    const outcomes = tasks.map(() => ({ status: 'pending' }));
    let settled = 0;
    let finished = false;
    let graceTimer = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (graceTimer) clearTimeout(graceTimer);
      resolve(outcomes.slice());
    };
    const timer = setTimeout(finish, deadlineMs);
    const check = () => {
      if (settled === tasks.length) return finish();
      if (!enough || !enough(outcomes)) return;
      // Đủ nguồn chính: cho nguồn dự phòng thêm một khoảng ngắn để góp kết quả,
      // nhưng không chờ tới timeout của nó.
      if (!graceMs) return finish();
      if (!graceTimer) graceTimer = setTimeout(finish, graceMs);
    };
    tasks.forEach((task, index) => {
      Promise.resolve(task).then(
        value => { outcomes[index] = { status: 'fulfilled', value }; },
        reason => { outcomes[index] = { status: 'rejected', reason }; }
      ).finally(() => {
        settled += 1;
        check();
      });
    });
  });
}

async function searchScholarly(query, limit, { fast = false } = {}) {
  const cacheKey = `${fast ? 'fast' : 'full'}|${query.toLowerCase()}|${limit}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  let openAlexResults = [];
  let doajResults = [];
  let europePmcResults = [];
  let crossrefResults = [];
  const expandedQuery = buildOpenAlexQuery(query);

  const controller = new AbortController();
  const deadlineMs = fast ? FAST_DEADLINE_MS : FULL_DEADLINE_MS;
  const timer = setTimeout(() => controller.abort(), deadlineMs);
  const primaryTasks = [
    searchOpenAlex(expandedQuery, limit, controller.signal),
    searchDoaj(query, limit, controller.signal)
  ];
  // fast: chỉ hai nguồn chính, đủ cho phần bổ sung tự động của CERA.
  const tasks = fast
    ? primaryTasks
    : [...primaryTasks, searchEuropePmc(expandedQuery, limit, controller.signal)];

  let outcomes;
  try {
    outcomes = await settleSources(tasks, {
      deadlineMs,
      enough: list => list[0].status !== 'pending' && list[1].status !== 'pending',
      // fast (tra tự động) trả ngay; full (người học hỏi nghiên cứu) chờ thêm
      // 1,5 giây cho Europe PMC rồi trả, thay vì chờ tới 4,5 giây của nó.
      graceMs: fast ? 0 : 1500
    });
  } finally {
    clearTimeout(timer);
  }
  // Huỷ các truy vấn còn treo để không giữ kết nối/CPU sau khi đã trả lời.
  if (outcomes.some(outcome => outcome.status === 'pending')) controller.abort();

  const [openAlexOutcome, doajOutcome, europePmcOutcome] = outcomes;
  if (openAlexOutcome?.status === 'fulfilled') openAlexResults = openAlexOutcome.value;
  if (doajOutcome?.status === 'fulfilled') doajResults = doajOutcome.value;
  if (europePmcOutcome?.status === 'fulfilled') europePmcResults = europePmcOutcome.value;

  // Crossref khớp tiếng Việt rất nhiễu (từ ngắn như "mất"/"nóng" lọt vào bài
  // bê tông, vật liệu...), nên chỉ dùng Crossref cho truy vấn không dấu tiếng Việt.
  let crossrefFailed = false;
  if (!openAlexResults.length && !doajResults.length && !europePmcResults.length && !isVietnameseQuery(query)) {
    try {
      crossrefResults = await searchCrossref(query, limit);
    } catch {
      crossrefFailed = true;
    }
  }

  const groups = isVietnameseQuery(query)
    ? [doajResults, europePmcResults, openAlexResults, crossrefResults]
    : [openAlexResults, europePmcResults, doajResults, crossrefResults];
  const results = mergeResults(groups, limit, query);
  if (!results.length) {
    const allFailed = outcomes.every(outcome => outcome.status !== 'fulfilled') && crossrefFailed;
    const error = new Error(allFailed ? 'upstream-unavailable' : 'no-results');
    error.status = allFailed ? 502 : 200;
    throw error;
  }

  const backend = [
    openAlexResults.length ? 'OpenAlex' : '',
    doajResults.length ? 'DOAJ' : '',
    europePmcResults.length ? 'Europe PMC' : '',
    crossrefResults.length ? 'Crossref' : ''
  ].filter(Boolean).join('+') || 'none';
  const value = { results, backend };
  cacheSet(cacheKey, value);
  return value;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!['GET', 'POST'].includes(req.method)) {
    return json(res, 405, { ok: false, reason: 'method-not-allowed' });
  }

  const query = normalizeQuery(req.query?.q || req.body?.q);
  if (query.length < 2) {
    return json(res, 400, { ok: false, reason: 'query-too-short' });
  }

  const requestedLimit = Number(req.query?.limit || req.body?.limit || DEFAULT_LIMIT);
  const limit = Math.max(1, Math.min(MAX_LIMIT, Number.isFinite(requestedLimit) ? requestedLimit : DEFAULT_LIMIT));

  const fastRaw = req.query?.fast ?? req.body?.fast;
  const fast = ['1', 'true', 'yes'].includes(String(fastRaw || '').toLowerCase());

  try {
    const { results, backend } = await searchScholarly(query, limit, { fast });
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
    return json(res, 200, { ok: true, query, backend, results });
  } catch (error) {
    if (error?.status === 200) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
      return json(res, 200, { ok: true, query, backend: 'none', results: [] });
    }
    return json(res, error?.status || 502, {
      ok: false,
      reason: error?.message || 'scholar-search-failed',
      results: []
    });
  }
}
