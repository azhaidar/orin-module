/* SDK modul Orin. Muat dari halaman modul:  <script src="_orin/orin.js"></script>  dan  <link rel="stylesheet" href="_orin/orin.css">
   Di dalam Orin, semua permintaan lewat "pintu orin" (postMessage ke Orin). Di luar Orin (mode uji di browser biasa)
   SDK memakai localStorage browser, jadi teman yang mengembangkan modul tidak butuh Orin maupun data pemiliknya.

   orin.data.baca(kunci) / tulis(kunci, nilai) / hapus(kunci) / semua()      data milik modul ini saja
   orin.berkas.simpan(base64, "webp"|"png"|"jpg"|"pdf")                     mengembalikan alamat berkas
   orin.notifikasi(judul, isi)
   orin.tab.atur([{ id, nama, ikon: ["d jalur svg", ...] }], idAktif)          tab tampil di baris judul Orin
   orin.tab.saatDipilih(fungsi(id))

   Sambungan antarmodul (kontrak 1). Semua nama harus ditulis di manifest.json:
   orin.layanan.sediakan(nama, { metode(...) })       modul ini menyediakan layanan   (manifest: menyediakan)
   orin.layanan.ada(nama)                              Promise<boolean>, ada modul yang menyediakannya
   orin.layanan.panggil(nama, metode, ...args)         Promise; galat "layanan-tidak-ada:nama" bila tidak ada   (manifest: memakai)
   orin.layanan.pakai(nama)                            Promise<objek|null>; objek.metode(...) sama dengan panggil
   orin.peristiwa.umumkan(nama, isi) / dengar(nama, fn(isi, dari))                         (manifest: mengumumkan / mendengar)
   orin.titik.isi(titik, fn(konteks) -> blok|[blok]) / saatAksi(titik, fn(aksi, konteks))  (manifest: titik.mengisi)
   orin.titik.ambil(titik, konteks) / aksi(titik, dari, aksi, konteks) / saatBerubah(titik, fn)  (manifest: titik.membuka)
   orin.titik.perbarui(titik)                          kabari bahwa isi titik berubah
   orin.ref.catat("orang:k3x9a", "Budi") / lepas(ref) / saya()   catat tunjukan ke isi modul lain; nama cadangan selalu ikut
   orin.ref.urai(ref)                                  { jenis, id } atau null
   orin.warisan.baca(kunci) / tulis(kunci, teks)       data lama Orin yang disetujui pemilik (manifest: mewarisi)
   orin.tema.ambil() / saatBerubah(fn)                 'terang' atau 'gelap' sesuai Orin; atribut data-tema pada <html> diatur otomatis, cukup tulis CSS [data-tema=gelap]
   orin.ai.status() / minta(jenis, { teks, gambar })    AI Gemini lewat kunci milik Orin (izin 'ai:<jenis>'; jenis bawaan Orin: bahasa, kosakata, resep, lomba, struk)
   orin.berkas.simpan(b64, ext) / hapus("_berkas/nama")  berkas milik modul; alamat dipakai langsung sebagai src gambar. Gambar lama Orin: "_media/nama" (izin 'media:lama')
   orin.ui.toast(teks, buruk) / konfirmasi({ judul, isi, ya, tidak }) -> Promise<boolean> / urungkan(teks, fn)   pembantu tampilan, butuh _orin/orin.css
   orin.sistem.panggil(nama, ...args) / saatPerintah(fn(cmd))   getIdle, sendState, focusMain, miniOpen, notify; perintah dari tray (izin 'sistem:jam')
   orin.saatDetak(fn)                                  detak 2 kali per detik dari Orin walau jendela tersembunyi (izin 'detak')
   orin.pindah(idModul)                                buka halaman modul lain
   orin.siap()                                         Promise, halaman sudah dimuat dan Orin tahu modul ini siap
   orin.saatModulBerubah(fn)                           dipanggil saat ada modul dipasang atau dilepas

   Blok untuk titik sambung: { judul, nilai, ikon:[d..], baris:[{teks, nilai, ref, aksi}], tombol:[{teks, aksi}], aksi }.
   Mode uji (di luar Orin): semua di atas jalan di dalam halaman itu sendiri, jadi layanan palsu cukup ditulis dengan layanan.sediakan. */
(function(){
  /* mode uji: simpan penyimpanan asli sebelum modul memasang penggantinya sendiri */
  var LS_ASLI = null; try { LS_ASLI = window.localStorage; } catch (e) {}
  "use strict";
  var diOrin = window.parent !== window && location.protocol === "orinmod:";
  var n = 0, tunggu = {}, pendengar = [];
  var detakF = [], cmdF = [], penyedia = {}, dengarP = {}, isiT = {}, aksiT = {}, berubahT = {}, berubahModul = [];
  function ada(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
  function jawab(n, hasil, galat){ try { window.parent.postMessage({ orin: 1, jenis: "jawab", n: n, hasil: hasil, galat: galat }, "*"); } catch (err) {} }
  function jalankan(fn, n){ Promise.resolve().then(fn).then(function(r){ jawab(n, r === undefined ? null : r); }, function(err){ jawab(n, undefined, String(err && err.message || err)); }); }
  var temaNow = "terang", temaF = [];
  function aturTema(t){ t = t === "gelap" ? "gelap" : "terang"; var beda = t !== temaNow; temaNow = t; document.documentElement.dataset.tema = t; if (beda) temaF.forEach(function(f){ try { f(t); } catch (err) { console.error(err); } }); }
  function tangani(d){
    switch (d.acara) {
      case "tab": pendengar.forEach(function(f){ try { f(d.id); } catch (err) { console.error(err); } }); return;
      case "panggil": { var p = ada(penyedia, d.layanan) ? penyedia[d.layanan] : null;
        if (!p || !ada(p, d.metode) || typeof p[d.metode] !== "function") return jawab(d.n, undefined, "metode '" + d.metode + "' tidak ada pada layanan " + d.layanan);
        return jalankan(function(){ return p[d.metode].apply(p, d.args || []); }, d.n); }
      case "peristiwa": (dengarP[d.nama] || []).forEach(function(f){ try { f(d.isi, d.dari); } catch (err) { console.error(err); } }); return;
      case "titik": if (!ada(isiT, d.titik)) return jawab(d.n, []); return jalankan(function(){ return isiT[d.titik](d.konteks || {}); }, d.n);
      case "titik-aksi": if (!ada(aksiT, d.titik)) return jawab(d.n, null); return jalankan(function(){ return aksiT[d.titik](d.aksi, d.konteks || {}, d.dari); }, d.n);
      case "titik-berubah": (berubahT[d.titik] || []).forEach(function(f){ try { f(); } catch (err) { console.error(err); } }); return;
      case "detak": detakF.forEach(function(f){ try { f(); } catch (err) { console.error(err); } }); return;
      case "sistem-cmd": cmdF.forEach(function(f){ try { f(d.cmd); } catch (err) { console.error(err); } }); return;
      case "tema": aturTema(d.tema); return;
      case "modul-berubah": berubahModul.forEach(function(f){ try { f(); } catch (err) { console.error(err); } }); return;
    }
  }
  window.addEventListener("message", function(e){
    if (e.source !== window.parent) return;
    var d = e.data; if (!d || d.orin !== 1) return;
    if (d.acara) return tangani(d);
    var t = tunggu[d.n]; if (!t) return; delete tunggu[d.n];
    if (d.galat) t[1](new Error(d.galat)); else t[0](d.hasil);
  });
  var siapOk, siapJanji = new Promise(function(ok){ siapOk = ok; });
  function tandaiSiap(){ if (diOrin) { try { window.parent.postMessage({ orin: 1, jenis: "siap" }, "*"); } catch (err) {} } siapOk(true); }
  document.documentElement.dataset.tema = temaNow;
  setTimeout(function(){ minta("tema.ambil", {}).then(aturTema, function(){}); }, 0);
  if (document.readyState === "complete") setTimeout(tandaiSiap, 0); else window.addEventListener("load", tandaiSiap);
  function minta(jenis, isi){
    if (diOrin) return new Promise(function(ok, no){ var id = ++n; tunggu[id] = [ok, no]; window.parent.postMessage({ orin: 1, n: id, jenis: jenis, isi: isi }, "*"); });
    try { return Promise.resolve(uji(jenis, isi)); } catch (e) { return Promise.reject(e); }
  }

  /* ---------- mode uji ---------- */
  var KUNCI = "orin-uji:" + location.pathname.replace(/[^/]*$/, "");
  function muat(){ try { return JSON.parse(localStorage.getItem(KUNCI) || "{}") || {}; } catch (e) { return {}; } }
  function simpan(o){ localStorage.setItem(KUNCI, JSON.stringify(o)); }
  var tabUji = null;
  function gambarTabUji(isi){
    if (!tabUji) { tabUji = document.createElement("nav"); tabUji.className = "o-tabs o-tabs-uji"; document.body.prepend(tabUji);
      tabUji.addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b) return; isi.aktif = b.dataset.id; gambarTabUji(isi); pendengar.forEach(function(f){ f(b.dataset.id); }); }); }
    tabUji.innerHTML = (isi.tabs || []).map(function(t){ return '<button type="button" data-id="' + t.id + '" class="' + (t.id === isi.aktif ? "on" : "") + '" title="' + t.nama + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (t.ikon || []).map(function(d){ return '<path d="' + d + '"/>'; }).join("") + "</svg></button>"; }).join("");
  }
  function uji(jenis, isi){
    var o = muat();
    switch (jenis) {
      case "data.baca": return Object.prototype.hasOwnProperty.call(o, isi.k) ? o[isi.k] : null;
      case "data.tulis": o[isi.k] = isi.v; simpan(o); return true;
      case "data.hapus": delete o[isi.k]; simpan(o); return true;
      case "data.semua": return o;
      case "berkas.simpan": return "data:" + (isi.ext === "pdf" ? "application/pdf" : "image/" + (isi.ext === "jpg" ? "jpeg" : isi.ext)) + ";base64," + isi.b64;
      case "notifikasi": console.log("[notifikasi]", isi.judul, isi.isi); return true;
      case "buka": if (/^https?:\/\//i.test(isi.target)) window.open(isi.target, "_blank"); else alert("Mode uji: di Orin ini membuka berkas " + isi.target); return true;
      case "pilihBerkas": alert("Mode uji: pemilihan berkas hanya di aplikasi Orin."); return null;
      case "tab.atur": gambarTabUji(isi); return true;
      case "layanan.ada": return ada(penyedia, isi.nama);
      case "layanan.panggil": {
        if (!ada(penyedia, isi.nama)) throw new Error("layanan-tidak-ada:" + isi.nama);
        var p = penyedia[isi.nama];
        if (!ada(p, isi.metode) || typeof p[isi.metode] !== "function") throw new Error("metode '" + isi.metode + "' tidak ada pada layanan " + isi.nama);
        return Promise.resolve(p[isi.metode].apply(p, isi.args || []));
      }
      case "peristiwa.umumkan": setTimeout(function(){ (dengarP[isi.nama] || []).forEach(function(f){ try { f(isi.isi, "uji"); } catch (err) { console.error(err); } }); }, 0); return true;
      case "titik.ambil": { var h = ada(isiT, isi.titik) ? Promise.resolve(isiT[isi.titik](isi.konteks || {})) : Promise.resolve([]);
        return h.then(function(r){ return (Array.isArray(r) ? r : [r]).filter(Boolean).map(function(b){ return Object.assign({ dari: "uji" }, b); }); }); }
      case "titik.aksi": return ada(aksiT, isi.titik) ? Promise.resolve(aksiT[isi.titik](isi.aksi, isi.konteks || {}, "uji")) : null;
      case "titik.perbarui": (berubahT[isi.titik] || []).forEach(function(f){ try { f(); } catch (err) { console.error(err); } }); return true;
      case "ref.catat": { if (!urai(isi.ref)) throw new Error("ref tidak sah: " + isi.ref); var r = o["ref:" + isi.ref] = { ref: isi.ref, nama: String(isi.nama || ""), ada: false }; simpan(o); return true; }
      case "ref.lepas": delete o["ref:" + isi.ref]; simpan(o); return true;
      case "ref.saya": return Object.keys(o).filter(function(k){ return k.indexOf("ref:") === 0; }).map(function(k){ return o[k]; });
      case "warisan.baca": return LS_ASLI.getItem(isi.k);
      case "warisan.tulis": LS_ASLI.setItem(isi.k, isi.v); return true;
      case "pindah": alert("Mode uji: di Orin ini membuka modul " + isi.id); return true;
      case "sistem.panggil": return isi.nama === "getIdle" ? 0 : true;
      case "tema.ambil": return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "gelap" : "terang";
      case "ai.status": return { ada: false };
      case "ai.minta": throw new Error("Mode uji: AI hanya tersedia di aplikasi Orin");
      case "berkas.hapus": return true;
    }
    throw new Error("permintaan tidak dikenal: " + jenis);
  }
  if (!diOrin) document.documentElement.classList.add("o-uji");

  /* ---------- pembantu tampilan di dalam halaman modul ---------- */
  function el(tag, kelas, teks){ var e = document.createElement(tag); if (kelas) e.className = kelas; if (teks != null) e.textContent = teks; return e; }
  function wadahToast(){ var w = document.querySelector(".o-toasts"); if (!w) { w = el("div", "o-toasts"); w.setAttribute("aria-live", "polite"); document.body.appendChild(w); } return w; }
  var ui = {
    toast: function(teks, buruk){ var t = el("div", "o-toast" + (buruk ? " buruk" : ""), String(teks)); wadahToast().appendChild(t); setTimeout(function(){ t.remove(); }, 4200); return t; },
    urungkan: function(teks, fn){
      var t = el("div", "o-toast"), b = el("button", "o-tombol", "Urungkan"); t.appendChild(el("span", "", String(teks))); t.appendChild(b);
      var u = setTimeout(function(){ t.remove(); }, 6000);
      b.addEventListener("click", function(){ clearTimeout(u); t.remove(); try { fn(); } catch (err) { console.error(err); } });
      wadahToast().appendChild(t); return t;
    },
    konfirmasi: function(o){
      o = o || {};
      return new Promise(function(selesai){
        var lat = el("div", "o-lapisan"), k = el("div", "o-dialog"), ya = el("button", "o-tombol utama", o.ya || "Ya"), tidak = el("button", "o-tombol", o.tidak || "Batal");
        k.setAttribute("role", "dialog"); k.setAttribute("aria-modal", "true");
        k.appendChild(el("b", "", String(o.judul || "Yakin?"))); if (o.isi) k.appendChild(el("p", "o-redup", String(o.isi)));
        var baris = el("div", "o-dialog-aksi"); baris.appendChild(tidak); baris.appendChild(ya); k.appendChild(baris); lat.appendChild(k); document.body.appendChild(lat);
        function tutup(v){ document.removeEventListener("keydown", tombolKeyboard, true); lat.remove(); selesai(v); }
        function tombolKeyboard(e){ if (e.key === "Escape") { e.preventDefault(); tutup(false); } }
        document.addEventListener("keydown", tombolKeyboard, true);
        ya.addEventListener("click", function(){ tutup(true); }); tidak.addEventListener("click", function(){ tutup(false); });
        lat.addEventListener("mousedown", function(e){ if (e.target === lat) tutup(false); });
        ya.focus();
      });
    }
  };

  function urai(ref){ var m = /^([a-z][a-z0-9-]{1,30}):([A-Za-z0-9_-]{1,64})$/.exec(String(ref || "")); return m ? { jenis: m[1], id: m[2] } : null; }

  window.orin = {
    diOrin: diOrin,
    data: {
      baca: function(k){ return minta("data.baca", { k: k }); },
      tulis: function(k, v){ return minta("data.tulis", { k: k, v: v }); },
      hapus: function(k){ return minta("data.hapus", { k: k }); },
      semua: function(){ return minta("data.semua", {}); }
    },
    berkas: {
      simpan: function(b64, ext){ return minta("berkas.simpan", { b64: b64, ext: ext }); },
      hapus: function(alamat){ return minta("berkas.hapus", { alamat: alamat }); }
    },
    ai: {
      status: function(){ return minta("ai.status", {}); },
      minta: function(jenis, isi){ isi = isi || {}; return minta("ai.minta", { jenis: jenis, teks: isi.teks, gambar: isi.gambar }); }
    },
    ui: ui,
    siap: function(){ return siapJanji; },
    tema: {
      ambil: function(){ return temaNow; },
      saatBerubah: function(f){ if (typeof f === "function") temaF.push(f); }
    },
    layananAda: function(nama){ return minta("layanan.ada", { nama: nama }); },
    layanan: {
      sediakan: function(nama, objek){ penyedia[nama] = objek; return true; },
      ada: function(nama){ return minta("layanan.ada", { nama: nama }); },
      panggil: function(nama, metode){ return minta("layanan.panggil", { nama: nama, metode: metode, args: Array.prototype.slice.call(arguments, 2) }); },
      pakai: function(nama){
        return minta("layanan.ada", { nama: nama }).then(function(ok){
          if (!ok) return null;
          return new Proxy({}, { get: function(_, m){ if (typeof m !== "string" || m === "then") return undefined; return function(){ return minta("layanan.panggil", { nama: nama, metode: m, args: Array.prototype.slice.call(arguments) }); }; } });
        });
      }
    },
    peristiwa: {
      umumkan: function(nama, isi){ return minta("peristiwa.umumkan", { nama: nama, isi: isi }); },
      dengar: function(nama, fn){ (dengarP[nama] = dengarP[nama] || []).push(fn); }
    },
    titik: {
      isi: function(titik, fn){ isiT[titik] = fn; },
      saatAksi: function(titik, fn){ aksiT[titik] = fn; },
      saatBerubah: function(titik, fn){ (berubahT[titik] = berubahT[titik] || []).push(fn); },
      ambil: function(titik, konteks){ return minta("titik.ambil", { titik: titik, konteks: konteks || {} }); },
      aksi: function(titik, dari, aksi, konteks){ return minta("titik.aksi", { titik: titik, dari: dari, aksi: aksi, konteks: konteks || {} }); },
      perbarui: function(titik){ return minta("titik.perbarui", { titik: titik }); }
    },
    ref: {
      catat: function(ref, nama){ return minta("ref.catat", { ref: ref, nama: nama }); },
      lepas: function(ref){ return minta("ref.lepas", { ref: ref }); },
      saya: function(){ return minta("ref.saya", {}); },
      urai: urai
    },
    warisan: {
      baca: function(k){ return minta("warisan.baca", { k: k }); },
      tulis: function(k, v){ return minta("warisan.tulis", { k: k, v: v }); }
    },
    sistem: {
      panggil: function(nama){ return minta("sistem.panggil", { nama: nama, args: Array.prototype.slice.call(arguments, 1) }); },
      saatPerintah: function(fn){ cmdF.push(fn); }
    },
    saatDetak: function(fn){ detakF.push(fn); },
    pindah: function(id){ return minta("pindah", { id: id }); },
    saatModulBerubah: function(fn){ berubahModul.push(fn); },
    buka: function(target){ return minta("buka", { target: target }); },
    pilihBerkas: function(){ return minta("pilihBerkas", {}); },
    notifikasi: function(judul, isi){ return minta("notifikasi", { judul: judul, isi: isi }); },
    tab: {
      atur: function(tabs, aktif){ return minta("tab.atur", { tabs: tabs, aktif: aktif }); },
      saatDipilih: function(f){ pendengar.push(f); }
    }
  };
})();
