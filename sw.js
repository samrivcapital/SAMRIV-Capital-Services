/* SAMRIV – minimal service worker so the site can be added to the home screen as an app.
   It does not cache pages: every request goes to the network, so visitors always see the latest
   fund data and pages. If the phone is offline, a short message is shown instead of a browser error. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  if (e.request.mode !== 'navigate') return;   // let the browser handle images, scripts and data as usual
  e.respondWith(fetch(e.request).catch(function () {
    return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>SAMRIV – offline</title>' +
      '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#161513;color:#F3EFE6;font:16px system-ui;text-align:center;padding:24px">' +
      '<div><p style="font:28px Georgia,serif;letter-spacing:.3em;margin:0 0 8px">SAMRIV</p><p style="color:#C9A266;margin:0 0 24px">You are offline</p>' +
      '<p style="opacity:.8">Please check your internet connection and try again.</p>' +
      '<button onclick="location.reload()" style="margin-top:16px;padding:12px 22px;border-radius:999px;border:0;background:#C9A266;color:#161513;font-weight:600">Try again</button></div>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }));
});
