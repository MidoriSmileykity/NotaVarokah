/* sw.js - Service Worker: app tetap bisa dibuka tanpa internet + menolak pembukaan file langsung.
   Didaftarkan oleh app.js (baris paling bawah). Harus satu folder dengan index.html. */

// NAIKKAN angka versi setiap kali kamu mengubah file lain, supaya HP mengunduh versi baru.
const CACHE = "nota-varokah-v1.1.1";

// File yang disimpan di HP. Nama harus sama persis dengan file di repository.
const FILES = [
  "./", "./index.html", "./style.css", "./app.js", "./manifest.webmanifest", "./404.html",
  "./icons/logo.png", "./icons/ttd.png", "./icons/icon-192.png", "./icons/icon-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

// Hapus cache versi lama.
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // pengiriman ke Spreadsheet (POST) tidak disentuh

  // Jika seseorang MEMBUKA alamat selain halaman utama (mis. /index.html, /app.js, /style.css) lewat address bar,
  // tampilkan 404 dari cache. Ini pelengkap functions/_middleware.js di Cloudflare (yang tidak terlihat jika SW sudah aktif).
  const akar = new URL(self.registration.scope).pathname;
  if (req.mode === "navigate" && new URL(req.url).pathname !== akar) {
    e.respondWith(caches.match("./404.html").then((r) =>
      new Response(r ? r.body : "404", { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } })));
    return;
  }

  // Selain itu: pakai salinan di HP dulu, kalau tidak ada ambil dari internet.
  e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});
