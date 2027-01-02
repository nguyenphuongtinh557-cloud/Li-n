import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const dragSource = source.slice(source.indexOf('function makeDraggable('), source.indexOf('/* ════════════════════════════════════════════════════\r\n   CERA MASCOT') > 0
  ? source.indexOf('/* ════════════════════════════════════════════════════\r\n   CERA MASCOT')
  : source.indexOf('function initCeraMascot()'));

function setup() {
  const events = () => {
    const handlers = new Map();
    return {
      addEventListener: (name, fn) => handlers.set(name, fn),
      removeEventListener: name => handlers.delete(name),
      emit: (name, event) => handlers.get(name)?.(event)
    };
  };
  const handle = events();
  const doc = Object.assign(events(), { body: { classList: { add() {}, remove() {} } } });
  const win = Object.assign(events(), { innerWidth: 1000, innerHeight: 800 });
  const element = { style: {}, offsetWidth: 100, offsetHeight: 100,
    getBoundingClientRect: () => ({ left: 400, top: 500 }) };
  const timers = new Map();
  let next = 0;
  let starts = 0;
  let end;
  const context = { document: doc, window: win, Math,
    setTimeout: fn => { timers.set(++next, fn); return next; },
    clearTimeout: id => timers.delete(id) };
  runInNewContext(dragSource, context);
  context.makeDraggable(element, handle, (...args) => { end = args; }, null,
    { holdMs: 320, onStart: () => starts++ });
  const down = () => handle.emit('mousedown', { type: 'mousedown', button: 0,
    target: { closest: () => null }, clientX: 450, clientY: 550, preventDefault() {} });
  const move = (x, y) => doc.emit('mousemove', { clientX: x, clientY: y });
  const up = () => doc.emit('mouseup', {});
  const tick = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); };
  return { element, down, move, up, tick, starts: () => starts, end: () => end };
}

test('Nhấp ngắn không thay tọa độ hoặc bật hiệu ứng kéo', () => {
  const t = setup();
  t.down(); t.move(452, 551); t.up(); t.tick();
  assert.deepEqual(t.element.style, {});
  assert.equal(t.starts(), 0);
  assert.equal(t.end()[0], false);
  assert.equal(t.end()[1], false);
});

test('Nhấn giữ rồi kéo mới thay tọa độ', () => {
  const t = setup();
  t.down(); t.tick();
  assert.equal(t.starts(), 1);
  assert.deepEqual(t.element.style, {});
  t.move(490, 580); t.up();
  assert.equal(t.element.style.left, '440px');
  assert.equal(t.element.style.top, '530px');
  assert.equal(t.end()[0], true);
});

test('Di chuột sớm hủy chờ kéo và không di chuyển mascot', () => {
  const t = setup();
  t.down(); t.move(480, 550); t.tick(); t.up();
  assert.equal(t.starts(), 0);
  assert.deepEqual(t.element.style, {});
  assert.equal(t.end()[1], true);
});
