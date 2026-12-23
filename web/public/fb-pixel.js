// Meta Pixel (kept as a file so the page's Content-Security-Policy doesn't have to allow inline scripts); not loaded on admin / seller dashboards.
// Speed: the pixel's own script (~225 KB with its config) is fetched only AFTER the page has finished loading and the browser is idle,
// so it never competes with the products and pictures. Events fired before that are queued by the fbq stub and sent when it arrives (nothing is lost).
(function () {
  if (/^\/(admin|dashboard)(\/|$)/.test(location.pathname)) return;
  var f = window, n;
  if (f.fbq) return;
  n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
  if (!f._fbq) f._fbq = n;
  n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
  var load = function () {
    if (load.done) return; load.done = true;
    var t = document.createElement('script'); t.async = !0; t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    var s = document.getElementsByTagName('script')[0]; s.parentNode.insertBefore(t, s);
  };
  var later = function () { (window.requestIdleCallback || function (cb) { return setTimeout(cb, 1200); })(load, { timeout: 4000 }); };
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
  // a shopper who acts before the idle moment (tap / key) still gets the pixel right away
  ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, load, { once: true, passive: true }); });
  fbq('init', '1131239006178484');
  fbq('track', 'PageView');
})();
