// Auto-updated version string isn't even required for HTML/JS anymore
// because we use Network-First below. Bump this only if you add/remove assets.
const CACHE_NAME = "dtu-attendance-v5";
const ASSETS = [
  "./",
  "./index.html",
  "./semester-setup.html",
  "./timetable-upload-v4.html",
  "./attendance.mjs",
  "./auth.js",
  "./sync.js",
  "./ce2-sample-timetable.json",
  "./manifest.json",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS).catch(() => {}))
  );
  // Wait until user taps "Tap to refresh" (sent via postMessage)
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never cache Supabase API calls or version checks
  if (url.hostname.includes("supabase.co") || url.pathname.endsWith("version.json")) return;

  // Network-first: always pull the latest from Vercel when online, fall back to cache offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
