const release = "081d3c29f53211e4", assets = {"index.html":"sha256-HJmSSIa6WYtbEeC00b1j1iwr0ukni20cAWJ1Sgo/qkY=","manifest.webmanifest":"sha256-SeAm+DpdbYw9z+YL25AbuCvW8+qHgeE2U1pgWn9znO0=","apple-touch-icon.png":"sha256-pubbUMGpF9qQIk4/ASratCyDPTRemTEj/jYDbrq7YXY=","icon-192.png":"sha256-haJozQKNGr3FCwE3l2ebLR1/Q1S9zBPneq9md4+xPDc=","icon-512.png":"sha256-GgHKc+ndYhofu1SBkb1m+AETosZzccI0kYEvXp8YQAE=","art-25ee032d2f86bdf6.js":"sha256-Je4DLS+GvfbyahC1wMy8NZhk3/O/8icMFO8RfGz6PA0=","art-b7bd4a03a4735f31.js":"sha256-t71KA6RzXzFMZForRjZ5xLweIfaUlcbglQC9AEdeUcM=","art-74b6bcd6945cfa27.js":"sha256-dLa81pRc+ifKsEhvS71ZSzjudKiMTQo1kDFv3q1xF4k=","art-548855a7d9999184.js":"sha256-VIhVp9mZkYTAsoiCoT7f1g7EiRJYynCKRlc6mOyq9pA=","art-59ec52f7bb135853.js":"sha256-WexS97sTWFODOKcEKmFAKVpD6vEIk2jjznSVMQtqJao=","art-5a5462dfa5df9c7b.js":"sha256-WlRi36XfnHtkO338t20wCmfwBAnx5TYhOp6FKPUoP4Q=","art-9dd56f73085126c6.js":"sha256-ndVvcwhRJsYw1roORUX7EY/5F7AxlOcXZ3Z7a3t6i5w=","art-ce91f0dd94a1b13d.js":"sha256-zpHw3ZShsT30KnLDssrzhjERcRqHex5O7uJQzILXJog=","art-6e59e9cb2b5a8abf.js":"sha256-blnpyytair8PS87X+uQK6ft9ULxYSkXaSIkGrsKbKR0=","art-73dc83565db5c9ce.js":"sha256-c9yDVl21yc4Ohr2GBwBsUAb8s9HV2VuWC0XvzdPaUCg="};
// export-pages.mjs supplies the release ID and the integrity of each exported resource.
const scope = self.registration.scope;
const prefix = "wtg:" + scope + ":";
const shell = prefix + release;
const artwork = prefix + "art";
const index = new URL("index.html", scope).href;
const resources = new Map(Object.keys(assets).map(name => [
  new URL(name, scope).href, name.startsWith("art-") ? artwork : shell,
]));

// This application loads all game code and artwork up front. Claim future
// navigations only after the complete release has passed its integrity checks.
// Existing games stay in memory until the page itself is ready to reload.
async function install() {
  const page = await caches.open(shell);
  const art = await caches.open(artwork);
  try {
    // Process packs one at a time on phones. Content-addressed packs survive
    // app updates and can reuse the browser's HTTP cache on first install.
    for (const [name, integrity] of Object.entries(assets)) {
      const url = new URL(name, scope).href;
      const immutable = resources.get(url) === artwork;
      if (immutable && await art.match(url)) continue;
      const response = await fetch(url === index ? scope : url, {
        integrity, cache: immutable ? "force-cache" : "no-cache",
      });
      if (!response.ok) throw new Error("Cannot cache " + name);
      await (immutable ? art : page).put(url, response);
    }
    await self.skipWaiting();
  } catch (error) {
    await caches.delete(shell);
    throw error;
  }
}

async function activate() {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== shell && key !== artwork) await caches.delete(key);
  }
  const art = await caches.open(artwork);
  for (const request of await art.keys()) {
    if (!resources.has(request.url)) await art.delete(request);
  }
  await self.clients.claim();
}

self.addEventListener("install", event => event.waitUntil(install()));
self.addEventListener("activate", event => event.waitUntil(activate()));
self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  let key = request.url;
  if (request.mode === "navigate") {
    const url = new URL(key);
    url.search = "";
    if (url.href === scope || url.href === index) key = index;
  }
  const cacheName = resources.get(key);
  // Pass through the online lobby, APK update checks and every unrelated URL.
  if (!cacheName) return;
  event.respondWith(caches.match(key, { cacheName }).then(hit => hit || fetch(request)));
});
