(function () {
  var ready = false;
  var panel = document.getElementById('boot-recovery');
  function show() { if (panel) panel.hidden = false; }
  document.addEventListener('asikon:ready', function () {
    ready = true;
    if (panel) panel.hidden = true;
  });
  window.addEventListener('error', function (event) {
    if (!ready || event.error || (event.target && event.target.tagName === 'SCRIPT')) show();
  }, true);
  window.addEventListener('unhandledrejection', show);
  setTimeout(function () { if (!ready) show(); }, 16000);
  // Register updates before authentication, so a stuck old session cannot
  // prevent the browser from receiving a repaired app shell.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', {updateViaCache:'none'})
      .then(function (registration) { return registration.update(); })
      .catch(function () {});
  }
}());
