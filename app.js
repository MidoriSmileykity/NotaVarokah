/* app.js - seluruh logika Nota Varokah.
   Terhubung ke:
   - index.html : mengambil elemen lewat id (#idNota, #tanggal, #baris, #total, #tambah, #baru, #simpan, #cetak, #daftar)
   - style.css  : class .nama .qty .harga .jumlah .hapus yang dibuat di sini memakai gaya dari style.css
   - icons/logo.png : dipakai untuk logo dan stempel di gambar nota (fungsi gambarNota)
   - sw.js      : didaftarkan di baris paling bawah agar app bisa offline
   - apps-script.gs : (opsional) penerima data di Google Sheets, alamatnya diisi di SHEET_URL */

// Isi dengan alamat Web App Google Apps Script jika ingin data masuk ke Spreadsheet.
// Dibiarkan kosong = data hanya tersimpan di HP (localStorage). Tidak merusak fitur lain.
const SHEET_URL = "https://script.google.com/macros/s/AKfycbyvqamFYgCQv9kZeZ7f0P-5Aaj8iZvY1SvgF-LnBFlR0THRfM5LoK0jfNBzcPUf4an5nw/exec";

// Nama "laci" penyimpanan di browser HP. Jangan diubah setelah dipakai, nanti riwayat lama tidak terbaca.
const KEY = "nota-varokah-riwayat";

const $ = (s) => document.querySelector(s); // singkatan pengambil elemen

// Format angka menjadi Rp. Dipakai di tabel, total, dan riwayat.
const rupiah = (n) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);

/* ---------- Penyimpanan di HP ---------- */
// Baca daftar nota tersimpan. Jika kosong/rusak, kembalikan daftar kosong.
function muatRiwayat() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
function simpanRiwayat(list) { localStorage.setItem(KEY, JSON.stringify(list)); }

/* ---------- ID nota unik ---------- */
// Format: VRK-YYMMDD-XXXX (XXXX acak). Dicek ke riwayat supaya tidak pernah kembar.
// Hasilnya ditampilkan di #idNota oleh notaBaru().
function buatId() {
  const d = new Date();
  const tgl = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  const dipakai = new Set(muatRiwayat().map((n) => n.id));
  let id;
  do { id = `VRK-${tgl}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; } while (dipakai.has(id));
  return id;
}

/* ---------- Tabel barang ---------- */
// Tambah satu baris input ke #baris. Nilainya diisi lewat .value (bukan innerHTML) agar aman dari kode berbahaya.
function tambahBaris(b = { nama: "", qty: 1, harga: "" }) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input class="nama" placeholder="Nama barang/jasa" aria-label="Nama barang atau jasa"></td>
    <td><input class="qty" type="number" min="0" inputmode="numeric" aria-label="Qty"></td>
    <td><input class="harga" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Harga"></td>
    <td class="jumlah">Rp0</td>
    <td class="no-print"><button type="button" class="hapus" aria-label="Hapus baris">×</button></td>`;
  tr.querySelector(".nama").value = b.nama;
  tr.querySelector(".qty").value = b.qty;
  tr.querySelector(".harga").value = b.harga;
  $("#baris").appendChild(tr);
  hitung();
}

// Hitung Jumlah tiap baris (qty x harga) lalu Total. Dipanggil setiap ada perubahan angka.
function hitung() {
  let total = 0;
  document.querySelectorAll("#baris tr").forEach((tr) => {
    const jml = (Number(tr.querySelector(".qty").value) || 0) * (Number(tr.querySelector(".harga").value) || 0);
    tr.querySelector(".jumlah").textContent = rupiah(jml);
    total += jml;
  });
  $("#total").textContent = rupiah(total);
  return total;
}

// Kumpulkan isi form menjadi satu objek. Dipakai oleh simpan() untuk localStorage dan Sheets.
function ambilData() {
  const items = [...document.querySelectorAll("#baris tr")]
    .map((tr) => ({ nama: tr.querySelector(".nama").value.trim(), qty: Number(tr.querySelector(".qty").value) || 0, harga: Number(tr.querySelector(".harga").value) || 0 }))
    .filter((i) => i.nama); // baris tanpa nama diabaikan
  return { id: $("#idNota").value, tanggal: $("#tanggal").value, items, total: hitung() };
}

// Tampilkan data nota ke form (dipakai saat menekan "Buka" di riwayat).
function isiForm(n) {
  $("#idNota").value = n.id;
  $("#tanggal").value = n.tanggal;
  $("#baris").innerHTML = "";
  (n.items.length ? n.items : [undefined]).forEach((i) => tambahBaris(i));
}

// Kosongkan form dan buat ID baru. Dipanggil saat halaman dibuka dan saat "Nota baru".
function notaBaru() {
  $("#idNota").value = buatId();
  $("#tanggal").value = new Date().toISOString().slice(0, 10);
  $("#baris").innerHTML = "";
  tambahBaris();
}

/* ---------- Simpan & riwayat ---------- */
async function simpan() {
  const n = ambilData();
  if (!n.items.length) { alert("Isi minimal satu barang/jasa dulu."); return; }
  const list = muatRiwayat().filter((x) => x.id !== n.id); // ID sama = timpa nota lama
  list.unshift(n);
  simpanRiwayat(list);
  tampilRiwayat();
  if (SHEET_URL) { // kirim ke Google Sheets (lihat apps-script.gs)
    try { await fetch(SHEET_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(n) }); }
    catch { alert("Tersimpan di HP, tapi gagal dikirim ke Spreadsheet (cek internet)."); return; }
  }
  alert("Nota tersimpan.");
}

// Gambar daftar riwayat di #daftar. Tombol Buka/Hapus memakai data-id untuk menunjuk nota.
function tampilRiwayat() {
  const ul = $("#daftar");
  ul.innerHTML = "";
  const list = muatRiwayat();
  if (!list.length) { ul.innerHTML = "<li>Belum ada nota tersimpan.</li>"; return; }
  list.forEach((n) => {
    const li = document.createElement("li");
    const info = document.createElement("span");
    info.textContent = `${n.id} · ${n.tanggal} · ${rupiah(n.total)}`; // textContent = aman
    const buka = document.createElement("button"); buka.textContent = "Buka"; buka.dataset.aksi = "buka"; buka.dataset.id = n.id;
    const hapus = document.createElement("button"); hapus.textContent = "Hapus"; hapus.className = "ghost"; hapus.dataset.aksi = "hapus"; hapus.dataset.id = n.id;
    const grup = document.createElement("span"); grup.append(buka, " ", hapus);
    li.append(info, grup);
    ul.appendChild(li);
  });
}

/* ---------- Simpan sebagai gambar & bagikan WhatsApp ----------
   Nota digambar manual ke <canvas> (tanpa library luar, jadi tetap jalan offline).
   Hasil: JPG lebar 800px kualitas 82% (biasanya sekitar 50-120 KB per nota).
   Memakai ambilData() untuk isi nota dan icons/logo.png untuk logo + stempel.
   Warna/tata letak di sini TIDAK otomatis mengikuti style.css; ubah manual jika desain berubah. */

// Memuat gambar dari file (dipakai untuk logo/stempel).
function muatGambar(src) {
  return new Promise((ok, gagal) => { const im = new Image(); im.onload = () => ok(im); im.onerror = gagal; im.src = src; });
}

// Menggambar nota ke canvas lalu mengembalikan Blob JPG.
async function gambarNota() {
  const n = ambilData();
  const logo = await muatGambar("icons/logo.png");
  const W = 800, M = 40, F = '"Segoe UI", Roboto, Arial, sans-serif';

  // Pass 1: pecah nama barang yang panjang menjadi beberapa baris agar tinggi gambar bisa dihitung.
  const ukur = document.createElement("canvas").getContext("2d");
  ukur.font = `22px ${F}`;
  const bungkus = (teks, lebar) => {
    const baris = []; let cur = "";
    teks.split(" ").forEach((k) => {
      const coba = cur ? cur + " " + k : k;
      if (ukur.measureText(coba).width > lebar && cur) { baris.push(cur); cur = k; } else cur = coba;
    });
    baris.push(cur); return baris;
  };
  const rows = n.items.map((i) => ({ ...i, baris: bungkus(i.nama, 330) }));
  const tinggiRows = rows.reduce((s, r) => s + r.baris.length * 30 + 18, 0);
  const H = 300 + tinggiRows + 330;

  // Pass 2: menggambar.
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const garis = (x1, y1, x2, y2, w, warna) => { g.strokeStyle = warna; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);          // JPG tidak punya transparan, jadi latar putih
  g.fillStyle = "#FFB000"; g.fillRect(0, 0, W, 12);      // aksen amber (sama dengan style.css)

  g.drawImage(logo, M, 40, 100, 100);
  g.fillStyle = "#1b1b1b"; g.font = `bold 44px ${F}`; g.fillText("Varokah", 160, 90);
  g.fillStyle = "#8a8a8a"; g.font = `20px ${F}`; g.fillText("Nota Barang & Jasa", 160, 122);

  garis(M, 170, W - M, 170, 2, "#e6e6e6"); garis(M, 250, W - M, 250, 2, "#e6e6e6");
  const tgl = new Date(n.tanggal + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  g.font = `16px ${F}`; g.fillStyle = "#8a8a8a";
  g.textAlign = "left"; g.fillText("No. Nota", M, 198);
  g.textAlign = "right"; g.fillText("Tanggal", W - M, 198);
  g.fillStyle = "#1b1b1b"; g.font = `bold 24px ${F}`;
  g.textAlign = "left"; g.fillText(n.id, M, 232);
  g.textAlign = "right"; g.fillText(tgl, W - M, 232);

  // Kepala tabel
  g.font = `16px ${F}`; g.fillStyle = "#8a8a8a";
  g.textAlign = "left"; g.fillText("Nama Barang/Jasa", M, 284);
  g.textAlign = "right"; g.fillText("Qty", 450, 284); g.fillText("Harga", 610, 284); g.fillText("Jumlah", W - M, 284);
  garis(M, 296, W - M, 296, 2, "#1b1b1b");

  // Baris barang
  let y = 300;
  g.fillStyle = "#1b1b1b"; g.font = `22px ${F}`;
  rows.forEach((r) => {
    r.baris.forEach((t, k) => { g.textAlign = "left"; g.fillText(t, M, y + 30 + k * 30); });
    g.textAlign = "right";
    g.fillText(String(r.qty), 450, y + 30); g.fillText(rupiah(r.harga), 610, y + 30); g.fillText(rupiah(r.qty * r.harga), W - M, y + 30);
    y += r.baris.length * 30 + 18;
    garis(M, y, W - M, y, 1, "#e6e6e6");
  });

  // Total
  g.font = `bold 28px ${F}`;
  g.textAlign = "left"; g.fillText("Total", M, y + 46);
  g.textAlign = "right"; g.fillText(rupiah(n.total), W - M, y + 46);
  garis(M, y + 64, W - M, y + 64, 4, "#FFB000");

  // Hormat kami + stempel basah (alpha rendah + multiply + miring, sama seperti .stempel di style.css)
  const yS = y + 110, cx = W - M - 120;
  g.textAlign = "right"; g.font = `22px ${F}`; g.fillText("Hormat kami,", W - M, yS);
  g.save();
  g.globalAlpha = 0.28; g.globalCompositeOperation = "multiply";
  g.translate(cx, yS + 85); g.rotate(-9 * Math.PI / 180);
  g.drawImage(logo, -110, -110, 220, 220);
  g.restore();
  garis(W - M - 240, yS + 170, W - M, yS + 170, 1.5, "#1b1b1b");
  g.textAlign = "center"; g.font = `bold 22px ${F}`; g.fillText("Varokah", cx, yS + 200);

  // JPG kualitas 0.82 = ukuran kecil, teks tetap jelas. Mau lebih kecil: turunkan angkanya (min. sekitar 0.6).
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
}

// Membungkus Blob menjadi File bernama sesuai ID nota (contoh: VRK-261209-AB12.jpg).
async function buatFile() {
  if (!ambilData().items.length) { alert("Isi minimal satu barang/jasa dulu."); return null; }
  return new File([await gambarNota()], `${$("#idNota").value}.jpg`, { type: "image/jpeg" });
}

// Tombol "Simpan gambar": mengunduh JPG ke HP.
async function unduhGambar() {
  const f = await buatFile(); if (!f) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f); a.download = f.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Tombol "Bagikan WhatsApp": membuka menu bagikan HP dengan gambar terlampir (pilih WhatsApp di menu itu).
// Syarat: HTTPS + HP/browser mendukung berbagi file. Jika tidak: gambar diunduh lalu WhatsApp dibuka
// dengan teks ringkasan; gambar harus dilampirkan manual (WhatsApp tidak mengizinkan lampiran otomatis lewat link).
async function bagikanWA() {
  const f = await buatFile(); if (!f) return;
  const n = ambilData();
  const teks = `Nota ${n.id}\nTotal: ${rupiah(n.total)}\nTerima kasih - Varokah`;
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: "Nota Varokah", text: teks }); return; }
    catch (e) { if (e.name === "AbortError") return; } // dibatalkan pengguna = selesai
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
  window.open("https://wa.me/?text=" + encodeURIComponent(teks + "\n(Lampirkan gambar nota yang baru diunduh)"), "_blank");
}

/* ---------- Pendaftaran event (menghubungkan tombol di index.html ke fungsi di atas) ---------- */
$("#baris").addEventListener("input", hitung); // ketik angka -> hitung ulang
$("#baris").addEventListener("click", (e) => { // tombol × -> hapus baris
  if (!e.target.classList.contains("hapus")) return;
  e.target.closest("tr").remove();
  if (!$("#baris").children.length) tambahBaris();
  hitung();
});
$("#tambah").addEventListener("click", () => tambahBaris());
$("#baru").addEventListener("click", notaBaru);
$("#simpan").addEventListener("click", simpan);
$("#gambar").addEventListener("click", unduhGambar);   // tombol di index.html
$("#wa").addEventListener("click", bagikanWA);
$("#cetak").addEventListener("click", () => window.print()); // style.css @media print mengatur hasil cetak
$("#daftar").addEventListener("click", (e) => {
  const { aksi, id } = e.target.dataset;
  if (!aksi) return;
  if (aksi === "buka") { const n = muatRiwayat().find((x) => x.id === id); if (n) { isiForm(n); window.scrollTo(0, 0); } }
  if (aksi === "hapus" && confirm("Hapus nota ini dari HP? (Data di Spreadsheet tidak ikut terhapus)")) {
    simpanRiwayat(muatRiwayat().filter((x) => x.id !== id)); tampilRiwayat();
  }
});

/* ---------- Mulai ---------- */
notaBaru();
tampilRiwayat();
// Daftarkan sw.js agar bisa dipakai offline & dipasang di layar utama.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
