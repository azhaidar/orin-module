/* Tab Tidur di Jam. Yang disimpan hanya jam mulai dan jam bangun, jadi tidak ada yang perlu jalan di latar.
   Satu sesi dihitung ke hari saat bangun; tidur siang menambah jam hari itu. */
(function(){
"use strict";
var KUNCI = "tidur", JAM = 3600000, MENIT = 60000;
var HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
var data = { sesi: [], target: 7, ganti: 5 }, geser = 0, mode = "minggu";
var BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
var LUPA = 14;

var kit = function(){ return window.WBT.kit; };
var jalan = function(){ return data.sesi.find(function(x){ return !x.bangun; }); };
var simpan = function(){ orin.data.tulis(KUNCI, data).catch(function(e){ orin.ui.toast("Gagal menyimpan: " + e.message, true); }); };
var lama = function(ms){ var m = Math.round(ms / MENIT); return Math.floor(m / 60) + "j " + (m % 60) + "m"; };
var angka = function(n){ return String(Math.round(n * 10) / 10).replace(".", ","); };
/* hari-hari dalam satu minggu (Senin sampai Minggu) atau satu bulan kalender; n = 0 yang sekarang */
/* hari tidur ditentukan saat MULAI tidur; sebelum jam ganti (bawaan 05:00) masih milik hari kemarin */
function hariTidur(t){ var d = new Date(t); d.setHours(d.getHours() - data.ganti); return kit().dayStart(d.getTime()); }
function rentang(n){
  var k = kit(), h = hariTidur(Date.now()), a, banyak;
  if (mode === "bulan") {
    var d0 = new Date(h), awal = new Date(d0.getFullYear(), d0.getMonth() + n, 1);
    a = awal.getTime(); banyak = new Date(awal.getFullYear(), awal.getMonth() + 1, 0).getDate();
  } else { a = k.addDays(h, -((new Date(h).getDay() + 6) % 7) + 7 * n); banyak = 7; }
  var hari = [];
  for (var i = 0; i < banyak; i++) {
    var d = k.addDays(a, i);
    var sesi = data.sesi.filter(function(x){ return x.bangun && hariTidur(x.mulai) === d; }).sort(function(p, q){ return p.mulai - q.mulai; });
    hari.push({ nama: HARI[(new Date(d).getDay() + 6) % 7], tgl: d, sesi: sesi, ms: sesi.reduce(function(t, x){ return t + x.bangun - x.mulai; }, 0) });
  }
  return hari;
}
function rata(hari){ var isi = hari.filter(function(h){ return h.ms; }); return isi.length ? isi.reduce(function(t, h){ return t + h.ms; }, 0) / isi.length : 0; }

/* grafik garis: hari tanpa catatan memutus garis, tidak dianggap nol */
function grafik(hari){
  var k = kit(), hariIni = hariTidur(Date.now()), bulan = mode === "bulan";
  var puncak = Math.max(10, data.target + 1, Math.ceil(Math.max.apply(null, hari.map(function(h){ return h.ms / JAM; }))));
  var X = function(i){ return (30 + i * (262 / (hari.length - 1))).toFixed(1); };
  var Y = function(jam){ return (160 - jam / puncak * 138).toFixed(1); };
  var isi = "", garis = "", ruas = [], titik = "";
  [0, 4, 8].forEach(function(j){ isi += '<line class="g" x1="24" x2="296" y1="' + Y(j) + '" y2="' + Y(j) + '"/><text class="sb" x="16" y="' + (Number(Y(j)) + 3) + '">' + j + '</text>'; });
  isi += '<line class="t" x1="24" x2="296" y1="' + Y(data.target) + '" y2="' + Y(data.target) + '"/>';
  var putus = function(){ if (ruas.length > 1) garis += '<polyline class="l" points="' + ruas.join(" ") + '"/>'; ruas = []; };
  hari.forEach(function(h, i){
    if (!bulan || [0, 7, 14, 21, 28].indexOf(i) >= 0) isi += '<text class="sb' + (h.tgl === hariIni ? " kini" : "") + '" x="' + X(i) + '" y="178">' + (bulan ? i + 1 : h.nama) + '</text>';
    if (!h.ms) return putus();
    var jam = h.ms / JAM, x = X(i), y = Y(jam);
    ruas.push(x + "," + y);
    titik += '<g><title>' + k.dateLabel(h.tgl) + ": " + lama(h.ms) + '</title><circle class="kena" cx="' + x + '" cy="' + y + '" r="' + (bulan ? 5 : 14) + '"/><circle class="p' + (jam < data.target ? " kurang" : "") + '" cx="' + x + '" cy="' + y + '" r="' + (bulan ? 3 : 4.5) + '"/>' +
      (bulan ? "" : '<text class="n" x="' + x + '" y="' + (Number(y) - 9) + '">' + angka(jam) + '</text>') + '</g>';
  });
  putus();
  return '<svg class="wk-td-svg" viewBox="0 0 300 184" role="img" aria-label="Lama tidur per hari dalam jam">' + isi + garis + titik + '</svg>';
}

function html(){
  var k = kit(), s = jalan(), kini = Date.now();
  var hari = rentang(geser), r = rata(hari), rLalu = rata(rentang(geser - 1));
  var beda = r && rLalu ? (r - rLalu) / JAM : 0;
  var banding = r && rLalu && Math.abs(beda) >= 0.05 ? (beda > 0 ? "naik " : "turun ") + angka(Math.abs(beda)) + " jam" : "";
  var bln = new Date(hari[0].tgl);
  var judul = mode === "bulan" ? BULAN[bln.getMonth()] + " " + bln.getFullYear() : geser === 0 ? "Minggu ini" : k.dateLabel(hari[0].tgl) + " sampai " + k.dateLabel(hari[6].tgl);
  var daftar = [];
  hari.forEach(function(h){ h.sesi.forEach(function(x){ daftar.push({ h: h, x: x }); }); });
  var akhir = data.sesi.filter(function(x){ return x.bangun; }).sort(function(p, q){ return q.bangun - p.bangun; })[0];

  /* jam bundar 24 jam: 00 di atas, busurnya menunjukkan kapan tidur, bukan hanya berapa lama */
  var busur = s ? { a: s.mulai, b: kini } : akhir ? { a: akhir.mulai, b: akhir.bangun } : null;
  var lingkar = "";
  if (busur) {
    var d = new Date(busur.a), sudut = (d.getHours() + d.getMinutes() / 60) * 15, panjang = Math.min(1, (busur.b - busur.a) / (24 * JAM)) * 678.584;
    lingkar = '<circle class="wk-ring-fg" cx="120" cy="120" r="108" transform="rotate(' + sudut.toFixed(1) + ' 120 120)" style="stroke-dasharray:' + Math.max(1, panjang).toFixed(1) + ' 678.584"/>';
  }
  var bulat = function(aksi, id, nama, ikon){ return '<button type="button" class="wk-round" data-td="' + aksi + '" data-id="' + id + '" title="' + nama + '" aria-label="' + nama + '">' + ikon + '</button>'; };
  var kosong = '<span class="wk-round wk-ghost" aria-hidden="true"></span>';

  var panggung = '<section class="wk-stage">' +
    '<div class="wk-top"><h3>' + k.dateLabel(kini) + '</h3></div>' +
    '<div class="wk-ring wk-td-dial"><div class="wk-ticks" aria-hidden="true"></div>' +
    '<svg viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="wkg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#19c6cc"/><stop offset="1" stop-color="#1f6fb2"/></linearGradient></defs><circle class="wk-ring-bg" cx="120" cy="120" r="108"/>' + lingkar + '</svg>' +
    '<div class="wk-center"><i class="j00">00</i><i class="j06">06</i><i class="j12">12</i><i class="j18">18</i>' +
    '<div class="wk-time">' + k.hhmm(kini) + '</div><div class="wk-phase">' + (s ? "Tidur " + lama(kini - s.mulai) : "Terjaga") + '</div></div></div>' +
    '<div class="wk-zone"><div class="wk-hint">' + (s ? "Mulai " + k.hhmm(s.mulai) + ", " + k.dateLabel(s.mulai)
      : akhir ? "Terakhir " + k.hhmm(akhir.mulai) + " sampai " + k.hhmm(akhir.bangun) : "") + '</div></div>' +
    '<div class="wk-ctrl">' + (s ? bulat("hapus", s.id, "Batalkan", k.ICON_DEL) : kosong) +
    '<button type="button" class="wk-main" data-td="' + (s ? "bangun" : "tidur") + '">' + (s ? "Bangun" : "Tidur") + '</button>' +
    (s ? bulat("edit", s.id, "Ubah jam mulai", k.ICON_EDIT) : kosong) + '</div>' +
    '<button type="button" class="wk-link" data-td="baru">Catat manual</button>' +
    '</section>';

  var pilih = [["minggu", "Minggu"], ["bulan", "Bulan"]].map(function(m){ return '<button type="button" data-td="mode" data-m="' + m[0] + '" class="' + (mode === m[0] ? "on" : "") + '">' + m[1] + '</button>'; }).join("");
  var samping = '<aside class="wk-side">' +
    '<section class="wk-sec">' +
    '<div class="wk-td-atas"><button type="button" class="wk-icon" data-td="geser" data-n="-1" aria-label="Sebelumnya">&lsaquo;</button>' +
    '<h3>' + judul + '</h3>' +
    '<button type="button" class="wk-icon" data-td="geser" data-n="1" aria-label="Berikutnya"' + (geser >= 0 ? " disabled" : "") + '>&rsaquo;</button></div>' +
    '<div class="wk-td-angka"><b>' + (r ? lama(r) : "0j") + '</b><span>rata-rata' + (banding ? ", " + banding : "") + '</span></div>' +
    grafik(hari) +
    '<div class="wk-td-bawah"><div class="wk-seg-c">' + pilih + '</div>' +
    '<label class="wk-td-target-in">Target <input type="number" class="wk-field" id="tdTarget" min="3" max="12" step="0.5" value="' + data.target + '"> jam</label></div>' +
    '</section>' +
    '<section class="wk-sec wk-sec-grow"><div class="wk-sessions">' +
    (daftar.length ? daftar.reverse().map(function(d){
      var tombol = function(aksi, nama, ikon){ return '<button type="button" class="wk-icon" data-td="' + aksi + '" data-id="' + d.x.id + '" title="' + nama + '" aria-label="' + nama + '">' + ikon + '</button>'; };
      return '<div class="wk-td-sesi"><span class="wk-td-hari">' + d.h.nama + (mode === "bulan" ? " " + new Date(d.h.tgl).getDate() : "") + '</span><span class="wk-num wk-name">' + k.hhmm(d.x.mulai) + ' sampai ' + k.hhmm(d.x.bangun) + '</span><span class="wk-td-lama">' + lama(d.x.bangun - d.x.mulai) + '</span>' +
        tombol("edit", "Ubah", k.ICON_EDIT) + tombol("hapus", "Hapus", k.ICON_DEL) + '</div>';
    }).join("") : '<div class="wk-empty"><p>Belum ada catatan.</p></div>') +
    '</div></section></aside>';

  return '<div class="wk-jam" id="wkTidur">' + panggung + samping + '</div>';
}
function segar(){ var el = document.getElementById("wkTidur"); if (el) el.outerHTML = html(); }

/* jam mulai dan jam bangun diisi tangan, untuk yang lupa menekan tombol */
function formulir(x, isiBangun, pesan){
  var k = kit(), kini = Date.now();
  var masukan = function(t){ return k.toDateInput(t) + "T" + k.hhmm(t); };
  var o = k.modal("tdForm",
    '<form id="tdIsi" novalidate><div class="wk-modal-h"><h3>' + (x ? "Ubah jam tidur" : "Catat tidur") + '</h3>' + k.X_BTN + '</div>' +
    '<div class="wk-modal-b">' +
    '<div class="wk-fld"><label for="tdMulai">Mulai tidur</label><input type="datetime-local" class="wk-field" id="tdMulai" value="' + masukan(x ? x.mulai : kini - 7 * JAM) + '"></div>' +
    (x && !x.bangun && !isiBangun ? "" : '<div class="wk-fld"><label for="tdBangun">Bangun</label><input type="datetime-local" class="wk-field" id="tdBangun" value="' + masukan((x && x.bangun) || isiBangun || kini) + '"></div>') +
    '<div class="wk-err" id="tdSalah">' + (pesan || "") + '</div></div>' +
    '<div class="wk-modal-f"><button type="button" class="wk-btn" data-close>Batal</button><button type="submit" class="wk-btn wk-btn-pri">Simpan</button></div></form>');
  o.querySelector("#tdIsi").onsubmit = function(e){
    e.preventDefault();
    var a = new Date(o.querySelector("#tdMulai").value).getTime();
    var inB = o.querySelector("#tdBangun"), b = inB ? new Date(inB.value).getTime() : null;
    var salah = !a || (inB && !b) ? "Isi jamnya dulu" : a > Date.now() || b > Date.now() ? "Jam tidak boleh di masa depan" : b && b <= a ? "Jam bangun harus setelah mulai tidur" : b && b - a > 24 * JAM ? "Lebih dari 24 jam, cek lagi tanggalnya" : "";
    var tabrak = !salah && data.sesi.find(function(y){ return (!x || y.id !== x.id) && a < (y.bangun || Date.now()) && (b || Date.now()) > y.mulai; });
    if (tabrak) salah = "Bertabrakan dengan catatan " + k.dateLabel(tabrak.mulai) + " " + k.hhmm(tabrak.mulai) + (tabrak.bangun ? " sampai " + k.hhmm(tabrak.bangun) : "");
    if (salah) { o.querySelector("#tdSalah").textContent = salah; return; }
    if (x) { x.mulai = a; x.bangun = b; } else data.sesi.push({ id: k.uid(), mulai: a, bangun: b });
    simpan(); k.closeModal("tdForm"); segar();
  };
}

document.addEventListener("click", function(e){
  var b = e.target.closest("[data-td]"); if (!b) return;
  var a = b.dataset.td, s = jalan(), x = data.sesi.find(function(y){ return y.id === b.dataset.id; });
  if (a === "tidur" && !s) { data.sesi.push({ id: kit().uid(), mulai: Date.now(), bangun: null }); simpan(); }
  else if (a === "bangun" && s) {
    /* terlalu lama berarti mungkin lupa menekan: tanya jam bangunnya, jangan dicatat mentah */
    if (Date.now() - s.mulai > LUPA * JAM) return formulir(s, Date.now(), "Sudah lebih dari " + LUPA + " jam. Betulkan jam bangunnya.");
    s.bangun = Date.now(); geser = 0; simpan(); orin.ui.toast("Tidur " + lama(s.bangun - s.mulai) + " tercatat");
  }
  else if (a === "baru") return formulir(null);
  else if (a === "edit" && x) return formulir(x);
  else if (a === "hapus" && x) {
    data.sesi = data.sesi.filter(function(y){ return y !== x; }); simpan();
    kit().undoToast("Catatan tidur dihapus", function(){ data.sesi.push(x); simpan(); segar(); });
  }
  else if (a === "geser") geser = Math.min(0, geser + Number(b.dataset.n));
  else if (a === "mode") { mode = b.dataset.m; geser = 0; }
  segar();
});
document.addEventListener("change", function(e){
  if (e.target.id === "tdGanti") { data.ganti = Number(e.target.value); simpan(); return; }
  if (e.target.id !== "tdTarget") return;
  var v = Number(e.target.value);
  if (v >= 3 && v <= 12) { data.target = v; simpan(); }
  segar();
});

window.Tidur = {
  muat: function(){ return orin.data.baca(KUNCI).then(function(v){ if (v && Array.isArray(v.sesi)) data = { sesi: v.sesi, target: v.target || 7, ganti: v.ganti >= 0 ? v.ganti : 5 }; }, function(){}); },
  berjalan: function(){ return !!jalan(); },
  html: html,
  pengaturan: function(){
    var pilih = "";
    for (var j = 0; j <= 12; j++) pilih += '<option value="' + j + '"' + (j === data.ganti ? " selected" : "") + '>' + (j < 10 ? "0" : "") + j + ':00</option>';
    return '<h3>Tidur</h3><div class="wk-set"><label for="tdGanti">Hari tidur berganti jam</label><select class="wk-field wk-td-ganti" id="tdGanti">' + pilih + '</select></div>';
  }
};
})();
