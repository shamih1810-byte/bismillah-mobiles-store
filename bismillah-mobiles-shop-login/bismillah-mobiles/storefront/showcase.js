const banner = document.querySelector('.showcase');
const slides = [...document.querySelectorAll('.feature')];
const dots = [...document.querySelectorAll('.slide-dot')];
let current = 0;
let timer;

function showSlide(index) {
  if (!slides.length) return;
  current = (index + slides.length) % slides.length;
  slides.forEach((slide, i) => {
    slide.hidden = i !== current;
  });
  dots.forEach((dot, i) => {
    dot.setAttribute('aria-pressed', String(i === current));
  });
}

function schedule() {
  clearInterval(timer);
  if (!document.hidden && slides.length > 1) {
    timer = setInterval(() => showSlide(current + 1), 5500);
  }
}

if (banner && slides.length > 0) {
  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => {
      showSlide(index);
      schedule();
    });
  });

  document.addEventListener('visibilitychange', schedule);
  schedule();

  let startTouch = null;
  banner.addEventListener('touchstart', event => {
    startTouch = event.touches.length === 1 ? event.touches[0] : null;
    if (startTouch) clearInterval(timer);
  }, { passive: true });

  banner.addEventListener('touchend', event => {
    if (startTouch && event.touches.length === 0) {
      const end = event.changedTouches[0];
      const dx = end.clientX - startTouch.clientX;
      const dy = end.clientY - startTouch.clientY;
      if (end.identifier === startTouch.identifier && Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (event.cancelable) event.preventDefault();
        const direction = dx < 0 ? 1 : -1;
        showSlide(current + direction);
      }
    }
    startTouch = null;
    schedule();
  }, { passive: false });

  banner.addEventListener('touchcancel', () => {
    startTouch = null;
    schedule();
  });
}
