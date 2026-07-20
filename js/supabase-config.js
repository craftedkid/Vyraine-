/**
 * vyraine — supabase-config.js
 * Shared across all pages. Replace values below with your actual project credentials.
 * Find them in: Supabase Dashboard → Settings → API
 *
 * NOTE: this build uses Razorpay Payment Links for checkout (see
 * js/payment-link.js) rather than Supabase Edge Functions, so no
 * Edge-Function helper is included here.
 */

// ─── REPLACE THESE BEFORE GOING LIVE ─────────────────────────────────────────
const SUPABASE_URL      = "https://izgibvkstalootoewzvh.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml6Z2lidmtzdGFsb290b2V3enZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3OTA2ODEsImV4cCI6MjA5NzM2NjY4MX0.X9sUnQ__I656-DyFLSBjjRDvSqw0pYyVydd-696QDvU";
// ─────────────────────────────────────────────────────────────────────────────

// Import Supabase JS client from CDN (loaded via <script> tag in each HTML page)
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
const { createClient } = supabase;

const vyraineDB = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ─── CART UTILITIES ───────────────────────────────────────────────────────────

const CART_KEY = "vyraine_cart";

/**
 * Get current cart from localStorage
 * @returns {Array<{ product_id, slug, name, price, quantity, image }>}
 */
function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  } catch {
    return [];
  }
}

/**
 * Save cart to localStorage and update nav badge
 * @param {Array} cart
 */
function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}

/**
 * Add item to cart or increment quantity if already present
 * @param {{ product_id, slug, name, price, quantity, image }} item
 */
function addToCart(item) {
  const cart    = getCart();
  const existing = cart.findIndex((c) => c.product_id === item.product_id);

  if (existing >= 0) {
    cart[existing].quantity += item.quantity;
  } else {
    cart.push({ ...item });
  }

  saveCart(cart);
}

/**
 * Remove item from cart by product_id
 * @param {string} product_id
 */
function removeFromCart(product_id) {
  saveCart(getCart().filter((c) => c.product_id !== product_id));
}

/**
 * Update quantity for a cart item. Removes item if quantity ≤ 0.
 * @param {string} product_id
 * @param {number} quantity
 */
function updateCartQuantity(product_id, quantity) {
  if (quantity <= 0) {
    removeFromCart(product_id);
    return;
  }
  const cart = getCart().map((c) =>
    c.product_id === product_id ? { ...c, quantity } : c
  );
  saveCart(cart);
}

/**
 * Get cart total in paise
 * @returns {number}
 */
function getCartTotal() {
  return getCart().reduce((sum, item) => sum + item.price * item.quantity, 0);
}

/**
 * Get total item count in cart
 * @returns {number}
 */
function getCartCount() {
  return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * Clear the entire cart
 */
function clearCart() {
  localStorage.removeItem(CART_KEY);
  updateCartBadge();
}

/**
 * Update all cart badge elements on the page
 */
let _lastCartCount = null;

function updateCartBadge() {
  const count     = getCartCount();
  const badges    = document.querySelectorAll("[data-cart-count]");
  const badgeWrap = document.querySelectorAll(".nav__cart-badge");

  badges.forEach((el) => {
    el.textContent = count > 0 ? String(count) : "";
  });

  badgeWrap.forEach((el) => {
    el.style.display = count > 0 ? "flex" : "none";
    el.textContent   = String(count);

    // Gentle pulse when the count goes up (e.g. "Add to Collection")
    if (_lastCartCount !== null && count > _lastCartCount) {
      el.classList.remove("nav__cart-badge--pulse");
      // restart animation on next frame
      requestAnimationFrame(() => el.classList.add("nav__cart-badge--pulse"));
    }
  });

  _lastCartCount = count;
}

// Update badge on page load
document.addEventListener("DOMContentLoaded", updateCartBadge);

// ─── GLOBAL ERROR BANNER ──────────────────────────────────────────────────────
// A small, dismissible banner any page can call when a Supabase request fails
// (network down, project paused, etc.) so the page never just goes silently
// blank. Usage: showGlobalErrorBanner("Could not load products. Please refresh.")

function showGlobalErrorBanner(message) {
  let banner = document.getElementById("vyraineGlobalErrorBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "vyraineGlobalErrorBanner";
    banner.setAttribute("role", "alert");
    banner.style.cssText =
      "position:fixed;bottom:0;left:0;right:0;z-index:9999;" +
      "background:#1A1A1A;color:#F5F0E8;border-top:1px solid rgba(184,150,12,0.4);" +
      "font-family:'Jost',sans-serif;font-weight:200;font-size:13px;letter-spacing:0.02em;" +
      "padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:16px;" +
      "box-shadow:0 -4px 24px rgba(0,0,0,0.3);";
    document.body.appendChild(banner);
  }

  banner.innerHTML = "";
  const text = document.createElement("span");
  text.textContent = message;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "✕";
  closeBtn.setAttribute("aria-label", "Dismiss");
  closeBtn.style.cssText =
    "background:none;border:none;color:#B8960C;cursor:pointer;font-size:14px;flex-shrink:0;";
  closeBtn.addEventListener("click", () => banner.remove());

  banner.appendChild(text);
  banner.appendChild(closeBtn);
}

// ─── FORMAT UTILITIES ─────────────────────────────────────────────────────────

/**
 * Format paise as ₹ formatted Indian number
 * @param {number} paise
 * @returns {string}  e.g. "₹ 5,999"
 */
function formatPrice(paise) {
  const rupees = paise / 100;
  return "₹ " + rupees.toLocaleString("en-IN");
}

// ─── INTERSECTION OBSERVER — standard reveal ─────────────────────────────────
// Apply class "reveal" to any element you want to animate in on scroll.
// CSS handles the actual transition (opacity 0→1, translateY 24→0).

function initReveal() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("revealed");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );

  document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
}

document.addEventListener("DOMContentLoaded", initReveal);
