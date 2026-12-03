/**
 * highlights.js — trang Tâm điểm & bản cập nhật.
 * Nội dung bám theo các bản cập nhật thật của FTECA 24; markup render một lần.
 */

const TEAR_PATH = 'M0 42 L34 38 L52 46 L79 31 L96 44 L121 28 L147 40 L168 35 L196 48 L223 30 L249 43 L268 33 L296 45 L324 27 L348 39 L371 32 L399 47 L427 29 L451 41 L478 34 L502 46 L529 28 L557 40 L581 33 L609 45 L638 27 L662 39 L689 32 L716 46 L742 28 L769 41 L793 34 L821 47 L848 29 L872 42 L899 33 L926 45 L953 27 L978 40 L1004 32 L1031 46 L1058 29 L1084 42 L1110 34 L1138 47 L1165 29 L1190 41 L1217 33 L1244 46 L1271 28 L1297 41 L1323 34 L1350 46 L1377 30 L1404 42 L1440 35 L1440 96 L0 96 Z';

const FEATURES = {
  security: {
    title: 'Bảo mật & quyền riêng tư',
    desc: 'Khóa ứng dụng bằng mã riêng, chặn camera và micro ở tầng API, đồng thời để bạn chủ động quyết định mỗi lần nội dung học được chia sẻ cho trợ lý AI.',
    stats: [['Mã khóa', 'Salt + SHA-256'], ['Camera / Mic', 'Chặn mặc định'], ['Chia sẻ chat', 'Chủ động bật']],
    cta: 'Mở cài đặt bảo mật',
    action: 'profile:privacy'
  },
  theme: {
    title: 'Chế độ tự động theo giờ',
    desc: 'Từ 6:00 đến 17:00 giao diện ở chế độ sáng; ngoài khung giờ đó tự chuyển sang tối. Trang đang mở vẫn đổi màu khi qua mốc giờ.',
    stats: [['Ban ngày', '06:00 – 17:00'], ['Ban đêm', '17:00 – 06:00'], ['Tự kiểm tra', 'Mỗi 60 giây']],
    cta: 'Chọn giao diện',
    action: 'profile:appearance'
  },
  bank: {
    title: 'Ngân hàng FT4488',
    desc: '616 câu hỏi được tích hợp thẳng vào ngân hàng, lọc theo môn và mở bằng route riêng để không lẫn với các học phần khác.',
    stats: [['Câu hỏi', '616'], ['Học phần', 'FT4488'], ['Route riêng', '/ngan-hang-cau-hoi']],
    cta: 'Mở ngân hàng',
    action: 'bank'
  },
  storage: {
    title: 'Kho lưu trữ',
    desc: 'File rút gọn và tài liệu tạo bằng AI được gom về một nơi, mở lại nhanh từ trang cá nhân thay vì lục lại từng phiên.',
    stats: [['File rút gọn', 'Có'], ['Tài liệu AI', 'Có'], ['Vị trí', 'Hồ sơ cá nhân']],
    cta: 'Mở kho lưu trữ',
    action: 'profile:storage'
  },
  cera: {
    title: 'CERA nâng cấp',
    desc: 'Mở đúng trang bằng một câu lệnh, và trả lời dựa trên ngân hàng câu hỏi, ghi chú, tóm tắt và tài liệu bạn đã lưu.',
    stats: [['Điều hướng', 'Bằng lệnh'], ['Ngữ cảnh', 'Cá nhân'], ['Phạm vi', '4 nhóm dữ liệu']],
    cta: 'Mở trợ lý CERA',
    action: 'cera'
  }
};

const TEAR = (variant) => `
  <div class="hl-tear hl-tear--${variant}" aria-hidden="true">
    <svg viewBox="0 0 1440 96" preserveAspectRatio="none" focusable="false">
      <path class="hl-tear-edge" d="${TEAR_PATH}"></path>
      <path class="hl-tear-fill" d="${TEAR_PATH}"></path>
    </svg>
  </div>
`;

const PAGE_MARKUP = `
<div class="hl-page">
  <header class="hl-hero" id="hl-top">
    <img class="hl-hero-bg" src="assets/highlights-hero.webp" alt="" fetchpriority="high" decoding="async">
    <div class="hl-hero-shade" aria-hidden="true"></div>
    <div class="hl-hero-rail" aria-hidden="true"><span>ARCHIVE</span><i></i><span>HIGHLIGHTS</span></div>

    <div class="hl-hero-top">
      <div class="hl-brand">
        <span class="hl-brand-mark">FT</span>
        <span class="hl-brand-text">FTECA<small>ARCHIVE / 24</small></span>
      </div>
      <nav class="hl-anchors" aria-label="Mục lục Tâm điểm">
        <a href="#hl-overview">Tổng quan</a>
        <a href="#hl-features">Tính năng</a>
        <a href="#hl-spotlight">Điểm nổi bật</a>
        <a href="#hl-gallery">Kho ảnh</a>
        <a href="#hl-versions">Phiên bản</a>
      </nav>
      <span class="hl-issue">ISSUE 01 — 2026</span>
      <button class="hl-back" type="button" data-hl-action="home" aria-label="Về trang chủ">
        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i><span>Trang chủ</span>
      </button>
    </div>

    <div class="hl-hero-copy">
      <div class="hl-hero-index">01<span>+</span></div>
      <p class="hl-kicker">FTECA UPDATE / SỐ 01 — 2026</p>
      <h1>TÂM ĐIỂM<br><em>&amp;</em> BẢN CẬP NHẬT</h1>
      <p class="hl-hero-quote">“Học từng chút, giỏi từng ngày.”</p>
      <p class="hl-hero-desc">Một bản cập nhật gọn hơn, bảo mật hơn và vừa vặn hơn với cách bạn ôn thi mỗi ngày.</p>
      <div class="hl-hero-meta">
        <span><b>04.11.2026</b><small>Phát hành</small></span>
        <span><b>05</b><small>Tính năng mới</small></span>
        <span><b>Ổn định</b><small>Trạng thái</small></span>
      </div>
    </div>

    <div class="hl-hero-corner hl-hero-corner--a" aria-hidden="true">+</div>
    <div class="hl-hero-corner hl-hero-corner--b" aria-hidden="true">+</div>
    <div class="hl-scroll" aria-hidden="true"><span>SCROLL</span><i></i></div>
  </header>

  ${TEAR('paper')}

  <section class="hl-paper hl-section hl-overview" id="hl-overview">
    <div class="hl-section-inner hl-overview-grid">
      <div class="hl-rail-label"><span>01</span><span>TỔNG QUAN</span></div>
      <div class="hl-overview-copy" data-hl-reveal>
        <p class="hl-eyebrow">BẢN PHÁT HÀNH THÁNG 11</p>
        <h2 class="hl-display">FTECA<br>UPDATE</h2>
        <p class="hl-lead">Bảo mật trở thành mặc định. Giao diện tự đổi theo giờ. Và ngân hàng câu hỏi có một lối đi riêng.</p>
        <p class="hl-body">Bản cập nhật lần này không thêm thật nhiều nút bấm. Nó làm những việc quen thuộc trở nên an toàn hơn, nhanh hơn và dễ đoán hơn — để bạn dành thời gian cho phần khó nhất: hiểu bài.</p>
        <dl class="hl-stat-table">
          <div><dt>Phiên bản</dt><dd>2026.11</dd></div>
          <div><dt>Phát hành</dt><dd>04.11.2026</dd></div>
          <div><dt>Tính năng mới</dt><dd>05</dd></div>
          <div><dt>Trạng thái</dt><dd>Ổn định</dd></div>
        </dl>
      </div>
      <div class="hl-overview-art" data-hl-reveal>
        <img src="assets/study-space-scene.webp" alt="Người bạn đồng hành FTECA" loading="lazy" decoding="async">
        <div class="hl-grade">
          <span class="hl-grade-label">GRADE</span>
          <strong>A+</strong>
          <p>Bản cập nhật trọng tâm</p>
          <ul>
            <li><span>Mã khóa</span><b>SHA-256</b></li>
            <li><span>Camera / Mic</span><b>Chặn</b></li>
            <li><span>Chia sẻ chat</span><b>Chủ động</b></li>
          </ul>
        </div>
        <span class="hl-plus hl-plus--art" aria-hidden="true">+</span>
      </div>
    </div>
  </section>

  <section class="hl-paper hl-section hl-features" id="hl-features">
    <div class="hl-section-inner hl-features-grid">
      <div class="hl-rail-label"><span>02</span><span>TÍNH NĂNG</span></div>
      <div class="hl-feature-list" data-hl-reveal>
        <h2 class="hl-display hl-display--sm">SKILL<br>TÍNH NĂNG</h2>
        <p class="hl-list-note">Chọn một mục để xem chi tiết.</p>
        <button class="hl-skill is-active" type="button" data-hl-feature="security">
          <span class="hl-skill-no">01</span>
          <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
          <span class="hl-skill-copy"><b>Bảo mật &amp; quyền riêng tư</b><small>Khóa app · camera / mic</small></span>
        </button>
        <button class="hl-skill" type="button" data-hl-feature="theme">
          <span class="hl-skill-no">02</span>
          <i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i>
          <span class="hl-skill-copy"><b>Chế độ tự động theo giờ</b><small>Sáng 6:00 – 17:00</small></span>
        </button>
        <button class="hl-skill" type="button" data-hl-feature="bank">
          <span class="hl-skill-no">03</span>
          <i class="fa-solid fa-database" aria-hidden="true"></i>
          <span class="hl-skill-copy"><b>Ngân hàng FT4488</b><small>616 câu hỏi</small></span>
        </button>
        <button class="hl-skill" type="button" data-hl-feature="storage">
          <span class="hl-skill-no">04</span>
          <i class="fa-solid fa-box-archive" aria-hidden="true"></i>
          <span class="hl-skill-copy"><b>Kho lưu trữ</b><small>File rút gọn · tài liệu AI</small></span>
        </button>
        <button class="hl-skill" type="button" data-hl-feature="cera">
          <span class="hl-skill-no">05</span>
          <i class="fa-solid fa-comment-dots" aria-hidden="true"></i>
          <span class="hl-skill-copy"><b>CERA nâng cấp</b><small>Điều hướng bằng lệnh</small></span>
        </button>
      </div>
      <div class="hl-feature-detail" data-hl-reveal>
        <div class="hl-feature-card">
          <span class="hl-feature-count" data-hl-feature-count>01 / 05</span>
          <h3 data-hl-feature-title>Bảo mật &amp; quyền riêng tư</h3>
          <p data-hl-feature-desc></p>
          <dl class="hl-feature-stats" data-hl-feature-stats></dl>
          <button class="hl-cta" type="button" data-hl-feature-cta>Mở cài đặt bảo mật</button>
        </div>
        <img class="hl-feature-art" src="assets/mascot-welcome.webp" alt="" loading="lazy" decoding="async">
        <span class="hl-plus hl-plus--feature" aria-hidden="true">+</span>
      </div>
    </div>
  </section>

  <section class="hl-paper hl-section hl-spotlight" id="hl-spotlight">
    <div class="hl-section-inner">
      <div class="hl-spot-head" data-hl-reveal>
        <div class="hl-rail-label hl-rail-label--inline"><span>03</span><span>ĐIỂM NỔI BẬT</span></div>
        <h2 class="hl-display">ATTRIBUTES<br><span class="hl-display-sub">Điểm nổi bật kỳ này</span></h2>
      </div>

      <article class="hl-spot hl-spot--one" data-hl-reveal>
        <div class="hl-spot-index"><strong>1st.</strong><span>GUARDIAN</span><em>Người gác cổng</em></div>
        <figure class="hl-spot-art">
          <img src="assets/study-ai-robot.webp" alt="" loading="lazy" decoding="async">
          <figcaption><span>01</span>GUARDIAN · FTECA ROBOT</figcaption>
        </figure>
        <div class="hl-spot-copy">
          <p class="hl-eyebrow">QUYỀN RIÊNG TƯ</p>
          <h3>Bảo mật<br>trước, học sau.</h3>
          <p>Mã khóa ứng dụng, quyền camera / micro và chia sẻ hội thoại đều nằm trong tầm tay — mặc định ở trạng thái an toàn nhất.</p>
          <dl class="hl-stat-table hl-stat-table--compact">
            <div><dt>Mã hóa</dt><dd>Salt + SHA-256</dd></div>
            <div><dt>Camera / Mic</dt><dd>Chặn mặc định</dd></div>
            <div><dt>Chia sẻ chat</dt><dd>Phải đồng ý</dd></div>
          </dl>
          <button class="hl-link-btn" type="button" data-hl-action="profile:privacy">Mở Quyền riêng tư <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
        </div>
      </article>

      <article class="hl-spot hl-spot--two" data-hl-reveal>
        <div class="hl-spot-index"><strong>2nd.</strong><span>ARCHIVE</span><em>Ngân hàng câu hỏi</em></div>
        <figure class="hl-spot-art">
          <img src="assets/storage-folder.webp" alt="" loading="lazy" decoding="async">
          <figcaption><span>02</span>ARCHIVE · KHO LƯU TRỮ</figcaption>
        </figure>
        <div class="hl-spot-copy">
          <p class="hl-eyebrow">NGÂN HÀNG CÂU HỎI</p>
          <h3>616 câu.<br>Một lối vào.</h3>
          <p>FT4488 được tích hợp thẳng vào ngân hàng, có route riêng và lọc theo môn — mở đúng đề, đúng chương, không lẫn sang học phần khác.</p>
          <dl class="hl-stat-table hl-stat-table--compact">
            <div><dt>Câu hỏi</dt><dd>616</dd></div>
            <div><dt>Học phần</dt><dd>FT4488</dd></div>
            <div><dt>Route</dt><dd>/ngan-hang-cau-hoi</dd></div>
          </dl>
          <button class="hl-link-btn" type="button" data-hl-action="bank">Mở ngân hàng <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
        </div>
      </article>
    </div>
  </section>

  <section class="hl-paper hl-section hl-gallery" id="hl-gallery">
    <div class="hl-section-inner">
      <div class="hl-gallery-head" data-hl-reveal>
        <div class="hl-rail-label hl-rail-label--inline"><span>04</span><span>KHO ẢNH</span></div>
        <h2 class="hl-display">PICTURES</h2>
        <p>Những mảnh ghép của bản cập nhật, lưu lại theo kiểu một cuốn niên giám nhỏ.</p>
      </div>
      <div class="hl-gallery-grid" data-hl-reveal>
        <figure class="hl-shot hl-shot--wide">
          <img src="assets/study-space-scene.webp" alt="Không gian học tập FTECA" loading="lazy" decoding="async">
          <figcaption><span>01</span>Không gian học tập</figcaption>
        </figure>
        <figure class="hl-shot">
          <img src="assets/mascot-welcome.webp" alt="Mascot FTECA" loading="lazy" decoding="async">
          <figcaption><span>02</span>Người bạn đồng hành</figcaption>
        </figure>
        <figure class="hl-shot">
          <img src="assets/storage-folder.webp" alt="Kho lưu trữ tài liệu" loading="lazy" decoding="async">
          <figcaption><span>03</span>Kho lưu trữ</figcaption>
        </figure>
        <figure class="hl-shot hl-shot--photo">
          <img src="assets/highlights-hero.webp" alt="Key art của bản cập nhật" loading="lazy" decoding="async">
          <figcaption><span>04</span>Key art · Tâm điểm</figcaption>
        </figure>
      </div>
    </div>
  </section>

  <section class="hl-paper hl-section hl-versions" id="hl-versions">
    <div class="hl-section-inner hl-versions-grid">
      <div class="hl-rail-label"><span>05</span><span>PHIÊN BẢN</span></div>
      <div class="hl-version-copy" data-hl-reveal>
        <h2 class="hl-display">HISTORIC<br>VERSION</h2>
        <p>Những mốc đáng nhớ gần đây. Mỗi bản đều có lý do tồn tại — và một việc nó làm tốt hơn bản trước.</p>
      </div>
      <div class="hl-version-list" data-hl-reveal>
        <article class="hl-version">
          <strong>2026.11</strong>
          <div>
            <h3>Bảo mật, giao diện tự động &amp; Tâm điểm</h3>
            <p>Khóa ứng dụng bằng mã, chặn camera / micro, chế độ tự động 6:00 – 17:00 và trang Tâm điểm bạn đang đọc.</p>
            <span class="hl-version-tag">Bản hiện tại</span>
          </div>
        </article>
        <article class="hl-version">
          <strong>2026.09</strong>
          <div>
            <h3>Ngân hàng FT4488 &amp; route riêng</h3>
            <p>616 câu hỏi vào ngân hàng; mỗi chế độ ôn tập có URL riêng, lọc theo học phần và quay lại đúng chỗ.</p>
          </div>
        </article>
        <article class="hl-version">
          <strong>2026.08</strong>
          <div>
            <h3>CERA &amp; kho lưu trữ</h3>
            <p>Trợ lý mở trang bằng lệnh, trả lời theo ngữ cảnh học; file rút gọn và tài liệu AI gom về hồ sơ.</p>
          </div>
        </article>
      </div>
    </div>
  </section>

  ${TEAR('dark')}

  <section class="hl-dark hl-lines">
    <div class="hl-section-inner">
      <div class="hl-lines-head" data-hl-reveal>
        <span class="hl-eyebrow hl-eyebrow--light">HEROIC LINES</span>
        <h2 class="hl-display hl-display--light">CÂU NÓI<br>TRUYỀN CẢM HỨNG</h2>
      </div>
      <ul class="hl-quotes" data-hl-reveal>
        <li>
          <p>“Học từng chút, giỏi từng ngày.”</p>
          <span>FTECA Reader</span>
        </li>
        <li>
          <p>“Hiểu bài trước, điểm số sau.”</p>
          <span>Không gian ôn tập</span>
        </li>
        <li>
          <p>“Hỏi đúng câu, tiết kiệm một buổi tối.”</p>
          <span>CERA</span>
        </li>
      </ul>

      <footer class="hl-footer">
        <div class="hl-footer-brand">
          <span class="hl-brand-mark">FT</span>
          <div><b>FTECA ARCHIVE</b><small>Tâm điểm &amp; bản cập nhật — Số 01 / 2026</small></div>
        </div>
        <nav class="hl-footer-nav" aria-label="Liên kết cuối trang">
          <button type="button" data-hl-action="home">Trang chủ</button>
          <button type="button" data-hl-action="bank">Ôn tập</button>
          <button type="button" data-hl-action="about">Đọc báo</button>
          <button type="button" data-hl-action="top">Về đầu trang</button>
        </nav>
        <p class="hl-footer-note">Đại học Đồng Tháp · Công nghệ Thực phẩm<br>Được làm cho sinh viên FTECA 24.</p>
      </footer>
      <div class="hl-copyright">© 2026 FTECA 24</div>
    </div>
  </section>
</div>
`;

let _initialized = false;
let _revealObserver = null;
let _activeFeature = 'security';

function openProfileSection(section) {
  const nav = window.NavController;
  if (!nav) return;
  nav.openProfileCenter();
  window.setTimeout(() => {
    const trigger = document.querySelector(`#profile-center-modal [data-profile-section="${section}"]`);
    if (trigger) trigger.click();
  }, 80);
}

function runAction(action) {
  if (!action) return;
  if (action === 'home') {
    window.NavController?.navigateToPage('home');
    return;
  }
  if (action === 'about') {
    window.NavController?.navigateToPage('about');
    return;
  }
  if (action === 'bank') {
    window.NavController?.navigateToPage('ontap', 'bank-tab');
    return;
  }
  if (action === 'cera') {
    window.toggleCeraChat?.();
    return;
  }
  if (action === 'top') {
    document.getElementById('hl-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (action.startsWith('profile:')) {
    openProfileSection(action.slice('profile:'.length));
  }
}

function renderFeature(key) {
  const feature = FEATURES[key] || FEATURES.security;
  _activeFeature = key;
  const host = document.getElementById('page-highlights');
  if (!host) return;
  const count = host.querySelector('[data-hl-feature-count]');
  const title = host.querySelector('[data-hl-feature-title]');
  const desc = host.querySelector('[data-hl-feature-desc]');
  const stats = host.querySelector('[data-hl-feature-stats]');
  const cta = host.querySelector('[data-hl-feature-cta]');
  const order = Object.keys(FEATURES).indexOf(key) + 1;
  if (count) count.textContent = `${String(order).padStart(2, '0')} / 05`;
  if (title) title.textContent = feature.title;
  if (desc) desc.textContent = feature.desc;
  if (stats) {
    stats.innerHTML = feature.stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  }
  if (cta) {
    cta.textContent = feature.cta;
    cta.dataset.hlAction = feature.action;
  }
  host.querySelectorAll('[data-hl-feature]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.hlFeature === key);
  });
}

function bindInteractions(host) {
  host.addEventListener('click', (event) => {
    const featureButton = event.target.closest('[data-hl-feature]');
    if (featureButton) {
      renderFeature(featureButton.dataset.hlFeature);
      return;
    }
    const actionButton = event.target.closest('[data-hl-action]');
    if (actionButton) {
      runAction(actionButton.dataset.hlAction);
      return;
    }
    const anchor = event.target.closest('.hl-anchors a[href^="#hl-"]');
    if (anchor) {
      event.preventDefault();
      const target = document.querySelector(anchor.getAttribute('href'));
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
    }
  });
  renderFeature(_activeFeature);
}

function setupReveal(host) {
  const items = host.querySelectorAll('[data-hl-reveal]');
  if (!('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    return;
  }
  _revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        _revealObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach((item) => _revealObserver.observe(item));
}

function setupParallax(host) {
  const bg = host.querySelector('.hl-hero-bg');
  const hero = host.querySelector('.hl-hero');
  if (!bg || !hero) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    if (document.getElementById('page-highlights')?.classList.contains('hidden')) return;
    const rect = hero.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const progress = Math.min(Math.max(-rect.top, 0), rect.height);
    bg.style.transform = `translate3d(0, ${(progress * 0.14).toFixed(2)}px, 0) scale(1.06)`;
  };
  window.addEventListener('scroll', () => {
    if (frame || document.getElementById('page-highlights')?.classList.contains('hidden')) return;
    frame = window.requestAnimationFrame(update);
  }, { passive: true });
}

export function initHighlightsPage() {
  const host = document.getElementById('page-highlights');
  if (!host || _initialized) return;
  host.innerHTML = PAGE_MARKUP;
  _initialized = true;
  bindInteractions(host);
  setupReveal(host);
  setupParallax(host);
}
