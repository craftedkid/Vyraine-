// js/payment-link.js
//
// ── HOW TO SET THIS UP (one-time, takes 5 minutes) ─────────────────────────
//
// 1. Log in to your Razorpay Dashboard: https://dashboard.razorpay.com
// 2. In the left sidebar, go to: Payment Links → + New Payment Link
// 3. Fill in:
//      Title:        Vyraine Order
//      Amount:       leave this as "Customer determines amount" if you want
//                     one link for any order total, OR create one link per
//                     product if you'd rather charge an exact fixed price.
//      Description:  Luxury Indian Fragrance
// 4. IMPORTANT — scroll to "Advanced Options" (or "Redirect URL" section,
//    wording varies slightly by Razorpay's current dashboard version) and
//    turn on "Redirect after payment", then enter EXACTLY:
//      https://vyraine.com/order-success.html
//    This sends the customer back to your site's thank-you page once
//    they've paid, instead of leaving them stranded on Razorpay's page.
// 5. Click Create Link. Razorpay gives you a URL that looks like:
//      https://rzp.io/i/AbCdEfG
// 6. Paste that exact URL below, replacing the placeholder text.
// 7. Save this file and re-publish your website to Netlify.
//
// That's it — no code, no terminal, no Supabase Edge Functions involved.
//
// IMPORTANT — what this approach means in practice:
//   - The order is saved to your database the moment the customer clicks
//     "Complete Your Order", BEFORE they pay, with status = "pending".
//   - The customer is then sent to Razorpay's own page to actually pay,
//     then redirected back to your order-success page once done.
//   - Razorpay will show you the payment in ITS OWN dashboard — that part
//     is automatic and immediate.
//   - Your Vyraine admin panel will NOT automatically know the payment
//     succeeded (there's no secret connection telling it so). After you
//     see a payment land in Razorpay, open your admin panel, find the
//     matching order (match by name/amount/time), and change its status
//     from "pending" to "paid" yourself, then update stock if needed.
//   - This manual matching step is the one trade-off of skipping the
//     Edge Functions setup. For a low-volume store this is a five-second
//     check once or twice a day; if order volume grows enough that this
//     becomes tedious, that's the point to revisit the Edge Functions
//     setup (see vyraine-edge-functions.zip + the setup guide, Section 4).

var PAYMENT_LINK_URL = "https://rzp.io/i/REPLACE_WITH_YOUR_LINK";
