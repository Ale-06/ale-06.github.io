// Ale's portfolio: scroll reveals, count-ups, the drawn process line, the moving ad row and the ad viewer.
// Every number and element is already in the HTML; this script only animates it (agency_site_analysis.md §7.1).
(function () {
  'use strict';
  window.__siteReady = true;
  // Animations always run, whatever the visitor's reduced-motion setting (Ale's choice, 2026-12-14).
  var root = document.documentElement;

  // ---- Count-ups: replay each number from 0 to the value written in the page, then restore the exact text.
  function countUp(el) {
    var original = el.textContent;
    var m = original.match(/\d[\d,]*(\.\d+)?/);
    if (!m) return;
    var target = parseFloat(m[0].replace(/,/g, ''));
    var decimals = m[1] ? m[1].length - 1 : 0;
    var comma = m[0].indexOf(',') !== -1;
    var before = original.slice(0, m.index), after = original.slice(m.index + m[0].length);
    var start = null, duration = 1400;
    // Hold the final width while counting, so the text around the number does not shift; released when counting ends,
    // because a width measured before the web font arrives can be too wide for good (Ale's iPhone, 2026-12-14).
    var wasInline = getComputedStyle(el).display === 'inline';
    if (wasInline) el.style.display = 'inline-block';
    el.style.minWidth = el.getBoundingClientRect().width + 'px';
    function format(v) {
      var s = v.toFixed(decimals);
      if (comma) { var parts = s.split('.'); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = parts.join('.'); }
      return before + s + after;
    }
    function frame(t) {
      if (start === null) start = t;
      var p = Math.min((t - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      if (p < 1) { el.textContent = format(target * eased); requestAnimationFrame(frame); }
      else { el.textContent = original; el.style.minWidth = ''; if (wasInline) el.style.display = ''; el.dataset.counted = 'true'; }
    }
    el.textContent = format(0);
    requestAnimationFrame(frame);
  }

  // ---- Reveals: headlines rise, smaller blocks slide from the left, pictures fade. Siblings follow 0.08 s apart.
  var revealEls = [].slice.call(document.querySelectorAll('[data-reveal]'));
  var groups = new Map();
  revealEls.forEach(function (el) {
    var list = groups.get(el.parentElement) || [];
    el.style.setProperty('--d', Math.min(list.length, 8) * 0.08 + 's');
    list.push(el); groups.set(el.parentElement, list);
  });

  function onSeen(el) {
    el.classList.add('is-in');
    el.querySelectorAll('[data-count]').forEach(function (n) { if (!n.dataset.counted) countUp(n); });
    if (el.hasAttribute('data-count') && !el.dataset.counted) countUp(el);
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        if (e.target.classList.contains('steps')) e.target.classList.add('is-drawn');
        else onSeen(e.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
    var steps = document.querySelector('.steps');
    if (steps) io.observe(steps);
  } else {
    root.classList.remove('js');
  }

  // ---- The ad row: one line moving left to right at a constant speed, looping. Pauses on hover, touch and focus.
  var row = document.getElementById('ad-row');
  var track = row && row.querySelector('.marquee-track');
  var paused = { hover: false, touch: false, focus: false, modal: false, hidden: false };
  if (track) {
    var originals = [].slice.call(track.children);
    originals.forEach(function (li) {
      var copy = li.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.querySelectorAll('a').forEach(function (a) { a.tabIndex = -1; });
      track.appendChild(copy);
    });
    var half = 0, pos = 0, last = null, speed = 32; // px per second
    function measure() { half = track.scrollWidth / 2; }
    function begin() { measure(); pos = half; row.scrollLeft = pos; }
    // Images are lazy, so the width settles as they load.
    track.querySelectorAll('img').forEach(function (img) { img.addEventListener('load', measure); });
    window.addEventListener('resize', measure);
    begin();

    row.addEventListener('mouseenter', function () { paused.hover = true; });
    row.addEventListener('mouseleave', function () { paused.hover = false; });
    row.addEventListener('touchstart', function () { paused.touch = true; }, { passive: true });
    row.addEventListener('touchend', function () { setTimeout(function () { paused.touch = false; }, 1500); });
    row.addEventListener('focusin', function () { paused.focus = true; });
    row.addEventListener('focusout', function () { paused.focus = false; });
    // A swipe or wheel moves the row; carry on from where the visitor left it.
    row.addEventListener('scroll', function () {
      if (Math.abs(row.scrollLeft - pos) > 2) pos = row.scrollLeft;
      if (half && pos <= 1) { pos += half; row.scrollLeft = pos; }
      if (half && pos >= half * 2 - row.clientWidth - 1) { pos -= half; row.scrollLeft = pos; }
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { paused.hidden = !e[0].isIntersecting; }).observe(row);
    }

    function tick(t) {
      var dt = last === null ? 0 : Math.min((t - last) / 1000, 0.1);
      last = t;
      var stopped = paused.hover || paused.touch || paused.focus || paused.modal || paused.hidden;
      if (!stopped && half) {
        pos -= speed * dt;               // content travels to the right
        if (pos <= 0) pos += half;
        row.scrollLeft = pos;
      }
      row.dataset.moving = stopped ? 'false' : 'true';
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ---- Ad viewer: opens an ad larger; videos load only now, and play with sound.
  var modal = document.getElementById('ad-modal');
  if (modal && typeof modal.showModal === 'function') {
    var media = modal.querySelector('.modal-media');
    var link = modal.querySelector('.modal-link');
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a.ad');
      if (!a) return;
      ev.preventDefault();
      media.innerHTML = '';
      if (a.dataset.kind === 'video') {
        var v = document.createElement('video');
        v.src = a.getAttribute('href');
        v.poster = a.dataset.poster || '';
        v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
        media.appendChild(v);
      } else {
        var img = document.createElement('img');
        img.src = a.getAttribute('href');
        img.alt = a.querySelector('img').alt;
        media.appendChild(img);
      }
      modal.querySelector('#modal-title').textContent = a.dataset.title;
      modal.querySelector('.modal-meta').textContent = a.dataset.meta;
      modal.querySelector('.modal-text').textContent = a.dataset.text || '';
      if (a.dataset.link) { link.href = a.dataset.link; link.hidden = false; } else { link.hidden = true; }
      paused.modal = true;
      modal.showModal();
      var vid = media.querySelector('video');
      if (vid) { var p = vid.play(); if (p && p.catch) p.catch(function () {}); }
    });
    modal.querySelector('.modal-close').addEventListener('click', function () { modal.close(); });
    modal.addEventListener('click', function (ev) { if (ev.target === modal) modal.close(); });
    modal.addEventListener('close', function () {
      var vid = media.querySelector('video');
      if (vid) { vid.pause(); vid.removeAttribute('src'); vid.load(); }
      media.innerHTML = '';
      paused.modal = false;
    });
  }
})();
