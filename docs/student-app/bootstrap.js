(function () {
  function record(error, context) {
    var detail = {
      context: context || "Browser startup",
      message: error && error.message ? error.message : String(error || "Unknown browser error"),
      stack: error && error.stack ? error.stack : ""
    };
    if (window.__ASIKON_DIAGNOSTIC_READY) {
      window.dispatchEvent(new CustomEvent("asikon:diagnostic", { detail: detail }));
      return;
    }
    var pending = window.__ASIKON_PENDING_ERRORS || (window.__ASIKON_PENDING_ERRORS = []);
    pending.push(detail);
    if (pending.length > 20) pending.shift();
  }

  document.addEventListener("asikon:ready", function () {
    window.__ASIKON_DIAGNOSTIC_READY = true;
  });
  window.addEventListener("error", function (event) {
    var target = event.target;
    var context = target && target.tagName === "SCRIPT"
      ? "Loading script: " + (target.src || "unknown source")
      : "Browser runtime";
    record(event.error || event.message || new Error("A browser resource failed to load."), context);
  }, true);
  window.addEventListener("unhandledrejection", function (event) {
    record(event.reason || new Error("Unhandled promise rejection."), "Unhandled promise");
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then(function (registration) { return registration.update(); })
      .catch(function (error) { record(error, "Service worker update"); });
  }
}());
