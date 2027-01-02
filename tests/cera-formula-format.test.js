/**
 * Test định dạng công thức AI cho CERA:
 *   - KaTeX được nạp qua mathRender (CDN, không thêm thư viện mới vào repo).
 *   - CERA chỉ dùng $$...$$, \[...\], \(...\) cho KaTeX; $ đơn được chuẩn hóa
 *     thành \(...\) khi bên trong thật sự là toán, giữ nguyên giá tiền.
 *   - Công thức trọng tâm dùng \boxed{...} và nằm riêng dòng theo prompt.
 *   - Công thức được bảo vệ khỏi định dạng Markdown trước khi render DOM.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { containsMath, DEFAULT_DELIMITERS } from '../modules/mathRender.js';

const root = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf8');
const app = read('app.js');
const cera = read('modules/cera.js');
const mathRender = read('modules/mathRender.js');

test('mathRender: containsMath nhận các dạng công thức và bỏ qua văn bản thường', () => {
  assert.equal(containsMath('Công thức \\[ C = \\frac{m}{M} \\]'), true);
  assert.equal(containsMath('Gọi \\(x\\) là số mol'), true);
  assert.equal(containsMath('$$n = V / V_m$$'), true);
  assert.equal(containsMath('Có $x = 2$ nghiệm'), true);
  assert.equal(containsMath('Không có công thức nào ở đây.'), false);
  assert.equal(containsMath(''), false);
  assert.equal(containsMath(null), false);
});

test('mathRender: KaTeX tải đúng phiên bản qua CDN, có CSS + auto-render + throwOnError false', () => {
  assert.match(mathRender, /https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/KaTeX\/\$\{KATEX_VERSION\}/);
  assert.match(mathRender, /KATEX_VERSION = '0\.16\.11'/);
  assert.match(mathRender, /katex\.min\.css/);
  assert.match(mathRender, /katex\.min\.js/);
  assert.match(mathRender, /contrib\/auto-render\.min\.js/);
  assert.match(mathRender, /throwOnError:\s*false/);
  assert.match(mathRender, /strict:\s*false/);
  assert.match(mathRender, /ignoredTags:\s*IGNORED_TAGS/);
  // Không kéo thêm thư viện mới vào package.json cho KaTeX.
  const pkg = JSON.parse(read('package.json'));
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  assert.equal(Object.keys(allDeps).some(name => /katex/i.test(name)), false);
});

test('DEFAULT_DELIMITERS có đủ $$, \\[, \\(, $ và CERA loại bỏ dấu $ đơn khỏi KaTeX', () => {
  assert.deepEqual(DEFAULT_DELIMITERS.map(d => d.left), ['$$', '\\[', '\\(', '$']);
  assert.match(app, /CERA_MATH_DELIMITERS = DEFAULT_DELIMITERS\.filter\(delimiter => delimiter\.left !== '\$'\)/);
  assert.match(app, /renderMathIn\(bubble, \{ delimiters: CERA_MATH_DELIMITERS \}\)/);
});

test('app.js: bảo vệ công thức trước khi định dạng Markdown rồi trả lại text gốc cho KaTeX', () => {
  assert.match(app, /const CERA_MATH_TOKEN_PREFIX = '\\uE000CERA_MATH_'/);
  assert.match(app, /function protectCeraMath\(raw\)/);
  assert.match(app, /function restoreCeraMath\(root, math\)/);
  const start = app.indexOf('function renderCeraReplyInto(bubble, text)');
  const end = app.indexOf('function formatCeraReply(text)', start);
  assert.ok(start > 0 && end > start);
  const body = app.slice(start, end);
  assert.match(body, /protectCeraMath\(text\)/);
  assert.match(body, /restoreCeraMath\(bubble, math\)/);
  assert.match(body, /renderMathIn\(bubble, \{ delimiters: CERA_MATH_DELIMITERS \}\)/);
  // Thứ tự: format Markdown → restore công thức → render KaTeX.
  assert.ok(body.indexOf('formatCeraReply') < body.indexOf('restoreCeraMath'));
  assert.ok(body.indexOf('restoreCeraMath') < body.indexOf('renderMathIn'));
});

test('app.js: $ đơn chỉ coi là công thức khi có dấu hiệu toán, giữ nguyên giá tiền', () => {
  const start = app.indexOf('function looksLikeCeraDollarMath(inner)');
  const end = app.indexOf('function protectCeraMath(raw)', start);
  assert.ok(start > 0 && end > start);
  const body = app.slice(start, end);
  assert.ok(body.includes('if (/\\\\[a-zA-Z]+|[=^_+\\-*/<>]/.test(value)) return true;'), 'nhận dấu hiệu toán: lệnh LaTeX hoặc toán tử');
  assert.match(body, /\[à-ỹđ\]/i);
  assert.match(body, /length > 300/);
  // Trong protectCeraMath: $ đơn được đổi thành \(...\) trước khi lưu token.
  const protectStart = app.indexOf('function protectCeraMath(raw)');
  const protectEnd = app.indexOf('function restoreCeraMath', protectStart);
  const protectBody = app.slice(protectStart, protectEnd);
  assert.match(protectBody, /if \(looksLikeCeraDollarMath\(inner\)\)/);
  assert.match(protectBody, /push\(index, close \+ 1, `\\\\\(\$\{inner\}\\\\\)`\)/);
  // $$...$$, \[...\], \(...\) được giữ nguyên làm token.
  assert.match(protectBody, /source\[index \+ 1\] === '\$'/);
  assert.match(protectBody, /if \(char === '\\\\' && \(source\[index \+ 1\] === '\[' \|\| source\[index \+ 1\] === '\('\)\)/);
});

test('prompt CERA: công thức viết LaTeX chuẩn, \\boxed cho công thức trọng tâm, không bọc trong backtick', () => {
  assert.match(cera, /viết LaTeX chuẩn/);
  assert.match(cera, /\\boxed\{\.\.\.\}/);
  assert.match(cera, /\\\\\[ \\\\boxed\{/);
  assert.match(cera, /đặt giữa \\\\\( \.\.\. \\\\\) nếu nằm trong dòng/);
  assert.match(cera, /\\\\\[ \.\.\. \\\\\] nếu là công thức riêng một dòng/);
  assert.match(cera, /không bọc công thức trong dấu backtick/);
  assert.match(cera, /chỉ dùng cho 1-3 công thức chính/);
  // app.js chỉ đưa cho KaTeX các dấu phân cách an toàn, không dùng $ đơn.
  assert.match(app, /CERA_MATH_DELIMITERS = DEFAULT_DELIMITERS\.filter\(delimiter => delimiter\.left !== '\$'\)/);
});

test('style.css: có khung .fbox cho công thức \\boxed và khối công thức riêng dòng cuộn ngang', () => {
  const css = read('style.css');
  const fboxStart = css.indexOf('.cera-msg-bubble .katex .fbox {');
  assert.ok(fboxStart > 0);
  const fboxBlock = css.slice(fboxStart, css.indexOf('}', fboxStart));
  assert.match(fboxBlock, /border-width:\s*2px\s*!important/);
  assert.match(fboxBlock, /border-style:\s*solid\s*!important/);
  assert.match(fboxBlock, /border-radius:\s*5px/);
  assert.match(css, /\.cera-msg-bubble \.katex-display\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /\.cera-msg-bubble \.katex-display\s*\{[^}]*max-width:\s*100%/s);
});

test('app.js: tin nhắn CERA dùng renderCeraReplyInto cho cả trả lời thường và lỗi', () => {
  const count = (app.match(/renderCeraReplyInto\(/g) || []).length;
  assert.ok(count >= 3, 'phải render công thức cho tin trả lời, tin điều hướng và tin lỗi');
  assert.doesNotMatch(app, /bubble\.innerHTML = formatCeraReply\(text\)/);
});
