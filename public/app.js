(() => {
  'use strict';

  // ===== настройки, которые легко поменять =====
  const CONFIG = {
    weddingStart: '2027-07-18T15:30:00+03:00', // время сбора гостей (Минск, UTC+3)
    chatUrl: 'https://t.me/+puZeb-E21nYzYWMy', // ссылка-приглашение в Telegram-чат
  };

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const SVG = 'http://www.w3.org/2000/svg';

  // ===== кружевная рамка титульника =====
  function buildFrame() {
    const svg = $('#heroFrame');
    if (!svg) return;
    const cx = 200, cy = 280;
    const el = (tag, attrs) => {
      const n = document.createElementNS(SVG, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      svg.appendChild(n);
      return n;
    };
    const milk = '#f6f1e7', olive = '#5d6631';
    const onEllipse = (rx, ry, n, fn) => {
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        fn(cx + rx * Math.cos(t), cy + ry * Math.sin(t), t);
      }
    };

    // внешняя россыпь точек
    onEllipse(197, 277, 120, (x, y) => el('circle', { cx: x, cy: y, r: 1.3, fill: milk, opacity: .75 }));
    // фестоны
    onEllipse(184, 264, 64, (x, y, t) => {
      el('circle', { cx: x, cy: y, r: 11.5, fill: milk });
      el('circle', { cx: cx + 188 * Math.cos(t), cy: cy + 268 * Math.sin(t), r: 3.2, fill: olive });
    });
    // основное поле
    el('ellipse', { cx, cy, rx: 180, ry: 260, fill: milk });
    // ажурная кайма внутри
    onEllipse(176, 256, 96, (x, y) => el('circle', { cx: x, cy: y, r: 1.6, fill: olive, opacity: .55 }));
    el('ellipse', { cx, cy, rx: 168, ry: 248, fill: 'none', stroke: olive, 'stroke-width': .8, opacity: .55 });
    el('ellipse', { cx, cy, rx: 163, ry: 243, fill: 'none', stroke: olive, 'stroke-width': .6, 'stroke-dasharray': '1 4', opacity: .6 });
  }

  // ===== календарь =====
  function buildCalendar() {
    const box = $('#calendar');
    if (!box) return;
    const year = 2027, month = 6, wedding = 18; // июль
    ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].forEach((d) => {
      const n = document.createElement('div');
      n.className = 'dow';
      n.textContent = d;
      box.appendChild(n);
    });
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7; // понедельник — первый
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();
    const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
    for (let i = 0; i < cells; i++) {
      const n = document.createElement('div');
      let day = i - offset + 1;
      n.className = 'day';
      if (day < 1) { day += prevDays; n.classList.add('other'); }
      else if (day > daysInMonth) { day -= daysInMonth; n.classList.add('other'); }
      else if (day === wedding) n.classList.add('wed');
      n.textContent = day;
      box.appendChild(n);
    }
  }

  // ===== обратный отсчёт =====
  function startCountdown() {
    const target = new Date(CONFIG.weddingStart).getTime();
    const out = Object.fromEntries($$('[data-cd]').map((n) => [n.dataset.cd, n]));
    const pad = (v) => String(v).padStart(2, '0');
    const tick = () => {
      let diff = Math.max(0, target - Date.now());
      const d = Math.floor(diff / 864e5); diff -= d * 864e5;
      const h = Math.floor(diff / 36e5); diff -= h * 36e5;
      const m = Math.floor(diff / 6e4); diff -= m * 6e4;
      const s = Math.floor(diff / 1e3);
      out.d.textContent = d;
      out.h.textContent = pad(h);
      out.m.textContent = pad(m);
      out.s.textContent = pad(s);
    };
    tick();
    setInterval(tick, 1000);
  }

  // ===== появление блоков =====
  function setupReveal() {
    if (!('IntersectionObserver' in window)) return;
    const items = $$('.section > *:not(.secret)');
    items.forEach((n) => n.classList.add('fade'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach((n) => io.observe(n));
  }

  $('#chatLink').href = CONFIG.chatUrl;
  buildFrame();
  buildCalendar();
  startCountdown();
  setupReveal();
})();
