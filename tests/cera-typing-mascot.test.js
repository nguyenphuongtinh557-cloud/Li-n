/**
 * Test macro mascot gõ phím của CERA + dây nối giao diện (FAB/header/avatar
 * tin nhắn "đang soạn"), âm báo Web Audio và công tắc âm thanh.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf8');

function loadMacro(reduced = false) {
  const intervals = new Map();
  let nextId = 1;
  const cleared = [];
  const sandbox = {
    setInterval(fn, ms) { const id = nextId++; intervals.set(id, { fn, ms }); return id; },
    clearInterval(id) { cleared.push(id); intervals.delete(id); },
    matchMedia() { return { matches: reduced, addEventListener() {}, removeEventListener() {} }; }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(read('modules/ceraTypingMacro.js'), sandbox, { filename: 'ceraTypingMacro.js' });
  return { api: sandbox.CeraTypingMacro, intervals, cleared };
}

function fakeElement() {
  const classes = new Set();
  const attrs = new Map();
  const props = new Map();
  return {
    style: {
      backgroundPosition: '',
      setProperty(k, v) { props.set(k, v); },
      getPropertyValue(k) { return props.get(k) || ''; }
    },
    dataset: {},
    classList: {
      add(...names) { names.forEach(n => classes.add(n)); },
      remove(...names) { names.forEach(n => classes.delete(n)); },
      contains(name) { return classes.has(name); }
    },
    hasAttribute(name) { return attrs.has(name); },
    setAttribute(name, value) { attrs.set(name, value); },
    getAttribute(name) { return attrs.get(name); }
  };
}

test('CeraTypingMacro: thiếu phần tử thì báo lỗi; hằng số 3×3 đúng', () => {
  const { api } = loadMacro();
  assert.equal(api.FRAME_COUNT, 9);
  assert.equal(api.DEFAULT_FPS, 8);
  assert.throws(() => api.create(null), /thiếu phần tử/i);
});

test('CeraTypingMacro: play xoay đủ 9 khung theo lưới 3×3, setIdle trả khung 0, destroy dọn timer', () => {
  const { api, intervals, cleared } = loadMacro();
  const el = fakeElement();
  const macro = api.create(el, { fps: 8, autoplay: false });
  assert.equal(el.classList.contains('cera-typing-macro'), true);
  assert.equal(el.getAttribute('role'), 'img');
  assert.equal(el.style.getPropertyValue('--cera-typing-fps'), '8');
  assert.equal(macro.working, false);
  assert.equal(intervals.size, 0);

  macro.play();
  assert.equal(macro.working, true);
  assert.equal(intervals.size, 1);
  const timer = [...intervals.values()][0];
  assert.equal(timer.ms, 125);

  const positions = [el.style.backgroundPosition];
  for (let i = 0; i < 9; i += 1) {
    timer.fn();
    positions.push(el.style.backgroundPosition);
  }
  assert.deepEqual(positions, [
    '0% 0%', '50% 0%', '100% 0%',
    '0% 50%', '50% 50%', '100% 50%',
    '0% 100%', '50% 100%', '100% 100%',
    '0% 0%'
  ]);
  assert.equal(el.dataset.frame, '1');

  macro.setFps(12);
  assert.equal(macro.fps, 12);
  assert.equal(el.style.getPropertyValue('--cera-typing-fps'), '12');
  assert.equal([...intervals.values()][0].ms, 1000 / 12);

  macro.setFps(999);
  assert.equal(macro.fps, 24);
  macro.setFps(0);
  assert.equal(macro.fps, 2);

  macro.setSize(220);
  assert.equal(el.dataset.size, '220');
  assert.equal(el.style.getPropertyValue('--cera-typing-size'), '220px');
  macro.setSize(9999);
  assert.equal(el.dataset.size, '640');
  macro.setSize(1);
  assert.equal(el.dataset.size, '32');

  macro.setIdle();
  assert.equal(macro.working, false);
  assert.equal(macro.frame, 0);
  assert.equal(el.style.backgroundPosition, '0% 0%');
  assert.equal(intervals.size, 0);

  macro.showFrame(5);
  assert.equal(macro.frame, 5);
  assert.equal(el.style.backgroundPosition, '100% 50%');
  assert.equal(el.dataset.state, 'idle');

  macro.play();
  assert.equal(intervals.size, 1);
  macro.destroy();
  assert.equal(intervals.size, 0);
  assert.ok(cleared.length >= 3);
  macro.play();
  assert.equal(intervals.size, 0, 'sau destroy không chạy lại');
});

test('CeraTypingMacro: tôn trọng prefers-reduced-motion khi tự chạy, play() chủ động vẫn chạy', () => {
  const { api, intervals } = loadMacro(true);
  const el = fakeElement();
  const macro = api.create(el, { autoplay: true });
  assert.equal(macro.reduced, true);
  assert.equal(macro.working, false);
  assert.equal(intervals.size, 0);
  assert.equal(el.dataset.reducedMotion, 'true');

  macro.play();
  assert.equal(macro.working, true);
  assert.equal(intervals.size, 1);
  assert.equal(el.dataset.reducedMotion, 'false');
  macro.destroy();
});

test('index.html nạp macro trước app.js và có lớp gõ phím cho FAB', () => {
  const index = read('index.html');
  const macroPos = index.indexOf('modules/ceraTypingMacro.js');
  const appPos = index.indexOf('app.js?v=');
  assert.ok(macroPos > 0 && appPos > macroPos, 'ceraTypingMacro.js phải nạp trước app.js');
  assert.match(index, /id="cera-fab-typing"/);
  assert.match(index, /id="cera-header-typing"/);
  assert.match(index, /id="cera-sound-toggle"/);
  const css = read('style.css');
  assert.match(css, /\.cera-typing-macro\s*\{[^}]*mascots\/cera-typing\.webp/s);
});

test('app.js: chỉ bật mascot gõ phím khi CERA xử lý và luôn trả mascot cũ khi xong/lỗi/hủy', () => {
  const app = read('app.js');
  const pool = read('modules/aiPool.js');
  assert.match(pool, /import \{ normalizeConversationMessages \} from '\.\/ceraMessages\.js'/);
  assert.match(app, /function setCeraWorkingMascot\(/);
  assert.match(app, /fabIcon\?\.classList\.add\('is-typing'\)/);
  assert.match(app, /fabIcon\?\.classList\.remove\('is-typing'\)/);
  assert.match(app, /CeraTypingMacro|api\.create\(/);
  assert.match(app, /function createCeraTypingAvatarMacro\(/);
  assert.match(app, /cera-typing-avatar/);
  // Bật khi bắt đầu gửi, tắt trong finally và khi hủy/đổi phiên.
  const sendStart = app.indexOf('async function ceraSend()');
  const sendEnd = app.indexOf('function ceraKeyDown(e)', sendStart);
  const sendBody = app.slice(sendStart, sendEnd);
  assert.ok(sendStart > 0 && sendEnd > sendStart);
  assert.match(sendBody, /setCeraWorkingMascot\(true\)/);
  assert.match(sendBody, /finally\s*\{[\s\S]*setCeraWorkingMascot\(false\)/);
  assert.match(app, /function invalidateCeraActiveChat\([\s\S]*?setCeraWorkingMascot\(false, \{ immediate: true \}\)/);
  assert.match(app, /window\.addEventListener\('pagehide', \(\) => \{[\s\S]{0,200}setCeraWorkingMascot\(false, \{ immediate: true \}\)[\s\S]{0,200}stopCeraNavCheer\(\{ immediate: true \}\)/);
  // Xong: phát "ting" sau khi đã có câu trả lời; lỗi không phát tiếng thành công.
  assert.match(sendBody, /playCeraReplyChime\(\)/);
});

test('app.js + style.css: âm báo Web Audio nhỏ, có công tắc lưu lựa chọn, không chặn khi thiếu AudioContext', () => {
  const app = read('app.js');
  const css = read('style.css');
  assert.match(app, /function playCeraReplyChime\(/);
  assert.match(app, /window\.AudioContext \|\| window\.webkitAudioContext/);
  assert.match(app, /createOscillator\(/);
  assert.match(app, /createGain\(/);
  assert.match(app, /cera:reply-chime/);
  assert.match(app, /function toggleCeraSound\(/);
  assert.match(app, /CERA_SOUND_PREF_KEY = 'qlcl_cera_sound_v1'/);
  assert.match(app, /Object\.assign\(window,\s*\{[\s\S]*toggleCeraSound,[\s\S]*ceraSend,/);
  assert.match(app, /cera-sound-toggle/);
  assert.match(app, /updateCeraSoundUI\(\)/);
  assert.match(css, /\.cera-fab-typing|\.cera-mascot-typing|\.cera-typing-macro/);
  assert.match(css, /cera-typing\.webp/);
  // Nhánh lỗi không phát âm báo thành công.
  const catchStart = app.indexOf("} catch (err) {", app.indexOf('async function ceraSend()'));
  const finallyStart = app.indexOf('} finally {', catchStart);
  assert.ok(catchStart > 0 && finallyStart > catchStart);
  const catchBody = app.slice(catchStart, finallyStart);
  assert.doesNotMatch(catchBody, /playCeraReplyChime\(\)/);
  // CSS có lớp gõ phím + sprite 3×3 và trạng thái tắt.
  assert.match(css, /\.cera-typing-macro/);
  assert.match(css, /background-size:\s*300%\s+300%/);
});
