/**
 * Test animation "cổ vũ" khi CERA dẫn người học sang một trang học tập:
 * - dùng chính ảnh GIF động (trình duyệt tự phát), KHÔNG dùng sprite/macro gõ phím;
 * - chỉ bật cho kế hoạch điều hướng tới trang học tập;
 * - gắn vào đúng lớp FAB + avatar header, nhường chỗ cho mascot gõ phím;
 * - có ảnh GIF động + ảnh tĩnh (cho chế độ giảm chuyển động).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf8');

test('isCeraStudyNavPlan: chỉ các trang học tập mới chạy animation cổ vũ', () => {
  const app = read('app.js');
  const start = app.indexOf('const CERA_STUDY_NAV_PAGES');
  const end = app.indexOf('// Gắn ảnh động (GIF)', start);
  assert.ok(start > 0 && end > start);
  const sandbox = {};
  vm.runInNewContext(`${app.slice(start, end)}\nthis.__isStudy = isCeraStudyNavPlan;`, sandbox);
  const isStudy = sandbox.__isStudy;
  assert.equal(typeof isStudy, 'function');

  for (const plan of [
    { kind: 'exam', subjectId: 'FT4468' },
    { kind: 'reader', context: {} },
    { kind: 'subject', subjectId: 'FT4468' },
    { kind: 'article', articleId: 'a1' },
    { kind: 'page', page: 'ontap', tab: 'bank-tab' },
    { kind: 'page', page: 'study-space' },
    { kind: 'page', page: 'curriculum-summary' },
    { kind: 'page', page: 'about' }
  ]) {
    assert.equal(isStudy(plan), true, `nên cổ vũ: ${JSON.stringify(plan)}`);
  }
  for (const plan of [
    null,
    { kind: 'reply', reply: '...' },
    { kind: 'download', url: 'https://example.com' },
    { kind: 'settings' },
    { kind: 'admin' },
    { kind: 'page', page: 'home' },
    { kind: 'page', page: 'notifications' },
    { kind: 'page', page: 'report' },
    { kind: 'page', page: 'upgrade' }
  ]) {
    assert.equal(isStudy(plan), false, `không cổ vũ: ${JSON.stringify(plan)}`);
  }
});

test('index.html + style.css: lớp cổ vũ dùng chung khung với mascot góc, chứa ảnh <img>', () => {
  const index = read('index.html');
  const css = read('style.css');
  const fab = index.slice(index.indexOf('id="cera-mascot"'), index.indexOf('cera-fab-badge'));
  assert.match(fab, /id="cera-fab-typing"[\s\S]*id="cera-fab-nav"/, 'FAB có lớp cổ vũ nằm trên lớp gõ phím');
  const header = index.slice(index.indexOf('id="cera-header-avatar"'), index.indexOf('id="cera-status-text"'));
  assert.match(header, /id="cera-header-typing"[\s\S]*id="cera-header-nav"/);

  const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(index, /cera-nav-macro|cera-nav-cheer\.webp/);
  assert.doesNotMatch(cssCode, /cera-nav-macro|cera-nav-cheer\.webp/);
  assert.doesNotMatch(cssCode, /mascots\/cera-nav-cheer\.gif/, 'GIF nằm trong <img>, không nhồi vào background sprite');
  assert.match(css, /\.cera-mascot-nav img,\s*\n?\.cera-header-nav img\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*object-fit:\s*contain/s);
  assert.match(css, /\.cera-fab-icon\.is-nav-cheer \.cera-mascot-nav\s*\{\s*opacity:\s*1;\s*\}/);
  assert.match(css, /\.cera-avatar\.is-nav-cheer \.cera-header-nav\s*\{\s*opacity:\s*1;\s*\}/);
  assert.match(css, /\.cera-avatar\.is-nav-cheer \.cera-mascot-badge\s*\{\s*opacity:\s*0;\s*\}/);
  assert.match(css, /\.cera-fab-icon\.is-typing \.cera-mascot-nav\s*\{\s*opacity:\s*0\s*!important;\s*\}/);
  assert.match(css, /\.cera-avatar\.is-typing \.cera-header-nav\s*\{\s*opacity:\s*0\s*!important;\s*\}/);
  assert.match(css, /\.cera-mascot-layer\.cera-mascot-nav\s*\{[^}]*aspect-ratio:\s*850 \/ 515/s);
  // Vùng GIF mở rộng để giữ trọn cánh tay.
  assert.doesNotMatch(css, /scale\(0\.684\)|scale\(1\.462\)/);
});

test('app.js: cổ vũ bằng GIF động gắn qua <img>, không dùng CeraTypingMacro cho điều hướng', () => {
  const app = read('app.js');
  const macroSrc = read('modules/ceraTypingMacro.js');

  assert.match(app, /const CERA_NAV_CHEER_GIF = 'mascots\/cera-nav-cheer\.gif\?v=[\w-]+';/);
  assert.match(app, /const CERA_NAV_CHEER_STILL = 'mascots\/cera-nav-cheer-still\.webp\?v=[\w-]+';/);
  assert.match(app, /const CERA_NAV_CHEER_DURATION_MS = 650;/);
  assert.match(app, /function playCeraNavCheer\(\)/);
  assert.match(app, /function stopCeraNavCheer\(\{ immediate = false \} = \{\}\)/);

  // Ảnh GIF được gắn bằng thẻ <img> mới mỗi lần → trình duyệt tự phát lại từ khung đầu.
  const mountStart = app.indexOf('function mountCeraNavCheer(');
  const mountEnd = app.indexOf('function clearCeraNavCheerImages(', mountStart);
  assert.ok(mountStart > 0 && mountEnd > mountStart);
  const mountBody = app.slice(mountStart, mountEnd);
  assert.match(mountBody, /document\.createElement\('img'\)/);
  assert.match(mountBody, /img\.src = src;/);
  assert.match(mountBody, /img\.draggable = false;/);
  assert.match(mountBody, /layer\.replaceChildren\(img\);/);

  const playStart = app.indexOf('function playCeraNavCheer(');
  const playEnd = app.indexOf('// Bật/tắt trạng thái "CERA đang gõ phím', playStart);
  const playBody = app.slice(playStart, playEnd);
  // Luôn phát GIF (hành động điều hướng do người học chủ động); không bị chặn bởi prefers-reduced-motion.
  assert.doesNotMatch(playBody, /prefers-reduced-motion/);
  assert.match(playBody, /mountCeraNavCheer\(CERA_NAV_CHEER_GIF\);/);
  assert.match(playBody, /setTimeout\(\(\) => stopCeraNavCheer\(\), CERA_NAV_CHEER_MS\)/);
  assert.match(playBody, /is-typing/);

  const stopStart = app.indexOf('function stopCeraNavCheer(');
  const stopEnd = app.indexOf('// Chạy GIF cổ vũ', stopStart);
  const stopBody = app.slice(stopStart, stopEnd);
  assert.match(stopBody, /clearCeraNavCheerImages\(\)/);

  // Không còn phần macro/sprite cho điều hướng.
  assert.doesNotMatch(app, /cera-nav-macro|cera-nav-cheer\.webp|navFabMacro|navHeaderMacro|makeNav/);
  const initStart = app.indexOf('function initCeraTypingMascot()');
  const initEnd = app.indexOf('// Kế hoạch điều hướng có đưa người học', initStart);
  const initBody = app.slice(initStart, initEnd);
  assert.match(initBody, /fabMacro: null,\s*\n\s*headerAvatar:/);
  assert.ok((initBody.match(/api\.create\(/g) || []).length === 1, 'chỉ còn 1 nơi tạo macro gõ phím (trong make)');
  assert.match(initBody, /fabNavLayer: document\.getElementById\('cera-fab-nav'\)/);
  assert.match(initBody, /headerNavLayer: document\.getElementById\('cera-header-nav'\)/);
  // File macro gõ phím giữ nguyên bản 3×3/9 khung, không bị kéo sang việc cổ vũ.
  assert.doesNotMatch(macroSrc, /cera-nav-macro|frameCount|normalizeGrid|cols/);
  assert.match(macroSrc, /var FRAME_COUNT = 9;/);
});

test('app.js: gắn GIF cổ vũ vào nhánh điều hướng, ưu tiên gõ phím và luôn trả mascot cũ', () => {
  const app = read('app.js');

  const sendStart = app.indexOf('async function ceraSend()');
  const sendEnd = app.indexOf('function ceraKeyDown(e)', sendStart);
  const sendBody = app.slice(sendStart, sendEnd);
  const navStart = sendBody.indexOf('if (navPlan) {');
  const navEnd = sendBody.indexOf('const typingMsg = document.createElement', navStart);
  assert.ok(navStart >= 0 && navEnd > navStart);
  const navBody = sendBody.slice(navStart, navEnd);
  assert.match(navBody, /const isStudyNav = isCeraStudyNavPlan\(navPlan\);/);
  assert.match(navBody, /if \(isStudyNav\) playCeraNavCheer\(\);/);
  assert.ok(navBody.indexOf('isCeraChatSessionActive') < navBody.indexOf('playCeraNavCheer()'), 'phiên đã hủy thì không cổ vũ');

  // Gõ phím thay thế ngay lớp cổ vũ khi CERA bắt đầu xử lý câu trả lời.
  const workingStart = app.indexOf('function setCeraWorkingMascot(');
  const workingEnd = app.indexOf('function createCeraTypingAvatarMacro(', workingStart);
  const workingBody = app.slice(workingStart, workingEnd);
  assert.match(workingBody, /if \(active\) \{[\s\S]*?stopCeraNavCheer\(\{ immediate: true \}\);/);

  // Rời trang thì dọn cả hai lớp.
  assert.match(app, /window\.addEventListener\('pagehide', \(\) => \{[\s\S]{0,200}setCeraWorkingMascot\(false, \{ immediate: true \}\)[\s\S]{0,200}stopCeraNavCheer\(\{ immediate: true \}\)/);
});

test('mascots/cera-nav-cheer.gif: GIF 850×515, chuyển động mượt, một lượt; ảnh tĩnh dự phòng tồn tại', () => {
  const gifFile = new URL('mascots/cera-nav-cheer.gif', root);
  assert.equal(existsSync(gifFile), true, 'phải có ảnh GIF cổ vũ');
  const bytes = readFileSync(gifFile);
  const head = bytes.subarray(0, 6).toString('ascii');
  assert.ok(head === 'GIF89a' || head === 'GIF87a', 'đúng định dạng GIF: ' + head);
  assert.equal(bytes.readUInt16LE(6), 850, 'rộng 850');
  assert.equal(bytes.readUInt16LE(8), 515, 'cao 515');
  assert.ok(bytes.length > 100000, 'GIF phải có dữ liệu ảnh thật');
  assert.equal(bytes.includes(Buffer.from('NETSCAPE2.0')), false, 'GIF chỉ phát một lượt');
  // Cấu trúc: 21 FF 0B "NETSCAPE2.0" 03 01 <loop 2 byte> 00
  // Đếm khối Graphic Control Extension (21 F9 04) — mỗi khung động có 1 khối.
  let gce = 0;
  let duration = 0;
  for (let i = 0; i + 7 < bytes.length; i += 1) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xF9 && bytes[i + 2] === 0x04) {
      gce += 1;
      const delay = bytes.readUInt16LE(i + 4);
      assert.ok(delay >= 2 && delay <= 7, 'nhịp khung hình phù hợp');
      duration += delay * 10;
      i += 7;
    }
  }
  assert.equal(gce, 18, 'đủ khung chuyển động');
  assert.equal(duration, 650, 'một lượt 0,65 giây');

  const stillFile = new URL('mascots/cera-nav-cheer-still.webp', root);
  assert.equal(existsSync(stillFile), true, 'phải có ảnh tĩnh cho chế độ giảm chuyển động');
  const still = readFileSync(stillFile);
  assert.equal(still.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(still.subarray(8, 12).toString('ascii'), 'WEBP');
  assert.ok(still.length > 20000);
});
