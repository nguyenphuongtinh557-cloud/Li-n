/* ============================================================================
 * cera-typing-macro.js — điều khiển macro gõ phím / làm việc của CERA
 * Bản tách riêng để duyệt, CHƯA gắn vào QLCL. Không phụ thuộc thư viện.
 *
 * Dùng:
 *   const macro = CeraTypingMacro.create(el, { fps: 8, size: 160 });
 *   macro.play(); macro.pause(); macro.setIdle(); macro.showFrame(0..8);
 *   macro.setFps(8); macro.setSize(220); macro.destroy();
 *
 * Sprite 3×3 (9 khung) — mỗi bước nhảy đúng 1 khung, không nội suy.
 * ========================================================================== */
(function (global) {
  'use strict';

  var FRAME_COUNT = 9;
  var DEFAULT_FPS = 8;
  var MIN_FPS = 2;
  var MAX_FPS = 24;
  var MIN_SIZE = 32;
  var MAX_SIZE = 640;
  var STEP = 50; // % bước nhảy của background-position trên lưới 3×3

  function clampFrame(value) {
    var n = Math.floor(Number(value));
    if (!isFinite(n)) return 0;
    return ((n % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT;
  }

  function normalizeFps(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) return fallback === undefined ? DEFAULT_FPS : fallback;
    return Math.min(MAX_FPS, Math.max(MIN_FPS, Math.round(n * 2) / 2));
  }

  function normalizeSize(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) return fallback === undefined ? 160 : fallback;
    return Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(n)));
  }

  function createCeraTypingMacro(element, options) {
    if (!element || !element.style) throw new Error('CeraTypingMacro.create: thiếu phần tử hiển thị');
    var opts = options || {};
    var reduceQuery = typeof global.matchMedia === 'function'
      ? global.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    var respectReduced = opts.respectReducedMotion !== false;
    var fps = normalizeFps(opts.fps);
    var frame = clampFrame(opts.frame || 0);
    var working = opts.autoplay !== false;
    // true khi người dùng chủ động bấm Chạy/play(): cho phép chạy dù hệ thống
    // đang bật "giảm chuyển động" (tự động phát ban đầu thì vẫn tôn trọng).
    var motionOverride = false;
    var destroyed = false;
    var timer = null;

    function prefersReduced() {
      return Boolean(respectReduced && reduceQuery && reduceQuery.matches);
    }

    function isReduced() {
      return prefersReduced() && !motionOverride;
    }

    function render() {
      var col = frame % 3;
      var row = Math.floor(frame / 3);
      element.style.backgroundPosition = (col * STEP) + '% ' + (row * STEP) + '%';
      element.dataset.frame = String(frame + 1);
      element.dataset.state = working ? 'working' : 'idle';
      element.dataset.reducedMotion = isReduced() ? 'true' : 'false';
    }

    function clearTimer() {
      if (timer !== null) {
        global.clearInterval(timer);
        timer = null;
      }
    }

    function schedule() {
      clearTimer();
      if (destroyed || !working || isReduced()) return;
      timer = global.setInterval(step, 1000 / fps);
    }

    function step() {
      frame = (frame + 1) % FRAME_COUNT;
      render();
    }

    function play() {
      if (destroyed) return;
      motionOverride = true;
      working = true;
      render();
      schedule();
    }

    function pause() {
      if (destroyed) return;
      working = false;
      clearTimer();
      render();
    }

    function setIdle() {
      if (destroyed) return;
      working = false;
      clearTimer();
      frame = 0;
      render();
    }

    function showFrame(index) {
      if (destroyed) return;
      working = false;
      clearTimer();
      frame = clampFrame(index);
      render();
    }

    function setFps(next) {
      if (destroyed) return;
      fps = normalizeFps(next, fps);
      element.style.setProperty('--cera-typing-fps', String(fps));
      if (working) schedule();
    }

    function setSize(px) {
      if (destroyed) return;
      var size = normalizeSize(px, normalizeSize(element.dataset.size, 160));
      element.style.setProperty('--cera-typing-size', size + 'px');
      element.dataset.size = String(size);
    }

    function onReducedChange() {
      if (destroyed) return;
      if (isReduced()) {
        clearTimer();
        frame = 0;
        render();
      } else if (working) {
        schedule();
      }
    }

    element.classList.add('cera-typing-macro');
    element.classList.remove('is-auto');
    if (opts.size !== undefined) setSize(opts.size);
    else if (element.dataset.size) setSize(element.dataset.size);
    element.style.setProperty('--cera-typing-fps', String(fps));
    if (!element.hasAttribute('role') && !element.hasAttribute('aria-hidden')) element.setAttribute('role', 'img');
    if (!element.hasAttribute('aria-label') && !element.hasAttribute('aria-hidden')) {
      element.setAttribute('aria-label', 'CERA đang gõ phím, làm việc');
    }
    if (reduceQuery) {
      if (typeof reduceQuery.addEventListener === 'function') reduceQuery.addEventListener('change', onReducedChange);
      else if (typeof reduceQuery.addListener === 'function') reduceQuery.addListener(onReducedChange);
    }

    if (isReduced()) {
      working = false;
      frame = 0;
    }
    render();
    schedule();

    return {
      play: play,
      pause: pause,
      setIdle: setIdle,
      showFrame: showFrame,
      setFps: setFps,
      setSize: setSize,
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        clearTimer();
        if (reduceQuery) {
          if (typeof reduceQuery.removeEventListener === 'function') reduceQuery.removeEventListener('change', onReducedChange);
          else if (typeof reduceQuery.removeListener === 'function') reduceQuery.removeListener(onReducedChange);
        }
      },
      get frame() { return frame; },
      get fps() { return fps; },
      get working() { return working && !isReduced(); },
      get reduced() { return isReduced(); },
      get prefersReduced() { return prefersReduced(); },
      get motionForced() { return motionOverride; }
    };
  }

  global.CeraTypingMacro = {
    create: createCeraTypingMacro,
    FRAME_COUNT: FRAME_COUNT,
    DEFAULT_FPS: DEFAULT_FPS,
    MIN_FPS: MIN_FPS,
    MAX_FPS: MAX_FPS
  };
})(typeof window !== 'undefined' ? window : this);
