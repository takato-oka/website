/* 星空 */
const starField = document.getElementById('starField');
let resizeTimer;
function random(min, max) {
  return Math.random() * (max - min) + min;
}
function makeStar() {
  const star = document.createElement('span');
  const kind = Math.random();
  let size, opacity, glow;
  if (kind < .82) {
    size = random(1, 1.25);
    opacity = random(.4, .78);
    glow = 0;
  } else if (kind < .97) {
    size = random(1.3, 2);
    opacity = random(.55, .9);
    glow = random(2, 5);
  } else {
    size = random(4, 5);
    opacity = random(.72, 1);
    glow = random(6, 11);
  }
  const duration = random(38, 90);
  const twinkle = random(1.8, 5.5);
  star.className = 'star';
  const properties = {
    '--left': random(-2, 102) + '%',
    '--top': random(-8, 108) + '%',
    '--size': size + 'px',
    '--opacity': opacity,
    '--glow': glow + 'px',
    '--move-x': random(15, 80) + 'px',
    '--duration': duration + 's',
    '--delay': -random(0, duration) + 's',
    '--twinkle': twinkle + 's',
    '--twinkle-delay': -random(0, twinkle) + 's'
  };
  Object.entries(properties).forEach(([key, value]) => {
    star.style.setProperty(key, value);
  });
  return star;
}
function createStars() {
  if (!starField) return;
  const count = Math.max(150, Math.min(360, Math.floor(window.innerWidth * window.innerHeight / 5500)));
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) fragment.append(makeStar());
  starField.replaceChildren(fragment);
}
createStars();
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(createStars, 250);
});

/* 写真のループ */
const photoTrack = document.getElementById('photo-track');
const photoGroup = document.getElementById('photo-group');
if (photoTrack && photoGroup) {
  const clone = photoGroup.cloneNode(true);
  clone.removeAttribute('id');
  clone.setAttribute('aria-hidden', 'true');
  clone.querySelectorAll('a').forEach(link => link.tabIndex = -1);
  photoTrack.append(clone);
}

/* 光に合わせた効果音 */
const lightSound = new Audio(new URL('../audio/light-transition.mp3', document.currentScript?.src || new URL('assets/js/script.js', document.baseURI)).href);
lightSound.preload = 'auto';
lightSound.volume = .65;
function playLightSound() {
  lightSound.currentTime = 0;
  lightSound.play().catch(() => {});
}

/* トップからギャラリーへ */
const enterLink = document.querySelector('.enter-link');
const openingSection = document.querySelector('.opening');
const gallerySection = document.getElementById('gallery');
const lightTransition = document.getElementById('lightTransition');
const galleryMenuLinks = document.querySelectorAll(
  '.global-menu a[href="#gallery"], .global-menu a[href="index.html#gallery"], .global-menu a[href="main.html#gallery"], .global-menu a[href="mein.html#gallery"]'
);
let isGalleryTransitioning = false;
function showGallery(animation = true) {
  if (!openingSection || !gallerySection || isGalleryTransitioning) return;
  if (openingSection.hidden && !gallerySection.hidden) return;
  gallerySection.hidden = false;
  if (!animation || !lightTransition) {
    window.dispatchEvent(new CustomEvent('hikari-gallery-music', {detail: {delay: 0}}));
    openingSection.hidden = true;
    gallerySection.classList.add('is-visible', 'is-light-reveal');
    requestAnimationFrame(() => gallerySection.classList.remove('is-light-reveal'));
    history.replaceState(null, '', '#gallery');
    return;
  }
  isGalleryTransitioning = true;
  playLightSound();
  window.dispatchEvent(new CustomEvent("hikari-gallery-music", {detail: {delay: 2300}}));
  lightTransition.classList.remove('is-active');
  void lightTransition.offsetWidth;
  lightTransition.classList.add('is-active');
  setTimeout(() => {
    openingSection.hidden = true;
    gallerySection.classList.add('is-visible', 'is-light-reveal');
  }, 1300);
  setTimeout(() => {
    gallerySection.classList.remove('is-light-reveal');
    lightTransition.classList.remove('is-active');
    isGalleryTransitioning = false;
  }, 2300);
  history.replaceState(null, '', '#gallery');
}
enterLink?.addEventListener('click', event => {
  event.preventDefault();
  showGallery(true);
});
galleryMenuLinks.forEach(link => link.addEventListener('click', event => {
  if (!openingSection || !gallerySection) return;
  event.preventDefault();
  showGallery(true);
}));
if (window.location.hash === '#gallery' && openingSection && gallerySection) showGallery(false);








/* トップ画面の流れ星 */
(() => {
  const field = document.getElementById("starField");
  const opening = document.querySelector(".opening");

  if (!field || !opening) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  function createShootingStar() {
    if (
      document.hidden ||
      opening.hidden ||
      reducedMotion.matches
    ) {
      return;
    }

    const meteor = document.createElement("span");

    meteor.className = "shooting-star";
    meteor.setAttribute("aria-hidden", "true");

    meteor.style.left =
      (35 + Math.random() * 60) + "%";

    meteor.style.top =
      (5 + Math.random() * 30) + "%";

    field.appendChild(meteor);

    meteor.addEventListener(
      "animationend",
      () => meteor.remove(),
      { once: true }
    );

    setTimeout(() => meteor.remove(), 2000);
  }

  function scheduleShootingStar() {
    setTimeout(() => {
      createShootingStar();
      scheduleShootingStar();
    }, 2000 + Math.random() * 4000);
  }

  scheduleShootingStar();
})();



/* ==============================
   ローディングが終わったらトップを表示
============================== */

(() => {
  const loading = document.getElementById('site-loading');

  if (!loading) return;

  /* Galleryへの直接アクセスではすぐに表示 */
  if (window.location.hash === '#gallery') {
    loading.remove();
    return;
  }

  const reducedMotion = matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  const minimumTime = reducedMotion ? 0 : 2200;
  const started = performance.now();

  function finishLoading() {
    const remaining = Math.max(
      0,
      minimumTime - (performance.now() - started)
    );

    setTimeout(() => {
      loading.classList.add('is-finished');

      setTimeout(() => {
        loading.remove();
      }, reducedMotion ? 0 : 1000);
    }, remaining);
  }

  if (document.readyState === 'complete') {
    finishLoading();
  } else {
    window.addEventListener(
      'load',
      finishLoading,
      { once: true }
    );
  }

  /* 読み込みが長引いた場合も8秒で画面を開く */
  setTimeout(() => {
    if (!loading.classList.contains('is-finished')) {
      loading.classList.add('is-finished');

      setTimeout(() => {
        loading.remove();
      }, 1000);
    }
  }, 8000);
})();


