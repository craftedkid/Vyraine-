// js/homepage-products.js
// Loads live price + stock state for the two homepage product cards
// from Supabase. Falls back gracefully if the request fails so the
// page never gets stuck on "Loading…".

(function () {
  'use strict';

  var CARD_MAP = {
    'fleur-dor':  { priceId: 'priceFleurDor',  linkId: 'linkFleurDor',  imgId: 'cardImgFleurDor'  },
    'vyraine-91': { priceId: 'priceVyraine91', linkId: 'linkVyraine91', imgId: 'cardImgVyraine91' },
  };

  function renderCard(slug, product) {
    var refs = CARD_MAP[slug];
    if (!refs) return;

    var priceEl = document.getElementById(refs.priceId);
    var linkEl  = document.getElementById(refs.linkId);

    if (!product) {
      // Product not found / inactive — quietly hide price, keep link working
      if (priceEl) priceEl.textContent = '';
      return;
    }

    if (priceEl) {
      if (product.stock <= 0) {
        priceEl.textContent = 'Currently Unavailable';
      } else {
        priceEl.textContent = (typeof formatPrice === 'function')
          ? formatPrice(product.price)
          : '₹' + Math.round(product.price / 100).toLocaleString('en-IN');
      }
    }

    if (linkEl && product.stock <= 0) {
      linkEl.textContent = 'View Details →';
    }
  }

  function loadHomepageProducts() {
    if (typeof vyraineDB === 'undefined') return;

    var slugs = Object.keys(CARD_MAP);

    vyraineDB
      .from('products')
      .select('slug, price, stock, is_active')
      .in('slug', slugs)
      .eq('is_active', true)
      .then(function (result) {
        var products = result.data || [];
        var bySlug = {};
        products.forEach(function (p) { bySlug[p.slug] = p; });

        slugs.forEach(function (slug) {
          renderCard(slug, bySlug[slug] || null);
        });
      })
      .catch(function () {
        // Network/Supabase failure — don't leave "Loading…" forever
        slugs.forEach(function (slug) {
          var refs = CARD_MAP[slug];
          var priceEl = refs && document.getElementById(refs.priceId);
          if (priceEl) priceEl.textContent = '';
        });
        if (typeof showGlobalErrorBanner === 'function') {
          showGlobalErrorBanner('Could not load live pricing. Please refresh the page.');
        }
      });
  }

  document.addEventListener('DOMContentLoaded', loadHomepageProducts);
})();
