/**
 * vyraine — polish.js
 * Shared micro-interaction layer. Loaded after nav.js on
 * every page. Everything here is additive and degrades
 * gracefully — if an element isn't present, that block is
 * simply skipped.
 */

(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fineCursor   = window.matchMedia('(pointer: fine)').matches;


  /* ── 1. SPLIT-TEXT REVEAL ──────────────────────────────────── */
  /* Wrap each word of [data-split] elements in nested spans,
     then reveal with stagger when scrolled into view.          */

  function initSplitText() {
    const els = document.querySelectorAll('[data-split]');
    if (!els.length) return;

    els.forEach((el) => {
      const text  = el.textContent.trim();
      const words = text.split(/\s+/);

      el.innerHTML = words
        .map((w, i) => `<span class="split-word"><span style="--w:${i}">${w}</span></span>`)
        .join(' ');
    });

    if (reduceMotion) {
      els.forEach((el) => el.classList.add('split-in'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('split-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );

    els.forEach((el) => observer.observe(el));
  }


  /* ── 2. IMAGE REVEAL MASK ──────────────────────────────────── */
  /* .reveal-mask elements wipe open + settle when in view.      */

  function initRevealMask() {
    const els = document.querySelectorAll('.reveal-mask');
    if (!els.length) return;

    if (reduceMotion) {
      els.forEach((el) => el.classList.add('reveal-mask--in'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('reveal-mask--in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.2 }
    );

    els.forEach((el) => observer.observe(el));
  }


  /* ── 3. CURSOR (desktop only) ──────────────────────────────── */
  /* A small version of the Vyraine mark follows the cursor.
     It spins 90° over links/buttons, and over imagery it fades
     into a "View" ring. */

  function initCursorGlow() {
    if (!fineCursor || reduceMotion) return;

    const glow = document.createElement('div');
    glow.className = 'cursor-glow';
    glow.innerHTML =
      '<span class="cursor-glow__ring"></span>' +
      '<svg class="cursor-glow__mark" viewBox="0 0 40 40" aria-hidden="true">' +
        '<circle cx="20" cy="20" r="10"/>' +
        '<line x1="20" y1="2" x2="20" y2="38"/>' +
      '</svg>' +
      '<span class="cursor-glow__label">View</span>';
    document.body.appendChild(glow);

    let x = -100, y = -100, tx = -100, ty = -100;
    let raf = null;

    function loop() {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      glow.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
      raf = requestAnimationFrame(loop);
    }

    window.addEventListener('mousemove', function (e) {
      tx = e.clientX;
      ty = e.clientY;
      glow.classList.add('cursor-glow--visible');
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });

    // Hide when the pointer leaves the window entirely
    document.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget && !e.toElement) {
        glow.classList.remove('cursor-glow--visible');
      }
    });

    const hoverTargets = 'a, button, .qty-btn, input[type="checkbox"]';
    const viewTargets  = '.img-slot, .product-reveal__image, .product-page__gallery, .atelier__image, .about-hero';

    document.addEventListener('mouseover', function (e) {
      if (e.target.closest(viewTargets)) {
        glow.classList.add('cursor-glow--hover', 'cursor-glow--text');
      } else if (e.target.closest(hoverTargets)) {
        glow.classList.add('cursor-glow--hover');
        glow.classList.remove('cursor-glow--text');
      }
    });

    document.addEventListener('mouseout', function (e) {
      if (e.target.closest(viewTargets) || e.target.closest(hoverTargets)) {
        glow.classList.remove('cursor-glow--hover', 'cursor-glow--text');
      }
    });
  }


  /* ── 4. MAGNETIC BUTTONS (desktop only) ────────────────────── */

  function initMagnetic() {
    if (!fineCursor || reduceMotion) return;

    document.querySelectorAll('.magnetic').forEach((el) => {
      el.addEventListener('mousemove', function (e) {
        const r  = el.getBoundingClientRect();
        const mx = e.clientX - r.left - r.width  / 2;
        const my = e.clientY - r.top  - r.height / 2;
        el.style.transform = 'translate(' + (mx * 0.18) + 'px,' + (my * 0.28) + 'px)';
      });

      el.addEventListener('mouseleave', function () {
        el.style.transform = 'translate(0,0)';
      });
    });
  }


  /* ── 5. FAQ ACCORDION ───────────────────────────────────────── */

  function initFaq() {
    const openAnswers = [];

    document.querySelectorAll('.faq-item__q').forEach((btn) => {
      const item = btn.closest('.faq-item');
      const ans  = item.querySelector('.faq-item__a');
      const inner = ans.querySelector('.faq-item__a-inner');

      btn.addEventListener('click', function () {
        const isOpen = item.classList.contains('faq-item--open');

        // Close any sibling that's open (single-open accordion)
        item.parentElement.querySelectorAll('.faq-item--open').forEach((other) => {
          if (other !== item) {
            other.classList.remove('faq-item--open');
            other.querySelector('.faq-item__a').style.height = '0px';
            other.querySelector('.faq-item__q').setAttribute('aria-expanded', 'false');
            const idx = openAnswers.indexOf(other.querySelector('.faq-item__a'));
            if (idx > -1) openAnswers.splice(idx, 1);
          }
        });

        if (isOpen) {
          item.classList.remove('faq-item--open');
          ans.style.height = '0px';
          btn.setAttribute('aria-expanded', 'false');
          const idx = openAnswers.indexOf(ans);
          if (idx > -1) openAnswers.splice(idx, 1);
        } else {
          item.classList.add('faq-item--open');
          ans.style.height = inner.offsetHeight + 'px';
          btn.setAttribute('aria-expanded', 'true');
          openAnswers.push(ans);
        }
      });
    });

    // Recalculate open answer heights on resize (text reflow at
    // new viewport widths would otherwise leave clipped/oversized panels)
    window.addEventListener('resize', function () {
      openAnswers.forEach((ans) => {
        const inner = ans.querySelector('.faq-item__a-inner');
        ans.style.height = inner.offsetHeight + 'px';
      });
    });
  }


  /* ── 6. STICKY MOBILE BUY BAR (product pages) ──────────────── */

  function initStickyBuy() {
    const bar     = document.getElementById('stickyBuy');
    const trigger = document.querySelector('.product-page__btns');
    if (!bar || !trigger) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const aboveViewport = entry.boundingClientRect.top < 0;
          bar.classList.toggle('sticky-buy--visible', !entry.isIntersecting && aboveViewport);
        });
      },
      { threshold: 0 }
    );

    observer.observe(trigger);

    const btn = bar.querySelector('.sticky-buy__btn');
    if (btn) {
      btn.addEventListener('click', function () {
        const real = document.getElementById('btnAcquireNow');
        if (real) real.click();
      });
    }
  }


  /* ── INIT ───────────────────────────────────────────────────── */

  document.addEventListener('DOMContentLoaded', function () {
    initSplitText();
    initRevealMask();
    initCursorGlow();
    initMagnetic();
    initFaq();
    initStickyBuy();
  });

})();
