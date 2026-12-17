(() => {
  'use strict';

  /* ==============================
     ① 最初の準備
     閲覧画面の重複作成を防ぐ
  ============================== */

  if (document.getElementById('hikari-viewer')) return;

  const gallery = document.getElementById('gallery');

  if (!gallery) return;


  /* ==============================
     ② ギャラリーから写真の情報を取得

     data-title   → 大きい日本語
     data-caption → 小さい英語
     imgのsrc     → 写真の保存場所
     href         → 写真を見分ける番号
  ============================== */

  const originals = [
    ...gallery.querySelectorAll(
      '#photo-group a.gallery-card'
    )
  ];

  const seen = new Set();

  const photos = originals.filter(card => {
    const key = card.getAttribute('href');

    if (seen.has(key)) return false;

    seen.add(key);

    return true;
  }).map(card => {
    const image = card.querySelector('img');

    return {
      href: card.getAttribute('href'),

      src: image.getAttribute('src'),

      alt: image.alt,

      title:
        card.dataset.title ||
        card.querySelector(
          '.gallery-card-info p'
        )?.textContent.trim() ||
        image.alt,

      caption:
        card.dataset.caption ||
        card.querySelector(
          '.gallery-card-info p'
        )?.textContent.trim() ||
        ''
    };
  });

  if (!photos.length) return;


  /* ==============================
     ③ 写真の閲覧画面を作る
     HTMLに別途書かなくても自動で追加される
  ============================== */

  const viewer = document.createElement('section');

  viewer.id = 'hikari-viewer';
  viewer.hidden = true;

  viewer.setAttribute('role', 'dialog');
  viewer.setAttribute('aria-modal', 'true');
  viewer.setAttribute('aria-label', '写真の閲覧');

  viewer.innerHTML = `
    <div
      class="hv-background"
      aria-hidden="true"
    ></div>

    <img class="hv-image" alt="">

    <header class="hv-header">
      <button type="button" class="hv-close">
        ← 一覧に戻る
      </button>

      <button
        type="button"
        class="hv-sound"
        aria-pressed="true"
      >
        音 ON
      </button>

      <span
        class="hv-count"
        aria-live="polite"
      ></span>
    </header>

    <div class="hv-bottom">
      <div class="hv-text">
        <p class="hv-kicker">
          THE MEMORY OF LIGHT
        </p>

        <h2 class="hv-title"></h2>

        <p class="hv-description"></p>
      </div>

      <div class="hv-arrows">
        <button
          type="button"
          class="hv-prev"
          aria-label="前の写真"
        >
          ←
        </button>

        <button
          type="button"
          class="hv-next"
          aria-label="次の写真"
        >
          →
        </button>
      </div>
    </div>

    <p
      class="hv-status"
      role="status"
      hidden
    ></p>

    <div class="hv-progress">
      <span class="hv-phase"></span>

      <div
        class="hv-track"
        role="progressbar"
        aria-label="写真の閲覧状況"
        aria-valuemin="0"
      >
        <i></i>
      </div>
    </div>

    <section
      class="hv-ending"
      aria-label="エンディング"
      hidden
    >
      <p>あの日の光を、これからも。</p>

  

      <button
        type="button"
        class="hv-ending-back"
      >
        ← 写真一覧へ
      </button>
    </section>

    <canvas
      class="hv-grain"
      aria-hidden="true"
    ></canvas>
  `;

  document.body.append(viewer);


  /* ==============================
     ④ 作った画面の各パーツを取得
  ============================== */

  const image = viewer.querySelector('.hv-image');
  const background = viewer.querySelector('.hv-background');
  const title = viewer.querySelector('.hv-title');
  const description = viewer.querySelector('.hv-description');
  const status = viewer.querySelector('.hv-status');

  const ending = viewer.querySelector('.hv-ending');
  const endingBack = viewer.querySelector('.hv-ending-back');

  const progress = viewer.querySelector('.hv-track');
  const closeButton = viewer.querySelector('.hv-close');
  const soundButton = viewer.querySelector('.hv-sound');

  const canvas = viewer.querySelector('.hv-grain');
  const context = canvas.getContext('2d');

  const reduced = matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  progress.setAttribute(
    'aria-valuemax',
    String(photos.length)
  );


  /* ==============================
     ⑤ 現在の状態を覚える変数
  ============================== */

  let selected = 0;
  let opener;

  let idleTimer;
  let captionTimer;
  let grainFrame;

  /* 素早く切り替えたときに古い写真が出るのを防ぐ */
  let revision = 0;

  let previousOverflow;
  let inertState = [];



  /* ⑥ Gallery BGM。写真を開いても同じプレイヤーを使う */
  let soundEnabled = true;
  let audioContext, volume;
  const bgm = new Audio('assets/audio/gallery.mp3');
  bgm.loop = true;
  bgm.volume = 0.55;
  bgm.preload = 'metadata';
  let playId = 0;
  let needsRetry = false;
  function showSoundState() {
    for (const button of [soundButton, gallerySound]) {
      button.textContent = needsRetry ? '音を再試行' : soundEnabled ? '音 ON' : '音 OFF';
      button.setAttribute('aria-pressed', String(soundEnabled && !needsRetry));
    }
  }
  function startAudio() {
    if (!soundEnabled) return;
    if (bgm.paused) {
      const id = ++playId;
      bgm.play().then(() => {
        if (id !== playId) return;
        needsRetry = false;
        showSoundState();
      }).catch(error => {
        if (id !== playId) return;
        needsRetry = true;
        showSoundState();
        console.warn('Gallery BGM', error);
      });
    }
    // エンディングの一音用
    try {
      const Engine = window.AudioContext || window.webkitAudioContext;
      if (!audioContext && Engine) {
        audioContext = new Engine();
        volume = audioContext.createGain();
        volume.connect(audioContext.destination);
      }
      if (audioContext?.state === 'suspended') audioContext.resume().catch(() => {});
    } catch { audioContext = null; }
  }
  function stopAudio() {
    ++playId;
    bgm.pause();
    if (volume) volume.gain.setTargetAtTime(0, audioContext.currentTime, 0.1);
  }
  /* ==============================
     ⑦ ピアノ風の音を1音鳴らす

     frequency → 音の高さ
     time      → 鳴り始める時間
     gainValue → 音量
     duration  → 音の長さ
  ============================== */

  function note(
    frequency,
    time,
    gainValue,
    duration
  ) {
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();

    oscillator.frequency.value = frequency;

    envelope.gain.setValueAtTime(0, time);

    envelope.gain.linearRampToValueAtTime(
      gainValue,
      time + 0.025
    );

    envelope.gain.exponentialRampToValueAtTime(
      0.0001,
      time + duration
    );

    oscillator.connect(envelope);
    envelope.connect(volume);

    oscillator.start(time);
    oscillator.stop(time + duration);

    /* 鳴り終わった音の接続を片付ける */
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  /* ==============================
     ⑩ 写真の切り替え時のシャッター音

     音声ファイルの置き場所
     assets/audio/camera-shutter.mp3
  ============================== */

  const shutterSound = new Audio(
    'assets/audio/camera-shutter.mp3'
  );

  shutterSound.preload = 'auto';

  /* 0〜1の間で音量を調整 */
  shutterSound.volume = 0.5;

  function transitionSound() {
    if (!soundEnabled) return;

    shutterSound.pause();
    shutterSound.currentTime = 0;

    shutterSound.play().catch(() => {});
  }


  /* ==============================
     ⑪ ギャラリー一覧の音ボタン
     位置はright・bottomの数字で調整
  ============================== */

  const gallerySound = document.createElement('button');

  gallerySound.type = 'button';
  gallerySound.className = 'hikari-gallery-sound';
  gallerySound.textContent = '音 ON';

  gallerySound.setAttribute('aria-pressed', 'true');

  gallerySound.style.cssText = `
    position: fixed;
    right: 25px;
    bottom: 25px;
    z-index: 100;
    background: rgba(6, 11, 18, 0.6);
    color: white;
    border: 1px solid #ffffff55;
    border-radius: 30px;
    padding: 12px 18px;
    cursor: pointer;
    font-size: 12px;
  `;

  gallery.append(gallerySound);


  /* ==============================
     ⑫ 音のON / OFFを切り替える
     一覧と写真画面のボタンを連動させる
  ============================== */

  function toggleSound() {

    soundEnabled = needsRetry || !soundEnabled;
    needsRetry = false;
    showSoundState();
    if (soundEnabled) {
      startAudio();
    } else {
      stopAudio();
      shutterSound.pause();
    }

    wake();
  }

  soundButton.addEventListener('click', toggleSound);
  gallerySound.addEventListener('click', toggleSound);


  /* ==============================
     ⑬ トップからの合図でBGMを開始
     script.jsの光の演出と連動する
  ============================== */


  window.addEventListener('hikari-gallery-music', startAudio);
  if (!gallery.hidden) startAudio();
  gallery.addEventListener('click', event => {
    if (!event.target.closest('button') && bgm.paused) startAudio();
  });


  /* ==============================
     ⑭ 文字を1文字ずつ出す
     実際の動きはCSSのhv-letterで設定
  ============================== */

  function reveal(element, text) {
    element.replaceChildren();

    element.setAttribute('aria-label', text);


    const breaks = ['まだ光の場所を','どこへ続くのかも分からないまま、','見上げた先に、',
      '止まっていた時間が、','立ち止まりながらも少しずつ、','気づけば、',
      '何気ない瞬間さえ、','光は、いつも','この先にも、'];
    const prefix = element === title && breaks.find(p => text.startsWith(p));
    Array.from(text).forEach((character, index) => {

      if (prefix && index === prefix.length) {
        const br = document.createElement('br');
        br.className = 'hv-mobile-break';
        element.append(br);
      }
      const span = document.createElement('span');

      span.className = 'hv-letter';
      span.textContent = character;

      span.setAttribute('aria-hidden', 'true');

      span.style.setProperty('--i', index);

      element.append(span);
    });
  }


  /* ==============================
     ⑮ 操作中は文字を表示する
     6.5秒操作しないとquietクラスで薄くする
  ============================== */

  function wake() {
    viewer.classList.remove('quiet');

    clearTimeout(idleTimer);

    idleTimer = setTimeout(() => {
      viewer.classList.add('quiet');
    }, 6500);
  }


  /* ==============================
     ⑯ フィルムノイズ

     左側 → 上から下までの長い縦傷
     右下 → 下端から伸びる短い縦傷
     全体 → 細かいチリ
  ============================== */

  function filmEffect() {
    cancelAnimationFrame(grainFrame);

    canvas.style.opacity = '0';

    if (!context || reduced.matches) return;

    const width =
      canvas.width = viewer.clientWidth;

    const height =
      canvas.height = viewer.clientHeight;

    /* 左側の長い縦傷の位置 */
    const longX =
      width * (0.10 + Math.random() * 0.14);

    /* 右下の短い縦傷の位置 */
    const shortX =
      width * (0.77 + Math.random() * 0.13);

    const shortLength =
      height * (0.10 + Math.random() * 0.06);

    const start = performance.now();

    let lastPaint = -Infinity;

    function animate(time) {
      const elapsed = time - start;

      /* 約1秒でノイズを消す */
      if (elapsed >= 1000 || viewer.hidden) {
        canvas.style.opacity = '0';
        return;
      }

      /* 70ミリ秒おきに描き直してザラつきを出す */
      if (time - lastPaint >= 70) {
        lastPaint = time;

        context.clearRect(0, 0, width, height);

        /* チリの数 */
        for (let index = 0; index < 100; index++) {
          context.fillStyle =
            index % 3 === 0
              ? '#fff8e4a0'
              : '#14100d75';

          context.fillRect(
            Math.random() * width,
            Math.random() * height,
            0.5 + Math.random() * 1.8,
            0.5 + Math.random()
          );
        }

        /* 長い縦傷 */
        context.fillStyle = '#f8edd57a';

        context.fillRect(
          longX + Math.random() * 1.6,
          0,
          0.75,
          height
        );

        /* 短い縦傷 */
        context.fillStyle = '#fff8e480';

        context.fillRect(
          shortX + Math.random() * 1.6,
          height - shortLength,
          0.65,
          shortLength
        );
      }

      /* 最後の約0.34秒で薄く消す */
      canvas.style.opacity = String(
        0.85 * Math.min(
          1,
          (1000 - elapsed) / 340
        )
      );

      grainFrame = requestAnimationFrame(animate);
    }

    grainFrame = requestAnimationFrame(animate);
  }


  /* ==============================
     ⑰ 選んだ写真を表示する
     写真・文章・進行バーを更新
  ============================== */

  /* ==============================
   写真・文字・進行バーを更新
============================== */

async function render() {

  /* クリックした直後に効果音を鳴らす */
  transitionSound();

  const request = ++revision;
  const photo = photos[selected];

  wake();
  clearTimeout(captionTimer);

  status.hidden = false;
  status.textContent = '読み込み中…';


  /* 写真の進み具合を4段階に分ける */
  const phase = Math.min(
    3,
    Math.floor(selected / photos.length * 4)
  );

  const phaseNames = [
    '夜の中へ',
    '空がほどける',
    '朝の気配',
    '光のある日常'
  ];

  const phaseColors = [
    '#96baff',
    '#b5c9ee',
    '#e9b9b4',
    '#ffdfaa'
  ];

  viewer.querySelector('.hv-phase').textContent =
    phaseNames[phase];


  /* 写真の下にある進行バー */
  progress.setAttribute(
    'aria-valuenow',
    String(selected + 1)
  );

  progress.setAttribute(
    'aria-valuetext',
    `${selected + 1}枚目 / ${photos.length}枚`
  );

  progress.querySelector('i').style.width =
    ((selected + 1) / photos.length * 100) + '%';

  progress.style.setProperty(
    '--progress-color',
    phaseColors[phase]
  );


  /* 右上の写真番号 */
  viewer.querySelector('.hv-count').textContent =
    `${String(selected + 1).padStart(2, '0')} / ` +
    String(photos.length).padStart(2, '0');


  /* 日本語タイトルを表示 */
  reveal(title, photo.title);


  /* 英語はあとから表示するので一度消す */
  description.replaceChildren();
  description.classList.add('waiting');


  /* 写真を読み込む */
  const loaded = new Image();
  loaded.src = photo.src;

  try {
    await loaded.decode();

    /* 別の写真に移動した場合や、閉じた場合は終了 */
    if (
      request !== revision ||
      viewer.hidden
    ) {
      return;
    }


    /* 縦写真か横写真かを判定 */
    viewer.classList.toggle(
      'portrait',
      loaded.naturalHeight > loaded.naturalWidth
    );

    image.src = loaded.src;
    image.alt = photo.alt;


    /* 背景にも同じ写真を表示 */
    background.style.backgroundImage =
      `url(${JSON.stringify(loaded.src)})`;

    status.hidden = true;


    /* 写真の表示に合わせてフィルムノイズを出す */
    filmEffect();


    /* 1.8秒後に英語を表示 */
    captionTimer = setTimeout(() => {
      description.classList.remove('waiting');
      reveal(description, photo.caption);
    }, 1800);

  } catch {
    if (
      request !== revision ||
      viewer.hidden
    ) {
      return;
    }

    status.textContent =
      '写真を読み込めませんでした。' +
      '画像のファイル名と保存場所を確認してください。';
  }
}


  /* ==============================
     ⑱ 写真の閲覧画面を開く
  ============================== */

  function open(index, card) {
    ending.hidden = true;

    opener = card;
    selected = index;

    if (viewer.hidden) {
      previousOverflow =
        document.body.style.overflow;

      /* 背後の画面を操作できないようにする */
      inertState = [
        ...document.body.children
      ].filter(element => {
        return element !== viewer;
      }).map(element => {
        return [element, element.inert];
      });

      inertState.forEach(([element]) => {
        element.inert = true;
      });

      document.body.style.overflow = 'hidden';
    }

    viewer.hidden = false;

    startAudio();

    closeButton.focus({
      preventScroll: true
    });

    render();
  }


  /* ==============================
     ⑲ 閲覧画面を閉じて一覧に戻る
     BGMは続けて流す
  ============================== */

  function close() {
    revision++;

    ending.hidden = true;

    viewer.classList.remove('ending-visible');
    viewer.hidden = true;

    startAudio();

    clearTimeout(idleTimer);
    clearTimeout(captionTimer);

    cancelAnimationFrame(grainFrame);

    canvas.style.opacity = '0';

    document.body.style.overflow =
      previousOverflow;

    inertState.forEach(([element, inert]) => {
      element.inert = inert;
    });

    opener?.focus({
      preventScroll: true
    });
  }


  /* ==============================
     ⑳ 前後の写真へ移動する
     最後の写真の次はエンディング
  ============================== */

  function move(direction) {
    if (!ending.hidden) return;

    if (
      direction > 0 &&
      selected === photos.length - 1
    ) {
      revision++;

      clearTimeout(idleTimer);
      clearTimeout(captionTimer);

      cancelAnimationFrame(grainFrame);

      canvas.style.opacity = '0';

      ending.hidden = false;

      viewer.classList.add('ending-visible');

      endingBack.focus();

      stopAudio();


      /* エンディングの最後の一音 */
      if (soundEnabled && audioContext) {
        volume.gain.setTargetAtTime(
          1,
          audioContext.currentTime,
          0.15
        );

        note(
          523.25,
          audioContext.currentTime + 0.05,
          0.024,
          2
        );
      }

      return;
    }

    selected =
      (selected + direction + photos.length) %
      photos.length;

    render();
  }


  /* ==============================
     ㉑ 一覧の写真をクリックしたとき

     photo1.htmlなどへの移動を止めて
     この閲覧画面を開く
     横スクロール用の複製写真にも対応
  ============================== */

  window.addEventListener('click', event => {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const card = event.target.closest?.(
      '#gallery a.gallery-card'
    );

    if (!card) return;

    const index = photos.findIndex(photo => {
      return photo.href === card.getAttribute('href');
    });

    if (index < 0) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    open(index, card);
  }, true);


  /* ==============================
     ㉒ 各ボタンの操作
  ============================== */

  endingBack.addEventListener('click', close);
  closeButton.addEventListener('click', close);

  viewer.querySelector('.hv-prev').addEventListener(
    'click',
    () => move(-1)
  );

  viewer.querySelector('.hv-next').addEventListener(
    'click',
    () => move(1)
  );


  /* ==============================
     ㉓ マウスやタッチ操作で文字を再表示
  ============================== */

  viewer.addEventListener('pointermove', wake);
  viewer.addEventListener('pointerdown', wake);


  /* ==============================
     ㉔ キーボード操作

     Escape → 一覧に戻る
     →      → 次の写真
     ←      → 前の写真
     Tab    → 閲覧画面内のボタンを移動
  ============================== */

  viewer.addEventListener('keydown', event => {
    wake();

    if (event.key === 'Escape') {
      close();
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      move(1);
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      move(-1);
    }

    if (event.key === 'Tab') {
      const buttons = ending.hidden
        ? [...viewer.querySelectorAll('button')]
            .filter(button => !ending.contains(button))
        : [endingBack];

      if (
        event.shiftKey &&
        document.activeElement === buttons[0]
      ) {
        event.preventDefault();
        buttons.at(-1).focus();

      } else if (
        !event.shiftKey &&
        document.activeElement === buttons.at(-1)
      ) {
        event.preventDefault();
        buttons[0].focus();
      }
    }
  });

})();