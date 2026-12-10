/* app.js - seluruh logika Nota Varokah.
   Terhubung ke:
   - index.html : mengambil elemen lewat id (#idNota, #tanggal, #pembeli, #baris, #total, #tambah, #baru, #simpan, #wa, #cetak, #daftar, #status, #alamat)
   - style.css  : class .nama .qty .harga .jumlah .hapus yang dibuat di sini memakai gayanya
   - icons/logo.png & icons/ttd.png : logo, stempel, dan tanda tangan di gambar nota (fungsi gambarNota)
   - sw.js      : didaftarkan di baris paling bawah (offline + 404 untuk alamat file)
   - ../apps-script.gs : penerima data di Google Sheets, alamatnya diisi di SHEET_URL. */

// Isi dengan alamat Web App Apps Script (berakhiran /exec). Kosong = data hanya di HP.
const SHEET_URL = "https://script.google.com/macros/s/AKfycbyvqamFYgCQv9kZeZ7f0P-5Aaj8iZvY1SvgF-LnBFlR0THRfM5LoK0jfNBzcPUf4an5nw/exec";
// Alamat toko: tampil di layar (#alamat) dan di gambar nota. Ubah di sini saja.
const ALAMAT = "Jl. Masjid Ciater, Ciater, Serpong, Kota Tangerang Selatan, Banten.";
// Website: tampil di kop layar (#website) dan di gambar nota. Ubah di sini saja.
const WEBSITE = "jasavarokah.my.id";
// Batas baris agar nota tetap muat di 7,5 x 10,5 cm. Jika dinaikkan, nota akan memanjang.
const MAKS_BARIS = 6;

// Nama "laci" penyimpanan di browser. Jangan diubah setelah dipakai, riwayat lama jadi tidak terbaca.
const KEY = "nota-varokah-riwayat";
const KEY_ANTRIAN = "nota-varokah-antrian"; // kiriman ke Sheets yang belum berhasil (mis. saat offline)

const $ = (s) => document.querySelector(s);
const angka = (n) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n || 0); // 1500000 -> 1.500.000
const rupiah = (n) => "Rp" + angka(n);

/* ---------- Penyimpanan di HP & pesan ---------- */
const baca = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
const tulis = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// Pesan singkat di #status, hilang sendiri setelah 5 detik.
let timerInfo;
function info(teks) {
  const el = $("#status"); el.textContent = teks;
  clearTimeout(timerInfo); timerInfo = setTimeout(() => (el.textContent = ""), 5000);
}

/* ---------- ID nota unik: VRK-DDMMYYYY-XXXX, dicek ke riwayat agar tidak kembar ---------- */
function buatId() {
  const d = new Date();
  const tgl = String(d.getDate()).padStart(2, "0") + String(d.getMonth() + 1).padStart(2, "0") + d.getFullYear(); // DDMMYYYY
  const dipakai = new Set(baca(KEY).map((n) => n.id));
  let id;
  do { id = `VRK-${tgl}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; } while (dipakai.has(id));
  return id;
}

/* ---------- Format tanggal DD/MM/YYYY ---------- */
// Nilai asli #tanggal tetap "2026-12-09" (dipakai riwayat dan Sheets, bisa diurutkan). Hanya tampilannya diubah.
// Dipakai oleh tampilTanggal(), gambarNota(), dan tampilRiwayat(). Mau pakai "-" : ganti join("/") jadi join("-").
const formatTanggal = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
// Isi teks #tglTampil (yang terlihat di nota) dari nilai #tanggal.
function tampilTanggal() { $("#tglTampil").textContent = formatTanggal($("#tanggal").value) || "Pilih tanggal"; }

/* ---------- Tabel barang ---------- */
// Tambah satu baris di #baris. Nilai diisi lewat .value (bukan innerHTML) agar aman.
function tambahBaris(b = { nama: "", qty: 1, harga: "" }) {
  if ($("#baris").children.length >= MAKS_BARIS) { info(`Maksimal ${MAKS_BARIS} baris agar nota muat di 7,5 x 10,5 cm.`); return; }
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input class="nama" placeholder="Barang/jasa" aria-label="Nama barang atau jasa"></td>
    <td><input class="qty" type="number" min="0" inputmode="numeric" aria-label="Qty"></td>
    <td><input class="harga" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Harga"></td>
    <td class="jumlah">0</td>
    <td class="no-print"><button type="button" class="hapus" aria-label="Hapus baris">×</button></td>`;
  tr.querySelector(".nama").value = b.nama;
  tr.querySelector(".qty").value = b.qty;
  tr.querySelector(".harga").value = b.harga;
  $("#baris").appendChild(tr);
  hitung();
}

// Hitung Jumlah tiap baris dan Total; matikan tombol "+ Tambah baris" jika sudah penuh.
function hitung() {
  let total = 0;
  document.querySelectorAll("#baris tr").forEach((tr) => {
    const jml = (Number(tr.querySelector(".qty").value) || 0) * (Number(tr.querySelector(".harga").value) || 0);
    tr.querySelector(".jumlah").textContent = angka(jml);
    total += jml;
  });
  $("#total").textContent = rupiah(total);
  $("#tambah").disabled = $("#baris").children.length >= MAKS_BARIS;
}

// Baris pembeli disembunyikan saat dicetak jika kosong (class "kosong" dibaca style.css @media print).
function aturPembeli() { $("#wrapPembeli").classList.toggle("kosong", !$("#pembeli").value.trim()); }

// Kumpulkan isi form jadi satu objek. Dipakai simpan(), gambarNota(), dan pengiriman ke Sheets.
function ambilData() {
  const items = [...document.querySelectorAll("#baris tr")]
    .map((tr) => ({ nama: tr.querySelector(".nama").value.trim(), qty: Number(tr.querySelector(".qty").value) || 0, harga: Number(tr.querySelector(".harga").value) || 0 }))
    .filter((i) => i.nama || i.harga)              // baris kosong total diabaikan
    .map((i) => ({ ...i, nama: i.nama || "-" }));
  return { id: $("#idNota").value, tanggal: $("#tanggal").value, pembeli: $("#pembeli").value.trim(), items, total: items.reduce((s, i) => s + i.qty * i.harga, 0) };
}

// Tampilkan nota tersimpan ke form (tombol "Buka" di riwayat).
function isiForm(n) {
  $("#idNota").value = n.id;
  $("#tanggal").value = n.tanggal;
  tampilTanggal();
  $("#pembeli").value = n.pembeli || "";
  aturPembeli();
  $("#baris").innerHTML = "";
  (n.items.length ? n.items : [undefined]).forEach((i) => tambahBaris(i));
}

// Form kosong + ID baru. Dipanggil saat halaman dibuka dan saat tombol "Nota baru".
function notaBaru() {
  $("#idNota").value = buatId();
  $("#tanggal").value = new Date().toISOString().slice(0, 10);
  tampilTanggal();
  $("#pembeli").value = "";
  aturPembeli();
  $("#baris").innerHTML = "";
  tambahBaris();
}

/* ---------- Gambar nota (JPG 750 x 1050 px = 7,5 x 10,5 cm pada 254 dpi) ----------
   Digambar manual di <canvas> tanpa library luar, jadi tetap jalan offline.
   Tata letak di sini TIDAK otomatis mengikuti style.css; kalau desain di CSS diubah, sesuaikan di sini. */
function muatGambar(src) {
  return new Promise((ok, gagal) => { const im = new Image(); im.onload = () => ok(im); im.onerror = gagal; im.src = src; });
}

async function gambarNota(n) {
  const [logo, ttd] = await Promise.all([muatGambar("icons/logo.png"), muatGambar("icons/ttd.png")]);
  const W = 750, M = 36, F = '"Segoe UI", Roboto, Arial, sans-serif';
  const KOL = { qty: 404, harga: 560, jml: W - M }; // tepi kanan tiap kolom angka

  // Pass 1: hitung semua tinggi lebih dulu (nama panjang dipecah beberapa baris).
  const ukur = document.createElement("canvas").getContext("2d");
  const bungkus = (teks, lebar, font) => {
    ukur.font = font; const baris = []; let cur = "";
    teks.split(" ").forEach((k) => {
      const coba = cur ? cur + " " + k : k;
      if (ukur.measureText(coba).width > lebar && cur) { baris.push(cur); cur = k; } else cur = coba;
    });
    baris.push(cur); return baris;
  };
  const alamat = bungkus(ALAMAT, 574, `19px ${F}`);
  const rows = n.items.map((i) => ({ ...i, baris: bungkus(i.nama, 300, `24px ${F}`) }));
  const yKop = 114 + alamat.length * 22 + 16;             // garis bawah kop (alamat + 1 baris website)
  const yAfter = n.pembeli ? yKop + 112 : yKop + 72;      // garis bawah blok No./Tanggal/Pembeli
  const yRow0 = yAfter + 44;                              // awal baris barang
  const yR = yRow0 + rows.reduce((s, r) => s + r.baris.length * 30 + 14, 0); // akhir baris barang
   
  const H = Math.max(1050, yR + 426);                     // minimal 10,5 cm; memanjang jika isi banyak
  const yS = H - 326;                                   // awal blok tanda tangan (menempel di bawah)

  // Pass 2: menggambar.
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const garis = (y, w, warna) => { g.strokeStyle = warna; g.lineWidth = w; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); };
  const teks = (t, x, y, font, warna, rata = "left") => { g.font = font; g.fillStyle = warna; g.textAlign = rata; g.fillText(t, x, y); };
  const INK = "#1b1b1b", ABU = "#7a7a7a";

  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);           // JPG tidak punya transparan -> latar putih
  g.fillStyle = "#FFB000"; g.fillRect(0, 0, W, 10);       // aksen amber

  // Kop
  g.drawImage(logo, M, 26, 84, 84);
  teks("Varokah", 140, 66, `bold 44px ${F}`, INK);
  teks("Nota Barang & Jasa", 140, 90, `18px ${F}`, ABU);
  alamat.forEach((t, k) => teks(t, 140, 114 + k * 22, `19px ${F}`, ABU));
  teks(WEBSITE, 140, 114 + alamat.length * 22, `19px ${F}`, ABU);   // baris website tepat di bawah alamat
  garis(yKop, 2, "#e6e6e6");

  // No. nota, tanggal, pembeli
  const tgl = formatTanggal(n.tanggal);
  teks("No. Nota", M, yKop + 28, `20px ${F}`, ABU);
  teks("Tanggal", W - M, yKop + 28, `20px ${F}`, ABU, "right");
  teks(n.id, M, yKop + 58, `bold 24px ${F}`, INK);
  teks(tgl, W - M, yKop + 58, `bold 24px ${F}`, INK, "right");
  if (n.pembeli) {
    teks("Pembeli", M, yKop + 96, `20px ${F}`, ABU);
    g.font = `20px ${F}`; const xv = M + g.measureText("Pembeli").width + 14;
    teks(n.pembeli, xv, yKop + 96, `bold 24px ${F}`, INK);
  }
  garis(yAfter, 2, "#e6e6e6");

  // Kepala tabel
  teks("Nama Barang/Jasa", M, yAfter + 32, `20px ${F}`, ABU);
  teks("Qty", KOL.qty, yAfter + 32, `20px ${F}`, ABU, "right");
  teks("Harga (Rp)", KOL.harga, yAfter + 32, `20px ${F}`, ABU, "right");
  teks("Jumlah (Rp)", KOL.jml, yAfter + 32, `20px ${F}`, ABU, "right");
  garis(yAfter + 44, 3, INK);

  // Baris barang
  let y = yRow0;
  rows.forEach((r) => {
    r.baris.forEach((t, k) => teks(t, M, y + 30 + k * 30, `24px ${F}`, INK));
    teks(angka(r.qty), KOL.qty, y + 30, `24px ${F}`, INK, "right");
    teks(angka(r.harga), KOL.harga, y + 30, `24px ${F}`, INK, "right");
    teks(angka(r.qty * r.harga), KOL.jml, y + 30, `24px ${F}`, INK, "right");
    y += r.baris.length * 30 + 14;
    garis(y, 1, "#e6e6e6");
  });

  // Total
  teks("Total", M, yR + 46, `bold 28px ${F}`, INK);
  teks(rupiah(n.total), W - M, yR + 46, `bold 28px ${F}`, INK, "right");
  garis(yR + 64, 4, "#FFB000");

  // Hormat kami: stempel (transparan) lalu tanda tangan di atasnya. "multiply" = menyatu seperti tinta di kertas.
  const cx = W - M - 120;
  teks("Hormat kami,", W - M, yS + 12, `22px ${F}`, INK, "right");
  g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.28; g.translate(cx, yS + 112); g.rotate(-9 * Math.PI / 180); g.drawImage(logo, -95, -95, 190, 190);
  g.restore(); g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.92; g.translate(cx, yS + 108); g.rotate(-4 * Math.PI / 180);
  const tw = 170, th = tw * ttd.naturalHeight / ttd.naturalWidth;
  g.drawImage(ttd, -tw / 2, -th / 2, tw, th);
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(W - M - 240, yS + 232); g.lineTo(W - M, yS + 232); g.stroke();
  teks("Fiqih Wijaya", cx, yS + 262, `bold 22px ${F}`, INK, "center");
  teks("0896-5408-2548", cx, yS + 288, `20px ${F}`, ABU, "center");

  // JPG kualitas 0.82: ukuran kecil, teks tetap jelas. Mau lebih kecil lagi: turunkan angka (jangan di bawah ~0.6).
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
}

// Bungkus Blob jadi File bernama sesuai ID nota (VRK-261209-AB12.jpg).
async function buatFile(n) { return new File([await gambarNota(n)], `${n.id}.jpg`, { type: "image/jpeg" }); }

// Unduh JPG ke HP. Dipanggil oleh simpan().
async function unduhGambar(n) {
  const f = await buatFile(n);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f); a.download = f.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Tombol WhatsApp: buka menu bagikan HP dengan gambar terlampir (pilih WhatsApp di menu itu). Perlu HTTPS.
// Jika perangkat tidak mendukung berbagi file: gambar diunduh dan WhatsApp dibuka dengan teks; gambar dilampirkan manual.
async function bagikanWA() {
  const n = ambilData();
  if (!n.items.length) { info("Isi minimal satu barang/jasa dulu."); return; }
  const f = await buatFile(n);
  const pesan = `Nota ${n.id}\nTotal: ${rupiah(n.total)}\nTerima kasih - Varokah`;
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: "Nota Varokah", text: pesan }); return; }
    catch (e) { if (e.name === "AbortError") return; } // dibatalkan pengguna
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
  window.open("https://wa.me/?text=" + encodeURIComponent(pesan + "\n(Lampirkan gambar nota yang baru diunduh)"), "_blank");
}

/* ---------- Kirim ke Google Sheets (dengan antrian bila offline) ---------- */
let sedangKirim = false;
// Masukkan ke antrian lalu coba kirim. Mengembalikan jumlah kiriman yang masih tertunda.
async function kirim(data) {
  if (!SHEET_URL) return 0;
  tulis(KEY_ANTRIAN, [...baca(KEY_ANTRIAN), data]);
  await kirimAntrian();
  return baca(KEY_ANTRIAN).length;
}
// Kirim berurutan (simpan -> hapus tidak tertukar). Berhenti saat gagal; dicoba lagi saat online/halaman dibuka.
async function kirimAntrian() {
  if (!SHEET_URL || sedangKirim) return;
  sedangKirim = true;
  try {
    let a = baca(KEY_ANTRIAN);
    while (a.length) {
      await fetch(SHEET_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(a[0]) });
      a = a.slice(1); tulis(KEY_ANTRIAN, a);
    }
  } catch { /* offline: sisa antrian tetap tersimpan */ }
  sedangKirim = false;
}

/* ---------- Simpan (riwayat + gambar + Sheets sekaligus) ---------- */
async function simpan() {
  const n = ambilData();
  if (!n.items.length) { info("Isi minimal satu barang/jasa dulu."); return; }
  const list = baca(KEY).filter((x) => x.id !== n.id); // ID sama = timpa nota lama
  list.unshift(n); tulis(KEY, list); tampilRiwayat();
  let gambarOk = true;
  try { await unduhGambar(n); } catch { gambarOk = false; }
  const sisa = await kirim({ aksi: "simpan", ...n });
  info((gambarOk ? "Tersimpan + gambar diunduh." : "Tersimpan, tapi gambar gagal dibuat.") + (SHEET_URL ? (sisa ? " Spreadsheet menunggu internet." : " Spreadsheet terkirim.") : ""));
}

// Gambar daftar riwayat di #daftar. Tombol memakai data-id untuk menunjuk nota.
function tampilRiwayat() {
  const ul = $("#daftar"); ul.innerHTML = "";
  const list = baca(KEY);
  if (!list.length) { ul.innerHTML = "<li>Belum ada nota tersimpan.</li>"; return; }
  list.forEach((n) => {
    const li = document.createElement("li");
    const ket = document.createElement("span");
    ket.textContent = `${n.id} · ${formatTanggal(n.tanggal)}${n.pembeli ? " · " + n.pembeli : ""} · ${rupiah(n.total)}`; // textContent = aman
    const buka = document.createElement("button"); buka.textContent = "Buka"; buka.dataset.aksi = "buka"; buka.dataset.id = n.id;
    const hapus = document.createElement("button"); hapus.textContent = "Hapus"; hapus.className = "ghost"; hapus.dataset.aksi = "hapus"; hapus.dataset.id = n.id;
    const grup = document.createElement("span"); grup.append(buka, " ", hapus);
    li.append(ket, grup); ul.appendChild(li);
  });
}

/* ---------- Pendaftaran event (menghubungkan tombol di index.html ke fungsi di atas) ---------- */
$("#baris").addEventListener("input", hitung);                 // ketik angka -> hitung ulang
$("#baris").addEventListener("click", (e) => {                 // tombol × -> hapus baris
  if (!e.target.classList.contains("hapus")) return;
  e.target.closest("tr").remove();
  if (!$("#baris").children.length) tambahBaris();
  hitung();
});
$("#pembeli").addEventListener("input", aturPembeli);
$("#tanggal").addEventListener("input", tampilTanggal);        // pilih tanggal -> teks DD/MM/YYYY ikut berubah
// Di komputer, klik biasa pada kolom tanggal tidak membuka kalender; baris ini memaksanya terbuka.
$("#tanggal").addEventListener("click", () => { try { $("#tanggal").showPicker(); } catch { /* browser lama: abaikan */ } });
$("#tambah").addEventListener("click", () => tambahBaris());
$("#baru").addEventListener("click", notaBaru);
$("#simpan").addEventListener("click", simpan);
$("#wa").addEventListener("click", bagikanWA);
$("#cetak").addEventListener("click", () => window.print());   // @media print di style.css mengatur hasil cetak
$("#daftar").addEventListener("click", async (e) => {
  const { aksi, id } = e.target.dataset;
  if (!aksi) return;
  if (aksi === "buka") { const n = baca(KEY).find((x) => x.id === id); if (n) { isiForm(n); window.scrollTo(0, 0); } }
  if (aksi === "hapus" && confirm("Hapus nota ini? Datanya di Spreadsheet juga akan dihapus.")) {
    tulis(KEY, baca(KEY).filter((x) => x.id !== id)); tampilRiwayat();
    const sisa = await kirim({ aksi: "hapus", id });          // perintah hapus ke apps-script.gs
    info(SHEET_URL ? (sisa ? "Dihapus di HP. Penghapusan di Spreadsheet menunggu internet." : "Nota dihapus (termasuk di Spreadsheet).") : "Nota dihapus.");
  }
});
window.addEventListener("online", kirimAntrian);               // internet kembali -> kirim antrian

/* ---------- Mulai ---------- */
$("#alamat").textContent = ALAMAT;
$("#website").textContent = WEBSITE;
notaBaru();
tampilRiwayat();
kirimAntrian();
// Daftarkan sw.js agar bisa offline & dipasang di layar utama.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
