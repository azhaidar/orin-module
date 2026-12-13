/* =====================================================================
   Workbench: Tracker (Fokus + Subjek) dan Kalender
   Data disimpan di localStorage (di desktop: %APPDATA%\Workbench).
   ===================================================================== */
(() => {
"use strict";
const WB = window.WB;
if (!WB) return;
const { esc, pad, toast, notify } = WB;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
const DN  = ["Sen","Sel","Rab","Kam","Jum","Sab","Min"];               // Monday first
const DNF = ["Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
const MON  = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const MONF = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const COLORS = ["#ef5f5f","#f0b44c","#3fb6a8","#6aa7ff","#b18cff","#5ec27a","#ff8fb1","#9aa5b1"];
const NOSUB_COLOR = "#9aa5b1";

/* ---------- time helpers ---------- */
const now = () => Date.now();
const dow = t => (new Date(t).getDay() + 6) % 7;                 // 0 = Senin
const dayStart = t => { const d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const weekStart = t => addDays(dayStart(t), -dow(t));
const monthStart = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
const nextMonth = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(); };
const sameDay = (a, b) => dayStart(a) === dayStart(b);
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const dateLabel = t => { const d = new Date(t); return DN[dow(t)] + ", " + d.getDate() + " " + MON[d.getMonth()]; };
const dateLong = t => { const d = new Date(t); return DNF[dow(t)] + ", " + d.getDate() + " " + MONF[d.getMonth()] + " " + d.getFullYear(); };
const toDateInput = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate()); };
function fmtDur(ms){
  const m = Math.round(Math.max(0, ms) / MIN), h = Math.floor(m / 60), r = m % 60;
  if (!h) return r + "m";
  if (h >= 1000) return h.toLocaleString("id-ID") + " jam";
  return r ? h + "j " + r + "m" : h + "j";
}
function fmtClock(ms){
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600);
  return pad(h) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60);
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hoursText = h => String(Math.round(h * 10) / 10).replace(".", ",");

/* ---------- storage ---------- */
const K = { subjects:"workbench.subjects.v1", sessions:"workbench.sessions.v1", tags:"workbench.tags.v1", focus:"workbench.focus.v1", oldPomo:"workbench.pomodoro.v1" };
const load = (k, def) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : def; } catch (e) { return def; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("Gagal menyimpan data", true); } };

let subjects = load(K.subjects, []);
/* materi per subjek: buang entri rusak, lengkapi kolom */
subjects.forEach(s0 => { if (s0 && s0.topics !== undefined) s0.topics = (Array.isArray(s0.topics) ? s0.topics : []).filter(x => x && typeof x === "object" && typeof x.t === "string" && x.t.trim()).map(x => ({ id: typeof x.id === "string" && x.id ? x.id : "t" + Math.random().toString(36).slice(2, 10), t: x.t.slice(0, 120), note: typeof x.note === "string" ? x.note.slice(0, 3000) : "", done: !!x.done, at: Number(x.at) || 0 })); });
let sessions = load(K.sessions, []);
let tags = load(K.tags, ["Bahasa","Embedded","Control","Agama"]);
const saveSubjects = () => save(K.subjects, subjects);
const saveSessions = () => { sessions.sort((a, b) => a.start - b.start); save(K.sessions, sessions); };
const saveTags = () => save(K.tags, tags);
const subjById = id => subjects.find(s => s.id === id) || null;

/* ---------- penyerahan ke modul Waktu ----------
   Bila modul Waktu terpasang (menimpa menu jam dan progres), mesin fokus, timer, alarm, dan pencatatan di berkas ini berhenti.
   Berkas ini hanya membaca data terbaru dari penyimpanan untuk Beranda dan Bahasa; semua tulisan lewat modul. */
let diserahkan = false;
function muatUlangDariPenyimpanan(){
  subjects = load(K.subjects, []); sessions = load(K.sessions, []); tags = load(K.tags, tags);
  const baru = load(K.focus, null); if (baru && typeof baru === "object") f = Object.assign({}, f, baru);
}

/* ---------- subject math ---------- */
const nDays = s => s.days.filter(Boolean).length;
function perDayMs(s){
  const n = nDays(s); if (!n) return 0;
  if (s.period === "harian") return s.hours * HOUR;
  if (s.period === "mingguan") return s.hours * HOUR / n;
  return s.hours * HOUR / (n * 52 / 12);
}
const isSched = (s, t) => !!s.days[dow(t)];
function periodRange(s, t){
  if (s.period === "harian") { const a = dayStart(t); return [a, addDays(a, 1)]; }
  if (s.period === "mingguan") { const a = weekStart(t); return [a, addDays(a, 7)]; }
  return [monthStart(t), nextMonth(t)];
}
const periodName = p => p === "harian" ? "Harian" : p === "mingguan" ? "Mingguan" : "Bulanan";
const unitName = p => p === "harian" ? "jam per hari" : p === "mingguan" ? "jam per minggu" : "jam per bulan";
function spent(subjectId, from, to){
  let t = 0;
  for (const x of sessions) if (x.subjectId === subjectId && x.start >= from && x.start < to) t += x.dur;
  if (f.status !== "idle" && f.phase === "focus" && (f.subjectId || null) === subjectId && f.segStart >= from && f.segStart < to) t += activeMs();
  return t;
}
function spentAll(from, to){
  let t = 0;
  for (const x of sessions) if (x.start >= from && x.start < to) t += x.dur;
  if (f.status !== "idle" && f.phase === "focus" && f.segStart >= from && f.segStart < to) t += activeMs();
  return t;
}
function dayStatus(s, t){
  if (!isSched(s, t)) return null;
  const a = dayStart(t), today = dayStart(now());
  if (a < dayStart(s.createdAt || 0)) return null;
  const sp = spent(s.id, a, addDays(a, 1));
  if (sp >= perDayMs(s) - 30e3) return "met";
  if (a < today) return "missed";
  if (a === today) return "progress";
  return "planned";
}
function streak(s){
  let n = 0, t = dayStart(now());
  const created = dayStart(s.createdAt || 0);
  for (let i = 0; i < 800 && t >= created; i++, t = addDays(t, -1)) {
    const st = dayStatus(s, t);
    if (st === null) continue;
    if (st === "met") { n++; continue; }
    if (st === "progress") continue;
    break;
  }
  return n;
}
/* ---------- target hasil: jumlah karya (konten, video, soal) di samping jam ---------- */
const hasOut = s => !!(s && s.outUnit);
const outCount = (s, from, to) => (s.outs || []).reduce((a, o) => a + (o.t >= from && o.t < to ? (o.n || 1) : 0), 0);
const periodWord = p => p === "harian" ? "per hari" : p === "mingguan" ? "per minggu" : "per bulan";
function outPer(s){
  /* jam per hasil, dihitung sejak hasil pertama dicatat */
  const os = s.outs || []; if (!os.length) return 0;
  const from = dayStart(Math.min(...os.map(o => o.t))), n = outCount(s, from, Infinity);
  return n ? spent(s.id, from, Infinity) / n : 0;
}
function addOut(id, d){
  const s = subjById(id); if (!s) return;
  s.outs = s.outs || [];
  const [pa, pb] = periodRange(s, now());
  if (d > 0) { const o = { id: uid(), t: now(), n: 1 }; s.outs.push(o); saveSubjects(); refresh(true);
    const c = outCount(s, pa, pb);
    undoToast(`+1 ${s.outUnit}, ${c}${s.outTarget ? " dari " + s.outTarget : ""} ${periodWord(s.period).replace("per ", "")} ini`, () => { s.outs = s.outs.filter(x => x.id !== o.id); saveSubjects(); refresh(true); });
  } else {
    const inP = s.outs.filter(o => o.t >= pa && o.t < pb).sort((a, b) => b.t - a.t)[0];
    if (!inP) return toast(`Belum ada ${s.outUnit} di periode ini`);
    s.outs = s.outs.filter(o => o.id !== inP.id); saveSubjects(); refresh(true);
    undoToast(`1 ${s.outUnit} dihapus`, () => { s.outs.push(inP); saveSubjects(); refresh(true); });
  }
}

/* ---------- target jangka panjang (contoh 10.000 jam) ---------- */
const LEVELS = [[0.01,"Mulai"],[0.10,"Dasar"],[0.25,"Terampil"],[0.50,"Mahir"],[0.75,"Ahli"],[1,"Master"]];
const totalHours = s => (Number(s.startHours) || 0) + spent(s.id, 0, Infinity) / HOUR;
const fmtNum = n => Math.round(n).toLocaleString("id-ID");
function longInfo(s){
  const goal = Number(s.longGoal) || 0; if (!goal) return null;
  const tot = totalHours(s);
  let level = "Belum mulai", next = null;
  for (const [fr, name] of LEVELS) { if (tot >= goal * fr) level = name; else { next = { at: goal * fr, name }; break; } }
  /* jam per hari, rata-rata 30 hari terakhir; subjek yang lebih baru dihitung sejak mulai */
  const firstS = sessions.find(x => x.subjectId === s.id), from = dayStart(Math.min(s.createdAt || now(), firstS ? firstS.start : now()));
  const days = Math.max(1, Math.min(30, Math.round((dayStart(now()) - from) / DAY) + 1));
  const pace = spent(s.id, addDays(dayStart(now()), 1 - days), addDays(dayStart(now()), 1)) / HOUR / days;
  const remain = Math.max(0, goal - tot);
  const eta = pace > 0 ? addDays(now(), Math.ceil(remain / pace)) : null;
  const etaFast = remain > 0 ? addDays(now(), Math.ceil(remain / (pace + 0.5))) : null;
  return { goal, tot, level, next, pace, remain, eta, etaFast };
}
function yearsFrom(t){ const y = (t - now()) / (365.25 * DAY); return y < 1 ? Math.ceil(y * 12) + " bulan lagi" : (Math.round(y * 10) / 10).toString().replace(".", ",") + " tahun lagi"; }
function nextSchedDay(s){
  for (let i = 1; i <= 7; i++) { const t = addDays(dayStart(now()), i); if (isSched(s, t)) return t; }
  return null;
}

/* ---------- sessions ---------- */
function overlaps(start, end, ignoreId){
  return sessions.filter(x => x.id !== ignoreId && x.start < end && x.end > start);
}
/* Splits at midnight so a day never holds time from another day. */
function addSession(subjectId, start, end, dur, source, partId){
  if (dur < MIN) return 0;
  const total = Math.max(1, end - start);
  let s = start, added = 0;
  while (s < end) {
    const e = Math.min(end, addDays(dayStart(s), 1));
    const part = Math.round(dur * (e - s) / total);
    if (part >= 1000) { sessions.push(Object.assign({ id: uid(), subjectId: subjectId || null, start: s, end: e, dur: part, source }, partId ? { partId } : {})); added += part; }
    s = e;
  }
  saveSessions();
  return added;
}

/* ---------- undo ---------- */
function undoToast(msg, undo){
  const el = document.createElement("div");
  el.className = "toast";
  el.style.display = "flex"; el.style.alignItems = "center"; el.style.gap = "14px";
  el.innerHTML = `<span>${esc(msg)}</span><button class="link" style="font-size:13px">Urungkan</button>`;
  let done = false;
  el.querySelector("button").onclick = () => { if (done) return; done = true; undo(); el.remove(); toast("Dikembalikan"); };
  $("#toasts").appendChild(el);
  setTimeout(() => { el.style.transition = ".3s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, 7000);
}

/* =====================================================================
   FOCUS ENGINE: satu sesi aktif, Pomodoro atau Timer bebas
   ===================================================================== */
const oldPomo = load(K.oldPomo, null);
const defaultSettings = Object.assign({ focus: 25, short: 5, long: 15, every: 4, auto: true, sound: true }, (oldPomo && oldPomo.settings) || {});
let f = Object.assign({
  mode: "pomodoro", subjectId: "", partId: "", phase: "focus", status: "idle",
  segStart: 0, accum: 0, runStart: 0, round: 0, settings: defaultSettings
}, load(K.focus, {}));
f.settings = Object.assign({}, defaultSettings, f.settings || {});
if (f.subjectId && !subjById(f.subjectId)) f.subjectId = "";
const saveF = () => save(K.focus, f);

const phaseMs = p => Math.max(1, Number(f.settings[p === "focus" ? "focus" : p === "short" ? "short" : "long"]) || 1) * MIN;
function activeMs(){ return f.accum + (f.status === "running" ? now() - f.runStart : 0); }
function leftMs(){ return phaseMs(f.phase) - activeMs(); }
const PHASE = { focus: "Fokus", short: "Istirahat", long: "Istirahat panjang" };

let audioCtx = null;
function unlockAudio(){ try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {} }
function chime(){
  if (!f.settings.sound) return;
  unlockAudio(); if (!audioCtx) return;
  try {
    const c = audioCtx, t0 = c.currentTime;
    [[880,0],[1175,.18],[1568,.36],[1175,.9],[1568,1.08]].forEach(([fr, dt]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = fr;
      g.gain.setValueAtTime(0, t0 + dt); g.gain.linearRampToValueAtTime(.25, t0 + dt + .02); g.gain.exponentialRampToValueAtTime(.001, t0 + dt + .5);
      o.connect(g).connect(c.destination); o.start(t0 + dt); o.stop(t0 + dt + .55);
    });
  } catch (e) {}
}

/* Records the work done so far in the current focus block. */
function logWork(endAt){
  if (f.phase !== "focus" || f.status === "idle") return 0;
  const end = endAt || now();
  const act = endAt ? Math.min(activeMs(), phaseMs("focus")) : activeMs();
  const added = addSession(f.subjectId || null, f.segStart, end, act, f.mode === "pomodoro" ? "pomodoro" : "timer", f.partId || "");
  return added;
}
function resetBlock(){ f.accum = 0; f.segStart = 0; f.runStart = 0; }

const F = {
  start(){
    unlockAudio();
    if (f.status === "running") return;
    if (f.status === "idle") { resetBlock(); f.segStart = now(); }
    f.runStart = now(); f.beat = now(); f.status = "running"; saveF(); refresh();
  },
  pause(){
    if (f.status !== "running") return;
    f.accum += now() - f.runStart; f.status = "paused"; saveF(); refresh();
  },
  toggle(){ f.status === "running" ? F.pause() : F.start(); },
  /* Selesai: simpan waktu kerja, kembali ke awal */
  stop(){
    if (f.status === "idle") return;
    const added = logWork();
    f.status = "idle"; resetBlock();
    if (f.mode === "pomodoro") f.phase = "focus";
    saveF(); refresh(true);
    if (added) toast("Tercatat " + fmtDur(added) + (f.subjectId ? " untuk " + (subjById(f.subjectId) || {}).name : ""));
    else toast("Kurang dari 1 menit, tidak dicatat");
  },
  /* Pomodoro: lewati fase sekarang */
  skip(){
    if (f.mode !== "pomodoro") return;
    if (f.phase === "focus") { const added = logWork(); if (added) toast("Tercatat " + fmtDur(added)); }
    F.nextPhase(false);
  },
  nextPhase(completed){
    const was = f.phase;
    if (was === "focus") {
      if (completed) f.round++;
      const every = Math.max(2, Number(f.settings.every) || 4);
      f.phase = completed && f.round % every === 0 ? "long" : "short";
    } else {
      if (was === "long") f.round = 0;
      f.phase = "focus";
    }
    resetBlock();
    if (f.settings.auto && completed) { f.segStart = now(); f.runStart = now(); f.beat = now(); f.status = "running"; }
    else f.status = "idle";
    saveF(); refresh(true);
  },
  complete(){
    const endAt = f.runStart + (phaseMs(f.phase) - f.accum);
    if (f.phase === "focus") logWork(endAt);
    const msg = f.phase === "focus" ? "Sesi fokus selesai, waktunya istirahat" : "Istirahat selesai, ayo fokus lagi";
    chime(); toast(msg, f.phase === "focus"); notify("Pomodoro", msg);
    F.nextPhase(true);
  },
  setSubject(id, part){
    if ((f.subjectId || "") === (id || "") && (f.partId || "") === (part || "")) return;
    if (f.status !== "idle" && f.phase === "focus") {
      const added = logWork();
      if (added) toast("Tercatat " + fmtDur(added) + " untuk subjek sebelumnya");
      f.segStart = now(); f.accum = 0; if (f.status === "running") f.runStart = now();
    }
    f.subjectId = id || ""; f.partId = id && part ? part : ""; saveF(); refresh(true);
  },
  setMode(m){
    if (f.mode === m) return;
    if (f.status !== "idle") F.stop();
    f.mode = m; f.phase = "focus"; f.round = 0; f.status = "idle"; resetBlock(); saveF(); refresh(true);
  },
  tick(){
    const t = now(), prev = lastTickAt || Number(f.beat) || 0; lastTickAt = t;
    /* Jeda panjang antar tick = laptop tidur atau aplikasi tertutup. Waktu itu tidak boleh dihitung sebagai fokus,
       dan istirahat yang habis saat laptop tidur tidak boleh memulai fokus (dan musik) sendiri. */
    if (f.status === "running" && prev && t - prev > GAP_MS && gapHandle(prev, t - prev)) { paintLive(); return; }
    if (f.status === "running" && t - (Number(f.beat) || 0) > 30000) { f.beat = t; saveF(); }
    CD.tick(); alarmTick(); idleCheck();
    if (f.status === "running") {
      if (f.mode === "pomodoro" && leftMs() <= 0) { F.complete(); return; }
      if (f.mode === "timer" && activeMs() > 16 * HOUR) { F.pause(); toast("Timer sudah berjalan 16 jam dan dijeda. Cek apakah lupa dimatikan.", true); }
    }
    paintLive();
  }
};

/* =====================================================================
   UI STATE + ROUTING
   ===================================================================== */
const ui = { today: dayStart(Date.now()), jamTab: "pomodoro", progTab: "subjek", statRange: "minggu", statOff: 0, view: "", detail: null, detailWeek: 0, tagFilter: "", calMode: "bulan", calCursor: dayStart(now()), calSel: dayStart(now()) };
function currentView(){ return (location.hash || "").slice(1); }
function refresh(full){
  const v = currentView();
  if (v === "jam" && full) renderFokus();
  if (v === "progres") renderSubjek();
  if (v === "kalender") renderKalender();
  paintLive();
}

/* ---------- live bits (every tick) ---------- */
function liveInfo(){
  if (f.status === "idle" && cd.status !== "idle") {
    const l = cdLeft();
    return { s: null, color: "#6aa7ff", txt: fmtClock(l), frac: Math.min(1, l / Math.max(1, cd.total)), label: "Timer", cdMode: true };
  }
  const s = subjById(f.subjectId);
  const color = s ? s.color : (f.phase === "focus" ? "#3fb6a8" : "#6aa7ff");
  let txt, frac;
  if (f.mode === "pomodoro") { txt = fmtClock(leftMs()); frac = Math.min(1, Math.max(0, leftMs() / phaseMs(f.phase))); }
  else { txt = fmtClock(activeMs()); frac = 1; }
  const label = f.mode === "pomodoro" ? PHASE[f.phase] : "Timer";
  return { s, color, txt, frac, label };
}
/* 100 jam ke atas lebih dari 8 huruf: dibungkus lalu dikecilkan sebanding supaya lebarnya tetap */
function fitTime(el, txt){
  if (txt.length <= 8) return;
  const s = document.createElement("span"); s.textContent = txt; s.style.fontSize = (8 / txt.length) + "em";
  el.replaceChildren(s);
}
function paintLive(){
  if (diserahkan) return;
  const L = liveInfo();
  const t = $("#fkTime"); if (t) { t.textContent = L.txt; fitTime(t, L.txt); }
  const ring = $("#fkRing");
  if (ring) { const C = 2 * Math.PI * 108; ring.style.strokeDasharray = C; ring.style.strokeDashoffset = f.mode === "pomodoro" ? C * (1 - L.frac) : 0; ring.style.stroke = L.color; }
  const ph = $("#fkPhase"); if (ph) ph.textContent = f.status === "paused" ? "Dijeda" : f.mode === "pomodoro" ? PHASE[f.phase] : (f.status === "running" ? "Berjalan" : "Siap");
  const mb = $("#fkMain"); if (mb) mb.textContent = f.status === "running" ? "Jeda" : f.status === "paused" ? "Lanjutkan" : "Mulai";
  const chip = $("#navPomo");
  const active = f.status !== "idle" ? f.status : cd.status;
  if (chip) { chip.hidden = active === "idle"; chip.textContent = L.txt; chip.classList.toggle("paused", active === "paused"); }
  const ct = $("#cdTime"); if (ct && !ct.dataset.editing) { const l = cdLeft(); ct.textContent = fmtClock(l); const r = $("#cdRing"); if (r) { const C = 2 * Math.PI * 108; r.style.strokeDasharray = C; r.style.strokeDashoffset = C * (1 - Math.min(1, l / Math.max(1, cd.total))); } }
  const cm = $("#cdMain"); if (cm) cm.textContent = cd.status === "running" ? "Jeda" : cd.status === "paused" ? "Lanjutkan" : "Mulai";
  const hpT = $("#hpTime"); if (hpT) hpT.textContent = L.txt;
  const hpL = $("#hpLabel"); if (hpL) hpL.textContent = L.s ? L.s.name : (f.mode === "pomodoro" ? "Pomodoro" : "Stopwatch");
  const hpB = $("#hpBtn"); if (hpB) hpB.textContent = f.status === "running" ? "Jeda" : f.status === "paused" ? "Lanjutkan" : "Mulai fokus";
  try { document.title = active === "idle" ? "Orin" : L.txt + " " + (L.s ? L.s.name : L.label); } catch (e) {}
  if (window.desktop) { try { window.desktop.sendState({ txt: L.txt, label: L.label, frac: L.frac, status: L.cdMode ? cd.status : f.status, color: L.color, task: L.s ? L.s.name : "" }); } catch (e) {} }
}

/* =====================================================================
   VIEW: FOKUS
   ===================================================================== */
function todayTotals(){
  const a = dayStart(now()), b = addDays(a, 1), map = new Map();
  for (const x of sessions) if (x.start >= a && x.start < b) map.set(x.subjectId || "", (map.get(x.subjectId || "") || 0) + x.dur);
  return map;
}
function appTabs(items, active, attr){
  return `<div class="wk-tabs" role="tablist">${items.map(([k, l]) => `<button role="tab" aria-selected="${k === active}" class="${k === active ? "on" : ""}" data-${attr}="${k}">${l}</button>`).join("")}</div>`;
}
const WK_SVG = {
  chev: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  skip: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4l10 8-10 8z"/><path d="M19 5v14"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  redo: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  mini: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="7" rx="1" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
};
/* Panggung pewaktu bersama Pomodoro, Stopwatch, dan Timer: ring, zona, tombol, dan tautan selalu di tempat yang sama.
   Yang berganti hanya isi bagian atas (pilih subjek atau nama timer), tengah ring, dan zona di bawah ring. */
function stageHtml(o){
  return `<section class="wk-stage">
    <div class="wk-top">${o.top}</div>
    <div class="wk-ring">
      <div class="wk-ticks" aria-hidden="true"></div>
      <svg viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="wkg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#19c6cc"/><stop offset="1" stop-color="#1f6fb2"/></linearGradient></defs><circle class="wk-ring-bg" cx="120" cy="120" r="108"/><circle class="wk-ring-fg" id="${o.ringId}" cx="120" cy="120" r="108"/></svg>
      <div class="wk-center">${o.center}</div>
    </div>
    <div class="wk-zone">${o.zone}</div>
    <div class="wk-ctrl">${o.left}<button class="wk-main" id="${o.mainId}" data-${o.mainAttr}>Mulai</button>${o.right}</div>
    <button class="wk-link" data-fk="mini">${WK_SVG.mini}Mini timer</button>
  </section>`;
}
const wkEmpty = (icon, txt) => `<div class="wk-empty"><span class="wk-empty-i">${icon}</span><p>${txt}</p></div>`;
WK_SVG.clock = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>';
WK_SVG.bell = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/></svg>';
WK_SVG.glass = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3v3a4 4 0 0 0 8 0V3M8 21v-3a4 4 0 0 1 8 0v3"/></svg>';
const WK_PAL = ["#19a7b0", "#5b8def", "#e08a3c", "#d9628b", "#6bbf59", "#8b6fd6"];
const wkGhost = `<span class="wk-round wk-ghost" aria-hidden="true"></span>`;
function renderFokus(){
  const el = $("#v-jam"); if (!el) return;
  const tab = ui.jamTab;
  const tabs = appTabs([["pomodoro", "Pomodoro"], ["stopwatch", "Stopwatch"], ["timer", "Timer"], ["tidur", "Tidur"], ["alarm", "Alarm"], ["pengaturan", "Pengaturan"]], tab, "jam-tab");
  if (tab === "tidur") { el.innerHTML = tabs + window.Tidur.html(); return; }
  if (tab === "alarm") { el.innerHTML = tabs + alarmHtml(); return; }
  if (tab === "pengaturan") { el.innerHTML = tabs + `<div class="wk-page">${settingsHtml()}</div>`; paintLive(); return; }
  if (tab === "timer") { el.innerHTML = tabs + `<div class="wk-jam">${timerHtml()}${timerSideHtml()}</div>`; paintLive(); return; }
  const pomo = f.mode === "pomodoro";
  const every = Math.max(2, Number(f.settings.every) || 4);
  const done = f.round % every || (f.round && f.phase === "long" ? every : 0);
  const cur = subjById(f.subjectId), curPart = cur && f.partId ? (cur.parts || []).find(p => p.id === f.partId) : null;
  const top = `<div class="wk-pick-wrap">
      <button class="wk-pick" data-fk-pick aria-haspopup="listbox" aria-expanded="false">
        ${cur ? `<span class="wk-dot" style="--c:${cur.color}"></span><span class="wk-pick-name">${esc(cur.name)}${curPart ? ` / ${esc(curPart.name)}` : ""}</span>` : `<span class="wk-pick-ph">Pilih subjek</span>`}${WK_SVG.chev}
      </button>
      ${cur ? `<button class="wk-icon" data-fk-subj="" title="Kosongkan subjek" aria-label="Kosongkan subjek">${WK_SVG.x}</button>` : ""}
      <div class="wk-pop" id="fkPop" hidden>
        <input class="wk-field" id="fkSearch" placeholder="Cari subjek" autocomplete="off" aria-label="Cari subjek">
        <div class="wk-pop-list" id="fkList" role="listbox"></div>
      </div>
    </div>`;
  const zone = pomo
    ? `<div class="wk-dots" aria-label="Sesi ${done} dari ${every}">${Array.from({ length: every }, (_, i) => `<span class="${i < done ? "on" : ""}"></span>`).join("")}</div><div class="wk-hint">Sesi ${done} dari ${every}</div>`
    : `<div class="wk-hint">Tanpa batas waktu</div>`;
  el.innerHTML = tabs + `<div class="wk-jam">${stageHtml({
    top, ringId: "fkRing", mainId: "fkMain", mainAttr: 'fk="toggle"',
    center: `<div class="wk-time" id="fkTime">00:00:00</div><div class="wk-phase" id="fkPhase"></div>`,
    zone,
    left: pomo ? `<button class="wk-round" data-fk="skip" title="Lewati fase ini" aria-label="Lewati fase">${WK_SVG.skip}</button>` : wkGhost,
    right: `<button class="wk-round" data-fk="stop" title="Selesai dan simpan" aria-label="Selesai dan simpan">${WK_SVG.stop}</button>`
  })}${sideHtml()}</div>`;
  paintLive();
}
/* jam belajar 7 hari terakhir, supaya panel tetap berisi walau hari ini belum ada sesi */
function tujuhHari(){
  const hari = Array.from({ length: 7 }, (_, i) => addDays(dayStart(now()), i - 6));
  const isi = hari.map(d => sessions.filter(x => dayStart(x.start) === d).reduce((p, x) => p + x.dur, 0));
  const puncak = Math.max(HOUR, ...isi);
  return `<section class="wk-sec"><div class="wk-sec-h"><h3>7 hari terakhir</h3><span class="wk-hint">${fmtDur(isi.reduce((p, x) => p + x, 0))}</span></div>
    <div class="wk-7">${hari.map((d, i) => `<div class="wk-7-kol${i === 6 ? " kini" : ""}" title="${dateLabel(d)}: ${fmtDur(isi[i])}"><span><i style="height:${isi[i] ? Math.max(6, isi[i] / puncak * 100).toFixed(1) : 0}%"></i></span><b>${DN[dow(d)]}</b></div>`).join("")}</div></section>`;
}
function sideHtml(){
  const a = dayStart(now()), b = addDays(a, 1);
  const todays = sessions.filter(x => x.start >= a && x.start < b).sort((x, y) => y.start - x.start);
  const totals = todayTotals();
  const totalAll = [...totals.values()].reduce((p, c) => p + c, 0);
  const maxT = Math.max(1, ...totals.values());
  return `<aside class="wk-side">
    <section class="wk-sec">
      <div class="wk-sec-h"><h3>Hari ini</h3><span class="wk-total">${fmtDur(totalAll)}</span></div>
      ${totals.size ? `<div class="wk-seg" aria-hidden="true">${[...totals.entries()].sort((x, y) => y[1] - x[1]).map(([id, ms]) => `<i style="--w:${ms};--c:${(subjById(id) || { color: NOSUB_COLOR }).color}"></i>`).join("")}</div>
      <div class="wk-legend">${[...totals.entries()].sort((x, y) => y[1] - x[1]).map(([id, ms]) => {
        const s = subjById(id) || { name: "Tanpa subjek", color: NOSUB_COLOR };
        return `<div class="wk-leg"><span class="wk-dot" style="--c:${s.color}"></span><span class="wk-name">${esc(s.name)}</span><span class="wk-num">${fmtDur(ms)}</span></div>`;
      }).join("")}</div>` : ""}
    </section>
    ${tujuhHari()}
    <section class="wk-sec wk-sec-grow">
      <div class="wk-sec-h"><h3>Sesi hari ini</h3></div>
      <div class="wk-sessions">${todays.length ? todays.map(x => sessRow(x, false)).join("") : wkEmpty(WK_SVG.clock, "Belum ada sesi.")}</div>
      <button class="wk-add" data-man-new="${toDateInput(now())}">${WK_SVG.plus}Catat manual</button>
    </section>
  </aside>`;
}
function settingsHtml(){
  const run = f.status !== "idle";
  const num = (key, min, max, unit) => `<span class="wk-set-in"><input class="wk-field wk-num-in" type="number" min="${min}" max="${max}" data-fset="${key}" value="${f.settings[key] || (key === "idleMin" ? 10 : "")}"><span>${unit}</span></span>`;
  const sw = (key, on, label) => `<button class="wk-switch ${on ? "on" : ""}" data-ftog="${key}" role="switch" aria-checked="${on}" aria-label="${label}"></button>`;
  return `<div class="wk-settings">
    ${run ? `<p class="wk-note">Timer tetap berjalan: <b class="wk-num" id="fkTime"></b></p>` : ""}
    <h3>Pomodoro</h3>
    <div class="wk-set"><span>Durasi fokus</span>${num("focus", 1, 180, "menit")}</div>
    <div class="wk-set"><span>Istirahat pendek</span>${num("short", 1, 60, "menit")}</div>
    <div class="wk-set"><span>Istirahat panjang</span>${num("long", 1, 90, "menit")}</div>
    <div class="wk-set"><span>Istirahat panjang setelah</span>${num("every", 2, 10, "sesi fokus")}</div>
    <div class="wk-set"><span>Lanjut otomatis ke sesi berikutnya</span>${sw("auto", f.settings.auto, "Lanjut otomatis")}</div>
    <h3>Umum</h3>
    <div class="wk-set"><span>Bunyi saat sesi selesai</span>${sw("sound", f.settings.sound, "Bunyi")}</div>
    ${window.desktop && window.desktop.getIdle ? `<div class="wk-set"><span>Jeda otomatis saat laptop tidak dipakai</span>${sw("idleOn", f.settings.idleOn !== false, "Jeda otomatis")}</div>
    <div class="wk-set"><span>Dianggap tidak dipakai setelah</span>${num("idleMin", 2, 120, "menit")}</div>` : ""}
    ${window.Tidur.pengaturan()}
  </div>`;
}
function renderPickList(q){
  const list = $("#fkList"); if (!list) return;
  const t = now(), qq = (q || "").trim().toLowerCase();
  let items = subjects.filter(s => !qq || s.name.toLowerCase().includes(qq) || (s.tags || []).some(x => x.toLowerCase().includes(qq)) || (s.parts || []).some(p => p.name.toLowerCase().includes(qq)));
  items.sort((a, b) => (isSched(b, t) - isSched(a, t)) || a.name.localeCompare(b.name, "id"));
  const LIMIT = 100, more = items.length - LIMIT;
  items = items.slice(0, LIMIT);
  const row = s => `<button class="wk-pop-item ${s.id === f.subjectId && !f.partId ? "on" : ""}" role="option" data-fk-subj="${esc(s.id)}"><span class="wk-dot" style="--c:${s.color}"></span><span class="wk-name">${esc(s.name)}</span>${isSched(s, t) ? `<span class="wk-tag">Hari ini</span>` : ""}</button>`
    + (s.parts || []).filter(p => !p.done).map(p => `<button class="wk-pop-item wk-pop-sub ${s.id === f.subjectId && f.partId === p.id ? "on" : ""}" role="option" data-fk-subj="${esc(s.id)}" data-fk-part="${esc(p.id)}"><span class="wk-name">${esc(p.name)}</span></button>`).join("");
  list.innerHTML = !subjects.length
    ? `<div class="wk-pop-empty">Belum ada subjek. Buat di Progres.</div>`
    : (items.length ? items.map(row).join("") + (more > 0 ? `<div class="wk-pop-empty">${more} subjek lain, ketik untuk mencari</div>` : "") : `<div class="wk-pop-empty">Tidak ditemukan.</div>`);
}
function openPicker(open){
  const pop = $("#fkPop"), btn = $("[data-fk-pick]"); if (!pop) return;
  pop.hidden = !open; if (btn) btn.setAttribute("aria-expanded", String(open));
  if (open) { $("#fkSearch").value = ""; renderPickList(""); setTimeout(() => $("#fkSearch").focus(), 10); }
}
document.addEventListener("input", e => { if (e.target.id === "fkSearch") renderPickList(e.target.value); });
document.addEventListener("keydown", e => {
  if (e.target.id !== "fkSearch") return;
  if (e.key === "Escape") { e.stopPropagation(); openPicker(false); }
  if (e.key === "Enter") { e.preventDefault(); const first = $("#fkList .wk-pop-item"); if (first) first.click(); }
}, true);
document.addEventListener("mousedown", e => { const pop = $("#fkPop"); if (pop && !pop.hidden && !e.target.closest(".wk-pick-wrap")) openPicker(false); });

const ICON_EDIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICON_DEL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
const SRC = { pomodoro: "Pomodoro", timer: "Stopwatch", manual: "Manual", flashcard: "Flashcard", bahasa: "Bahasa" };
function sessRow(x, withDate){
  const s = subjById(x.subjectId) || { name: "Tanpa subjek", color: NOSUB_COLOR };
  return `<div class="wk-sess" style="--c:${s.color}">
    ${withDate ? `<span class="wk-sess-date">${dateLabel(x.start)}</span>` : ""}
    <span class="wk-sess-time">${hhmm(x.start)}</span>
    ${withDate ? "" : `<span class="wk-dot" style="--c:${s.color}"></span><span class="wk-name">${esc(s.name)}</span>`}
    <span class="wk-num">${fmtDur(x.dur)}</span>
    ${withDate ? `<span class="wk-src">${SRC[x.source] || "Manual"}</span>` : ""}
    <span class="wk-acts"><button class="wk-icon" data-sess-edit="${esc(x.id)}" title="Edit sesi" aria-label="Edit sesi">${ICON_EDIT}</button><button class="wk-icon" data-sess-del="${esc(x.id)}" title="Hapus sesi" aria-label="Hapus sesi">${ICON_DEL}</button></span>
  </div>`;
}

/* =====================================================================
   VIEW: SUBJEK (daftar + detail)
   ===================================================================== */
function partSpent(sid, pid){ let t = 0; for (const x of sessions) if (x.subjectId === sid && x.partId === pid) t += x.dur; return t; }
const WK_CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const WK_PLAY = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
/* satu bagian: kotak centang "paham" berdiri sendiri, waktu hanya menjadi petunjuk (Waktu cukup bila target menit terpenuhi) */
function partHtml(s, p){
  const sp = partSpent(s.id, p.id), tg = (p.min || 0) * MIN;
  const enough = !p.done && tg > 0 && sp >= tg;
  return `<div class="wk-part ${p.done ? "done" : ""}" style="--c:${s.color}">
    <button class="wk-check ${p.done ? "on" : ""}" data-part-ck="${esc(s.id)}" data-part="${esc(p.id)}" role="checkbox" aria-checked="${!!p.done}" aria-label="Paham: ${esc(p.name)}">${p.done ? WK_CHECK : ""}</button>
    <span class="wk-name">${esc(p.name)}</span>
    ${enough ? `<span class="wk-tag wk-tag-warn" title="Target waktu terpenuhi, belum dicentang paham">Waktu cukup</span>` : ""}
    <span class="wk-num wk-part-t">${fmtDur(sp)}${tg ? ` / ${fmtDur(tg)}` : ""}</span>
    <button class="wk-play wk-play-s" data-sj-play="${esc(s.id)}" data-part-play="${esc(p.id)}" aria-label="Mulai fokus ${esc(p.name)}">${WK_PLAY}</button>
  </div>`;
}
function subjRowHtml(s){
  const t = now(), today = isSched(s, t);
  const [pa, pb] = periodRange(s, t);
  const pSpent = spent(s.id, pa, pb), pTarget = s.hours * HOUR;
  const dSpent = spent(s.id, dayStart(t), addDays(dayStart(t), 1)), dTarget = perDayMs(s);
  const sp = today ? dSpent : pSpent, tg = today ? dTarget : pTarget;
  const met = tg > 0 && sp >= tg - 30e3, surplus = sp - tg;
  const nx = nextSchedDay(s);
  const meta = today
    ? (s.period === "harian" ? `Harian, streak ${streak(s)} hari` : `${periodName(s.period)} ${fmtDur(pSpent)} dari ${fmtDur(pTarget)}`)
    : (s.period === "harian" ? "Hari ini libur" : (nx ? "Berikutnya " + DNF[dow(nx)] : "Belum ada jadwal"));
  const tagHtml = (s.tags || []).filter(x => tags.includes(x)).map(x => `<span class="wk-tag">${esc(x)}</span>`).join("");
  const parts = s.parts || [], doneN = parts.filter(p => p.done).length;
  return `<div class="wk-sj ${today ? "today" : ""}" style="--c:${s.color}">
    <div class="wk-sj-main" data-sj-open="${esc(s.id)}">
      <span class="wk-rail"></span>
      <div class="wk-sj-body">
        <div class="wk-sj-name"><span class="wk-name">${esc(s.name)}</span>${parts.length ? `<span class="wk-count ${doneN === parts.length ? "all" : ""}" title="Bagian yang sudah dipahami">${doneN}/${parts.length}</span>` : ""}</div>
        <div class="wk-sj-meta">${s.kind === "rutin" ? `<span class="wk-tag">Rutin</span>` : ""}${tagHtml}<span>${meta}</span>${s.longGoal ? `<span class="wk-num">${fmtNum(totalHours(s))} dari ${fmtNum(s.longGoal)} jam</span>` : ""}</div>
      </div>
      <div class="wk-sj-right">
        <div class="wk-sj-time">${met ? `<span class="wk-ok">${WK_CHECK}${surplus >= MIN ? "+" + fmtDur(surplus) : ""}</span>` : ""}<b class="wk-num">${fmtDur(sp)}</b><span> dari ${fmtDur(tg)}</span></div>
        <div class="wk-bar"><i style="--w:${Math.min(100, sp / Math.max(1, tg) * 100)}%;--c:${met ? "#2f9e5a" : s.color}"></i></div>
      </div>
      ${hasOut(s) ? `<button class="wk-chip" data-out-add="${esc(s.id)}" title="Tambah 1 ${esc(s.outUnit)}" aria-label="Tambah 1 ${esc(s.outUnit)}">+1</button>` : ""}
      <button class="wk-play" data-sj-play="${esc(s.id)}" aria-label="Mulai fokus ${esc(s.name)}">${WK_PLAY}</button>
    </div>
    ${parts.length ? `<div class="wk-parts">${parts.map(p => partHtml(s, p)).join("")}</div>` : ""}
  </div>`;
}
const progTabs = () => appTabs([["subjek", "Subjek"], ["statistik", "Statistik"]], ui.progTab, "prog-tab");
function renderSubjek(){
  const el = $("#v-progres"); if (!el) return;
  el.classList.toggle("legacy", ui.progTab === "statistik" || !!(ui.detail && subjById(ui.detail)));
  if (ui.progTab === "statistik") return renderStats();
  if (ui.detail && subjById(ui.detail)) return renderDetail(subjById(ui.detail));
  ui.detail = null;
  if (WB.setNav && currentView() === "progres") WB.setNav([{ label: "Progres" }]);
  const list = subjects.filter(s => !ui.tagFilter || (s.tags || []).includes(ui.tagFilter));
  const todayL = list.filter(s => isSched(s, now())), other = list.filter(s => !isSched(s, now()));
  const chips = [`<button class="wk-chip ${!ui.tagFilter ? "on" : ""}" data-tagf="">Semua</button>`]
    .concat(tags.map(t => `<button class="wk-chip ${ui.tagFilter === t ? "on" : ""}" data-tagf="${esc(t)}">${esc(t)}</button>`))
    .concat([`<button class="wk-chip wk-chip-ghost" data-tags-manage>Kelola tag</button>`]).join("");
  el.innerHTML = progTabs() + `
  <div class="wk-prog">
    <div class="wk-prog-h">
      <div class="wk-chips-row">${chips}</div>
      <button class="wk-btn wk-btn-pri" data-sj-new>${WK_SVG.plus}Subjek baru</button>
    </div>
    ${!subjects.length ? wkEmpty(WK_SVG.clock, "Belum ada subjek. Buat yang pertama, misalnya Bahasa Jepang atau STM32, lalu atur hari dan targetnya.") : ""}
    ${subjects.length && !list.length ? wkEmpty(WK_SVG.clock, "Tidak ada subjek dengan tag ini.") : ""}
    ${todayL.length ? `<h3 class="wk-grp wk-grp-on">Hari ini</h3>` + todayL.map(subjRowHtml).join("") : ""}
    ${other.length ? `<h3 class="wk-grp">Tidak terjadwal hari ini</h3>` + other.map(subjRowHtml).join("") : ""}
  </div>`;
}
/* Grafik sejak awal: waktu terkumpul vs jalur target (target per hari jadwal, dihitung sejak subjek dibuat). */
function trendChart(s){
  const t = now(), today = dayStart(t), created = dayStart(s.createdAt || t);
  const firstS = sessions.find(x => x.subjectId === s.id);
  let start = Math.min(created, firstS ? dayStart(firstS.start) : today);
  start = Math.min(start, addDays(today, -1));
  const n = Math.round((today - start) / DAY) + 1;
  /* cumulative per day boundary: index i = end of day i */
  const per = perDayMs(s), cumT = [], cumA = [];
  let accT = 0;
  let accA = spent(s.id, 0, start);
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    if (d >= created && isSched(s, d)) accT += per;
    accA += spent(s.id, d, addDays(d, 1));
    cumT.push(accT); cumA.push(accA);
  }
  /* granularity: per hari sampai 2 bulan, per minggu sampai setahun, lalu per bulan */
  const idx = [];
  if (n <= 62) for (let i = 0; i < n; i++) idx.push(i);
  else if (n <= 400) { for (let i = n - 1; i >= 0; i -= 7) idx.unshift(i); if (idx[0] !== 0) idx.unshift(0); }
  else { let d = monthStart(today), list = [n - 1]; while (true) { d = monthStart(addDays(d, -1)); const i = Math.round((nextMonth(d) - start) / DAY) - 1; if (i <= 0) break; list.unshift(i); } list.unshift(0); idx.push(...list); }
  const W = 1000, X0 = 92, X1 = 975, Y0 = 200, Y1 = 26;
  const maxV = Math.max(cumT[n - 1], cumA[n - 1], HOUR) * 1.08;
  const x = i => X0 + (X1 - X0) * (n === 1 ? 1 : i / (n - 1)), y = v => Y0 - (Y0 - Y1) * v / maxV;
  const ptsA = idx.map(i => `${x(i).toFixed(1)},${y(cumA[i]).toFixed(1)}`), ptsT = idx.map(i => `${x(i).toFixed(1)},${y(cumT[i]).toFixed(1)}`);
  /* hari ini belum selesai: target hari ini dihitung sebatas yang sudah dikerjakan */
  const tT = n > 1 ? cumT[n - 1] - cumT[n - 2] : cumT[0], tA = n > 1 ? cumA[n - 1] - cumA[n - 2] : cumA[0];
  const gap = cumA[n - 1] - (cumT[n - 1] - tT + Math.min(tT, tA));
  const fmtD = d => { const dt = new Date(d); return n > 400 ? MON[dt.getMonth()] + " " + String(dt.getFullYear()).slice(2) : dt.getDate() + " " + MON[dt.getMonth()]; };
  const nl = Math.min(6, idx.length), lab = Array.from({ length: nl }, (_, k) => idx[Math.round(k * (idx.length - 1) / Math.max(1, nl - 1))]);
  const ticks = [0, maxV / 2 / 1.08, maxV / 1.08].map(v => `<line x1="${X0}" y1="${y(v)}" x2="${X1}" y2="${y(v)}" stroke="${v ? "#1a212b" : "#2d3744"}"/><text x="${X0 - 12}" y="${y(v) + 7}" fill="#8a96a6" font-size="21" text-anchor="end" font-family="JetBrains Mono,monospace">${v >= HOUR ? Math.round(v / HOUR) + "j" : Math.round(v / MIN) + "m"}</text>`).join("");
  const badge = !per ? `<span class="tk-tag">Tanpa target harian</span>` : Math.abs(gap) < MIN ? `<span class="tk-tag" style="color:#7fd896">Tepat di jalur</span>`
    : gap > 0 ? `<span class="tk-tag" style="color:#7fd896">Lebih cepat ${fmtDur(gap)}</span>` : `<span class="tk-tag" style="color:#f3c873">Tertinggal ${fmtDur(-gap)}</span>`;
  const svg = `<svg viewBox="0 0 ${W} 240" style="width:100%;height:auto;max-height:118px;margin-top:4px;font-family:Inter,sans-serif" role="img" aria-label="Waktu terkumpul ${fmtDur(cumA[n - 1])}, jalur target ${fmtDur(cumT[n - 1])}">
      ${ticks}
      <polygon points="${ptsA.join(" ")} ${x(idx[idx.length - 1]).toFixed(1)},${Y0} ${x(idx[0]).toFixed(1)},${Y0}" fill="${s.color}" fill-opacity=".22"/>
      <polyline points="${ptsA.join(" ")}" fill="none" stroke="${s.color}" stroke-width="4" stroke-linejoin="round"/>
      ${per ? `<polyline points="${ptsT.join(" ")}" fill="none" stroke="#f0b44c" stroke-width="3" stroke-dasharray="12 9" stroke-linejoin="round"/>` : ""}
      ${idx.length <= 62 ? idx.map(i => `<circle cx="${x(i).toFixed(1)}" cy="${y(cumA[i]).toFixed(1)}" r="${i === n - 1 ? 7 : 3.5}" fill="${s.color}"/>`).join("") : `<circle cx="${x(n - 1)}" cy="${y(cumA[n - 1])}" r="7" fill="${s.color}"/>`}
      ${lab.map((i, k) => `<text x="${x(i)}" y="232" fill="#8a96a6" font-size="21" text-anchor="${k === 0 ? "start" : k === lab.length - 1 ? "end" : "middle"}">${fmtD(addDays(start, i))}</text>`).join("")}
    </svg>
    <div class="dt-legend"><span><i style="height:3px;background:${s.color}"></i>Kamu</span>${per ? `<span><i style="height:0;border-top:2px dashed #f0b44c;border-radius:0"></i>Target</span>` : ""}</div>`;
  return { svg, badge };
}
function renderDetail(s){
  const el = $("#v-progres");
  if (WB.setNav && currentView() === "progres") WB.setNav([{ label: "Progres", act: () => { ui.detail = null; renderSubjek(); } }, { label: s.name }]);
  const t = now(), [pa, pb] = periodRange(s, t);
  const pSpent = spent(s.id, pa, pb), pTarget = s.hours * HOUR;
  const first = sessions.find(x => x.subjectId === s.id);
  const total = spent(s.id, 0, Infinity);
  const per = perDayMs(s);
  /* bar chart week */
  const ws = addDays(weekStart(t), ui.detailWeek * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const vals = days.map(d => spent(s.id, d, addDays(d, 1)));
  const scale = Math.max(per * 1.25, ...vals.map(v => v * 1.1), HOUR);
  const H = 84;
  const anySched = days.some(d => isSched(s, d));
  const cols = days.map((d, i) => {
    const v = vals[i], sch = isSched(s, d), st = dayStatus(s, d), isToday = sameDay(d, t);
    let col = s.color;
    if (sch) col = st === "met" ? "var(--green)" : st === "missed" ? "var(--amber)" : st === "progress" ? "var(--accent)" : s.color;
    else col = "var(--blue)";
    return `<div class="dt-col"><div class="dt-box ${sch ? "sched" : "off"} ${isToday ? "today" : ""}">${v > 0 ? `<div class="dt-b" style="height:${Math.max(3, v / scale * H)}px;background:${col}"></div>` : ""}</div><div class="dt-dl" style="color:${isToday ? "#7fd896" : sch ? "var(--text)" : "var(--muted)"}">${DN[i]}</div><div class="dt-dv">${v ? fmtDur(v) : "0m"}</div></div>`;
  }).join("");
  const we = addDays(ws, 6);
  /* cumulative chart for weekly / monthly */
  let cum = "", cumBadge = "", cumInner = "";
  if (s.period !== "harian") {
    const nd = Math.round((pb - pa) / DAY);
    const W = 1000, X0 = 90, X1 = 970, Y0 = 200, Y1 = 30;
    const maxV = Math.max(pTarget, pSpent) * 1.05 || HOUR;
    const x = i => X0 + (X1 - X0) * i / nd, y = v => Y0 - (Y0 - Y1) * v / maxV;
    let acc = 0, pts = [`${X0},${Y0}`];
    const todayIdx = Math.min(nd, Math.floor((dayStart(t) - pa) / DAY) + 1);
    for (let i = 0; i < todayIdx; i++) { const d = addDays(pa, i); acc += spent(s.id, d, addDays(d, 1)); pts.push(`${x(i + 1).toFixed(1)},${y(acc).toFixed(1)}`); }
    const last = pts[pts.length - 1].split(",");
    const behind = pTarget * todayIdx / nd - acc;
    const labels = s.period === "mingguan" ? DN.map((n, i) => `<text x="${(x(i) + x(i + 1)) / 2}" y="232" fill="#8a96a6" font-size="22" text-anchor="middle">${n}</text>`).join("")
      : [1, 8, 15, 22, nd].map(dn => `<text x="${x(dn - .5)}" y="232" fill="#8a96a6" font-size="22" text-anchor="middle">${dn}</text>`).join("");
    cumBadge = `<span class="tk-tag" style="color:${pSpent >= pTarget ? "#7fd896" : behind > 0 ? "#f3c873" : "#7fd896"}">${pSpent >= pTarget ? "Tercapai" + (pSpent - pTarget >= MIN ? ", lebih " + fmtDur(pSpent - pTarget) : "") : behind > MIN ? "Tertinggal " + fmtDur(behind) + " dari jalur" : "Sesuai jalur"}</span>`;
    cumInner = `<svg viewBox="0 0 ${W} 240" style="width:100%;height:auto;max-height:118px;margin-top:4px;font-family:Inter,sans-serif" role="img" aria-label="Progres kumulatif ${fmtDur(pSpent)} dari target ${fmtDur(pTarget)}">
        <line x1="${X0}" y1="${Y0}" x2="${X1}" y2="${Y0}" stroke="#2d3744"/>
        <line x1="${X0}" y1="${y(pTarget)}" x2="${X1}" y2="${y(pTarget)}" stroke="#1a212b"/>
        <text x="${X0 - 12}" y="${Y0 + 4}" fill="#8a96a6" font-size="22" text-anchor="end" font-family="JetBrains Mono,monospace">0</text>
        <text x="${X0 - 12}" y="${y(pTarget) + 4}" fill="#8a96a6" font-size="22" text-anchor="end" font-family="JetBrains Mono,monospace">${fmtDur(pTarget)}</text>
        <polygon points="${pts.join(" ")} ${last[0]},${Y0}" fill="${s.color}" fill-opacity=".2"/>
        <polyline points="${pts.join(" ")}" fill="none" stroke="${s.color}" stroke-width="4" stroke-linejoin="round"/>
        <line x1="${X0}" y1="${Y0}" x2="${X1}" y2="${y(pTarget)}" stroke="#f0b44c" stroke-width="3" stroke-dasharray="12 9"/>
        <circle cx="${last[0]}" cy="${last[1]}" r="8" fill="${s.color}"/>
        ${labels}
      </svg>
      <div class="dt-legend"><span><i style="height:3px;background:${s.color}"></i>Kamu</span><span><i style="height:0;border-top:2px dashed #f0b44c;border-radius:0"></i>Target</span></div>`;
  }
  const mode = ui.detailChart === "kum" && cumInner ? "kum" : "awal";
  const trend = mode === "awal" ? trendChart(s) : { svg: "", badge: "" };
  const hist = sessions.filter(x => x.subjectId === s.id).sort((a, b) => b.start - a.start);
  const tagHtml = (s.tags || []).filter(x => tags.includes(x)).map(x => `<span class="tk-tag">${esc(x)}</span>`).join("");
  el.innerHTML = progTabs() + `
  <div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap">
      <div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="tk-dot" style="width:12px;height:12px;background:${s.color}"></span>${isSched(s, t) ? `<span class="tk-tag" style="background:rgba(94,194,122,.16);border-color:transparent;color:#7fd896">Jadwal hari ini</span>` : ""}${tagHtml}<span class="tk-tag">${periodName(s.period)} ${hoursText(s.hours)} jam</span><span class="tk-tag">${s.days.every(Boolean) ? "Setiap hari" : DNF.filter((_, i) => s.days[i]).join(", ")}</span></div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-ghost" data-sj-edit="${esc(s.id)}">${ICON_EDIT.replace("<svg", '<svg style="width:15px;height:15px"')}Edit</button>
        <button class="btn btn-ghost" data-sj-del="${esc(s.id)}" style="color:var(--red)">${ICON_DEL.replace("<svg", '<svg style="width:15px;height:15px"')}Hapus</button>
        <button class="btn btn-primary" data-sj-play="${esc(s.id)}">Mulai fokus</button>
      </div>
    </div>
    <div class="dt-stats${hasOut(s) ? " four" : ""}">
      <div class="tk-card dt-stat"><div class="tk-muted" style="font-size:12px">${s.period === "harian" ? "Hari ini" : s.period === "mingguan" ? "Minggu ini" : "Bulan ini"}</div><div class="dt-v">${fmtDur(pSpent)} <small>dari ${fmtDur(pTarget)}</small></div><div class="tk-bar" style="margin-top:10px"><i style="width:${Math.min(100, pSpent / Math.max(1, pTarget) * 100)}%;background:var(--green)"></i></div></div>
      <div class="tk-card dt-stat"><div class="tk-muted" style="font-size:12px">Total</div><div class="dt-v">${fmtDur(total)}</div><div class="tk-muted" style="font-size:12px;margin-top:4px">${first ? "sejak " + new Date(first.start).getDate() + " " + MON[new Date(first.start).getMonth()] + " " + new Date(first.start).getFullYear() : "belum ada sesi"}</div></div>
      <div class="tk-card dt-stat"><div class="tk-muted" style="font-size:12px">Streak</div><div class="dt-v">${streak(s)} <small>jadwal beruntun</small></div></div>
      ${hasOut(s) ? outStat(s, pa, pb) : ""}
    </div>
    <div class="dt-grid"><div class="dt-left">
    <div class="tk-card tk-pad dt-card">
      <div class="dt-card-h">
        <div style="font-size:15px;font-weight:600">Waktu per hari</div>
        <div style="display:flex;gap:6px;align-items:center"><span class="tk-muted" style="font-size:12px">${new Date(ws).getDate()} ${MON[new Date(ws).getMonth()]} sampai ${new Date(we).getDate()} ${MON[new Date(we).getMonth()]}</span><button class="cal-nb" data-dw="-1" aria-label="Minggu sebelumnya">‹</button><button class="cal-nb" data-dw="0" aria-label="Minggu ini" style="width:auto;padding:0 10px;font-size:12px">Minggu ini</button><button class="cal-nb" data-dw="1" aria-label="Minggu berikutnya">›</button></div>
      </div>
      <div class="dt-chart">
        ${anySched && per ? `<div class="dt-target" style="top:${H - per / scale * H}px"></div>` : ""}
        ${cols}
      </div>
      <div class="dt-legend"><span><i style="background:var(--green)"></i>Tercapai</span><span><i style="background:var(--amber)"></i>Kurang</span><span><i style="background:var(--blue)"></i>Di luar jadwal</span>${per ? `<span><i style="height:0;border-top:2px dashed var(--amber);border-radius:0"></i>Target per jadwal ${fmtDur(per)}</span>` : ""}</div>
    </div>
    <div class="tk-card tk-pad dt-card">
      <div class="dt-card-h">
        ${cumInner ? `<div class="seg"><button data-dchart="awal" class="${mode !== "kum" ? "on" : ""}">Total waktu</button><button data-dchart="kum" class="${mode === "kum" ? "on" : ""}">${s.period === "mingguan" ? "Minggu ini" : "Bulan ini"}</button></div>` : `<div style="font-size:15px;font-weight:600">Total waktu</div>`}
        ${mode === "kum" ? cumBadge : trend.badge}
      </div>
      ${mode === "kum" ? cumInner : trend.svg}
    </div>
    </div><div class="dt-right">
    ${longCard(s)}
    ${topicsCard(s)}
    <div class="tk-card tk-pad dt-hist">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><div style="font-size:15px;font-weight:600">Riwayat</div><button class="btn btn-ghost" data-man-new="${toDateInput(now())}" data-man-subj="${esc(s.id)}">+ Catat manual</button></div>
      <div class="dt-hist-list">${hist.length ? hist.slice(0, 200).map(x => sessRow(x, true)).join("") : `<div class="tk-muted" style="font-size:13px;padding:8px 0">Belum ada sesi.</div>`}</div>
    </div>
    </div></div>
  </div>`;
}


/* ---------- materi per subjek: s.topics = [{id, t, note, done, at}] ---------- */
const CK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const topicsOf = s => Array.isArray(s.topics) ? s.topics : (s.topics = []);
function topicsCard(s){
  const T = Array.isArray(s.topics) ? s.topics : [], dn = T.filter(x => x.done).length;
  return `<div class="tk-card tk-pad tp-card">
    <div class="tp-h"><div style="font-size:15px;font-weight:600">Materi</div>${T.length ? `<span class="tk-muted" style="font-size:12px">${dn} dari ${T.length} selesai</span>` : ""}</div>
    ${T.length ? `<div class="tk-bar" style="margin:8px 0 4px"><i style="width:${dn / T.length * 100}%;background:${s.color}"></i></div>` : ""}
    <div class="tp-list">${T.length ? T.map(x => `<div class="tp-row ${x.done ? "done" : ""}"><button class="tp-ck" data-tp-tog="${esc(x.id)}" role="checkbox" aria-checked="${x.done ? "true" : "false"}" aria-label="Tandai selesai">${x.done ? CK_SVG : ""}</button><div class="tp-b" data-tp-edit="${esc(x.id)}" title="Buka detail"><div class="tp-t">${esc(x.t)}</div>${x.note ? `<div class="tp-n">${esc(x.note)}</div>` : ""}</div></div>`).join("")
      : `<div class="tk-muted" style="font-size:13px;padding:6px 0">Belum ada materi. Tambah apa yang perlu dipelajari di subjek ini.</div>`}</div>
    <div class="tp-add"><input class="field" id="tpIn" maxlength="120" placeholder="Tambah materi, tekan Enter" autocomplete="off" aria-label="Nama materi"><button class="btn btn-ghost" data-tp-add>Tambah</button></div>
  </div>`;
}
function addTopic(){
  const s = subjById(ui.detail), i = $("#tpIn"); if (!s || !i) return;
  const t = i.value.trim().slice(0, 120); if (!t) { i.focus(); return; }
  const T = topicsOf(s);
  if (T.some(x => x.t.toLowerCase() === t.toLowerCase())) { toast("Materi itu sudah ada", true); return; }
  T.push({ id: uid(), t, note: "", done: false, at: now() });
  saveSubjects(); renderSubjek();
  const n = $("#tpIn"); if (n) n.focus();
}
function toggleTopic(id){
  const s = subjById(ui.detail), x = s && topicsOf(s).find(y => y.id === id); if (!x) return;
  x.done = !x.done; saveSubjects(); renderSubjek();
}
function openTopicForm(id){
  const s = subjById(ui.detail); if (!s) return;
  const old = id ? topicsOf(s).find(y => y.id === id) : null; if (id && !old) return;
  const o = modal("tkTopic", `<form id="tpF" novalidate>
    <div class="modal-h"><h3>Materi ${esc(s.name)}</h3>${X_BTN}</div>
    <div class="modal-b">
      <div><label class="lbl" for="tpT">Materi</label><input class="field w100" id="tpT" maxlength="120" value="${esc(old ? old.t : "")}" autocomplete="off"><div class="err" id="tpErr">Nama materi wajib diisi.</div></div>
      <div><label class="lbl" for="tpN">Detail</label><textarea class="field w100" id="tpN" rows="7" maxlength="3000" spellcheck="false" placeholder="Apa saja yang dipelajari, sumber, catatan">${esc(old ? old.note : "")}</textarea></div>
    </div>
    <div class="modal-f">${old ? `<button type="button" class="btn btn-ghost" id="tpDel" style="color:var(--red);margin-right:auto">Hapus</button>` : ""}<button type="button" class="btn btn-ghost" data-close>Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>`);
  o.querySelector(".wk-modal").style.maxWidth = "520px";
  $("#tpF").onsubmit = ev => {
    ev.preventDefault();
    const t = $("#tpT").value.trim().slice(0, 120);
    $("#tpErr").style.display = t ? "none" : "block"; if (!t) return;
    const T = topicsOf(s);
    if (T.some(x => x !== old && x.t.toLowerCase() === t.toLowerCase())) { toast("Materi itu sudah ada", true); return; }
    const note = $("#tpN").value.trim().slice(0, 3000);
    if (old) { old.t = t; old.note = note; } else T.push({ id: uid(), t, note, done: false, at: now() });
    saveSubjects(); closeModal("tkTopic"); renderSubjek();
  };
  if (old) $("#tpDel").onclick = () => {
    const T = topicsOf(s), i = T.indexOf(old); if (i < 0) return;
    T.splice(i, 1); saveSubjects(); closeModal("tkTopic"); renderSubjek();
    undoToast("Materi dihapus", () => { T.splice(Math.min(i, T.length), 0, old); saveSubjects(); renderSubjek(); });
  };
  setTimeout(() => $("#tpT").focus(), 120);
}

function outStat(s, pa, pb){
  const c = outCount(s, pa, pb), tg = Number(s.outTarget) || 0, per = outPer(s);
  const lbl = s.period === "harian" ? "Hari ini" : s.period === "mingguan" ? "Minggu ini" : "Bulan ini";
  return `<div class="tk-card dt-stat dt-out">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="tk-muted dt-out-l" style="font-size:12px">${esc(s.outUnit[0].toUpperCase() + s.outUnit.slice(1))} ${lbl.toLowerCase()}</span>
      <span class="dt-out-b"><button class="icon-btn" data-out-sub="${esc(s.id)}" title="Kurangi 1" aria-label="Kurangi 1">−</button><button class="icon-btn" data-out-add="${esc(s.id)}" title="Tambah 1" aria-label="Tambah 1">+</button></span></div>
    <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><div class="dt-v">${c}${tg ? ` <small>dari ${tg}</small>` : ""}</div>${per >= MIN ? `<span class="tk-muted" style="font-size:12px;white-space:nowrap" title="Rata rata waktu untuk satu ${esc(s.outUnit)}, sejak ${esc(s.outUnit)} pertama dicatat">${fmtDur(per)} per ${esc(s.outUnit)}</span>` : ""}</div>
    ${tg ? `<div class="tk-bar" style="margin-top:10px"><i style="width:${Math.min(100, c / tg * 100)}%;background:${c >= tg ? "var(--green)" : s.color}"></i></div>` : ""}
  </div>`;
}
function longCard(s){
  const L = longInfo(s);
  if (!L) return `<div class="tk-card tk-pad" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div style="font-size:15px;font-weight:600">Target jangka panjang</div><button class="btn btn-ghost" data-sj-edit="${esc(s.id)}">Pasang target</button></div>`;
  const pct = Math.min(100, L.tot / L.goal * 100), done = L.tot >= L.goal, started = L.level !== "Belum mulai";
  const hrs = h => h < 10 ? (Math.round(h * 10) / 10).toString().replace(".", ",") : fmtNum(Math.floor(h));
  const marks = LEVELS.slice(1, -1).map(([fr]) => `<i style="left:${fr * 100}%;background:${L.tot >= L.goal * fr ? s.color : "#2d3744"}"></i>`).join("");
  const year = done ? "Tercapai" : L.eta ? String(new Date(L.eta).getFullYear()) : "Belum ada data";
  return `<div class="tk-card tk-pad lg-card">
    <div class="lg-h"><span class="tk-ph">Target ${fmtNum(L.goal)} jam</span><span class="lg-lv" style="color:${started ? s.color : "var(--muted)"}">${L.level}</span></div>
    <div class="lg-bar"><div class="tk-bar"><i style="width:${Math.max(pct, 0.6)}%;background:${s.color}"></i></div>${marks}</div>
    <div class="lg-stats">
      <div><span>Target</span><b>${fmtNum(L.goal)} jam</b></div>
      <div><span>Sekarang</span><b>${hrs(L.tot)} jam</b></div>
      <div><span>Tercapai</span><b ${L.eta && !done ? `title="Rata-rata ${fmtDur(L.pace * HOUR)} per hari, sekitar ${yearsFrom(L.eta)}"` : ""}>${year}</b></div>
    </div>
  </div>`;
}

/* =====================================================================
   MODALS: subjek, sesi manual, kelola tag, konfirmasi, backup
   ===================================================================== */
function modal(id, inner, cls){
  let o = document.getElementById(id);
  if (!o) { o = document.createElement("div"); o.className = "wk-ov"; o.id = id; document.body.appendChild(o); o.addEventListener("mousedown", e => { if (e.target === o) o.classList.remove("open"); }); }
  o.innerHTML = `<div class="wk-modal ${cls || ""}" role="dialog" aria-modal="true">${inner}</div>`;
  o.classList.add("open");
  o.querySelectorAll("[data-close]").forEach(b => b.onclick = () => o.classList.remove("open"));
  return o;
}
const closeModal = id => { const o = document.getElementById(id); if (o) o.classList.remove("open"); };
const X_BTN = `<button type="button" class="wk-icon" data-close aria-label="Tutup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;

function confirmBox(title, text, yesLabel, onYes){
  const o = modal("tkConfirm", `<div class="modal-h"><h3>${esc(title)}</h3></div><div class="modal-b"><p class="tk-muted">${esc(text)}</p></div><div class="modal-f"><button class="btn btn-ghost" data-close>Batal</button><button class="btn btn-danger" id="tkYes">${esc(yesLabel)}</button></div>`);
  o.querySelector(".wk-modal").style.maxWidth = "420px";
  $("#tkYes").onclick = () => { closeModal("tkConfirm"); onYes(); };
}

/* ----- Subject form (wide, two columns) ----- */
function openSubjectForm(s){
  const edit = !!s;
  const st = s ? JSON.parse(JSON.stringify(s)) : { id: uid(), name: "", color: COLORS[subjects.length % COLORS.length], tags: [], days: [true, true, true, true, true, false, false], period: "harian", hours: 1, createdAt: now(), parts: [] };
  if (!Array.isArray(st.parts)) st.parts = [];
  const o = modal("tkSubj", `
    <form id="sfForm" novalidate>
    <div class="wk-modal-h"><h3>${edit ? "Edit subjek" : "Subjek baru"}</h3>${X_BTN}</div>
    <div class="wk-modal-b">
      <div class="wk-fld"><label for="sfName">Nama</label><input class="wk-field" id="sfName" maxlength="60" placeholder="Contoh: Bahasa Jepang" value="${esc(st.name)}" autocomplete="off"><div class="wk-err" id="sfNameErr" hidden>Nama wajib diisi.</div></div>
      <div class="wk-fld"><label>Warna</label><div class="wk-swatches" id="sfColors"></div></div>
      <div class="wk-fld"><label>Hari belajar</label>
        <div class="wk-days" id="sfDays"></div>
        <div class="wk-pre"><button type="button" data-pre="1111111">Setiap hari</button><button type="button" data-pre="1111100">Hari kerja</button></div>
      </div>
      <div class="wk-fld"><label for="sfHours">Target waktu</label>
        <div class="wk-inline"><input class="wk-field wk-num-in" type="number" id="sfHours" min="0.5" step="0.5" value="${st.hours}"><span id="sfUnit"></span>
          <div class="wk-seg-c" id="sfPeriod"><button type="button" data-p="harian">Per hari</button><button type="button" data-p="mingguan">Per minggu</button>${st.period === "bulanan" ? `<button type="button" data-p="bulanan">Per bulan</button>` : ""}</div></div>
        <div class="wk-hint" id="sfPer"></div><div class="wk-err" id="sfWarn" hidden></div>
      </div>
      <div class="wk-fld"><label>Bagian</label>
        <div class="wk-hint">Pecah subjek jadi bagian. Centang kalau sudah paham, berapa pun waktunya. Target menit boleh dikosongkan.</div>
        <div id="sfParts" class="wk-form-parts"></div>
        <button type="button" class="wk-add" id="sfAddPart">${WK_SVG.plus}Tambah bagian</button>
      </div>
      <details class="wk-more"><summary>Lainnya</summary>
        <div class="wk-fld"><label>Tag</label><div class="wk-chips-row" id="sfTags"></div>
          <div class="wk-inline"><input class="wk-field" id="sfNewTag" maxlength="24" placeholder="Tag baru" autocomplete="off"><button type="button" class="wk-btn" id="sfAddTag">Tambah</button></div></div>
        <div class="wk-fld"><label>Jenis</label><div class="wk-seg-c" id="sfKind"><button type="button" data-k="investasi">Investasi</button><button type="button" data-k="rutin">Rutin</button></div>
          <div class="wk-hint" id="sfKindHint"></div></div>
        <div class="wk-fld"><label>Target hasil</label>
          <div class="wk-inline"><input class="wk-field wk-num-in" type="number" id="sfOutN" min="0" step="1" placeholder="0" value="${st.outTarget || ""}"><input class="wk-field" id="sfOutU" maxlength="20" placeholder="konten" value="${esc(st.outUnit || "")}"><span id="sfOutP"></span></div></div>
        <div class="wk-fld"><label for="sfLong">Target jangka panjang</label><div class="wk-inline"><input class="wk-field wk-num-in" type="number" id="sfLong" min="0" step="10" placeholder="0" value="${st.longGoal || ""}"><span>jam total</span></div></div>
        <div class="wk-fld"><label for="sfStart">Jam sebelum memakai Orin</label><div class="wk-inline"><input class="wk-field wk-num-in" type="number" id="sfStart" min="0" step="1" placeholder="0" value="${st.startHours || ""}"><span>jam</span></div></div>
      </details>
    </div>
    <div class="wk-modal-f ${edit ? "split" : ""}">
      ${edit ? `<button type="button" class="wk-btn wk-btn-danger" id="sfDel">Hapus subjek</button>` : ""}
      <div class="wk-modal-fr"><button type="button" class="wk-btn" data-close>Batal</button><button type="submit" class="wk-btn wk-btn-pri">Simpan</button></div>
    </div>
    </form>`, "wide");
  const paintParts = (focusLast) => {
    $("#sfParts").innerHTML = st.parts.map((p, i) => `<div class="wk-fpart"><input class="wk-field" data-pn="${i}" maxlength="60" placeholder="Nama bagian" value="${esc(p.name)}" aria-label="Nama bagian ${i + 1}" autocomplete="off"><input class="wk-field wk-num-in" type="number" min="0" step="5" data-pm="${i}" placeholder="menit" value="${p.min || ""}" aria-label="Target menit"><button type="button" class="wk-icon" data-pd="${i}" title="Hapus bagian" aria-label="Hapus bagian ${i + 1}">${ICON_DEL}</button></div>`).join("");
    if (focusLast) { const x = $$("#sfParts [data-pn]"); if (x.length) x[x.length - 1].focus(); }
  };
  const paint = () => {
    $("#sfColors").innerHTML = COLORS.map(c => `<button type="button" data-c="${c}" class="${c === st.color ? "on" : ""}" style="--c:${c}" role="radio" aria-checked="${c === st.color}" aria-label="Warna ${c}"></button>`).join("");
    $("#sfTags").innerHTML = tags.length ? tags.map(t => `<button type="button" class="wk-chip ${st.tags.includes(t) ? "on" : ""}" data-t="${esc(t)}">${esc(t)}</button>`).join("") : `<span class="wk-hint">Belum ada tag.</span>`;
    $("#sfDays").innerHTML = DN.map((d, i) => `<button type="button" data-d="${i}" class="${st.days[i] ? "on" : ""}" aria-pressed="${st.days[i]}" aria-label="${DNF[i]}">${d}</button>`).join("");
    $$("#sfPeriod button").forEach(b => b.classList.toggle("on", b.dataset.p === st.period));
    $$("#sfKind button").forEach(b => b.classList.toggle("on", b.dataset.k === (st.kind || "investasi")));
    $("#sfKindHint").textContent = st.kind === "rutin" ? "Kegiatan wajib seperti kuliah, ibadah, makan. Dicatat, tapi tidak dihitung sebagai investasi." : "Waktu untuk belajar dan berkembang. Dihitung sebagai investasi.";
    $("#sfUnit").textContent = unitName(st.period);
    $("#sfOutP").textContent = periodWord(st.period);
    const n = st.days.filter(Boolean).length, per = n ? perDayMs(st) : 0;
    $("#sfPer").textContent = n && st.period !== "harian" ? "Sekitar " + fmtDur(per) + " per hari belajar." : "";
    const w = $("#sfWarn");
    if (!n) { w.textContent = "Pilih minimal satu hari."; w.hidden = false; }
    else if (per > 16 * HOUR) { w.textContent = "Terlalu berat: sekitar " + fmtDur(per) + " per hari. Maksimal 16 jam."; w.hidden = false; }
    else w.hidden = true;
  };
  paint(); paintParts();
  o.onclick = e => {
    const c = e.target.closest("[data-c]"); if (c) { st.color = c.dataset.c; paint(); return; }
    const t = e.target.closest("[data-t]"); if (t) { const v = t.dataset.t; st.tags = st.tags.includes(v) ? st.tags.filter(x => x !== v) : st.tags.concat([v]); paint(); return; }
    const d = e.target.closest("[data-d]"); if (d) { const i = +d.dataset.d; st.days[i] = !st.days[i]; paint(); return; }
    const pr = e.target.closest("[data-pre]"); if (pr) { st.days = pr.dataset.pre.split("").map(x => x === "1"); paint(); return; }
    const p = e.target.closest("[data-p]"); if (p) { st.period = p.dataset.p; paint(); return; }
    const kd = e.target.closest("[data-k]"); if (kd) { st.kind = kd.dataset.k; paint(); return; }
    const pd = e.target.closest("[data-pd]"); if (pd) { st.parts.splice(+pd.dataset.pd, 1); paintParts(); return; }
  };
  o.oninput = e => {
    const n = e.target.dataset;
    if (n.pn !== undefined) st.parts[+n.pn].name = e.target.value;
    else if (n.pm !== undefined) st.parts[+n.pm].min = Math.max(0, Math.round(Number(e.target.value) || 0));
  };
  $("#sfAddPart").onclick = () => { st.parts.push({ id: uid(), name: "", min: 0, done: false }); paintParts(true); };
  $("#sfParts").onkeydown = e => { if (e.key === "Enter" && e.target.dataset.pn !== undefined) { e.preventDefault(); st.parts.push({ id: uid(), name: "", min: 0, done: false }); paintParts(true); } };
  $("#sfHours").oninput = e => { st.hours = Math.max(0, Number(e.target.value) || 0); paint(); };
  const addTag = () => {
    const v = $("#sfNewTag").value.trim(); if (!v) return;
    if (!tags.includes(v)) { tags.push(v); saveTags(); }
    if (!st.tags.includes(v)) st.tags.push(v);
    $("#sfNewTag").value = ""; paint();
  };
  $("#sfAddTag").onclick = addTag;
  $("#sfNewTag").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addTag(); } };
  if (edit) $("#sfDel").onclick = () => { closeModal("tkSubj"); deleteSubject(s.id); };
  $("#sfForm").onsubmit = e => {
    e.preventDefault();
    st.name = $("#sfName").value.trim();
    $("#sfNameErr").hidden = !!st.name;
    const n = st.days.filter(Boolean).length;
    if (!st.name || !n || !(st.hours > 0) || perDayMs(st) > 16 * HOUR) return;
    st.hours = Math.round(st.hours * 10) / 10;
    st.parts = st.parts.map(p => ({ id: p.id, name: String(p.name || "").trim(), min: p.min || 0, done: !!p.done })).filter(p => p.name);
    st.longGoal = Math.max(0, Math.round(Number($("#sfLong").value) || 0));
    st.startHours = Math.max(0, Number($("#sfStart").value) || 0);
    const ou = $("#sfOutU").value.trim().replace(/\s+/g, " "), on = Math.max(0, Math.round(Number($("#sfOutN").value) || 0));
    st.outUnit = ou || (on ? "hasil" : ""); st.outTarget = st.outUnit ? on : 0;
    if (st.outUnit) st.outs = st.outs || [];
    if (edit) subjects = subjects.map(x => x.id === st.id ? st : x); else subjects.push(st);
    saveSubjects(); closeModal("tkSubj");
    toast(edit ? "Subjek diperbarui" : "Subjek ditambahkan");
    refresh(true);
  };
  setTimeout(() => $("#sfName").focus(), 50);
}
function deleteSubject(id){
  const s = subjById(id); if (!s) return;
  const n = sessions.filter(x => x.subjectId === id).length;
  confirmBox("Hapus subjek?", `"${s.name}" akan dihapus. ${n ? n + " sesi tercatat tetap disimpan sebagai Tanpa subjek." : ""}`, "Hapus", () => {
    const backupSubj = subjects.slice(), backupSess = sessions.map(x => Object.assign({}, x)), fSub = f.subjectId;
    subjects = subjects.filter(x => x.id !== id);
    sessions.forEach(x => { if (x.subjectId === id) x.subjectId = null; });
    if (f.subjectId === id) f.subjectId = "";
    saveSubjects(); saveSessions(); saveF();
    if (ui.detail === id) ui.detail = null;
    refresh(true);
    undoToast("Subjek dihapus", () => { subjects = backupSubj; sessions = backupSess; f.subjectId = fSub; saveSubjects(); saveSessions(); saveF(); refresh(true); });
  });
}

/* ----- Manual / edit session ----- */
/* waktu kosong paling akhir sepanjang dur; sesi lain dan timer yang berjalan tidak boleh tertimpa */
function freeSlot(dur){
  const busy = sessions.slice();
  if (f.status !== "idle" && f.phase === "focus" && f.segStart) busy.push({ start: f.segStart, end: now() });
  let end = now();
  for (;;) {
    const hit = busy.filter(x => x.start < end && x.end > end - dur);
    if (!hit.length) break;
    end = Math.min(...hit.map(x => x.start));
  }
  return end - dur >= dayStart(now()) ? { start: end - dur, end } : null;
}
function quickSession(subjectId, dur){
  const slot = freeSlot(dur); if (!slot) return false;
  const before = new Set(sessions.map(x => x.id));
  addSession(subjectId, slot.start, slot.end, dur, "manual");
  const added = sessions.filter(x => !before.has(x.id)).map(x => x.id);
  const subj = subjById(subjectId);
  refresh(true);
  undoToast("+" + fmtDur(dur) + " " + (subj ? subj.name : "Tanpa subjek") + ", " + hhmm(slot.start) + " sampai " + hhmm(slot.end), () => {
    sessions = sessions.filter(x => !added.includes(x.id)); saveSessions(); refresh(true);
  });
  return true;
}
function openSessionForm(opts){
  const x = opts.session || null;
  const startT = x ? x.start : null;
  const d0 = x ? toDateInput(x.start) : (opts.date || toDateInput(now()));
  /* catat cepat hanya untuk sesi baru hari ini */
  const quick = !x && d0 === toDateInput(now());
  const t0 = x ? hhmm(x.start) : quick && now() - HOUR >= dayStart(now()) ? hhmm(now() - HOUR) : "";
  const durM = x ? Math.round(x.dur / MIN) : 60;
  const last = sessions.length ? sessions[sessions.length - 1].subjectId : "";
  const subj = x ? (x.subjectId || "") : (opts.subjectId || f.subjectId || (subjById(last) ? last : ""));
  const o = modal("tkSess", `
    <form id="ssForm" novalidate>
    <div class="modal-h"><h3>${x ? "Edit sesi" : quick ? "Catat waktu" : "Catat manual"}</h3>${X_BTN}</div>
    <div class="modal-b">
      <div><label class="lbl" for="ssSubj">Subjek</label><select class="field w100" id="ssSubj"><option value="">Tanpa subjek</option>${subjects.map(s => `<option value="${esc(s.id)}" ${s.id === subj ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>
      ${quick ? `<div id="ssQuick"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${[[15, "+15m"], [30, "+30m"], [60, "+1j"], [120, "+2j"]].map(([m, l]) => `<button type="button" class="btn btn-ghost" data-quick="${m}" style="justify-content:center;padding:14px 0;font-size:16px;font-weight:600">${l}</button>`).join("")}</div><button type="button" class="link" id="ssMore">Atur tanggal atau jam</button></div>` : ""}
      <div id="ssFull" style="display:${quick ? "none" : "contents"}">
      <div class="row2"><div><label class="lbl" for="ssDate">Tanggal</label><input class="field w100" type="date" id="ssDate" value="${d0}"></div><div><label class="lbl" for="ssTime">Jam mulai</label><input class="field w100" type="time" id="ssTime" value="${t0}"></div></div>
      <div class="row2"><div><label class="lbl" for="ssH">Durasi jam</label><input class="field w100" type="number" min="0" max="16" id="ssH" value="${Math.floor(durM / 60)}"></div><div><label class="lbl" for="ssM">Menit</label><input class="field w100" type="number" min="0" max="59" id="ssM" value="${durM % 60}"></div></div>
      </div>
      <div class="sf-warn" id="ssWarn"></div>
    </div>
    <div class="modal-f ${x ? "split" : ""}" id="ssFoot" ${quick ? 'style="display:none"' : ""}>
      ${x ? `<button type="button" class="btn btn-ghost" id="ssDel" style="color:var(--red)">Hapus sesi</button>` : ""}
      <div style="display:flex;gap:8px"><button type="button" class="btn btn-ghost" data-close>Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div>
    </div></form>`);
  o.querySelector(".wk-modal").style.maxWidth = "520px";
  if (x) $("#ssDel").onclick = () => { closeModal("tkSess"); deleteSession(x.id); };
  const showFull = () => { $("#ssQuick").style.display = "none"; $("#ssFull").style.display = "contents"; $("#ssFoot").style.display = ""; };
  if (quick) {
    $("#ssMore").onclick = showFull;
    $$("[data-quick]").forEach(b => b.onclick = () => {
      if (quickSession($("#ssSubj").value || null, +b.dataset.quick * MIN)) return closeModal("tkSess");
      showFull();
      const w = $("#ssWarn"); w.textContent = "Waktu kosong hari ini tidak cukup. Atur tanggal atau jamnya."; w.className = "sf-warn"; w.style.display = "block";
    });
  }
  $("#ssForm").onsubmit = e => {
    e.preventDefault();
    if (quick && $("#ssFull").style.display === "none") return;
    const w = $("#ssWarn"); const fail = m => { w.textContent = m; w.className = "sf-warn"; w.style.display = "block"; };
    const date = $("#ssDate").value, time = $("#ssTime").value;
    const dur = ((Number($("#ssH").value) || 0) * 60 + (Number($("#ssM").value) || 0)) * MIN;
    if (!date || !time) return fail("Isi tanggal dan jam mulai.");
    if (dur < MIN) return fail("Durasi minimal 1 menit.");
    if (dur > 16 * HOUR) return fail("Durasi maksimal 16 jam.");
    const [Y, M, D] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
    const start = new Date(Y, M - 1, D, h, mi).getTime(), end = start + dur;
    if (end > now() + MIN) return fail("Sesi tidak boleh berakhir di masa depan.");
    const clash = overlaps(start, end, x ? x.id : null);
    if (clash.length) {
      const c = clash[0], cs = subjById(c.subjectId);
      return fail(`Bentrok dengan sesi ${cs ? cs.name : "Tanpa subjek"} jam ${hhmm(c.start)} sampai ${hhmm(c.end)}. Waktu yang sama tidak boleh dihitung dua kali.`);
    }
    if (x) sessions = sessions.filter(y => y.id !== x.id);
    addSession($("#ssSubj").value || null, start, end, dur, x ? x.source : "manual");
    closeModal("tkSess"); toast(x ? "Sesi diperbarui" : "Sesi dicatat " + fmtDur(dur)); refresh(true);
  };
}
function deleteSession(id){
  const x = sessions.find(y => y.id === id); if (!x) return;
  sessions = sessions.filter(y => y.id !== id); saveSessions(); refresh(true);
  undoToast("Sesi " + fmtDur(x.dur) + " dihapus", () => { sessions.push(x); saveSessions(); refresh(true); });
}

/* ----- Tag manager ----- */
function openTagManager(){
  const paint = () => {
    const o = modal("tkTags", `
      <div class="modal-h"><h3>Kelola tag</h3>${X_BTN}</div>
      <div class="modal-b">
        ${tags.length ? tags.map((t, i) => `<div style="display:flex;gap:8px;align-items:center"><input class="field" style="flex:1" data-tag-i="${i}" value="${esc(t)}" maxlength="24" aria-label="Nama tag"><span class="tk-muted" style="font-size:12px;width:70px">${subjects.filter(s => (s.tags || []).includes(t)).length} subjek</span><button class="icon-btn" data-tag-del="${i}" aria-label="Hapus tag">${ICON_DEL}</button></div>`).join("") : `<div class="tk-muted">Belum ada tag.</div>`}
        <div style="display:flex;gap:8px;margin-top:6px"><input class="field" id="tgNew" style="flex:1" maxlength="24" placeholder="Tag baru"><button class="btn btn-primary" id="tgAdd">Tambah</button></div>
      </div>
      <div class="modal-f"><button class="btn btn-ghost" data-close>Selesai</button></div>`);
    o.querySelector(".wk-modal").style.maxWidth = "480px";
    $$("[data-tag-i]").forEach(inp => inp.onchange = () => {
      const i = +inp.dataset.tagI, old = tags[i], v = inp.value.trim();
      if (!v || (v !== old && tags.includes(v))) { inp.value = old; toast("Nama tag kosong atau sudah dipakai", true); return; }
      tags[i] = v; subjects.forEach(s => { s.tags = (s.tags || []).map(x => x === old ? v : x); });
      if (ui.tagFilter === old) ui.tagFilter = v;
      saveTags(); saveSubjects(); refresh(true); toast("Tag diganti");
    });
    $$("[data-tag-del]").forEach(b => b.onclick = () => {
      const i = +b.dataset.tagDel, t = tags[i];
      const bt = tags.slice(), bs = JSON.parse(JSON.stringify(subjects));
      tags.splice(i, 1); subjects.forEach(s => { s.tags = (s.tags || []).filter(x => x !== t); });
      if (ui.tagFilter === t) ui.tagFilter = "";
      saveTags(); saveSubjects(); paint(); refresh(true);
      undoToast("Tag " + t + " dihapus", () => { tags = bt; subjects = bs; saveTags(); saveSubjects(); refresh(true); if ($("#tkTags.open")) paint(); });
    });
    const add = () => { const v = $("#tgNew").value.trim(); if (!v || tags.includes(v)) return; tags.push(v); saveTags(); paint(); refresh(true); };
    $("#tgAdd").onclick = add;
    $("#tgNew").onkeydown = e => { if (e.key === "Enter") add(); };
  };
  paint();
}

/* =====================================================================
   VIEW: KALENDER
   ===================================================================== */
function tasksOn(t){
  const a = dayStart(t), b = addDays(a, 1);
  return WB.all().filter(x => { const d = new Date(x.due).getTime(); return d >= a && d < b; }).sort((x, y) => (x.done - y.done) || (new Date(x.due) - new Date(y.due)));
}
function sessOn(t){ const a = dayStart(t), b = addDays(a, 1); return sessions.filter(x => x.start >= a && x.start < b); }
function dotsFor(t){
  return subjects.map(s => {
    const st = dayStatus(s, t); if (!st) return "";
    if (st === "met") return `<i style="background:${s.color};border:1.5px solid ${s.color}" title="${esc(s.name)}"></i>`;
    if (st === "planned") return `<i style="border:1.5px solid ${s.color};opacity:.45" title="${esc(s.name)}"></i>`;
    return `<i style="border:1.5px solid ${s.color}" title="${esc(s.name)}"></i>`;
  }).join("");
}
function renderKalender(){
  const el = $("#v-kalender"); if (!el) return;
  const cur = ui.calCursor, d = new Date(cur);
  let title, body;
  if (ui.calMode === "bulan") {
    title = MONF[d.getMonth()] + " " + d.getFullYear();
    const ms = monthStart(cur), gs = weekStart(ms), mo = d.getMonth();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const t = addDays(gs, i), dd = new Date(t);
      const tl = tasksOn(t), tot = sessOn(t).reduce((p, c) => p + c.dur, 0);
      const cls = ["cal-cell"]; if (dd.getMonth() !== mo) cls.push("out"); if (sameDay(t, now())) cls.push("today"); if (sameDay(t, ui.calSel)) cls.push("sel");
      cells.push(`<button class="${cls.join(" ")}" data-cal-day="${t}" aria-label="${dateLong(t)}">
        <span class="cal-top"><span class="cal-num">${dd.getDate()}</span>${tot ? `<span class="cal-sum">${fmtDur(tot)}</span>` : ""}</span>
        <span class="cal-dots">${dotsFor(t)}</span>
        ${tl.slice(0, 1).map(x => `<span class="cal-dl ${x.done ? "done" : ""}">${esc(x.title)}</span>`).join("")}
        ${tl.length > 1 ? `<span class="cal-more">+${tl.length - 1} lagi</span>` : ""}
      </button>`);
    }
    body = `<div class="cal-dows">${DN.map(n => `<span>${n}</span>`).join("")}</div><div class="cal-grid">${cells.join("")}</div>
      <div class="cal-legend"><span><i style="background:var(--accent);border:1.5px solid var(--accent)"></i>Target tercapai</span><span><i style="border:1.5px solid var(--accent)"></i>Kurang atau belum</span><span><i style="border:1.5px solid var(--accent);opacity:.45"></i>Terjadwal</span><span><span class="cal-dl" style="font-size:10px">Tugas</span>Deadline</span></div>`;
  } else {
    const ws = weekStart(cur), we = addDays(ws, 6);
    title = new Date(ws).getDate() + " " + MON[new Date(ws).getMonth()] + " sampai " + new Date(we).getDate() + " " + MON[new Date(we).getMonth()] + " " + new Date(we).getFullYear();
    const PX = 36;
    const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const head = `<div class="wk-head"><span></span>${days.map((t, i) => `<div class="wk-hd ${sameDay(t, now()) ? "today" : ""} ${sameDay(t, ui.calSel) ? "sel" : ""}" data-cal-day="${t}">${DN[i]}<b>${new Date(t).getDate()}</b></div>`).join("")}</div>`;
    const allday = `<div class="wk-allday"><span class="tk-muted" style="font-size:10px;text-align:right;padding-right:8px;padding-top:4px">Jadwal</span>${days.map(t => {
      const sc = subjects.filter(s => isSched(s, t)).map(s => `<span class="wk-sc" style="border-color:${s.color};color:${s.color}">${esc(s.name)}</span>`).join("");
      const dl = tasksOn(t).map(x => `<span class="cal-dl ${x.done ? "done" : ""}" data-task-open="${esc(x.id)}" style="cursor:pointer">${esc(x.title)}</span>`).join("");
      return `<div class="wk-ad">${dl}${sc}</div>`;
    }).join("")}</div>`;
    const hours = `<div class="wk-hours" style="height:${24 * PX}px">${Array.from({ length: 23 }, (_, h) => `<span style="top:${(h + 1) * PX}px">${pad(h + 1)}:00</span>`).join("")}</div>`;
    const lines = Array.from({ length: 23 }, (_, h) => `<div class="wk-line" style="top:${(h + 1) * PX}px"></div>`).join("");
    const cols = days.map(t => {
      const evs = sessOn(t).map(x => {
        const s = subjById(x.subjectId) || { name: "Tanpa subjek", color: NOSUB_COLOR };
        const top = (x.start - dayStart(t)) / MIN * PX / 60, hgt = Math.max(16, (x.end - x.start) / MIN * PX / 60);
        return `<div class="wk-ev" data-sess-edit="${esc(x.id)}" style="top:${top}px;height:${hgt}px;background:${s.color};cursor:pointer" title="${esc(s.name)} ${hhmm(x.start)} ${fmtDur(x.dur)}">${esc(s.name)}<small>${hhmm(x.start)}  ${fmtDur(x.dur)}</small></div>`;
      }).join("");
      let live = "";
      if (f.status !== "idle" && f.phase === "focus" && sameDay(f.segStart, t)) {
        const s = subjById(f.subjectId) || { name: "Tanpa subjek", color: NOSUB_COLOR };
        const top = (f.segStart - dayStart(t)) / MIN * PX / 60, hgt = Math.max(16, (now() - f.segStart) / MIN * PX / 60);
        live = `<div class="wk-ev" style="top:${top}px;height:${hgt}px;background:transparent;border:2px dashed ${s.color};color:${s.color}">${esc(s.name)}<small>berjalan</small></div>`;
      }
      const nowLine = sameDay(t, now()) ? `<div class="wk-now" style="top:${(now() - dayStart(t)) / MIN * PX / 60}px"></div>` : "";
      return `<div class="wk-day ${sameDay(t, now()) ? "today" : ""}" data-cal-day="${t}" style="height:${24 * PX}px">${lines}${evs}${live}${nowLine}</div>`;
    }).join("");
    body = head + allday + `<div class="wk-scroll" id="wkScroll"><div class="wk-body">${hours}${cols}</div></div>`;
  }
  /* side panel */
  const sel = ui.calSel, tl = tasksOn(sel), ss = sessOn(sel).sort((a, b) => a.start - b.start);
  const subjSel = subjects.filter(s => isSched(s, sel));
  const selTotal = ss.reduce((p, c) => p + c.dur, 0);
  const rel = sameDay(sel, now()) ? "Hari ini" : sel < dayStart(now()) ? "Sudah lewat" : "Akan datang";
  const panel = `<div class="tk-card cal-panel">
    <div><div style="font-size:18px;font-weight:600">${dateLong(sel)}</div><div class="tk-muted" style="font-size:13px;margin-top:2px">${rel}</div></div>
    <div><div class="tk-ph">Deadline tugas</div>${tl.length ? tl.map(x => `<div class="cp-item click" data-task-open="${esc(x.id)}"><span style="width:3px;height:18px;border-radius:2px;background:${x.done ? "var(--line-2)" : "var(--red)"}"></span><span style="flex:1;${x.done ? "text-decoration:line-through;color:var(--faint)" : ""}">${esc(x.title)}</span><span class="tk-mono tk-muted" style="font-size:12px">${hhmm(new Date(x.due).getTime())}</span></div>`).join("") : `<div class="tk-muted" style="font-size:13px;margin-top:6px">Tidak ada deadline.</div>`}</div>
    <div><div class="tk-ph">Jadwal subjek</div>${subjSel.length ? subjSel.map(s => {
      const st = dayStatus(s, sel), sp = spent(s.id, dayStart(sel), addDays(dayStart(sel), 1)), per = perDayMs(s);
      const txt = st === "met" ? "✓ Tercapai" : st === "missed" ? "Kurang, " + fmtDur(sp) + " dari " + fmtDur(per) : st === "progress" ? fmtDur(sp) + " dari " + fmtDur(per) : "Target " + fmtDur(per);
      const col = st === "met" ? "#7fd896" : st === "missed" ? "#f3c873" : st === "progress" ? "var(--text)" : "var(--muted)";
      return `<div class="cp-item click" data-sj-goto="${esc(s.id)}"><span class="tk-dot" style="background:${s.color}"></span><span style="flex:1">${esc(s.name)}</span><span class="tk-mono" style="font-size:12px;color:${col}">${txt}</span></div>`;
    }).join("") : `<div class="tk-muted" style="font-size:13px;margin-top:6px">Tidak ada jadwal.</div>`}</div>
    <div><div style="display:flex;justify-content:space-between"><span class="tk-ph">Sesi tercatat</span>${selTotal ? `<span class="tk-mono" style="font-size:12px;font-weight:600">${fmtDur(selTotal)}</span>` : ""}</div>${ss.length ? ss.map(x => { const s = subjById(x.subjectId) || { name: "Tanpa subjek", color: NOSUB_COLOR }; const off = s.days && !isSched(s, sel); return `<div class="cp-item click" data-sess-edit="${esc(x.id)}"><span class="tk-mono tk-muted" style="font-size:12px;width:40px">${hhmm(x.start)}</span><span class="tk-dot" style="width:9px;height:9px;background:${s.color}"></span><span style="flex:1">${esc(s.name)}${off ? ` <span class="tk-muted" style="font-size:11px">di luar jadwal</span>` : ""}</span><span class="tk-mono" style="font-size:12px;font-weight:600">${fmtDur(x.dur)}</span></div>`; }).join("") : `<div class="tk-muted" style="font-size:13px;margin-top:6px">Belum ada sesi.</div>`}</div>
    <div class="cp-acts">
      <button class="btn btn-ghost" data-cal-task="${sel}">+ Tugas</button>
      <button class="btn btn-ghost" data-man-new="${toDateInput(sel)}">+ Catat sesi</button>
    </div>
  </div>`;
  const scrollTop = $("#wkScroll") ? $("#wkScroll").scrollTop : null;
  el.innerHTML = `
  <div class="cal-bar">
    <div class="cal-nav"><span class="cal-title">${title}</span><button class="cal-nb" data-cal-nav="-1" aria-label="Sebelumnya">‹</button><button class="cal-nb" data-cal-nav="1" aria-label="Berikutnya">›</button><button class="btn btn-ghost" data-cal-today style="height:36px">Hari ini</button></div>
    <div class="seg"><button data-cal-mode="bulan" class="${ui.calMode === "bulan" ? "on" : ""}">Bulan</button><button data-cal-mode="minggu" class="${ui.calMode === "minggu" ? "on" : ""}">Minggu</button></div>
  </div>
  <div class="cal-layout"><div style="min-width:0">${body}</div>${panel}</div>`;
  const sc = $("#wkScroll");
  if (sc) sc.scrollTop = scrollTop !== null ? scrollTop : 7 * 36;
}


/* =====================================================================
   JAM: TIMER (hitung mundur, tidak dicatat ke Progres)
   ===================================================================== */
const K_CD = "workbench.countdown.v1", K_AL = "workbench.alarms.v1";
let cd = Object.assign({ status: "idle", total: 5 * MIN, remaining: 5 * MIN, endAt: 0, label: "", saved: [] }, load(K_CD, {}));
if (!Array.isArray(cd.saved)) cd.saved = [];
const saveCd = () => save(K_CD, cd);
function cdLeft(){ return cd.status === "running" ? Math.max(0, cd.endAt - now()) : cd.remaining; }
const CD = {
  set(ms){ if (cd.status === "running") { toast("Jeda atau ulangi timer dulu", true); return; } cd.total = ms; cd.remaining = ms; cd.status = "idle"; saveCd(); renderFokus(); },
  toggle(){
    unlockAudio();
    if (cd.status === "running") { cd.remaining = cdLeft(); cd.status = "paused"; }
    else { if (cd.remaining <= 0) cd.remaining = cd.total; cd.endAt = now() + cd.remaining; cd.status = "running"; }
    saveCd(); if (currentView() === "jam") renderFokus(); paintLive();
  },
  reset(){ cd.status = "idle"; cd.remaining = cd.total; saveCd(); renderFokus(); paintLive(); },
  /* timer tersimpan: nama dan durasi buatan sendiri, tidak ada bawaan pabrik */
  save(){
    const name = (cd.label || "").trim() || durText(cd.total);
    const x = cd.saved.find(t => t.name.toLowerCase() === name.toLowerCase());
    if (x) x.ms = cd.total; else cd.saved.push({ id: uid(), name, ms: cd.total });
    saveCd(); renderFokus(); paintLive(); toast("Timer " + name + " disimpan");
  },
  load(id){
    const t = cd.saved.find(x => x.id === id); if (!t) return;
    if (cd.status === "running") { toast("Jeda atau ulangi timer dulu", true); return; }
    cd.total = t.ms; cd.remaining = t.ms; cd.label = t.name; cd.status = "idle"; saveCd(); renderFokus(); paintLive();
  },
  del(id){
    const t = cd.saved.find(x => x.id === id); if (!t) return;
    cd.saved = cd.saved.filter(x => x.id !== id); saveCd(); renderFokus(); paintLive();
    undoToast("Timer " + t.name + " dihapus", () => { cd.saved.push(t); saveCd(); renderFokus(); paintLive(); });
  },
  tick(){
    if (cd.status === "running" && cdLeft() <= 0) {
      cd.status = "idle"; cd.remaining = cd.total; saveCd();
      ring("Timer selesai", cd.label || ("Timer " + (cd.total < MIN ? Math.round(cd.total / 1000) + " detik" : fmtDur(cd.total))), false);
      if (currentView() === "jam" && ui.jamTab === "timer") renderFokus();
    }
  }
};
function durText(ms){
  const T = Math.round(ms / 1000), h = Math.floor(T / 3600), m = Math.floor(T % 3600 / 60), d = T % 60;
  return [h ? h + " jam" : "", m ? m + " mnt" : "", d ? d + " dtk" : ""].filter(Boolean).join(" ") || "0";
}
function timerSideHtml(){
  const run = cd.status === "running", C = 2 * Math.PI * 18;
  return `<aside class="wk-side">
    <section class="wk-sec">
      <div class="wk-sec-h"><h3>Siap pakai</h3></div>
      <div class="wk-siap">${[[1, "Napas"], [5, "Jeda"], [10, "Rebus telur"], [15, "Tidur sebentar"], [25, "Belajar"], [45, "Olahraga"]].map(([m, l]) => `<button type="button" class="${cd.total === m * MIN ? "on" : ""}" data-cd-set="${m * MIN}" ${run ? "disabled" : ""}><b>${m}m</b><span>${l}</span></button>`).join("")}</div>
    </section>
    <section class="wk-sec wk-sec-grow">
      <div class="wk-sec-h"><h3>Timer saya</h3></div>
      <div class="wk-tiles">${cd.saved.map((t, i) => {
        const c = WK_PAL[i % WK_PAL.length], frac = Math.min(1, t.ms / (2 * HOUR));
        return `<div class="wk-tile ${cd.label === t.name && cd.total === t.ms ? "on" : ""}" style="--c:${c}">
          <button class="wk-tile-b" data-cd-load="${esc(t.id)}" ${run ? "disabled" : ""}>
            <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="4"/><circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C * frac).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 22 22)"/></svg>
            <span class="wk-tile-n">${esc(t.name)}</span><span class="wk-tile-d">${durText(t.ms)}</span>
          </button>
          <button class="wk-icon wk-tile-x" data-cd-del="${esc(t.id)}" title="Hapus timer" aria-label="Hapus timer ${esc(t.name)}">${ICON_DEL}</button>
        </div>`;
      }).join("")}<button class="wk-tile wk-tile-new" data-cd-save ${run ? "disabled" : ""}>${WK_SVG.plus}<span>Simpan timer ini</span></button></div>
      
    </section>
  </aside>`;
}
function timerHtml(){
  const run = cd.status === "running";
  return stageHtml({
    top: `<input class="wk-field wk-label" id="cdLabel" maxlength="40" placeholder="Nama timer (opsional)" aria-label="Nama timer" value="${esc(cd.label)}">`,
    ringId: "cdRing", mainId: "cdMain", mainAttr: 'cd="toggle"',
    center: `<button class="wk-time wk-time-edit" id="cdTime" data-cd-edit title="Klik untuk mengubah durasi" ${run ? "disabled" : ""}>00:00:00</button><div class="wk-phase">${cd.status === "paused" ? "Dijeda" : run ? "Berjalan" : "Klik angka untuk mengubah"}</div>`,
    zone: `<div class="wk-hint">${durText(cd.total)}</div>`,
    left: `<button class="wk-round" data-cd="reset" title="Ulangi" aria-label="Ulangi timer">${WK_SVG.redo}</button>`,
    right: wkGhost
  });
}
/* ubah durasi langsung pada angka: klik angka, ketik jam, menit, detik, lalu Enter */
function cdEditStart(){
  const el = $("#cdTime"); if (!el || cd.status === "running") return;
  const T = Math.round(cd.total / 1000), v = [Math.floor(T / 3600), Math.floor(T % 3600 / 60), T % 60];
  const box = document.createElement("div"); box.className = "wk-time wk-digits"; box.id = "cdTime"; box.dataset.editing = "1";
  box.innerHTML = [["cdH", "Jam", v[0]], ["cdM", "Menit", v[1]], ["cdS", "Detik", v[2]]].map(([id, l, x]) => `<input id="${id}" class="wk-dig" inputmode="numeric" maxlength="2" aria-label="${l}" value="${pad(x)}">`).join(":");
  el.replaceWith(box); $("#cdM").focus(); $("#cdM").select();
}
function cdEditCommit(){
  const ms = ((+$("#cdH").value || 0) * 3600 + (+$("#cdM").value || 0) * 60 + (+$("#cdS").value || 0)) * 1000;
  if (ms < 1000 || ms > 24 * HOUR) { toast("Isi durasi antara 1 detik dan 24 jam", true); return; }
  CD.set(ms);
}
document.addEventListener("click", e => { if (e.target.closest("[data-cd-edit]")) cdEditStart(); });
document.addEventListener("keydown", e => {
  if (!e.target.classList || !e.target.classList.contains("wk-dig")) return;
  if (e.key === "Enter") { e.preventDefault(); cdEditCommit(); }
  else if (e.key === "Escape") { e.preventDefault(); renderFokus(); paintLive(); }
});
document.addEventListener("focusout", e => {
  if (!e.target.classList || !e.target.classList.contains("wk-dig")) return;
  const to = e.relatedTarget;
  if (!to || !to.classList || !to.classList.contains("wk-dig")) setTimeout(() => { if ($("#cdTime") && $("#cdTime").dataset.editing) cdEditCommit(); }, 0);
});
document.addEventListener("change", e => { if (e.target.id === "cdLabel") { cd.label = e.target.value.trim(); saveCd(); renderFokus(); paintLive(); } });

/* =====================================================================
   JAM: ALARM
   ===================================================================== */
let alarms = load(K_AL, []);
const saveAl = () => save(K_AL, alarms);
let snoozes = [];
function daysText(days){
  const n = days.filter(Boolean).length;
  if (!n) return "Sekali";
  if (n === 7) return "Setiap hari";
  if (days.join() === [true, true, true, true, true, false, false].join()) return "Hari kerja";
  if (days.join() === [false, false, false, false, false, true, true].join()) return "Akhir pekan";
  return DN.filter((_, i) => days[i]).join(" ");
}
function nextRing(a){
  const [h, m] = a.time.split(":").map(Number), rep = a.days.some(Boolean);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(addDays(dayStart(now()), i)); d.setHours(h, m, 0, 0);
    if (d.getTime() <= now()) continue;
    if (!rep || a.days[dow(d.getTime())]) return d.getTime();
  }
  return null;
}
function untilText(a){
  const t = nextRing(a); if (!t) return "";
  const ms = t - now(), hh = Math.floor(ms / HOUR), mm = Math.ceil((ms % HOUR) / MIN);
  return "berbunyi dalam " + (hh ? hh + " jam " : "") + (mm === 60 ? "" : mm + " menit");
}
function alarmTick(){
  const d = new Date(), hm = pad(d.getHours()) + ":" + pad(d.getMinutes()), key = toDateInput(d.getTime()) + " " + hm;
  for (const a of alarms) {
    if (!a.on || a.time !== hm || a.lastFired === key) continue;
    const rep = a.days.some(Boolean);
    if (rep && !a.days[dow(d.getTime())]) continue;
    a.lastFired = key; if (!rep) a.on = false; saveAl();
    ring("Alarm " + a.time, a.label || "Alarm", true);
    if (currentView() === "jam" && ui.jamTab === "alarm") renderFokus();
  }
  if (snoozes.length) snoozes = snoozes.filter(z => { if (now() >= z.at) { ring("Alarm " + hhmm(z.at), z.label, true); return false; } return true; });
}
function alarmHtml(){
  const list = alarms.slice().sort((a, b) => a.time.localeCompare(b.time));
  const dekat = list.filter(a => a.on).map(a => ({ a, t: nextRing(a) })).filter(x => x.t).sort((x, y) => x.t - y.t)[0];
  const sisa = dekat ? dekat.t - now() : 0, mnt = Math.ceil(sisa / MIN);
  const busur = dekat ? Math.max(1, 678.584 * Math.max(0, 1 - sisa / (24 * HOUR))) : 0;
  return `<div class="wk-jam">
    <section class="wk-stage">
      <div class="wk-top"><h3>Alarm berikutnya</h3></div>
      <div class="wk-ring"><div class="wk-ticks" aria-hidden="true"></div>
        <svg viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="wkg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#19c6cc"/><stop offset="1" stop-color="#1f6fb2"/></linearGradient></defs><circle class="wk-ring-bg" cx="120" cy="120" r="108"/>${dekat ? `<circle class="wk-ring-fg" cx="120" cy="120" r="108" style="stroke-dasharray:${busur.toFixed(1)} 678.584"/>` : ""}</svg>
        <div class="wk-center"><div class="wk-time">${dekat ? dekat.a.time : "--:--"}</div><div class="wk-phase">${dekat ? (mnt >= 60 ? Math.floor(mnt / 60) + "j " : "") + (mnt % 60) + "m lagi" : "Tidak ada yang aktif"}</div></div>
      </div>
      <div class="wk-zone"><div class="wk-hint">${dekat ? esc(dekat.a.label || "Alarm") : ""}</div></div>
      <div class="wk-ctrl"><span class="wk-round wk-ghost" aria-hidden="true"></span><button type="button" class="wk-main" data-al-new>Alarm baru</button><span class="wk-round wk-ghost" aria-hidden="true"></span></div>
    </section>
    <aside class="wk-side"><section class="wk-sec wk-sec-grow"><div class="wk-sec-h"><h3>Alarm</h3></div><div class="wk-sessions">
    ${list.length ? list.map(a => `<div class="wk-alarm ${a.on ? "" : "off"}">
        <span class="wk-alarm-time">${a.time}</span>
        <div class="wk-alarm-info"><div class="wk-name">${esc(a.label || "Alarm")}</div><div class="wk-hint">${daysText(a.days)}</div></div>
        <button class="wk-icon" data-al-edit="${esc(a.id)}" title="Edit alarm" aria-label="Edit alarm">${ICON_EDIT}</button>
        <button class="wk-icon" data-al-del="${esc(a.id)}" title="Hapus alarm" aria-label="Hapus alarm">${ICON_DEL}</button>
        <button class="wk-switch ${a.on ? "on" : ""}" data-al-tog="${esc(a.id)}" role="switch" aria-checked="${a.on}" aria-label="Aktifkan alarm"></button>
      </div>`).join("") : wkEmpty(WK_SVG.bell, "Belum ada alarm.")}
    </div></section></aside>
  </div>`;
}
function openAlarmForm(a){
  const edit = !!a;
  const st = a ? JSON.parse(JSON.stringify(a)) : { id: uid(), time: "06:00", label: "", days: [false, false, false, false, false, false, false], on: true, lastFired: "" };
  modal("tkAlarm", `<form id="alForm" novalidate>
    <div class="modal-h"><h3>${edit ? "Edit alarm" : "Alarm baru"}</h3>${X_BTN}</div>
    <div class="modal-b">
      <div class="row2"><div><label class="lbl" for="alTime">Jam</label><input class="field w100" type="time" id="alTime" value="${st.time}" style="font-size:20px;font-family:var(--mono)"></div>
      <div><label class="lbl" for="alLabel">Label</label><input class="field w100" id="alLabel" maxlength="40" placeholder="Contoh: Bangun" value="${esc(st.label)}"></div></div>
      <div><span class="lbl">Ulangi</span><div class="sf-days" id="alDays"></div>
        <div class="sf-presets"><button type="button" data-alp="0000000">Sekali</button><button type="button" data-alp="1111111">Setiap hari</button><button type="button" data-alp="1111100">Hari kerja</button><button type="button" data-alp="0000011">Akhir pekan</button></div></div>
    </div>
    <div class="modal-f ${edit ? "split" : ""}">${edit ? `<button type="button" class="btn btn-ghost" id="alDel" style="color:var(--red)">Hapus alarm</button>` : ""}
      <div style="display:flex;gap:8px"><button type="button" class="btn btn-ghost" data-close>Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></div>
  </form>`).querySelector(".wk-modal").style.maxWidth = "560px";
  const paint = () => { $("#alDays").innerHTML = DN.map((d, i) => `<button type="button" data-ald="${i}" class="${st.days[i] ? "on" : ""}" aria-pressed="${st.days[i]}" aria-label="${DNF[i]}">${d}</button>`).join(""); };
  paint();
  $("#tkAlarm").onclick = e => {
    const d = e.target.closest("[data-ald]"); if (d) { st.days[+d.dataset.ald] = !st.days[+d.dataset.ald]; paint(); return; }
    const p = e.target.closest("[data-alp]"); if (p) { st.days = p.dataset.alp.split("").map(x => x === "1"); paint(); }
  };
  if (edit) $("#alDel").onclick = () => { closeModal("tkAlarm"); deleteAlarm(a.id); };
  $("#alForm").onsubmit = e => {
    e.preventDefault();
    const t = $("#alTime").value; if (!/^\d\d:\d\d$/.test(t)) { toast("Isi jam alarm", true); return; }
    st.time = t; st.label = $("#alLabel").value.trim(); st.on = true; st.lastFired = "";
    if (edit) alarms = alarms.map(x => x.id === st.id ? st : x); else alarms.push(st);
    saveAl(); closeModal("tkAlarm"); renderFokus(); toast("Alarm " + st.time + ", " + untilText(st));
  };
}
function deleteAlarm(id){
  const a = alarms.find(x => x.id === id); if (!a) return;
  alarms = alarms.filter(x => x.id !== id); saveAl(); renderFokus();
  undoToast("Alarm " + a.time + " dihapus", () => { alarms.push(a); saveAl(); renderFokus(); });
}

/* Ringing dialog shared by Timer and Alarm */
let ringTimer = null;
function ring(title, body, snoozable){
  unlockAudio();
  const play = () => { const was = f.settings.sound; f.settings.sound = true; chime(); f.settings.sound = was; };
  play(); clearInterval(ringTimer);
  let n = 0; ringTimer = setInterval(() => { if (++n > 24) return stopRing(); play(); }, 2500);
  notify(title, body);
  const o = modal("tkRing", `<div class="modal-b" style="text-align:center;padding:30px 24px 10px">
      <div class="tk-ph">${esc(title)}</div>
      <div style="font-size:26px;font-weight:700;margin-top:10px">${esc(body)}</div>
      <div class="tk-mono tk-muted" style="margin-top:6px">${hhmm(now())}</div>
    </div>
    <div class="modal-f" style="justify-content:center;gap:10px;padding-bottom:22px">
      ${snoozable ? `<button class="btn btn-ghost" id="rgSnooze">Tunda 5 menit</button>` : ""}
      <button class="btn btn-primary" id="rgStop">Matikan</button>
    </div>`);
  o.querySelector(".wk-modal").style.maxWidth = "420px";
  $("#rgStop").onclick = () => { stopRing(); closeModal("tkRing"); if (snoozable && window.WBD && WBD.afterAlarm) setTimeout(() => WBD.afterAlarm(), 250); };
  if (snoozable) $("#rgSnooze").onclick = () => { stopRing(); closeModal("tkRing"); snoozes.push({ at: now() + 5 * MIN, label: body }); toast("Ditunda sampai " + hhmm(now() + 5 * MIN)); };
  if (window.desktop && window.desktop.focusMain) window.desktop.focusMain();
}
function stopRing(){ clearInterval(ringTimer); ringTimer = null; }


/* =====================================================================
   WAKTU HARIAN: investasi, rutin, tidak tercatat
   ===================================================================== */
const K_DAY = "workbench.day.v1";
let daySet = Object.assign({ weekday: { wake: "05:00", sleep: "22:00" }, weekend: { wake: "06:00", sleep: "23:00" } }, load(K_DAY, {}));
const saveDay = () => save(K_DAY, daySet);
const isRutin = x => { const s = subjById(x.subjectId); return !!(s && s.kind === "rutin"); };
function dayWindow(t){
  const a = dayStart(t), we = dow(t) >= 5, cfg = we ? daySet.weekend : daySet.weekday;
  const at = hm => { const [h, m] = hm.split(":").map(Number); return a + (h * 60 + m) * MIN; };
  let w = at(cfg.wake), sl = at(cfg.sleep); if (sl <= w) sl += DAY;
  return [w, sl];
}
function dayBreakdown(t){
  const [w, sl] = dayWindow(t), end = Math.min(sl, Math.max(w, now()));
  const elapsed = Math.max(0, end - w), full = sl - w;
  let inv = 0, rut = 0;
  const add = (st, en, dur, rutin) => {
    const ov = Math.max(0, Math.min(en, end) - Math.max(st, w)); if (!ov) return;
    const part = dur * ov / Math.max(1, en - st);
    if (rutin) rut += part; else inv += part;
  };
  sessions.forEach(x => { if (x.end > w && x.start < end) add(x.start, x.end, x.dur, isRutin(x)); });
  if (f.status !== "idle" && f.phase === "focus" && sameDay(f.segStart, t)) add(f.segStart, now(), activeMs(), (subjById(f.subjectId) || {}).kind === "rutin");
  const untracked = Math.max(0, elapsed - inv - rut);
  return { w, sl, elapsed, full, inv, rut, untracked, started: now() >= w };
}
function renderDayCard(){
  renderGrafik30();
  const el = document.getElementById("dayCard"); if (!el) return;
  const t = now(), B = dayBreakdown(t);
  const pct = v => B.elapsed ? Math.min(100, v / B.elapsed * 100) : 0;
  const first = sessions.length ? dayStart(sessions.reduce((m, x) => Math.min(m, x.start), Infinity)) : dayStart(t);
  const days = Array.from({ length: 7 }, (_, i) => addDays(dayStart(t), i - 7)).map(d => ({ d, on: d >= first, b: d >= first ? dayBreakdown(d) : { inv: 0, rut: 0, untracked: 0, full: 0 } }));
  const prev = Array.from({ length: 7 }, (_, i) => addDays(dayStart(t), i - 14)).filter(d => d >= first).map(d => dayBreakdown(d));
  const onDays = days.filter(x => x.on);
  const avg = onDays.length ? onDays.reduce((p, c) => p + c.b.untracked, 0) / onDays.length : 0;
  const avgPrev = prev.length >= 3 ? prev.reduce((p, c) => p + c.untracked, 0) / prev.length : 0;
  const hasHist = onDays.length > 0;
  const diff = avg - avgPrev;
  const mx = Math.max(HOUR, ...days.map(x => x.b.full || 0));
  el.innerHTML = `<div class="tk-card day-card">
    <div class="day-head">
      <div><div class="tk-ph">Waktu hari ini</div><div class="tk-muted" style="font-size:12px;margin-top:4px">Jam bangun ${hhmm(B.w)} sampai ${hhmm(B.sl)}${B.started ? ", sudah berjalan " + fmtDur(B.elapsed) : ", belum dimulai"}</div></div>
      <button class="icon-btn" data-day-set title="Atur jam bangun dan tidur" aria-label="Atur jam bangun dan tidur"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>
    </div>
    <div class="day-bar" role="img" aria-label="Investasi ${fmtDur(B.inv)}, rutin ${fmtDur(B.rut)}, tidak tercatat ${fmtDur(B.untracked)}">
      <i style="width:${pct(B.inv)}%;background:var(--green)"></i><i style="width:${pct(B.rut)}%;background:#6f7a89"></i><i style="width:${pct(B.untracked)}%;background:var(--red)"></i>
    </div>
    <div class="day-nums">
      <div><span class="day-dot" style="background:var(--green)"></span><span class="tk-muted">Investasi</span><b class="tk-mono">${fmtDur(B.inv)}</b></div>
      <div><span class="day-dot" style="background:#6f7a89"></span><span class="tk-muted">Rutin</span><b class="tk-mono">${fmtDur(B.rut)}</b></div>
      <div><span class="day-dot" style="background:var(--red)"></span><span class="tk-muted">Tidak tercatat</span><b class="tk-mono" style="color:#f59a9a">${fmtDur(B.untracked)}</b></div>
    </div>
    <div class="day-trend">
      <div class="day-trend-chart">${days.map(x => { const b = x.b, h = v => (v / mx * 64).toFixed(1); return `<div class="day-col" title="${DNF[dow(x.d)]}: investasi ${fmtDur(b.inv)}, rutin ${fmtDur(b.rut)}, tidak tercatat ${fmtDur(b.untracked)}"><div class="day-stack"><i style="height:${h(b.untracked)}px;background:var(--red)"></i><i style="height:${h(b.rut)}px;background:#6f7a89"></i><i style="height:${h(b.inv)}px;background:var(--green)"></i></div><span>${DN[dow(x.d)]}</span></div>`; }).join("")}</div>
      <div class="day-trend-txt">${hasHist ? `<div class="tk-muted" style="font-size:12px">Rata-rata tidak tercatat ${onDays.length < 7 ? onDays.length + " hari" : "7 hari"} terakhir</div><div class="tk-mono" style="font-size:20px;font-weight:600;margin-top:4px">${fmtDur(avg)} <span style="font-size:12px;font-weight:500">per hari</span></div>${avgPrev ? `<div style="font-size:12px;margin-top:4px;color:${diff <= 0 ? "#7fd896" : "#f59a9a"}">${diff <= 0 ? "Turun " : "Naik "}${fmtDur(Math.abs(diff))} dari minggu sebelumnya</div>` : ""}` : ``}</div>
    </div>
  </div>`;
}
/* jam investasi 30 hari terakhir, dari catatan sesi */
function renderGrafik30(){
  const el = document.getElementById("grafik30"); if (!el) return;
  const today = dayStart(now()), v = Array.from({ length: 30 }, (_, i) => dayBreakdown(addDays(today, i - 29)).inv);
  const mx = Math.max(HOUR, ...v), p = v.map((x, i) => (i * 300 / 29).toFixed(1) + "," + (98 - x / mx * 92).toFixed(1)).join(" L");
  el.innerHTML = `<div class="card-head" style="padding:0 0 4px"><span class="card-title">Investasi 30 hari</span><span class="stat-hint" style="display:inline">${fmtDur(v.reduce((a, b) => a + b, 0))}</span></div>
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="Jam investasi 30 hari terakhir"><path d="M${p} L300,100 L0,100Z" fill="var(--green)" opacity=".14"/><path d="M${p}" fill="none" stroke="var(--green)" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
function openDaySettings(){
  const row = (k, label) => `<div class="day-set-row"><span>${label}</span><label class="set-in">Bangun <input class="field" type="time" id="ds_${k}_w" value="${daySet[k].wake}"></label><label class="set-in">Tidur <input class="field" type="time" id="ds_${k}_s" value="${daySet[k].sleep}"></label></div>`;
  const o = modal("tkDay", `<div class="modal-h"><h3>Jam bangun dan tidur</h3>${X_BTN}</div>
    <div class="modal-b">
      
      ${row("weekday", "Senin sampai Jumat")}${row("weekend", "Sabtu dan Minggu")}
    </div>
    <div class="modal-f"><button class="btn btn-ghost" data-close>Batal</button><button class="btn btn-primary" id="dsSave">Simpan</button></div>`);
  o.querySelector(".wk-modal").style.maxWidth = "560px";
  $("#dsSave").onclick = () => {
    const v = id => $("#" + id).value;
    if (![v("ds_weekday_w"), v("ds_weekday_s"), v("ds_weekend_w"), v("ds_weekend_s")].every(x => /^\d\d:\d\d$/.test(x))) return toast("Isi semua jam", true);
    daySet = { weekday: { wake: v("ds_weekday_w"), sleep: v("ds_weekday_s") }, weekend: { wake: v("ds_weekend_w"), sleep: v("ds_weekend_s") } };
    saveDay(); closeModal("tkDay"); renderDayCard(); toast("Jam bangun dan tidur disimpan");
  };
}

/* ---------- jeda otomatis saat laptop tidak dipakai ---------- */
let idleBusy = false, idleLastCheck = 0;
function idleCheck(){
  if (!window.desktop || !window.desktop.getIdle || f.settings.idleOn === false) return;
  if (f.status !== "running" || f.phase !== "focus" || idleBusy || now() - idleLastCheck < 15000) return;
  idleLastCheck = now(); idleBusy = true;
  window.desktop.getIdle().then(sec => idleHandle(sec)).catch(() => { idleBusy = false; });
}
/* ---------- laptop tidur atau aplikasi tertutup saat timer berjalan ---------- */
const GAP_MS = 90 * 1000;
let lastTickAt = 0;
function gapHandle(prev, gap){
  if (f.phase === "focus") {
    /* Fokus dihitung sampai tick terakhir, lalu dijeda. Pengguna memilih apakah waktu hilang itu dihitung. */
    const before = Math.max(0, prev - f.runStart);
    const room = Math.max(0, phaseMs("focus") - f.accum - before);
    f.accum += before; f.status = "paused"; f.beat = 0; saveF(); refresh(true);
    if (f.mode === "pomodoro" && room <= 0) { f.accum = phaseMs("focus"); f.runStart = now(); f.status = "running"; saveF(); return false; }
    showAway(prev, gap, f.mode === "pomodoro" ? Math.min(gap, room) : gap, "Laptop tidur atau aplikasi tertutup");
    return true;
  }
  /* Istirahat: waktu tidur ikut dihitung istirahat. Kalau istirahat habis selama itu, jangan mulai fokus sendiri. */
  if (leftMs() > 0) return false;
  F.nextPhase(false);
  const msg = "Istirahat sudah selesai saat laptop tidak dipakai. Tekan Mulai untuk fokus lagi.";
  toast(msg); notify("Pomodoro", msg);
  return true;
}
function showAway(since, awayMs, cut, head){
  idleBusy = true;
  const o = modal("tkIdle", `<div class="modal-h"><h3>${esc(head)}</h3></div>
      <div class="modal-b"><p style="line-height:1.6">Sejak <b>${hhmm(since)}</b> (${fmtDur(awayMs)}). Timer dijeda dan waktu itu <b>tidak dihitung</b>.</p>
      </div>
      <div class="modal-f"><button class="btn btn-ghost" id="idKeep">Tetap hitung</button><button class="btn btn-primary" id="idDrop">Lanjutkan tanpa itu</button></div>`);
  o.querySelector(".wk-modal").style.maxWidth = "480px";
  const done = () => { closeModal("tkIdle"); idleBusy = false; idleLastCheck = now(); };
  $("#idKeep").onclick = () => { f.accum += cut; F.start(); done(); toast("Waktu " + fmtDur(cut) + " tetap dihitung"); };
  $("#idDrop").onclick = () => { F.start(); done(); toast("Waktu itu tidak dihitung"); };
}
function idleHandle(sec){
  {
    const lim = (Number(f.settings.idleMin) || 10) * 60;
    if (sec < lim || f.status !== "running") { idleBusy = false; return; }
    const idleMs = sec * 1000, since = now() - idleMs;
    const cut = Math.max(0, Math.min(idleMs, now() - f.runStart));
    f.accum += Math.max(0, now() - f.runStart - cut); f.status = "paused"; saveF(); refresh(true);
    const o = modal("tkIdle", `<div class="modal-h"><h3>Kamu tidak aktif</h3></div>
      <div class="modal-b"><p style="line-height:1.6">Laptop tidak dipakai sejak <b>${hhmm(since)}</b> (${fmtDur(idleMs)}). Timer dijeda dan waktu itu <b>tidak dihitung</b>.</p>
      </div>
      <div class="modal-f"><button class="btn btn-ghost" id="idKeep">Tetap hitung</button><button class="btn btn-primary" id="idDrop">Buang dan lanjutkan</button></div>`);
    o.querySelector(".wk-modal").style.maxWidth = "480px";
    const done = () => { closeModal("tkIdle"); idleBusy = false; idleLastCheck = now(); };
    $("#idKeep").onclick = () => { f.accum += cut; F.start(); done(); toast("Waktu " + fmtDur(cut) + " tetap dihitung"); };
    $("#idDrop").onclick = () => { F.start(); done(); toast("Waktu tidak aktif dibuang"); };
  }
}

/* =====================================================================
   PROGRES: STATISTIK
   ===================================================================== */
function renderStats(){
  const el = $("#v-progres"); if (!el) return;
  if (WB.setNav && currentView() === "progres") WB.setNav([{ label: "Progres" }]);
  const t = now(), r = ui.statRange, off = ui.statOff;
  let a, b, title, buckets;
  if (r === "minggu") {
    a = addDays(weekStart(t), 7 * off); b = addDays(a, 7);
    const e2 = addDays(a, 6);
    title = new Date(a).getDate() + " " + MON[new Date(a).getMonth()] + " sampai " + new Date(e2).getDate() + " " + MON[new Date(e2).getMonth()] + " " + new Date(e2).getFullYear();
    buckets = Array.from({ length: 7 }, (_, i) => ({ a: addDays(a, i), b: addDays(a, i + 1), l: DN[i] }));
  } else if (r === "bulan") {
    const d = new Date(t); a = new Date(d.getFullYear(), d.getMonth() + off, 1).getTime(); b = new Date(d.getFullYear(), d.getMonth() + off + 1, 1).getTime();
    title = MONF[new Date(a).getMonth()] + " " + new Date(a).getFullYear();
    const nd = Math.round((b - a) / DAY);
    buckets = Array.from({ length: nd }, (_, i) => ({ a: addDays(a, i), b: addDays(a, i + 1), l: (i + 1) % 5 === 0 || i === 0 ? String(i + 1) : "" }));
  } else {
    const y = new Date(t).getFullYear() + off; a = new Date(y, 0, 1).getTime(); b = new Date(y + 1, 0, 1).getTime();
    title = String(y);
    buckets = Array.from({ length: 12 }, (_, i) => ({ a: new Date(y, i, 1).getTime(), b: new Date(y, i + 1, 1).getTime(), l: MON[i] }));
  }
  const ss = sessions.filter(x => x.start >= a && x.start < b);
  const total = ss.reduce((p, c) => p + c.dur, 0);
  const elapsedDays = Math.max(1, Math.ceil((Math.min(b, addDays(dayStart(t), 1)) - a) / DAY));
  const activeDays = new Set(ss.map(x => dayStart(x.start))).size;
  const bySub = new Map(); ss.forEach(x => bySub.set(x.subjectId || "", (bySub.get(x.subjectId || "") || 0) + x.dur));
  const byTag = new Map(); ss.forEach(x => { const s = subjById(x.subjectId); ((s && s.tags) || []).forEach(tg => byTag.set(tg, (byTag.get(tg) || 0) + x.dur)); });
  const vals = buckets.map(k => ss.filter(x => x.start >= k.a && x.start < k.b).reduce((p, c) => p + c.dur, 0));
  const max = Math.max(HOUR / 2, ...vals);
  const subRows = [...bySub.entries()].sort((x, y) => y[1] - x[1]).map(([id, ms]) => {
    const s = subjById(id) || { name: "Tanpa subjek", color: NOSUB_COLOR };
    const pct = total ? ms / total * 100 : 0;
    return `<div class="st-row"><span class="st-name"><span class="tk-dot" style="width:9px;height:9px;background:${s.color}"></span>${esc(s.name)}</span><div class="tk-bar st-bar"><i style="width:${pct}%;background:${s.color}"></i></div><span class="tk-mono st-v">${fmtDur(ms)}</span><span class="tk-mono st-p">${Math.round(pct)}%</span></div>`;
  }).join("");
  const tagMax = Math.max(1, ...byTag.values());
  const tagRows = [...byTag.entries()].sort((x, y) => y[1] - x[1]).map(([tg, ms]) => `<div class="st-row"><span class="st-name">${esc(tg)}</span><div class="tk-bar st-bar"><i style="width:${ms / tagMax * 100}%;background:var(--accent)"></i></div><span class="tk-mono st-v">${fmtDur(ms)}</span><span class="st-p"></span></div>`).join("");
  el.innerHTML = progTabs() + `
  <div style="max-width:1000px">
    <div class="cal-bar">
      <div class="cal-nav"><span class="cal-title">${title}</span><button class="cal-nb" data-st-nav="-1" aria-label="Sebelumnya">‹</button><button class="cal-nb" data-st-nav="1" aria-label="Berikutnya">›</button>${off ? `<button class="btn btn-ghost" data-st-nav="0" style="height:36px">Sekarang</button>` : ""}</div>
      <div class="seg"><button data-st-range="minggu" class="${r === "minggu" ? "on" : ""}">Minggu</button><button data-st-range="bulan" class="${r === "bulan" ? "on" : ""}">Bulan</button><button data-st-range="tahun" class="${r === "tahun" ? "on" : ""}">Tahun</button></div>
    </div>
    <div class="dt-stats" style="margin-top:0">
      <div class="tk-card dt-stat"><div class="tk-muted" style="font-size:12px">Total waktu</div><div class="dt-v">${fmtDur(total)}</div><div class="tk-muted" style="font-size:12px;margin-top:4px">Investasi ${fmtDur(ss.filter(x => !isRutin(x)).reduce((p, c) => p + c.dur, 0))}, rutin ${fmtDur(ss.filter(isRutin).reduce((p, c) => p + c.dur, 0))}</div></div>
      <div class="tk-card dt-stat"><div class="tk-muted" style="font-size:12px">Rata-rata per hari</div><div class="dt-v">${fmtDur(total / elapsedDays)}</div></div>
      <div class="tk-card dt-stat"><div class="tk-muted" style="font-size:12px">Hari aktif</div><div class="dt-v">${activeDays} <small>dari ${elapsedDays} hari</small></div></div>
    </div>
    <div class="tk-card tk-pad">
      <div style="font-size:15px;font-weight:600;margin-bottom:6px">${r === "tahun" ? "Waktu per bulan" : "Waktu per hari"}</div>
      <div class="dt-chart" style="gap:${r === "bulan" ? 3 : 10}px">${buckets.map((k, i) => `<div class="dt-col" title="${fmtDur(vals[i])}"><div class="dt-box sched ${r !== "tahun" && sameDay(k.a, t) ? "today" : ""}" style="height:110px">${vals[i] ? `<div class="dt-b" style="height:${Math.max(3, vals[i] / max * 110)}px;background:var(--accent);width:${r === "bulan" ? 70 : 52}%"></div>` : ""}</div><div class="dt-dl" style="color:var(--muted);min-height:16px">${k.l}</div>${r !== "bulan" ? `<div class="dt-dv">${vals[i] ? fmtDur(vals[i]) : "0m"}</div>` : ""}</div>`).join("")}</div>
    </div>
    <div class="tk-row" style="margin-top:16px">
      <div class="tk-card tk-pad tk-main"><div style="font-size:15px;font-weight:600;margin-bottom:10px">Distribusi per subjek</div>${subRows || `<div class="tk-muted" style="font-size:13px">Belum ada sesi pada periode ini.</div>`}</div>
      <div class="tk-card tk-pad tk-side" style="display:block"><div style="font-size:15px;font-weight:600;margin-bottom:10px">Per tag</div>${tagRows || `<div class="tk-muted" style="font-size:13px">Belum ada data tag.</div>`}</div>
    </div>
  </div>`;
}

/* =====================================================================
   BACKUP
   ===================================================================== */
const BACKUP_KEYS = ["workbench.ui.theme", "workbench.bisnis.v1", "workbench.racikan.v1", "workbench.akun.v1", "workbench.lomba.v1", "workbench.tasks.v1", K.subjects, K.sessions, K.tags, K.focus, K.oldPomo, "workbench.countdown.v1", "workbench.alarms.v1", "workbench.day.v1", "workbench.fc.decks.v1", "workbench.fc.cards.v1", "workbench.fc.log.v1", "workbench.bh.settings.v1", "workbench.bh.grammar.v1", "workbench.bh.sentences.v1", "workbench.bh.log.v1", "workbench.bh.settings.v2", "workbench.bh.patterns.v2", "workbench.bh.sentences.v2", "workbench.bh.progress.v2", "workbench.bh.log.v2", "workbench.bh.exam.v1", "workbench.music.v1", "workbench.diary.entries.v1", "workbench.diary.dreams.v1", "workbench.diary.settings.v1", "workbench.ideas.v1", "workbench.ideas.settings.v1", "workbench.fin.v1", "workbench.intel.v1", "workbench.intel.v2", "workbench.sambungan.v1"];
const MODUL_PREFIX = "workbench.modul.";
function snapshot(){
  const data = {};
  BACKUP_KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v !== null) data[k] = v; } catch (e) {} });
  /* data modul tambahan (workbench.modul.<id>) ikut dicadangkan */
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(MODUL_PREFIX)) data[k] = localStorage.getItem(k); } } catch (e) {}
  return JSON.stringify({ app: "workbench", version: 1, exportedAt: new Date().toISOString(), data }, null, 1);
}
function exportBackup(){
  const blob = new Blob([snapshot()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "orin-backup-" + toDateInput(now()) + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importBackup(file){
  const r = new FileReader();
  r.onload = () => restoreText(r.result);
  r.readAsText(file);
}
function restoreText(text, extra){
  {
    let j; try { j = JSON.parse(text); } catch (e) { toast("File bukan backup Orin", true); return; }
    if (!j || j.app !== "workbench" || !j.data) { toast("File bukan backup Orin", true); return; }
    confirmBox("Pulihkan backup?", "Semua data sekarang akan diganti dengan isi backup tanggal " + String(j.exportedAt || "").slice(0, 10) + ". Data sekarang otomatis dicadangkan dulu.", "Pulihkan", () => {
      try { if (window.desktop && window.desktop.backup) window.desktop.backup(snapshot(), "pre"); } catch (e) {}
      BACKUP_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
      try { Object.keys(localStorage).filter(k => k.startsWith(MODUL_PREFIX)).forEach(k => localStorage.removeItem(k)); } catch (e) {}
      Object.entries(j.data).forEach(([k, v]) => { if (BACKUP_KEYS.includes(k) || k.startsWith(MODUL_PREFIX)) try { localStorage.setItem(k, v); } catch (e) {} });
      location.reload();
    });
  }
}
function autoBackup(force){
  if (!window.desktop || !window.desktop.backup) return;
  try {
    const last = Number(localStorage.getItem("workbench.lastBackup") || 0);
    if (!force && now() - last < 6 * HOUR) return;
    window.desktop.backup(snapshot());
    localStorage.setItem("workbench.lastBackup", String(now()));
  } catch (e) {}
}
function openBackup(){
  const desk = !!(window.desktop && window.desktop.backup);
  const last = Number(localStorage.getItem("workbench.lastBackup") || 0);
  const o = modal("tkBackup", `
    <div class="modal-h"><h3>Data dan backup</h3>${X_BTN}</div>
    <div class="modal-b bk-box">
      
      ${desk ? `<div class="bk-item"><div><b>Backup otomatis</b><span>${last ? "Terakhir " + dateLabel(last) + " " + hhmm(last) : "Belum ada"}</span></div><div style="display:flex;gap:8px"><button class="btn btn-ghost" id="bkNow">Backup sekarang</button><button class="btn btn-ghost" id="bkOpen">Buka folder</button></div></div>` : ""}
      ${desk && window.desktop.mirrorGet ? `<div class="bk-item"><div><b>Salinan di cloud</b><span id="bkMirror">Memeriksa</span></div><div style="display:flex;gap:8px"><button class="btn btn-ghost" id="bkMirClr" hidden>Matikan</button><button class="btn btn-ghost" id="bkMirPick">Pilih folder</button></div></div>` : ""}
      <div class="bk-item"><div><b>Ekspor</b><span>Simpan semua data ke satu file</span></div><button class="btn btn-primary" id="bkExport">Ekspor</button></div>
      ${desk && window.desktop.mediaBackupFull ? `<div class="bk-item"><div><b>Backup lengkap</b><span>Data dan semua gambar ke satu folder, misalnya di flashdisk. <span id="bkMedia"></span></span></div><div style="display:flex;gap:8px"><button class="btn btn-ghost" id="bkFullIn">Pulihkan</button><button class="btn btn-primary" id="bkFull">Simpan</button></div></div>` : ""}
      ${desk && window.desktop.aiStatus ? `<div class="bk-item"><div><b>Kunci Gemini</b><span id="bkAi">Memeriksa</span></div><div style="display:flex;gap:8px"><input class="field" type="password" id="bkAiKunci" placeholder="Tempel kunci" autocomplete="off" style="width:150px"><button class="btn btn-ghost" id="bkAiSimpan">Simpan</button><button class="btn btn-ghost" id="bkAiHapus" hidden>Hapus</button></div></div>` : ""}
      <div class="bk-item"><div><b>Impor</b><span>Pulihkan dari file backup</span></div><label class="btn btn-ghost" style="cursor:pointer">Pilih file<input type="file" accept=".json,application/json" id="bkFile" hidden></label></div>
      <div class="tk-muted" style="font-size:12px">${subjects.length} subjek, ${sessions.length} sesi, ${WB.all().length} tugas</div>
    </div>`);
  o.querySelector(".wk-modal").style.maxWidth = "560px";
  $("#bkExport").onclick = exportBackup;
  $("#bkFile").onchange = e => { const fl = e.target.files[0]; if (fl) importBackup(fl); };
  if (desk && window.desktop.aiStatus) {
    const cat = () => window.desktop.aiStatus().then(s => { const el = $("#bkAi"), h = $("#bkAiHapus"); if (!el) return; el.textContent = s.ada ? "Tersimpan di laptop ini. Foto dan teks resep dikirim ke Google saat tombol AI ditekan." : "Untuk membaca foto resep dan struk. Di paket gratis, Google memakai isinya untuk memperbaiki produknya."; if (h) h.hidden = !s.ada; });
    cat();
    const simpanKunci = async k => { const r = await window.desktop.aiSimpan(k); if (r.error) return toast(r.error, true); $("#bkAiKunci").value = ""; toast(k ? "Kunci disimpan" : "Kunci dihapus"); cat(); };
    $("#bkAiSimpan").onclick = () => { const k = $("#bkAiKunci").value.trim(); if (k) simpanKunci(k); };
    $("#bkAiHapus").onclick = () => simpanKunci("");
  }
  if (desk) {
    $("#bkNow").onclick = () => { autoBackup(true); toast("Backup dibuat"); openBackup(); };
    $("#bkOpen").onclick = () => window.desktop.openBackups && window.desktop.openBackups();
    if (window.desktop.mirrorGet) {
      const paintMir = () => window.desktop.mirrorGet().then(m => {
        const el = $("#bkMirror"), c = $("#bkMirClr"); if (!el) return;
        el.textContent = !m.dir ? "Belum diatur. Pilih folder OneDrive atau Google Drive supaya data selamat kalau laptop rusak." : m.ok ? "Ke " + m.dir : "Folder tidak ditemukan: " + m.dir;
        el.title = m.dir || ""; if (c) c.hidden = !m.dir;
      });
      paintMir();
      $("#bkMirPick").onclick = async () => { const d = await window.desktop.mirrorPick(); if (d) { autoBackup(true); toast("Backup juga disalin ke " + d.split(/[\\/]/).pop()); } paintMir(); };
      $("#bkMirClr").onclick = async () => { await window.desktop.mirrorClear(); toast("Salinan cloud dimatikan"); paintMir(); };
    }
    if (window.desktop.mediaBackupFull) {
      window.desktop.mediaStats().then(m => { const el = $("#bkMedia"); if (el) el.textContent = m.n ? m.n + " gambar, " + (m.bytes / 1048576).toFixed(1).replace(".", ",") + " MB." : "Belum ada gambar."; });
      $("#bkFull").onclick = async () => {
        const r = await window.desktop.mediaBackupFull(snapshot());
        if (r && r.ok) toast("Backup lengkap tersimpan: " + r.dir.split(/[\\/]/).pop() + " (" + r.n + " gambar)");
        else if (!(r && r.canceled)) toast("Backup lengkap gagal disimpan", true);
      };
      $("#bkFullIn").onclick = async () => {
        const r = await window.desktop.mediaRestoreFull();
        if (r && r.ok) { closeModal("tkBackup"); restoreText(r.json); if (r.n) toast(r.n + " gambar disalin"); }
        else if (r && r.error === "nodata") toast("Folder itu bukan backup lengkap Orin (tidak ada data.json)", true);
        else if (!(r && r.canceled)) toast("Backup lengkap gagal dibaca", true);
      };
    }
  }
}

/* =====================================================================
   EVENTS (delegated)
   ===================================================================== */
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.isComposing && e.target && e.target.id === "tpIn") { e.preventDefault(); addTopic(); }
});
document.addEventListener("click", e => {
  const g = (sel) => e.target.closest(sel);
  let b;
  if ((b = g("[data-jam-tab]"))) {
    const t = b.dataset.jamTab; ui.jamTab = t;
    if (t === "pomodoro" && f.mode !== "pomodoro") F.setMode("pomodoro");
    else if (t === "stopwatch" && f.mode !== "timer") F.setMode("timer");
    renderFokus(); return;
  }
  if ((b = g("[data-prog-tab]"))) { ui.progTab = b.dataset.progTab; ui.detail = null; return renderSubjek(); }
  if ((b = g("[data-st-range]"))) { ui.statRange = b.dataset.stRange; ui.statOff = 0; return renderSubjek(); }
  if ((b = g("[data-st-nav]"))) { ui.statOff = +b.dataset.stNav === 0 ? 0 : ui.statOff + +b.dataset.stNav; return renderSubjek(); }
  if ((b = g("[data-cd-set]"))) { CD.set(+b.dataset.cdSet); return; }
  if ((b = g("[data-cd-save]"))) { CD.save(); return; }
  if ((b = g("[data-cd-load]"))) { CD.load(b.dataset.cdLoad); return; }
  if ((b = g("[data-cd-del]"))) { CD.del(b.dataset.cdDel); return; }
  if ((b = g("[data-cd-custom]"))) {
    const ms = ((+$("#cdH").value || 0) * 3600 + (+$("#cdM").value || 0) * 60 + (+$("#cdS").value || 0)) * 1000;
    if (ms < 1000 || ms > 24 * HOUR) { toast("Isi durasi antara 1 detik dan 24 jam", true); return; }
    CD.set(ms); return;
  }
  if ((b = g("[data-cd]"))) { b.dataset.cd === "toggle" ? CD.toggle() : CD.reset(); return; }
  if ((b = g("[data-al-new]"))) return openAlarmForm(null);
  if ((b = g("[data-al-edit]"))) return openAlarmForm(alarms.find(a => a.id === b.dataset.alEdit));
  if ((b = g("[data-al-del]"))) return deleteAlarm(b.dataset.alDel);
  if ((b = g("[data-al-tog]"))) { const a = alarms.find(x => x.id === b.dataset.alTog); if (a) { a.on = !a.on; a.lastFired = ""; saveAl(); renderFokus(); toast(a.on ? "Alarm " + a.time + " aktif, " + untilText(a) : "Alarm " + a.time + " dimatikan"); } return; }
  if ((b = g("[data-fk-pick]"))) { const pop = $("#fkPop"); openPicker(pop ? pop.hidden : false); return; }
  if ((b = g("[data-fk-subj]"))) return F.setSubject(b.dataset.fkSubj, b.dataset.fkPart || "");
  if ((b = g("[data-fk]"))) {
    const a = b.dataset.fk;
    if (a === "toggle") F.toggle(); else if (a === "stop") F.stop(); else if (a === "skip") F.skip();
    else if (a === "mini") { if (window.desktop) { unlockAudio(); window.desktop.miniOpen(); } else toast("Mini timer hanya ada di aplikasi desktop"); }
    return;
  }
  if ((b = g("[data-ftog]"))) { const k = b.dataset.ftog; f.settings[k] = !f.settings[k]; saveF(); renderFokus(); return; }
  if ((b = g("[data-sess-edit]"))) { e.stopPropagation(); const x = sessions.find(y => y.id === b.dataset.sessEdit); if (x) openSessionForm({ session: x }); return; }
  if ((b = g("[data-sess-del]"))) { e.stopPropagation(); return deleteSession(b.dataset.sessDel); }
  if ((b = g("[data-man-new]"))) return openSessionForm({ date: b.dataset.manNew, subjectId: b.dataset.manSubj || "" });
  if ((b = g("[data-out-add]"))) { e.stopPropagation(); return addOut(b.dataset.outAdd, 1); }
  if ((b = g("[data-out-sub]"))) { e.stopPropagation(); return addOut(b.dataset.outSub, -1); }
  if ((b = g("[data-part-ck]"))) {
    e.stopPropagation(); const sj = subjById(b.dataset.partCk), p = sj && (sj.parts || []).find(x => x.id === b.dataset.part);
    if (p) { p.done = !p.done; saveSubjects(); renderSubjek(); toast(p.done ? p.name + " dipahami" : p.name + " dibuka lagi"); }
    return;
  }
  if ((b = g("[data-sj-play]"))) { e.stopPropagation(); ui.jamTab = f.mode === "timer" ? "stopwatch" : "pomodoro"; F.setSubject(b.dataset.sjPlay, b.dataset.partPlay || ""); if (f.status !== "running") F.start(); location.hash = "jam"; return; }
  if ((b = g("[data-tp-tog]"))) return toggleTopic(b.dataset.tpTog);
  if ((b = g("[data-tp-edit]"))) return openTopicForm(b.dataset.tpEdit);
  if ((b = g("[data-tp-add]"))) return addTopic();
  if ((b = g("[data-sj-edit]"))) return openSubjectForm(subjById(b.dataset.sjEdit));
  if ((b = g("[data-sj-del]"))) return deleteSubject(b.dataset.sjDel);
  if ((b = g("[data-sj-new]"))) return openSubjectForm(null);
  if ((b = g("[data-sj-back]"))) { ui.detail = null; return renderSubjek(); }
  if ((b = g("[data-sj-open]"))) { ui.detail = b.dataset.sjOpen; ui.detailWeek = 0; renderSubjek(); window.scrollTo(0, 0); return; }
  if ((b = g("[data-sj-goto]"))) { ui.progTab = "subjek"; ui.detail = b.dataset.sjGoto; ui.detailWeek = 0; location.hash = "progres"; renderSubjek(); return; }
  if ((b = g("[data-dchart]"))) { ui.detailChart = b.dataset.dchart; return renderSubjek(); }
  if ((b = g("[data-dw]"))) { const v = +b.dataset.dw; ui.detailWeek = v === 0 ? 0 : ui.detailWeek + v; return renderSubjek(); }
  if ((b = g("[data-tagf]"))) { ui.tagFilter = b.dataset.tagf; return renderSubjek(); }
  if ((b = g("[data-tags-manage]"))) return openTagManager();
  if ((b = g("[data-task-open]"))) { e.stopPropagation(); const t = WB.store.tasks.get(b.dataset.taskOpen); if (t) WB.openTaskModal(t); return; }
  if ((b = g("[data-cal-mode]"))) { ui.calMode = b.dataset.calMode; ui.calCursor = ui.calSel; return renderKalender(); }
  if ((b = g("[data-cal-nav]"))) {
    const n = +b.dataset.calNav;
    if (ui.calMode === "bulan") { const d = new Date(ui.calCursor); ui.calCursor = new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); }
    else ui.calCursor = addDays(ui.calCursor, 7 * n);
    return renderKalender();
  }
  if ((b = g("[data-cal-today]"))) { ui.calCursor = ui.calSel = dayStart(now()); return renderKalender(); }
  if ((b = g("[data-cal-day]"))) { ui.calSel = dayStart(+b.dataset.calDay); return renderKalender(); }
  if ((b = g("[data-cal-task]"))) { const d = new Date(+b.dataset.calTask); d.setHours(23, 59, 0, 0); WB.openTaskModal({ due: WB.toLocalInput(d) }); return; }
  if ((b = g("#backupBtn"))) return openBackup();
  if ((b = g("[data-day-set]"))) return openDaySettings();
  if ((b = g("#hpBtn"))) { F.toggle(); return; }
});
document.addEventListener("change", e => {
  const i = e.target.closest("[data-fset]"); if (!i) return;
  const k = i.dataset.fset, v = Math.round(Number(i.value));
  const lim = { focus: [1, 180], short: [1, 60], long: [1, 90], every: [2, 10], idleMin: [2, 120] }[k];
  if (!v || v < lim[0] || v > lim[1]) { i.value = f.settings[k]; toast("Nilai harus antara " + lim[0] + " dan " + lim[1], true); return; }
  f.settings[k] = v; saveF(); renderFokus();
});
document.addEventListener("keydown", e => {
  if (e.key === " " && currentView() === "jam" && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName) && !$(".overlay.open")) {
    if (ui.jamTab === "pomodoro" || ui.jamTab === "stopwatch") { e.preventDefault(); F.toggle(); }
    else if (ui.jamTab === "timer") { e.preventDefault(); CD.toggle(); }
  }
});
if (window.desktop) {
  window.desktop.onCmd(cmd => { if (diserahkan) return; if (cmd === "toggle") { if (f.status === "idle" && cd.status !== "idle") CD.toggle(); else F.toggle(); return; } const cdOnly = f.status === "idle" && cd.status !== "idle"; if (cmd === "skip") { if (cdOnly) CD.reset(); else (f.mode === "pomodoro" ? F.skip() : F.stop()); } if (cmd === "reset") { if (cdOnly) CD.reset(); else F.stop(); } });
}

/* =====================================================================
   PUBLIC HOOKS used by index.html
   ===================================================================== */
ui.jamTab = window.Tidur && window.Tidur.berjalan() ? "tidur" : f.mode === "timer" ? "stopwatch" : "pomodoro";
window.WBT = {
  /* shared with flashcard.js */
  addSession: (subjectId, start, end, dur, source) => {
    if (diserahkan) {
      if (dur < MIN) return 0;
      try { window.WBInti.layanan.panggil("jam", "tambahSesi", subjectId || null, start, end, dur, source).catch(() => toast("Waktu belajar gagal dicatat: modul Waktu tidak menjawab", true)); } catch (e) { toast("Waktu belajar gagal dicatat", true); }
      return dur;
    }
    return addSession(subjectId, start, end, dur, source);
  },
  serahkan(ya){
    ya = !!ya; if (ya === diserahkan) return;
    diserahkan = ya; document.body.classList.toggle("waktu-modul", ya);
    muatUlangDariPenyimpanan(); refresh(true);
    if (currentView() === "beranda" || currentView() === "") renderDayCard();
  },
  muatUlang(){ if (diserahkan) { muatUlangDariPenyimpanan(); if (currentView() === "beranda" || currentView() === "") renderDayCard(); } },
  subjects: () => subjects,
  addSubject: (name, tags) => {
    name = String(name || "").trim().slice(0, 60); if (!name) return null;
    const dup = subjects.find(x => x.name.toLowerCase() === name.toLowerCase()); if (dup) return dup;
    const n = { id: uid(), name, color: COLORS[subjects.length % COLORS.length], tags: Array.isArray(tags) ? tags.slice(0, 5) : [], days: [true, true, true, true, true, false, false], period: "harian", hours: 1, createdAt: now(), parts: [] };
    subjects.push(n); saveSubjects(); refresh(true); return n;
  },
  subjById,
  focusActive: () => { const x = diserahkan ? load(K.focus, f) || f : f; return x.status !== "idle" && x.phase === "focus"; },
  pomoState: () => { const x = diserahkan ? load(K.focus, f) || f : f; return { mode: x.mode, phase: x.phase, status: x.status }; },
  kit: { modal, closeModal, confirmBox, undoToast, appTabs, fmtDur, X_BTN, ICON_EDIT, ICON_DEL, dayStart, addDays, dateLabel, hhmm, toDateInput, uid },
  tick: () => { if (!diserahkan) F.tick(); },
  _idle: sec => { idleBusy = true; idleHandle(sec); },
  toggle: F.toggle,
  onRoute(v){
    if (diserahkan) muatUlangDariPenyimpanan();
    if (v === "beranda" || v === "") renderDayCard();
    if (v === "jam") renderFokus();
    if (v === "progres") renderSubjek();
    if (v === "kalender") renderKalender();
  },
  onTasksChanged(){ if (currentView() === "beranda" || currentView() === "") renderDayCard(); if (currentView() === "kalender") renderKalender(); },
  minute(){ if (diserahkan) muatUlangDariPenyimpanan(); const today = dayStart(now()); if (ui.today !== today) { if (ui.calSel === ui.today) ui.calSel = today; if (ui.calCursor === ui.today) ui.calCursor = today; ui.today = today; } const v = currentView(); if (v === "beranda" || v === "") renderDayCard(); if (v === "progres" && !$(".overlay.open")) renderSubjek(); if (v === "kalender" && !$(".overlay.open")) renderKalender(); if (v === "jam" && !document.activeElement.matches("input") && !$(".overlay.open")) renderFokus(); autoBackup(false); }
};
window.WBT.onRoute(currentView());
paintLive();
setTimeout(() => autoBackup(false), 3000);
})();
