/* Jembatan modul Waktu ke Orin. Kode Jam dan Progres (waktu.js) berasal dari tracker.js bawaan Orin dan memakai
   localStorage, window.WB, dan window.desktop secara langsung. Di sini ketiganya diganti pengganti yang bicara lewat pintu orin:
   - localStorage: salinan di memori yang dimuat dari data lama Orin (izin mewarisi) dan ditulis balik lewat orin.warisan
   - WB: pembantu tampilan kecil (toast, esc, pad)
   - desktop: notifikasi, deteksi laptop tidak dipakai, jendela mini timer lewat orin.sistem
   Setelah itu waktu.js dimuat apa adanya. */
(function(){
"use strict";
var KUNCI = ["workbench.subjects.v1", "workbench.sessions.v1", "workbench.tags.v1", "workbench.focus.v1", "workbench.pomodoro.v1", "workbench.countdown.v1", "workbench.alarms.v1", "workbench.day.v1"];
var KUNCI_SESI = "workbench.sessions.v1";
var cache = {}, sesiDikenal = null, tundaKabar = 0;
var ada = function(o, k){ return Object.prototype.hasOwnProperty.call(o, k); };

/* ---------- kabar ke modul lain ---------- */
function kabarkan(){
  clearTimeout(tundaKabar);
  tundaKabar = setTimeout(function(){ orin.peristiwa.umumkan("jam.berubah", { at: Date.now() }).catch(function(){}); }, 250);
}
function periksaSesiBaru(teks){
  var daftar; try { daftar = JSON.parse(teks || "[]"); } catch (e) { return; }
  if (!Array.isArray(daftar)) return;
  if (sesiDikenal) daftar.filter(function(x){ return x && !sesiDikenal[x.id]; }).slice(0, 5).forEach(function(x){
    orin.peristiwa.umumkan("jam.sesi-selesai", { untuk: x.subjectId ? "subjek:" + x.subjectId : "", menit: Math.round((x.dur || 0) / 60000), sumber: x.source || "" }).catch(function(){});
  });
  sesiDikenal = {}; daftar.forEach(function(x){ if (x && x.id) sesiDikenal[x.id] = 1; });
}

/* ---------- pengganti localStorage ---------- */
function pasangPenyimpanan(){
  var shim = {
    getItem: function(k){ return ada(cache, k) ? cache[k] : null; },
    setItem: function(k, v){
      if (KUNCI.indexOf(k) < 0) return;
      v = String(v); cache[k] = v;
      orin.warisan.tulis(k, v).catch(function(e){ orin.ui.toast("Gagal menyimpan: " + e.message, true); });
      if (k === KUNCI_SESI) periksaSesiBaru(v);
      kabarkan();
    },
    removeItem: function(k){ if (KUNCI.indexOf(k) < 0) return; cache[k] = ""; orin.warisan.tulis(k, "").catch(function(){}); kabarkan(); },
    key: function(i){ return KUNCI[i] || null; },
    get length(){ return KUNCI.length; }
  };
  Object.defineProperty(window, "localStorage", { configurable: true, get: function(){ return shim; } });
}

/* ---------- pengganti WB dan desktop ---------- */
function pasangPembantu(){
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var pad = function(n){ return String(n).padStart(2, "0"); };
  function toast(msg, red){
    var el = document.createElement("div"); el.className = "toast" + (red ? " red" : ""); el.textContent = msg;
    document.getElementById("toasts").appendChild(el);
    setTimeout(function(){ el.style.opacity = "0"; el.style.transition = ".3s"; setTimeout(function(){ el.remove(); }, 300); }, 3200);
  }
  window.desktop = {
    notify: function(t, b){ orin.sistem.panggil("notify", t, b).catch(function(){}); },
    sendState: function(s){ orin.sistem.panggil("sendState", s).catch(function(){}); },
    getIdle: function(){ return orin.sistem.panggil("getIdle"); },
    focusMain: function(){ orin.pindah("waktu").catch(function(){}); orin.sistem.panggil("focusMain").catch(function(){}); },
    miniOpen: function(){ orin.sistem.panggil("miniOpen").catch(function(){}); },
    onCmd: function(cb){ orin.sistem.saatPerintah(cb); }
  };
  window.WB = {
    esc: esc, pad: pad, toast: toast,
    notify: function(t, b){ window.desktop.notify(t, b); },
    setNav: function(){}, all: function(){ return []; }, active: function(){ return []; }, render: function(){},
    store: { tasks: new Map() },
    toLocalInput: function(d){ return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); },
    absTime: function(){ return ""; },
    openTaskModal: function(){ toast("Tugas dibuka dari menu Jadwal"); }
  };
}

/* ---------- rute dalam modul: Jam dan Progres ---------- */
var sakelar = null;
function pasangSakelar(){
  sakelar = document.createElement("nav"); sakelar.className = "wk-pages";
  var main = document.querySelector(".main"); main.insertBefore(sakelar, main.firstChild);
  sakelar.onclick = function(e){ var b = e.target.closest("[data-v]"); if (b) location.hash = b.dataset.v; };
}
function rute(){
  var v = (location.hash || "").slice(1).split("/")[0];
  if (v !== "jam" && v !== "progres") { location.replace("#jam"); return; }
  document.querySelectorAll(".view").forEach(function(el){ el.classList.toggle("active", el.id === "v-" + v); });
  document.body.dataset.page = v;
  if (!sakelar) pasangSakelar();
  sakelar.innerHTML = [["jam", "Jam"], ["progres", "Progres"]].map(function(x){ return '<button type="button" data-v="' + x[0] + '" class="' + (x[0] === v ? "on" : "") + '">' + x[1] + "</button>"; }).join("");
  if (window.WBT) window.WBT.onRoute(v);
}

/* ---------- layanan untuk modul lain ---------- */
function pasangLayanan(){
  var ref = function(s){ return { ref: "subjek:" + s.id, id: s.id, nama: s.name, warna: s.color, tag: s.tags || [] }; };
  orin.layanan.sediakan("jam", {
    tambahSesi: function(subjectId, start, end, dur, source){
      var a = window.WBT.addSession(subjectId || null, start, end, dur, source || "modul");
      rute(); return a;
    },
    aktif: function(){ return { fokus: window.WBT.focusActive(), pomo: window.WBT.pomoState() }; }
  });
  orin.layanan.sediakan("subjek", {
    daftar: function(){ return window.WBT.subjects().map(ref); },
    tambah: function(nama, tag){ var n = window.WBT.addSubject(nama, tag); return n ? ref(n) : null; },
    ambil: function(id){ var s = window.WBT.subjById(id); return s ? ref(s) : null; },
    cari: function(q){ q = String(q || "").toLowerCase(); return window.WBT.subjects().filter(function(s){ return s.name.toLowerCase().indexOf(q) >= 0; }).map(ref); }
  });
}

/* ---------- mulai ---------- */
var terakhirMenit = Date.now();
function detak(){
  if (!window.WBT) return;
  window.WBT.tick();
  if (Date.now() - terakhirMenit > 30000) { terakhirMenit = Date.now(); window.WBT.minute(); }
}
Promise.all(KUNCI.map(function(k){ return orin.warisan.baca(k).then(function(v){ cache[k] = v; }, function(){ cache[k] = null; }); }).concat(window.Tidur.muat())).then(function(){
  try { periksaSesiBaru(cache[KUNCI_SESI]); } catch (e) {}
  pasangPenyimpanan(); pasangPembantu();
  if (!/^#(jam|progres)/.test(location.hash)) location.hash = "#jam";
  var s = document.createElement("script"); s.src = "waktu.js";
  s.onload = function(){
    rute(); window.addEventListener("hashchange", rute);
    pasangLayanan();
    orin.saatDetak(detak); setInterval(detak, 1000);
    orin.siap();
  };
  s.onerror = function(){ document.body.textContent = "waktu.js gagal dimuat"; };
  document.body.appendChild(s);
});
})();
