/* ============================================================
   crosssell.js — "Complete the ritual" cross-sell panel
   Triggered after "Add to Collection" fires on product pages.
   Loads sibling product from Supabase. Auto-dismisses 10s.
   ============================================================ */
(function () {
  'use strict';

  /* Inject panel HTML once */
  var PANEL_HTML = [
    '<div class="xsell" id="xsellPanel" aria-hidden="true" role="dialog" aria-label="Complete the ritual">',
    '  <div class="xsell__inner">',
    '    <button class="xsell__close" id="xsellClose" type="button" aria-label="Dismiss">✕</button>',
    '    <p class="xsell__label">Complete the Ritual</p>',
    '    <div class="xsell__product" id="xsellProduct">',
    '      <div class="xsell__img-wrap">',
    '        <img class="xsell__img" id="xsellImg" src="" alt="" loading="lazy">',
    '        <div class="xsell__img-placeholder" id="xsellImgPlaceholder">',
    '          <svg viewBox="0 0 60 80" aria-hidden="true"><rect x="20" y="5" width="20" height="12" rx="5"/><rect x="24" y="17" width="12" height="5"/><path d="M24,22 L36,22 C44,22 50,26 50,32 L50,68 C50,74 45,77 38,77 L22,77 C15,77 10,74 10,68 L10,32 C10,26 16,22 24,22 Z"/></svg>',
    '        </div>',
    '      </div>',
    '      <div class="xsell__info">',
    '        <p class="xsell__gender" id="xsellGender"></p>',
    '        <p class="xsell__name"   id="xsellName"></p>',
    '        <p class="xsell__price"  id="xsellPrice"></p>',
    '        <div class="xsell__actions">',
    '          <a class="xsell__btn xsell__btn--view" id="xsellView" href="#">Discover</a>',
    '          <button class="xsell__btn xsell__btn--add" id="xsellAdd" type="button">Add to Bag</button>',
    '        </div>',
    '      </div>',
    '    </div>',
    '    <div class="xsell__progress-bar"><div class="xsell__progress-fill" id="xsellProgressFill"></div></div>',
    '  </div>',
    '</div>'
  ].join('');

  /* Inject email capture HTML */
  var CAPTURE_HTML = [
    '<div class="email-capture" id="emailCapture" aria-hidden="true" role="dialog" aria-label="Join the House">',
    '  <div class="email-capture__backdrop" id="emailCaptureBackdrop"></div>',
    '  <div class="email-capture__card">',
    '    <button class="email-capture__close" id="emailCaptureClose" type="button" aria-label="Close">✕</button>',
    '    <p class="email-capture__eyebrow">The House of Vyraine</p>',
    '    <p class="email-capture__title">Compositions before anyone else.</p>',
    '    <p class="email-capture__sub">Limited editions, rare notes, and dispatches from the house — sent rarely, with intention.</p>',
    '    <div class="email-capture__row">',
    '      <input class="email-capture__input" id="emailCaptureInput" type="email" placeholder="your@email.com" autocomplete="email">',
    '      <button class="email-capture__btn" id="emailCaptureBtn" type="button">Join</button>',
    '    </div>',
    '    <p class="email-capture__note" id="emailCaptureNote"></p>',
    '    <p class="email-capture__fine">No noise. Unsubscribe any time.</p>',
    '  </div>',
    '</div>'
  ].join('');

  /* Inject abandoned cart banner HTML */
  var CART_BANNER_HTML = [
    '<div class="cart-banner" id="cartBanner" aria-hidden="true">',
    '  <div class="cart-banner__inner">',
    '    <span class="cart-banner__text">Your bag is waiting.</span>',
    '    <a class="cart-banner__cta" href="/cart.html">Complete your order →</a>',
    '    <button class="cart-banner__close" id="cartBannerClose" type="button" aria-label="Dismiss">✕</button>',
    '  </div>',
    '</div>'
  ].join('');

  document.addEventListener('DOMContentLoaded', function () {
    document.body.insertAdjacentHTML('beforeend', PANEL_HTML + CAPTURE_HTML + CART_BANNER_HTML);
    initCrossell();
    initEmailCapture();
    initCartBanner();
  });

  /* ── CROSS-SELL ─────────────────────────────────────────── */
  var dismissTimer = null;

  function initCrossell() {
    document.getElementById('xsellClose').addEventListener('click', closeXsell);
    document.getElementById('xsellAdd').addEventListener('click', function () {
      var slug  = this.dataset.slug;
      var price = parseInt(this.dataset.price, 10);
      var id    = this.dataset.id;
      var name  = document.getElementById('xsellName').textContent;
      if (!slug) return;
      var cart = JSON.parse(localStorage.getItem('vyraine_cart') || '[]');
      var existing = cart.find(function (c) { return c.product_id === id; });
      if (existing) {
        existing.qty = (existing.qty || 1) + 1;
      } else {
        cart.push({ product_id: id, slug: slug, name: name, price: price, qty: 1 });
      }
      localStorage.setItem('vyraine_cart', JSON.stringify(cart));
      if (window.updateCartBadge) window.updateCartBadge();
      closeXsell();
    });
  }

  window.showCrossSell = function (siblingSlug) {
    if (!window.vyraineDB) return;
    window.vyraineDB.from('products').select('*').eq('slug', siblingSlug).eq('is_active', true).single()
      .then(function (res) {
        if (res.error || !res.data) return;
        var p = res.data;
        var genderMap = { feminine: 'Feminine Eau de Parfum', unisex: 'Unisex Eau de Parfum', masculine: 'Masculine Eau de Parfum' };
        var urls  = p.image_urls || [];

        var imgEl          = document.getElementById('xsellImg');
        var imgPlaceholder = document.getElementById('xsellImgPlaceholder');

        if (urls.length > 0) {
          imgEl.src = urls[0];
          imgEl.alt = p.name;
          imgEl.style.display = 'block';
          if (imgPlaceholder) imgPlaceholder.style.display = 'none';
        } else {
          imgEl.style.display = 'none';
          if (imgPlaceholder) imgPlaceholder.style.display = 'flex';
        }

        document.getElementById('xsellGender').textContent = genderMap[p.gender] || 'Eau de Parfum';
        document.getElementById('xsellName').textContent   = p.name;
        document.getElementById('xsellPrice').textContent  = (typeof formatPrice === 'function') ? formatPrice(p.price) : '₹' + (p.price / 100).toLocaleString('en-IN');
        document.getElementById('xsellView').href = '/product.html?slug=' + encodeURIComponent(p.slug);

        var addBtn = document.getElementById('xsellAdd');
        addBtn.dataset.slug  = p.slug;
        addBtn.dataset.price = p.price;
        addBtn.dataset.id    = p.id;

        var panel = document.getElementById('xsellPanel');
        panel.classList.add('xsell--open');
        panel.setAttribute('aria-hidden', 'false');

        /* Auto-dismiss in 10s with progress bar */
        var fill     = document.getElementById('xsellProgressFill');
        var start    = Date.now();
        var duration = 10000;
        clearTimeout(dismissTimer);
        fill.style.transition = 'none';
        fill.style.width      = '100%';
        requestAnimationFrame(function () {
          fill.style.transition = 'width ' + duration + 'ms linear';
          fill.style.width      = '0%';
        });
        dismissTimer = setTimeout(closeXsell, duration);
      });
  };

  function closeXsell() {
    clearTimeout(dismissTimer);
    var panel = document.getElementById('xsellPanel');
    panel.classList.remove('xsell--open');
    panel.setAttribute('aria-hidden', 'true');
  }

  /* ── EMAIL CAPTURE ──────────────────────────────────────── */
  function initEmailCapture() {
    var shown = sessionStorage.getItem('vyr_capture_shown');
    if (shown) return;

    var triggered = false;

    function trigger() {
      if (triggered) return;
      triggered = true;
      document.getElementById('emailCapture').classList.add('email-capture--open');
      document.getElementById('emailCapture').setAttribute('aria-hidden', 'false');
    }

    /* Scroll trigger at 65% */
    var scrollHandler = function () {
      var scrolled = window.scrollY / (document.body.scrollHeight - window.innerHeight);
      if (scrolled >= 0.65) {
        trigger();
        window.removeEventListener('scroll', scrollHandler);
      }
    };
    setTimeout(function () {
      window.addEventListener('scroll', scrollHandler, { passive: true });
    }, 8000); /* wait 8s before enabling */

    document.getElementById('emailCaptureClose').addEventListener('click', closeCapture);
    document.getElementById('emailCaptureBackdrop').addEventListener('click', closeCapture);

    document.getElementById('emailCaptureBtn').addEventListener('click', function () {
      var email = document.getElementById('emailCaptureInput').value.trim();
      var note  = document.getElementById('emailCaptureNote');
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        note.textContent = 'Please enter a valid email.';
        note.style.color = '#e05c5c';
        return;
      }
      this.textContent = '...';
      this.disabled    = true;
      if (window.vyraineDB) {
        window.vyraineDB.from('email_subscribers').insert({ email: email })
          .then(function (res) {
            if (res.error && res.error.code === '23505') {
              note.textContent = 'You\'re already on the list.';
              note.style.color = 'var(--cold-gold)';
            } else {
              note.textContent = 'You\'re in.';
              note.style.color = 'var(--cold-gold)';
            }
            sessionStorage.setItem('vyr_capture_shown', '1');
            setTimeout(closeCapture, 2000);
          });
      } else {
        note.textContent = 'You\'re in.';
        note.style.color = 'var(--cold-gold)';
        sessionStorage.setItem('vyr_capture_shown', '1');
        setTimeout(closeCapture, 2000);
      }
    });

    /* Enter key */
    document.getElementById('emailCaptureInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') document.getElementById('emailCaptureBtn').click();
    });
  }

  function closeCapture() {
    sessionStorage.setItem('vyr_capture_shown', '1');
    var el = document.getElementById('emailCapture');
    el.classList.remove('email-capture--open');
    el.setAttribute('aria-hidden', 'true');
  }

  /* ── ABANDONED CART BANNER ──────────────────────────────── */
  function initCartBanner() {
    var hasItems = (JSON.parse(localStorage.getItem('vyraine_cart') || '[]')).length > 0;
    var abandoned = localStorage.getItem('vyr_cart_abandoned');
    var currentPage = window.location.pathname.split('/').pop();
    var isCartPage  = currentPage === 'cart.html' || currentPage === 'checkout.html' || currentPage === 'order-success.html';

    if (hasItems && abandoned && !isCartPage) {
      setTimeout(function () {
        var banner = document.getElementById('cartBanner');
        banner.classList.add('cart-banner--visible');
        banner.setAttribute('aria-hidden', 'false');
      }, 2500);
    }

    /* Set abandoned flag when leaving any page with cart items */
    window.addEventListener('beforeunload', function () {
      var cart = JSON.parse(localStorage.getItem('vyraine_cart') || '[]');
      if (cart.length > 0) {
        localStorage.setItem('vyr_cart_abandoned', '1');
      }
    });

    /* Clear flag on success */
    if (currentPage === 'order-success.html') {
      localStorage.removeItem('vyr_cart_abandoned');
    }

    var closeBtn = document.getElementById('cartBannerClose');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        localStorage.removeItem('vyr_cart_abandoned');
        var banner = document.getElementById('cartBanner');
        banner.classList.remove('cart-banner--visible');
        banner.setAttribute('aria-hidden', 'true');
      });
    }

    /* Clicking the CTA clears the flag */
    var ctaEl = document.querySelector('.cart-banner__cta');
    if (ctaEl) {
      ctaEl.addEventListener('click', function () {
        localStorage.removeItem('vyr_cart_abandoned');
      });
    }
  }
})();
