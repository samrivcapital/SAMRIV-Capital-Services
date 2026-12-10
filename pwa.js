/* SAMRIV – "Add to home screen".
   Android/Chrome: uses the browser's install prompt. iPhone/iPad (Safari): shows the 3 steps (Share → Add to Home Screen).
   Buttons with [data-install] open it; a small card is offered once to phone visitors on a later visit. */
(function () {
  'use strict';
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var phone = window.matchMedia && matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  var deferred = null;
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function track(n) { if (window.gtag) window.gtag('event', n); }

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; show(); });
  window.addEventListener('appinstalled', function () { store('samriv-a2hs', 'installed'); hideCard(); track('app_installed'); });

  function show() { if (standalone) return; document.querySelectorAll('[data-install]').forEach(function (b) { b.hidden = false; }); }
  if (ios && !standalone) document.addEventListener('DOMContentLoaded', show);

  function sheet() {
    var d = document.createElement('div'); d.className = 'a2hs-sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Add SAMRIV to your home screen');
    d.innerHTML = '<div class="a2hs-box"><button type="button" class="a2hs-x" aria-label="Close">×</button>' +
      '<img src="/assets/icon-192.png" alt="" width="56" height="56"><h3>Add SAMRIV to your home screen</h3>' +
      '<ol><li>Tap the <b>Share</b> button <span class="a2hs-ic" aria-hidden="true">⬆︎</span> at the bottom of Safari (top right on iPad).</li>' +
      '<li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. SAMRIV now opens like an app.</li></ol></div>';
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('.a2hs-x')) d.remove(); });
    document.body.appendChild(d);
  }
  function install() {
    track('add_to_home_click'); store('samriv-a2hs', 'asked');
    if (deferred) { deferred.prompt(); deferred.userChoice.then(function () { deferred = null; }); hideCard(); return; }
    if (ios) { sheet(); hideCard(); return; }
    alert('Open your browser menu (⋮) and choose "Install app" or "Add to Home screen".');
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-install]')) { e.preventDefault(); install(); } });

  // one gentle offer on phones, from the second visit, never on the goal planner (it has its own bottom bar)
  var visits = Number(store('samriv-visits') || 0) + 1; store('samriv-visits', String(visits));
  var card = null;
  function hideCard() { if (card) { card.remove(); card = null; } }
  function offer() {
    if (standalone || !phone || visits < 2 || store('samriv-a2hs') || document.body.classList.contains('page-goal')) return;
    if (!deferred && !ios) return;
    card = document.createElement('div'); card.className = 'a2hs-card';
    card.innerHTML = '<img src="/assets/icon-192.png" alt="" width="40" height="40"><p><b>Add SAMRIV to your home screen</b><span>Open our tools in one tap, like an app.</span></p>' +
      '<button type="button" class="btn btn-gold btn-sm" data-install>Add</button><button type="button" class="a2hs-close" aria-label="Not now">×</button>';
    card.querySelector('.a2hs-close').addEventListener('click', function () { store('samriv-a2hs', 'dismissed'); hideCard(); });
    document.body.appendChild(card);
  }
  window.addEventListener('load', function () { setTimeout(offer, 6000); });
})();
