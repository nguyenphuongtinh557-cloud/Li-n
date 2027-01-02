const scene = document.querySelector('#exam-start-card .ontap-hero-scene');
if (scene) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 901px)');
  let visible = false;
  let timer;
  const activeStars = new Set();
  const isActive = () => visible && !document.hidden && !motion.matches &&
    desktop.matches && document.documentElement.dataset.theme === 'dark';

  function stop() {
    clearTimeout(timer);
    timer = undefined;
    for (const star of activeStars) star.remove();
    activeStars.clear();
  }
  function schedule() {
    stop();
    if (!isActive()) return;
    timer = setTimeout(shoot, 5000 + Math.random() * 13000);
  }
  function shoot() {
    if (!isActive()) return;
    const star = document.createElement('span');
    star.className = 'ontap-shooting-star';
    const x = 22 + Math.random() * 49;
    const y = 8 + Math.random() * 31;
    const distance = 100 + Math.random() * 150;
    const fall = 32 + Math.random() * 70;
    star.style.left = x + '%';
    star.style.top = y + '%';
    scene.append(star);
    activeStars.add(star);
    const angle = Math.atan2(fall, distance) * 180 / Math.PI;
    const animation = star.animate([
      { opacity: 0, transform: `translate(0, 0) rotate(${angle}deg) scaleX(.4)` },
      { opacity: .9, offset: .18 },
      { opacity: 0, transform: `translate(${distance}px, ${fall}px) rotate(${angle}deg) scaleX(1)` }
    ], { duration: 650 + Math.random() * 500, easing: 'ease-out' });
    animation.finished.catch(() => {}).finally(() => {
      star.remove();
      activeStars.delete(star);
    });
    timer = setTimeout(shoot, 5000 + Math.random() * 13000);
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    schedule();
  });
  observer.observe(scene);
  let previousTheme = document.documentElement.dataset.theme;
  let dawnTimer;
  new MutationObserver(() => {
    const root = document.documentElement;
    const theme = root.dataset.theme;
    if (theme !== previousTheme) {
      clearTimeout(dawnTimer);
      root.classList.remove('ontap-is-dawning');
      if (theme === 'light') {
        root.classList.add('ontap-is-dawning');
        dawnTimer = setTimeout(() => root.classList.remove('ontap-is-dawning'), 2500);
      }
      previousTheme = theme;
    }
    schedule();
  }).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme']
  });
  motion.addEventListener('change', schedule);
  desktop.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);
}
