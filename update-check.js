// Auto-checks for a new Service Worker / Vercel deploy and shows a clean banner.
// Preserves localStorage, attendance records, and Google login.
(function () {
  if (!("serviceWorker" in navigator)) return;

  function showUpdateBanner(reg) {
    if (document.getElementById("dtu-update-banner")) return;

    const banner = document.createElement("div");
    banner.id = "dtu-update-banner";
    banner.setAttribute("role", "status");
    banner.style.cssText = [
      "position:fixed",
      "bottom:16px",
      "left:50%",
      "transform:translateX(-50%)",
      "z-index:9999",
      "background:#1F4E79",
      "color:#fff",
      "padding:10px 16px",
      "border-radius:99px",
      "font:600 14px/1.3 Archivo,system-ui,sans-serif",
      "box-shadow:0 6px 20px rgba(0,0,0,.28)",
      "display:flex",
      "align-items:center",
      "gap:10px",
      "cursor:pointer",
      "white-space:nowrap"
    ].join(";");

    banner.innerHTML = '<span>New version available — <u>Tap to refresh</u></span>';
    banner.onclick = () => {
      if (reg && reg.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      } else {
        window.location.reload();
      }
    };
    document.body.appendChild(banner);
  }

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        if (reg.waiting) showUpdateBanner(reg);

        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              showUpdateBanner(reg);
            }
          });
        });

        // Check for a fresh deploy whenever the user opens/re-focuses the app
        reg.update();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update();
        });
      })
      .catch(() => {});
  });
})();
