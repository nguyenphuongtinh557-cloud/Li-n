// FTECA Video — mục video bài giảng gắn với từng môn học.
// Hiện môn Hóa sinh học thực phẩm (FT4461) có chuỗi Bếp Lipid của MC Cera.

const FTECA_VIDEO_LIBRARY = {
  FT4461: [
    {
      id: 'bep-lipid-tap1',
      series: 'Bếp Lipid',
      epLabel: 'Tập 1',
      title: 'Vì sao dầu chiên bị oxy hóa?',
      blurb: 'Ba nhóm biến đổi khi chiên, chuỗi gốc tự do và cách đọc bộ chỉ số chất lượng dầu.',
      duration: '4:15',
      uploaded: '23/11/2026',
      thumb: 'videos/bep-lipid/thumbs/bep-lipid-tap1.jpg',
      src: 'videos/bep-lipid/bep-lipid-tap1.html',
      desc: {
        lead: 'Tập 1 của chuỗi Bếp Lipid đi theo dầu chiên từ cấu tạo phân tử đến màu, mùi, độ sánh và cách đọc các chỉ số chất lượng — theo trình tự một bài giảng ngắn.',
        goals: [
          'Phân biệt ba nhóm biến đổi của dầu khi chiên: thủy phân, oxy hóa và nhiệt–polymer hóa.',
          'Trình bày chuỗi gốc tự do (khơi mào – lan truyền – kết thúc) và vì sao hydro ở vị trí allylic, bis-allylic dễ bị tách.',
          'Phân biệt sản phẩm oxy hóa sơ cấp (hydroperoxide) với sản phẩm thứ cấp (aldehyde, ketone, acrolein…).',
          'Giải thích ý nghĩa và giới hạn của các chỉ số AV, PV, p-AnV, TPC và polymer.'
        ],
        outline: [
          { t: '00:10', h: 'Mở đầu', p: 'Dầu chiên vài lượt sẫm màu, mùi lạ, sánh hơn — điều gì diễn ra bên trong?' },
          { t: '00:19', h: 'Cấu tạo chất béo', p: 'TAG = glycerol + 3 acid béo nối bằng liên kết ester; acid béo no và không no; hydro ở vị trí allylic và bis-allylic.' },
          { t: '00:33', h: 'Thủy phân', p: 'Nước từ thực phẩm cùng nhiệt cắt liên kết ester → DAG, MAG, acid béo tự do; lipase bất hoạt khi chiên nhưng thủy phân vẫn diễn ra.' },
          { t: '00:47', h: 'Ba nhóm biến đổi', p: 'Thủy phân, oxy hóa và nhiệt–polymer diễn ra song song trong cùng một chảo dầu.' },
          { t: '01:01', h: 'Chuỗi gốc tự do', p: 'X• + RH → XH + R•; R• + O₂ → ROO•; ROO• + RH → ROOH + R• — một lần khơi mào, nhiều vòng lan truyền.' },
          { t: '01:33', h: 'Hydroperoxide', p: 'ROOH là sản phẩm sơ cấp, không bền; nhiệt và ion Fe/Cu thúc đẩy phân hủy thành aldehyde, ketone, acid ngắn; acrolein sinh từ glycerol mất nước.' },
          { t: '01:54', h: 'Polymer hóa', p: 'Dimer, oligomer, polymer làm dầu sánh và giữ bọt; không phải polymer nào cũng phân cực hay có màu.' },
          { t: '02:12', h: 'Vì sao dầu sẫm màu?', p: 'Maillard, caramel hóa, sắc tố và vụn thực phẩm — màu là tổng nhiều nguồn, không phải thước đo TPC.' },
          { t: '02:30', h: 'TPC — tổng chất phân cực', p: 'Định nghĩa theo phương pháp sắc ký silica; gồm DAG/MAG/FFA, TAG oxy hóa, polymer phân cực; không đo độc tính; ngưỡng 25% (FSSAI) là ví dụ quản lý, không phổ quát.' },
          { t: '03:04', h: 'Ghép bộ chỉ số', p: 'AV (thủy phân), PV (ROOH), p-AnV (aldehyde thứ cấp), TPC, polymer — không chỉ số nào đủ một mình; phải đo theo thời gian.' },
          { t: '03:26', h: 'Hậu quả', p: 'Mùi ôi, vị lạ, sánh và bọt; một phần dinh dưỡng giảm; hút dầu nhiều hơn không phải quy luật chung.' },
          { t: '03:48', h: 'Thực hành', p: 'Đậy kín, tránh nóng và ánh sáng; lọc vụn; chiên 160–180°C, đừng quá tải; đổi dầu theo bộ chỉ số, không theo số lần; thêm dầu mới chỉ pha loãng.' }
        ],
        core: [
          'Thủy phân: TAG + 3 H₂O → glycerol + 3 acid béo tự do (nước + nhiệt; enzyme lipase bị bất hoạt ở nhiệt chiên).',
          'Oxy hóa: RH →(khơi mào) R• →(+O₂) ROO• →(+RH) ROOH + R•; chuỗi chỉ dừng khi hai gốc gặp nhau (R–R).',
          'ROOH phân hủy → aldehyde, ketone, acid ngắn; một phần bay lên tạo mùi ôi, sản phẩm lớn ở lại góp phần làm sánh, bọt.',
          'Màu không phải TPC; TPC không đo độc tính; không có "lần thứ 10" phổ quát — ngưỡng phải gắn với phương pháp và quy định.'
        ],
        quiz: [
          'Vì sao dầu giàu acid béo nhiều nối đôi kém bền oxy hóa hơn dầu giàu acid béo bão hòa?',
          'Hydroperoxide là sản phẩm sơ cấp — điều gì xảy ra tiếp theo và vì sao mùi ôi xuất hiện muộn hơn?',
          'Vì sao không thể dùng màu dầu để kết luận mức TPC?'
        ]
      }
    },
    {
      id: 'bep-lipid-tap2',
      series: 'Bếp Lipid',
      epLabel: 'Tập 2',
      title: 'Thời gian trong tủ lạnh — lipid biến đổi ra sao?',
      blurb: 'Ngăn mát, ngăn đông, màu–mùi–chỉ số và chuỗi lãng phí thực phẩm.',
      duration: '13:00',
      uploaded: '01/12/2026',
      thumb: 'videos/bep-lipid/thumbs/bep-lipid-tap2.jpg',
      src: 'videos/bep-lipid/bep-lipid-tap2.html',
      desc: {
        lead: 'Tập 2 của chuỗi Bếp Lipid theo dấu lipid từ ngăn mát, ngăn đông đến bữa ăn và thói quen tích trữ — nối cơ chế phân tử với số liệu lãng phí thực phẩm.',
        goals: [
          'Giải thích vì sao bảo quản lạnh chỉ làm chậm biến đổi lipid chứ không dừng lại.',
          'Mô tả ba con đường: oxy hóa chuỗi gốc tự do, thủy phân do lipase, tổn thương cấu trúc do tinh thể đá.',
          'Phân biệt ba câu hỏi khác nhau: oxy hóa – chất lượng cảm quan – an toàn vi sinh.',
          'Đọc đúng phạm vi số liệu lãng phí thực phẩm (khảo sát Huế 2025; ước tính UNEP 2024).'
        ],
        outline: [
          { t: '00:01', h: 'Mở đầu', p: 'Thói quen đi chợ về là tiếp tế tủ lạnh; tủ lạnh không phải nút tạm dừng của vũ trụ.' },
          { t: '00:55', h: 'Trong lạnh vẫn còn gì?', p: 'TAG và nối đôi; oxy hòa tan và oxy trong khoảng không của hộp; nước; enzyme hoạt động chậm; vi sinh chịu lạnh.' },
          { t: '02:19', h: 'Bề mặt tiếp xúc mới', p: 'Cắt quả bơ, xay hạt thành bơ hạt, mở chai dầu — diện tích tiếp xúc oxy tăng, chuỗi gốc tự do khởi động.' },
          { t: '03:45', h: 'Tín hiệu sớm', p: 'Chưa có mùi ôi không chứng minh chưa oxy hóa; enzyme lipase thủy phân ester khi còn nước.' },
          { t: '04:51', h: 'Sản phẩm thứ cấp', p: 'ROOH phân hủy → aldehyde (ngưỡng mùi rất thấp), ketone, alcohol, acid ngắn — mùi cỏ, sơn, bìa, kim loại hoặc ôi.' },
          { t: '06:01', h: 'Hao hụt & cháy lạnh', p: 'Mùi tươi suy giảm, vitamin E bị tiêu hao khi chống oxy hóa; cháy lạnh là biến đổi vật lý, không đồng nghĩa với oxy hóa lipid.' },
          { t: '07:02', h: 'Thời gian dài', p: 'Độ nhạy khác nhau giữa dầu, hạt, cá; bao bì kín làm chậm; tinh thể đá rách màng tế bào; rã đông rồi cấp đông lại thêm chu kỳ nhiệt.' },
          { t: '08:41', h: 'Màu – mùi – chỉ số', p: 'Màu không phải thước đo oxy hóa; PV tăng rồi giảm; TPC của dầu chiên không bê nguyên sang bơ hay cá.' },
          { t: '09:32', h: 'Chuỗi lãng phí', p: 'Khảo sát 400 hộ tại Huế 2025: 56,9% thỉnh thoảng mua không kế hoạch; 42,7% thường xuyên để thực phẩm bị quên. UNEP 2024: ≈72 kg/người/năm (2022), ≈7,08 triệu tấn, độ tin cậy trung bình.' },
          { t: '11:09', h: 'Sức khỏe & xã hội', p: 'Mức phơi nhiễm phụ thuộc loại hợp chất, lượng ăn, tần suất và toàn bộ chế độ ăn; nguy cơ vi sinh phải được đánh giá riêng.' },
          { t: '12:05', h: 'Ba điều nhớ & thực hành', p: 'Lạnh làm chậm, không dừng; lipid hư không "nhảy cóc"; mỗi tín hiệu chỉ kể một phần. Giữ lạnh đúng cách, đậy kín, ghi ngày.' }
        ],
        core: [
          'Lạnh làm chậm phản ứng và phần lớn vi sinh vật, nhưng oxy, nước, enzyme và màng tế bào "vẫn còn trong cuộc".',
          'Ngăn đá: nước → đá; tinh thể đá rách màng tế bào; rã đông dịch thoát ra; cấp đông lại làm chất lượng giảm và thêm cửa cho vi sinh.',
          'Chuỗi gốc tự do vẫn chạy trong lạnh: RH → R• → ROO• → ROOH + R•; chỉ khác tốc độ.',
          'Mùi ôi báo động sớm nhưng không định lượng an toàn; TPC gắn với phương pháp và đối tượng (dầu chiên).',
          'Số liệu Huế 2025 là tự báo cáo tại địa phương; UNEP 2024 là ước tính quốc gia, không phải phép đo riêng phần thực phẩm trong tủ lạnh.'
        ],
        quiz: [
          'Vì sao "chưa ngửi thấy mùi ôi" không đồng nghĩa với "chưa bị oxy hóa"?',
          'Rã đông rồi cấp đông lại ảnh hưởng chất lượng qua những con đường nào?',
          'Vì sao không thể áp ngưỡng TPC 25% của dầu chiên cho bơ hay cá bảo quản lạnh?'
        ]
      }
    }
  ]
};

const escHtml = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

function subjectVideos(subjectId) {
  return FTECA_VIDEO_LIBRARY[String(subjectId || '').trim()] || [];
}

function posterHtml(v) {
  return `<button type="button" class="fv-poster" onclick="window.ftecaVideoOpen('${escHtml(v.id)}')" aria-label="Xem video: ${escHtml(v.title)}">
    <img src="${escHtml(v.thumb)}" alt="" loading="lazy">
    <span class="fv-shade" aria-hidden="true"></span>
    <span class="fv-playbtn" aria-hidden="true"><i class="fa-solid fa-play"></i></span>
    <span class="fv-badge">${escHtml(v.duration)}</span>
  </button>`;
}

function metaHtml(v) {
  return `<span class="fv-chip fv-chip-series"><i class="fa-solid fa-clapperboard"></i>${escHtml(v.series)} · ${escHtml(v.epLabel)}</span>
    <span class="fv-chip"><i class="fa-regular fa-calendar"></i>Đăng ${escHtml(v.uploaded)}</span>
    <span class="fv-chip"><i class="fa-solid fa-graduation-cap"></i>Hóa sinh học thực phẩm</span>`;
}

function descHtml(v) {
  const d = v.desc || {};
  const goals = (d.goals || []).map(g => `<li>${escHtml(g)}</li>`).join('');
  const outline = (d.outline || []).map(o => `<li><span class="fv-time">${escHtml(o.t)}</span><div class="fv-step"><strong>${escHtml(o.h)}</strong><p>${escHtml(o.p)}</p></div></li>`).join('');
  const core = (d.core || []).map(c => `<li>${escHtml(c)}</li>`).join('');
  const quiz = (d.quiz || []).map(q => `<li>${escHtml(q)}</li>`).join('');
  return `
    <h3 class="fv-desc-title"><i class="fa-solid fa-book-open-reader"></i>Mô tả video</h3>
    ${d.lead ? `<p class="fv-desc-lead">${escHtml(d.lead)}</p>` : ''}
    ${goals ? `<section class="fv-desc-block"><h4>Mục tiêu học tập</h4><ul>${goals}</ul></section>` : ''}
    ${outline ? `<section class="fv-desc-block"><h4>Nội dung chính</h4><ol class="fv-timeline">${outline}</ol></section>` : ''}
    ${core ? `<section class="fv-desc-block"><h4>Kiến thức cốt lõi</h4><ul>${core}</ul></section>` : ''}
    ${quiz ? `<section class="fv-desc-block"><h4>Câu hỏi tự kiểm</h4><ol>${quiz}</ol></section>` : ''}`;
}

export function getFtecaVideos(subjectId) {
  return subjectVideos(subjectId);
}

function listItemsHtml(videos, activeId, handlerName) {
  return videos.map(v => `
    <button type="button" class="fv-item${v.id === activeId ? ' is-active' : ''}" data-fv-id="${escHtml(v.id)}" onclick="window.${handlerName}('${escHtml(v.id)}')">
      <span class="fv-thumb"><img src="${escHtml(v.thumb)}" alt="" loading="lazy"><span class="fv-badge fv-badge-sm">${escHtml(v.duration)}</span></span>
      <span class="fv-item-copy">
        <strong>${escHtml(v.series)} · ${escHtml(v.epLabel)}</strong>
        <span class="fv-item-title">${escHtml(v.title)}</span>
        <span class="fv-item-meta">Đăng ${escHtml(v.uploaded)}</span>
      </span>
    </button>`).join('');
}

export function renderFtecaVideoPanel(subjectId, videos) {
  if (!videos || !videos.length) return '';
  const first = videos[0];
  return `
  <div class="fv-wrap" id="fvWrap" data-fv-subject="${escHtml(subjectId)}" data-fv-active="${escHtml(first.id)}">
    <div class="fv-main">
      <div class="fv-player" id="fvPlayer">${posterHtml(first)}</div>
      <h3 class="fv-vtitle" id="fvVTitle">${escHtml(first.title)}</h3>
      <div class="fv-meta" id="fvVMeta">${metaHtml(first)}</div>
      <article class="fv-desc" id="fvVDesc">${descHtml(first)}</article>
    </div>
    <aside class="fv-side">
      <header class="fv-side-head"><h3>Danh sách video</h3><span>${videos.length} video</span></header>
      <div class="fv-list" id="fvList">${listItemsHtml(videos, first.id, 'ftecaVideoSelect')}</div>
    </aside>
  </div>`;
}

// Trang xem video riêng (kiểu watch page của YouTube): player lớn + mô tả giáo trình.
export function renderFtecaWatch(subjectId, subjectName, video) {
  const videos = subjectVideos(subjectId);
  const name = escHtml(subjectName || 'Môn học');
  return `
  <div class="fw-shell" data-fw-subject="${escHtml(subjectId)}" data-fw-active="${escHtml(video.id)}">
    <div class="fw-topbar">
      <button type="button" class="fw-back" onclick="window.ftecaWatchBack()"><i class="fa-solid fa-arrow-left"></i><span>Quay lại môn học</span></button>
      <span class="fw-crumb"><i class="fa-solid fa-clapperboard"></i> FTECA Video · ${name}</span>
    </div>
    <div class="fw-grid">
      <div class="fw-main">
        <div class="fw-player" id="fwPlayer">
          <iframe class="fw-frame" src="${escHtml(video.src)}?embed=1&v=20261203b" title="${escHtml(video.title)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>
          <button type="button" class="fw-exitfs" onclick="window.ftecaWatchFullscreen()" aria-label="Thoát toàn màn hình"><i class="fa-solid fa-compress"></i><span>Thoát</span></button>
        </div>
        <h1 class="fw-title">${escHtml(video.title)}</h1>
        <div class="fw-actions">
          <div class="fv-meta">${metaHtml(video)}</div>
          <div class="fw-btns">
            <button type="button" class="fw-fs" onclick="window.ftecaWatchFullscreen()" title="Xem video toàn màn hình"><i class="fa-solid fa-expand"></i><span>Toàn màn hình</span></button>
            <a class="fw-open" href="${escHtml(video.src)}" target="_blank" rel="noopener noreferrer" title="Mở video trong tab mới"><i class="fa-solid fa-arrow-up-right-from-square"></i><span>Mở tab mới</span></a>
          </div>
        </div>
        <article class="fv-desc fw-desc">${descHtml(video)}</article>
      </div>
      <aside class="fw-side">
        <header class="fv-side-head"><h3>Danh sách video</h3><span>${videos.length} video</span></header>
        <div class="fv-list">${listItemsHtml(videos, video.id, 'ftecaWatchSelect')}</div>
      </aside>
    </div>
  </div>`;
}

window.ftecaVideoSelect = function (id) {
  const wrap = document.getElementById('fvWrap');
  if (!wrap) return;
  const videos = subjectVideos(wrap.dataset.fvSubject);
  const v = videos.find(item => item.id === id);
  if (!v) return;
  wrap.dataset.fvActive = v.id;
  wrap.querySelectorAll('.fv-item').forEach(el => el.classList.toggle('is-active', el.dataset.fvId === v.id));
  const player = document.getElementById('fvPlayer');
  if (player) player.innerHTML = posterHtml(v);
  const title = document.getElementById('fvVTitle');
  const meta = document.getElementById('fvVMeta');
  const desc = document.getElementById('fvVDesc');
  if (title) title.textContent = v.title;
  if (meta) meta.innerHTML = metaHtml(v);
  if (desc) desc.innerHTML = descHtml(v);
  if (window.innerWidth <= 760 && player) player.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.ftecaVideoOpen = function (id) {
  const wrap = document.getElementById('fvWrap');
  if (!wrap) return;
  window.NavController?.openFtecaWatch?.(wrap.dataset.fvSubject, id);
};

window.ftecaWatchSelect = function (id) {
  const shell = document.querySelector('.fw-shell');
  if (!shell) return;
  window.NavController?.openFtecaWatch?.(shell.dataset.fwSubject, id);
};

window.ftecaWatchBack = function () {
  window.NavController?.closeFtecaWatch?.();
};

function syncFsBtn() {
  const el = document.getElementById('fwPlayer');
  const btn = document.querySelector('.fw-fs');
  if (!el || !btn) return;
  const active = !!document.fullscreenElement || el.classList.contains('fw-pseudo-fs');
  const label = btn.querySelector('span');
  if (label) label.textContent = active ? 'Thoát toàn màn hình' : 'Toàn màn hình';
  btn.querySelector('i')?.classList.toggle('fa-compress', active);
  btn.querySelector('i')?.classList.toggle('fa-expand', !active);
}

window.ftecaWatchFullscreen = function () {
  const el = document.getElementById('fwPlayer');
  if (!el) return;
  if (document.fullscreenElement) {
    try { document.exitFullscreen(); } catch (e) {}
    return;
  }
  if (el.classList.contains('fw-pseudo-fs')) {
    el.classList.remove('fw-pseudo-fs');
    document.documentElement.classList.remove('fw-pseudo-on');
    syncFsBtn();
    return;
  }
  const request = el.requestFullscreen || el.webkitRequestFullscreen;
  if (request) {
    try {
      const result = request.call(el, { navigationUI: 'hide' });
      if (result && typeof result.catch === 'function') {
        result.then(syncFsBtn).catch(() => {
          el.classList.add('fw-pseudo-fs');
          document.documentElement.classList.add('fw-pseudo-on');
          syncFsBtn();
        });
        return;
      }
    } catch (e) {}
  }
  el.classList.add('fw-pseudo-fs');
  document.documentElement.classList.add('fw-pseudo-on');
  syncFsBtn();
};

document.addEventListener('fullscreenchange', syncFsBtn);

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const el = document.getElementById('fwPlayer');
  if (el && el.classList.contains('fw-pseudo-fs')) {
    el.classList.remove('fw-pseudo-fs');
    document.documentElement.classList.remove('fw-pseudo-on');
    syncFsBtn();
  }
});
