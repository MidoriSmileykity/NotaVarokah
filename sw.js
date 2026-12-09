/* sw.js - Service Worker: membuat app tetap bisa dibuka tanpa internet.
   Didaftarkan oleh app.js (baris paling bawah). Harus berada di folder yang sama
   dengan index.html agar cakupannya mencakup semua file. */

// Ubah angka versi ini setiap kali kamu mengedit file lain, supaya HP mengunduh versi baru.
const CACHE = "nota-varokah-v2";

// Daftar file yang disimpan di HP. Semua nama harus sama persis dengan file di repository.
const FILES = [
  "./", "./index.html", "./style.css", "./app.js", "./manifest.webmanifest",
  "./icons/logo.png", "./icons/icon-192.png", "./icons/icon-512.png"
];

// Saat pertama dipasang: simpan semua file di atas.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

// Saat aktif: hapus cache versi lama.
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});

// Setiap permintaan file: pakai salinan di HP dulu, kalau tidak ada baru ambil dari internet.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return; // kirim data ke Sheets (POST) tidak disentuh
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
