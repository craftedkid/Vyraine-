/* ============================================================
   settings.js — Shared site settings loader
   Loads from Supabase site_settings table, caches 1hr in
   localStorage, applies via data-setting attributes.
   Must be included AFTER supabase-config.js on every page.
   ============================================================ */
(function () {
  'use strict';

  var CACHE_KEY = 'vyr_settings_v1';
  var CACHE_TTL = 60 * 60 * 1000; // 1 hour

  var DEFAULTS = {
    instagram_handle : 'vyraine.luxe',
    instagram_url    : 'https://www.instagram.com/vyraine.luxe',
    contact_email    : 'vyraine.brand@gmail.com',
    whatsapp_number  : '',
    whatsapp_url     : '',
    address          : '',
    footer_tagline   : 'Luxury Indian Fragrance.\nImported oils. IFRA-certified. Made in India.',
    return_policy    : 'If something arrives damaged or not as described, message us within 48 hours of delivery and we will make it right.'
  };

  /* ── Apply settings to DOM ──────────────────────────────── */
  function apply(s) {
    window.vyraineSettings = s;

    /* Instagram */
    document.querySelectorAll('[data-setting="instagram-href"]').forEach(function (el) {
      el.href = s.instagram_url || DEFAULTS.instagram_url;
    });
    document.querySelectorAll('[data-setting="instagram-text"]').forEach(function (el) {
      el.textContent = '@' + (s.instagram_handle || DEFAULTS.instagram_handle);
    });

    /* Email */
    document.querySelectorAll('[data-setting="email-href"]').forEach(function (el) {
      el.href = 'mailto:' + (s.contact_email || DEFAULTS.contact_email);
    });
    document.querySelectorAll('[data-setting="email-text"]').forEach(function (el) {
      el.textContent = s.contact_email || DEFAULTS.contact_email;
    });

    /* WhatsApp — hide row if not set */
    document.querySelectorAll('[data-setting="whatsapp-href"]').forEach(function (el) {
      var num = s.whatsapp_number || '';
      el.href        = num ? 'https://wa.me/' + num.replace(/\D/g, '') : '#';
      el.style.display = num ? '' : 'none';
    });
    document.querySelectorAll('[data-setting="whatsapp-text"]').forEach(function (el) {
      el.textContent = s.whatsapp_number ? '+' + s.whatsapp_number.replace(/^\+/, '') : '';
    });

    /* Footer tagline */
    document.querySelectorAll('[data-setting="footer-tagline"]').forEach(function (el) {
      el.innerHTML = (s.footer_tagline || DEFAULTS.footer_tagline).replace(/\n/g, '<br>');
    });

    /* JSON-LD patch on homepage */
    var ldScript = document.querySelector('script[type="application/ld+json"]');
    if (ldScript) {
      try {
        var ld = JSON.parse(ldScript.textContent);
        if ('email' in ld)   ld.email  = s.contact_email || DEFAULTS.contact_email;
        if ('sameAs' in ld)  ld.sameAs = [s.instagram_url || DEFAULTS.instagram_url];
        ldScript.textContent = JSON.stringify(ld);
      } catch (e) {}
    }

    /* OG tags on product pages */
    var ogEmail = document.querySelector('meta[property="og:site_name"]');
    /* no-op — just a hook point for future use */
  }

  /* ── Load ───────────────────────────────────────────────── */
  function fromCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (Date.now() - obj.ts > CACHE_TTL) return null;
      return obj.data;
    } catch (e) { return null; }
  }

  function toCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: data })); } catch (e) {}
  }

  function loadFromDB() {
    if (!window.vyraineDB) { apply(DEFAULTS); return; }
    window.vyraineDB.from('site_settings').select('key,value')
      .then(function (res) {
        if (res.error || !res.data) { apply(DEFAULTS); return; }
        var s = Object.assign({}, DEFAULTS);
        res.data.forEach(function (row) { s[row.key] = row.value; });
        toCache(s);
        apply(s);
      }).catch(function () { apply(DEFAULTS); });
  }

  function init() {
    var cached = fromCache();
    if (cached) {
      apply(cached);
      loadFromDB(); // refresh in background
    } else {
      loadFromDB();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
