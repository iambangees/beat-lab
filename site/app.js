"use strict";
/* Beat Lab — a browser drum machine. Every sound is synthesized with
   WebAudio (oscillators + filtered noise); there are no audio files.
   The sequencer, pads and recorder all run fully on-device. */

// ---------- Instruments ----------
const INSTRUMENTS = [
  { id: "kick",  name: "Kick",     key: "a", color: "#ff5d5d" },
  { id: "snare", name: "Snare",    key: "s", color: "#ffa94d" },
  { id: "clap",  name: "Clap",     key: "d", color: "#ffd43b" },
  { id: "chat",  name: "Hat",      key: "f", color: "#69db7c" },
  { id: "ohat",  name: "Open Hat", key: "g", color: "#38d9a9" },
  { id: "tom",   name: "Tom",      key: "h", color: "#4dabf7" },
  { id: "rim",   name: "Rim",      key: "j", color: "#9775fa" },
  { id: "crash", name: "Crash",    key: "k", color: "#f783ac" },
];
const STEPS = 16;

// ---------- Preset patterns (row order matches INSTRUMENTS) ----------
// Each string is 16 steps; "x" = hit, "." = rest.
const PATTERNS = {
  empty: {
    label: "Empty",
    rows: ["................","................","................","................","................","................","................","................"],
  },
  house: {
    label: "House",
    rows: [
      "x...x...x...x...",
      "................",
      "....x.......x...",
      "................",
      "..x...x...x...x.",
      "................",
      "................",
      "x...............",
    ],
  },
  hiphop: {
    label: "Hip hop",
    rows: [
      "x......x..x.....",
      "....x.......x...",
      "................",
      "x.x.x.x.x.x.x.x.",
      "..............x.",
      "................",
      "..x...x...x...x.",
      "................",
    ],
  },
  afro: {
    label: "Afro bounce",
    rows: [
      "x.....x.x.......",
      "................",
      "....x.......x...",
      "x.x.x.x.x.x.x.x.",
      "................",
      "..x.......x.....",
      "x..x..x.x..x..x.",
      "................",
    ],
  },
  dancehall: {
    label: "Dancehall",
    rows: [
      "x.....x..x......",
      "................",
      "...x......x.....",
      "x.x.x.x.x.x.x.x.",
      "................",
      "................",
      "..x...x...x...x.",
      "x...............",
    ],
  },
};

function rowsToGrid(rows) {
  return rows.map((r) => r.split("").map((c) => c === "x"));
}
function gridToRows(grid) {
  return grid.map((row) => row.map((on) => (on ? "x" : ".")).join(""));
}
function emptyGrid() {
  return INSTRUMENTS.map(() => Array(STEPS).fill(false));
}

// ---------- Audio engine ----------
let ctx = null;
let master = null;
let recordDest = null;
let noiseBuffer = null;

function ensureAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 6;
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(comp);
  comp.connect(ctx.destination);
  recordDest = ctx.createMediaStreamDestination();
  comp.connect(recordDest);
  // 2 seconds of white noise, reused by every noise-based drum.
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function noiseSource() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}
function envGain(t, peak, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + decay);
  g.connect(master);
  return g;
}

const VOICES = {
  kick(t) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    osc.connect(envGain(t, 1.0, 0.26));
    osc.start(t); osc.stop(t + 0.3);
  },
  snare(t) {
    const n = noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 0.8;
    n.connect(bp); bp.connect(envGain(t, 0.7, 0.13));
    n.start(t); n.stop(t + 0.15);
    const osc = ctx.createOscillator();
    osc.type = "triangle"; osc.frequency.value = 190;
    osc.connect(envGain(t, 0.5, 0.08));
    osc.start(t); osc.stop(t + 0.1);
  },
  clap(t) {
    for (const off of [0, 0.012, 0.024]) {
      const n = noiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 1200; bp.Q.value = 1.6;
      n.connect(bp); bp.connect(envGain(t + off, 0.55, off === 0.024 ? 0.22 : 0.05));
      n.start(t + off); n.stop(t + off + 0.3);
    }
  },
  chat(t) {
    const n = noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 7800;
    n.connect(hp); hp.connect(envGain(t, 0.42, 0.05));
    n.start(t); n.stop(t + 0.07);
  },
  ohat(t) {
    const n = noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 7200;
    n.connect(hp); hp.connect(envGain(t, 0.4, 0.32));
    n.start(t); n.stop(t + 0.36);
  },
  tom(t) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(185, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.16);
    osc.connect(envGain(t, 0.8, 0.24));
    osc.start(t); osc.stop(t + 0.28);
  },
  rim(t) {
    const n = noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 1750; bp.Q.value = 7;
    n.connect(bp); bp.connect(envGain(t, 0.8, 0.035));
    n.start(t); n.stop(t + 0.05);
  },
  crash(t) {
    const n = noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 5800;
    n.connect(hp); hp.connect(envGain(t, 0.5, 1.1));
    n.start(t); n.stop(t + 1.2);
  },
};

function playInstrument(id, when) {
  ensureAudio();
  const t = when == null ? ctx.currentTime : when;
  VOICES[id](t);
}

// ---------- State ----------
const STORE_KEY = "bl-state-v1";
let grid = rowsToGrid(PATTERNS.afro.rows);
let bpm = 112;
let swing = 0; // 0..0.5, fraction of a 16th note

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ rows: gridToRows(grid), bpm, swing }));
  } catch (e) { /* storage unavailable; ignore */ }
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (Array.isArray(s.rows) && s.rows.length === INSTRUMENTS.length) grid = rowsToGrid(s.rows);
    if (typeof s.bpm === "number") bpm = Math.min(180, Math.max(60, s.bpm));
    if (typeof s.swing === "number") swing = Math.min(0.5, Math.max(0, s.swing));
  } catch (e) { /* corrupted state; keep defaults */ }
}

// ---------- Sequencer (lookahead scheduler) ----------
let playing = false;
let currentStep = 0;
let nextNoteTime = 0;
let timerID = null;
const SCHEDULE_AHEAD = 0.12;
const TICK_MS = 25;
const drawQueue = []; // {step, time} for UI highlighting

function stepDuration() { return 60 / bpm / 4; } // 16th notes

function scheduler() {
  while (nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD) {
    scheduleStep(currentStep, nextNoteTime);
    const dur = stepDuration();
    let t = nextNoteTime + dur;
    // Swing delays every second 16th by pushing the *next* note later is the
    // classic approach; here we delay odd steps themselves at schedule time.
    nextNoteTime = t;
    currentStep = (currentStep + 1) % STEPS;
  }
  timerID = setTimeout(scheduler, TICK_MS);
}

function scheduleStep(step, time) {
  const when = step % 2 === 1 ? time + swing * stepDuration() : time;
  for (let r = 0; r < INSTRUMENTS.length; r++) {
    if (grid[r][step]) playInstrument(INSTRUMENTS[r].id, when);
  }
  drawQueue.push({ step, time: when });
}

function startStop() {
  ensureAudio();
  if (playing) {
    playing = false;
    clearTimeout(timerID);
    drawQueue.length = 0;
    document.getElementById("playBtn").textContent = "▶ Play";
    clearStepHighlight();
  } else {
    playing = true;
    currentStep = 0;
    nextNoteTime = ctx.currentTime + 0.06;
    document.getElementById("playBtn").textContent = "⏸ Stop";
    scheduler();
    requestAnimationFrame(drawLoop);
  }
}

function drawLoop() {
  if (!playing) return;
  const now = ctx.currentTime;
  while (drawQueue.length && drawQueue[0].time <= now) {
    highlightStep(drawQueue.shift().step);
  }
  requestAnimationFrame(drawLoop);
}

// ---------- Recording ----------
let recorder = null;
let recChunks = [];
let recording = false;

function toggleRecord() {
  ensureAudio();
  const btn = document.getElementById("recBtn");
  const link = document.getElementById("dlLink");
  if (!recording) {
    recChunks = [];
    recorder = new MediaRecorder(recordDest.stream);
    recorder.ondataavailable = (e) => { if (e.data.size) recChunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(recChunks, { type: recorder.mimeType || "audio/webm" });
      link.href = URL.createObjectURL(blob);
      link.style.display = "inline-block";
    };
    recorder.start();
    recording = true;
    btn.textContent = "⏹ Stop rec";
    btn.classList.add("recording");
    link.style.display = "none";
  } else {
    recorder.stop();
    recording = false;
    btn.textContent = "⏺ Record";
    btn.classList.remove("recording");
  }
}

// ---------- UI ----------
const stepCells = []; // [row][step] -> element
let padEls = {};

function highlightStep(step) {
  document.querySelectorAll(".cell.now").forEach((el) => el.classList.remove("now"));
  document.querySelectorAll(".stepnum.now").forEach((el) => el.classList.remove("now"));
  for (let r = 0; r < INSTRUMENTS.length; r++) stepCells[r][step].classList.add("now");
  const num = document.querySelectorAll(".stepnum")[step];
  if (num) num.classList.add("now");
}
function clearStepHighlight() {
  document.querySelectorAll(".now").forEach((el) => el.classList.remove("now"));
}

function flashPad(id) {
  const el = padEls[id];
  if (!el) return;
  el.classList.add("hit");
  setTimeout(() => el.classList.remove("hit"), 130);
}

function buildUI() {
  // Pads
  const pads = document.getElementById("pads");
  INSTRUMENTS.forEach((inst) => {
    const b = document.createElement("button");
    b.className = "pad";
    b.style.setProperty("--c", inst.color);
    b.innerHTML = `<span class="padname">${inst.name}</span><span class="padkey">${inst.key.toUpperCase()}</span>`;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      playInstrument(inst.id);
      flashPad(inst.id);
    });
    pads.appendChild(b);
    padEls[inst.id] = b;
  });

  // Step numbers
  const nums = document.getElementById("stepnums");
  for (let s = 0; s < STEPS; s++) {
    const d = document.createElement("div");
    d.className = "stepnum" + (s % 4 === 0 ? " beat" : "");
    d.textContent = s + 1;
    nums.appendChild(d);
  }

  // Grid
  const gridEl = document.getElementById("grid");
  INSTRUMENTS.forEach((inst, r) => {
    const label = document.createElement("div");
    label.className = "rowlabel";
    label.style.setProperty("--c", inst.color);
    label.textContent = inst.name;
    gridEl.appendChild(label);
    stepCells.push([]);
    for (let s = 0; s < STEPS; s++) {
      const c = document.createElement("button");
      c.className = "cell" + (s % 4 === 0 ? " beat" : "");
      c.style.setProperty("--c", inst.color);
      c.setAttribute("aria-label", `${inst.name} step ${s + 1}`);
      c.addEventListener("click", () => {
        grid[r][s] = !grid[r][s];
        c.classList.toggle("on", grid[r][s]);
        if (grid[r][s]) { playInstrument(inst.id); flashPad(inst.id); }
        saveState();
      });
      gridEl.appendChild(c);
      stepCells[r].push(c);
    }
  });
  paintGrid();

  // Transport
  document.getElementById("playBtn").addEventListener("click", startStop);
  document.getElementById("recBtn").addEventListener("click", toggleRecord);
  const bpmEl = document.getElementById("bpm");
  const bpmVal = document.getElementById("bpmVal");
  bpmEl.value = bpm;
  bpmVal.textContent = bpm;
  bpmEl.addEventListener("input", () => {
    bpm = Number(bpmEl.value);
    bpmVal.textContent = bpm;
    saveState();
  });
  const swingEl = document.getElementById("swing");
  const swingVal = document.getElementById("swingVal");
  swingEl.value = Math.round(swing * 100);
  swingVal.textContent = Math.round(swing * 100) + "%";
  swingEl.addEventListener("input", () => {
    swing = Number(swingEl.value) / 100;
    swingVal.textContent = swingEl.value + "%";
    saveState();
  });

  // Presets
  const sel = document.getElementById("preset");
  Object.entries(PATTERNS).forEach(([id, p]) => {
    const o = document.createElement("option");
    o.value = id;
    o.textContent = p.label;
    sel.appendChild(o);
  });
  // Sync the dropdown with whatever pattern is actually loaded (the
  // default grid, or the auto-saved one) instead of always showing the
  // first option.
  const loadedRows = gridToRows(grid);
  const match = Object.entries(PATTERNS).find(
    ([, p]) => JSON.stringify(p.rows) === JSON.stringify(loadedRows)
  );
  if (match) sel.value = match[0];
  sel.addEventListener("change", () => {
    grid = rowsToGrid(PATTERNS[sel.value].rows);
    paintGrid();
    saveState();
  });
  document.getElementById("clearBtn").addEventListener("click", () => {
    grid = emptyGrid();
    paintGrid();
    sel.value = "empty";
    saveState();
  });

  // Keyboard pads
  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
    const inst = INSTRUMENTS.find((i) => i.key === e.key.toLowerCase());
    if (inst) { playInstrument(inst.id); flashPad(inst.id); }
    if (e.code === "Space" && e.target === document.body) { e.preventDefault(); startStop(); }
  });
}

function paintGrid() {
  for (let r = 0; r < INSTRUMENTS.length; r++) {
    for (let s = 0; s < STEPS; s++) {
      stepCells[r][s].classList.toggle("on", !!grid[r][s]);
    }
  }
}

if (typeof document !== "undefined") {
  loadState();
  document.addEventListener("DOMContentLoaded", buildUI);
}

// Exported for Node unit tests.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { INSTRUMENTS, PATTERNS, STEPS, rowsToGrid, gridToRows, emptyGrid };
}
