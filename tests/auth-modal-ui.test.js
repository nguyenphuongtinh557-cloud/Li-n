import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const modal = read('modules/authModal.js');
const css = read('auth.css');
const index = read('index.html');
const app = read('app.js');

test('modal đăng nhập 2 cột: panel thương hiệu FTECA + form có icon, mắt xem mật khẩu, link chuyển tab', () => {
  assert.match(modal, /class="auth-card"[\s\S]*<aside class="auth-visual">[\s\S]*<section class="auth-panel">/);
  assert.match(modal, /auth-logo-tile"><img src="fteca\.webp"/);
  assert.equal((modal.match(/class="auth-feature"/g) || []).length, 3);
  assert.match(modal, /CERA AI đồng hành/);
  assert.match(modal, /Ngân hàng câu hỏi &amp; luyện đề/);
  assert.match(modal, /Không gian học tập/);
  assert.match(modal, /class="auth-back"[\s\S]*Về trang chủ/);
  assert.match(modal, /id="auth-title"/);
  assert.match(modal, /id="auth-subtitle"/);
  assert.match(modal, /id="auth-email" type="email"/);
  assert.match(modal, /data-eye="auth-password"[\s\S]*?fa-eye/);
  assert.match(modal, /data-eye="auth-confirm"/);
  assert.match(modal, /id="auth-forgot"[^>]*data-login-only/);
  assert.match(modal, /class="auth-tab auth-switch-link" type="button" data-tab="register"/);
  assert.match(modal, /class="auth-tab auth-switch-link" type="button" data-tab="login"/);
  assert.match(modal, /id="auth-google"[\s\S]*Tiếp tục với Google/);
  // Giữ nguyên các id/handler cũ để không vỡ đăng nhập / đăng ký / quên mật khẩu / Google.
  assert.match(modal, /querySelector\('#auth-form'\)\.addEventListener\('submit', handleFormSubmit\)/);
  assert.match(modal, /querySelector\('#auth-forgot'\)\.addEventListener\('click', handleForgotPassword\)/);
  assert.match(modal, /AuthModule\.signInWithGoogle\(\)/);
});

test('tương tác: mắt hiện/ẩn mật khẩu, tiêu đề đổi theo tab, về trang chủ đóng modal', () => {
  assert.match(modal, /querySelectorAll\('\.auth-eye'\)\.forEach\(btn => \{[\s\S]*?input\.type = show \? 'text' : 'password'[\s\S]*?fa-eye-slash/);
  assert.match(modal, /if \(title\) title\.textContent = isRegister \? 'Tạo tài khoản' : 'Đăng nhập'/);
  assert.match(modal, /if \(subtitle\) subtitle\.textContent = isRegister/);
  assert.match(modal, /querySelector\('\.auth-back'\)\.addEventListener\('click', \(\) => \{[\s\S]*?closeAuthModal\(\);[\s\S]*?navigateToPage\?\.\('home'\)/);
  assert.match(modal, /if \(input\) input\.type = 'password'/, 'đổi tab phải ẩn lại mật khẩu');
});

test('CSS đăng nhập: 2 cột, tông xanh FTECA, responsive mobile, dark mode, cache-busting', () => {
  assert.match(css, /\.auth-card\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*0\.94fr\)\s+minmax\(0,\s*1\.06fr\)/s);
  assert.match(css, /\.auth-visual\s*\{[^}]*linear-gradient\(160deg,\s*#06101f 0%,\s*#0a1c36 48%,\s*#0e2748 100%\)/s);
  assert.match(css, /\.auth-panel\s*\{[^}]*background:\s*var\(--bg-card, #fff\)/s);
  assert.match(css, /\.auth-input\s*\{[^}]*padding:\s*13px 15px 13px 42px/s);
  assert.match(css, /\.auth-heading h1\s*\{[^}]*font-size:\s*30px/s);
  assert.match(css, /\.auth-submit\s*\{[^}]*linear-gradient\(100deg,\s*#0d3c7e 0%,\s*#124ea3 55%,\s*#1b5bb8 100%\)/s);
  assert.match(css, /--primary:\s*#124ea3;/, 'modal dùng tông xanh dương #124ea3 như trang chủ');
  assert.match(css, /\[data-theme="dark"\] \.auth-panel\s*\{[^}]*--text-primary:\s*#ffffff/s, 'dark mode: chữ modal trắng cho rõ');
  assert.match(css, /@media \(max-width: 900px\)\s*\{[\s\S]*?\.auth-card\s*\{[^}]*display:\s*block/s);
  assert.match(css, /@media \(max-width: 900px\)\s*\{[\s\S]*?\.auth-features,\s*\.auth-visual-foot\s*\{\s*display:\s*none;\s*\}/s);
  assert.ok(!css.includes('.auth-brand {'), 'đã bỏ tiêu đề chữ FTECA 24 căn giữa kiểu modal cũ');
  assert.match(index, /auth\.css\?v=20261228-authui3/);
  assert.match(app, /authModal\.js\?v=20261228-authui3/);
});
