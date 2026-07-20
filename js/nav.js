/**
 * vyraine — nav.js (v2)
 * Shared across all pages.
 *
 * Nav is visible from load (transparent scrim). After a small
 * scroll it becomes a frosted glass bar (.nav--solid) and
 * compacts. On mobile, it hides on scroll-down and reappears
 * on scroll-up so content gets more room without losing access.
 *
 * Also drives the new editorial mobile menu panel.
 */

(function () {
  'use strict';

  const nav       = document.getElementById('nav');
  const hamburger = document.getElementById('navHamburger');
  const overlay   = document.getElementById('navOverlay');
  const closeBtn  = document.getElementById('navClose');
  const hero      = document.querySelector('.hero');

  if (!nav) return;

  // ── Nav is always visible — make it so immediately ────────────
  nav.classList.add('nav--visible');

  const SOLID_AT = 40;
  const HIDE_AT  = 160;

  let lastY    = window.scrollY;
  let ticking  = false;

  function onScroll() {
    const y = window.scrollY;

    // Solid / glass state
    if (y > SOLID_AT) {
      nav.classList.add('nav--solid');
    } else {
      nav.classList.remove('nav--solid');
    }

    // Hero scroll-cue fade
    if (hero) {
      hero.classList.toggle('hero--scrolled', y > 40);
    }

    // Hide on scroll-down past hero, show on scroll-up
    if (y > HIDE_AT && y > lastY) {
      nav.classList.add('nav--hidden');
    } else if (y < lastY) {
      nav.classList.remove('nav--hidden');
    }

    lastY   = y;
    ticking = false;
  }

  window.addEventListener('scroll', function () {
    if (!ticking) {
      window.requestAnimationFrame(onScroll);
      ticking = true;
    }
  }, { passive: true });

  // Run on load — catches pages that open mid-scroll
  onScroll();

  // ── Mobile menu ───────────────────────────────────────────────
  if (!hamburger || !overlay || !closeBtn) return;

  function openMenu() {
    overlay.classList.add('nav-overlay--open');
    document.body.style.overflow = 'hidden';
    hamburger.setAttribute('aria-expanded', 'true');
    closeBtn.focus();
  }

  function closeMenu() {
    overlay.classList.remove('nav-overlay--open');
    document.body.style.overflow = '';
    hamburger.setAttribute('aria-expanded', 'false');
  }

  hamburger.addEventListener('click', openMenu);
  closeBtn.addEventListener('click', closeMenu);

  // Close when any overlay link is tapped
  overlay.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', closeMenu);
  });

  // Escape key closes menu
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overlay.classList.contains('nav-overlay--open')) {
      closeMenu();
      hamburger.focus();
    }
  });

})();
