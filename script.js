'use strict';
const KEY = 'cadencelock.profile.v1', HKEY = 'cadencelock.history.v1';
const REPS = 3, PASS_MARK = 70, MIN_LEN = 6;
const $ = id => document.getElementById(id);
const input = $('pass'), tol = $('tol'), norm = $('norm'), result = $('result');

let times = [];      // performance.now() per typed character; length always === input.value.length
let reps = [];       // enrollment interval arrays
let phrase = '';     // passphrase being enrolled
let profile = load(KEY, null);
let history = load(HKEY, []);

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }

function getIntervals(ts) {
  const d = [];
  for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]);
  return d;
}

/* ---------- Scoring ----------
   per gap: allowed = max(expected * tolerance, 30ms)
            score   = max(0, 1 - |actual - expected| / (2 * allowed))
   similarity = mean(score) * 100.  Pass when >= PASS_MARK. */
function gapScore(expected, actual, tolerance) {
  const allowed = Math.max(expected * tolerance, 30);
  return Math.max(0, 1 - Math.abs(actual - expected) / (2 * allowed));
}
function scaleTo(expected, actual) {          // normalized mode: match overall speed
  const sa = actual.reduce((a, b) => a + b, 0), se = expected.slice(0, actual.length).reduce((a, b) => a + b, 0);
  return sa > 0 ? actual.map(v => v * se / sa) : actual;
}
function similarity(expected, actual) {
  const t = tol.value / 100;
  const a = norm.checked ? scaleTo(expected, actual) : actual;
  if (!a.length) return { pct: 0, scores: [], a };
  const scores = a.map((v, i) => gapScore(expected[i], v, t));
  return { pct: scores.reduce((x, y) => x + y, 0) / scores.length * 100, scores, a };
}

/* ---------- Input hygiene ---------- */
['paste', 'copy', 'cut', 'drop'].forEach(ev => input.addEventListener(ev, e => e.preventDefault()));
input.addEventListener('contextmenu', e => e.preventDefault());
['mouseup', 'focus'].forEach(ev => input.addEventListener(ev, () => input.setSelectionRange(input.value.length, input.value.length)));

input.addEventListener('keydown', e => {
  if (e.repeat) { e.preventDefault(); return; }                     // held keys never count
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) { e.preventDefault(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) { if (e.key.toLowerCase() === 'v') e.preventDefault(); return; }
  if (e.key.length !== 1) return;                                   // Shift, Caps, Backspace, Enter... never push a timestamp
  times.push(performance.now());                                    // 'S' (Shift+s) is one key => one timestamp
});
input.addEventListener('input', () => {
  // The text is the source of truth: drop timestamps for anything that was deleted.
  if (!input.value) times = [];
  while (times.length > input.value.length) times.pop();
  while (times.length < input.value.length) times.push(times[times.length - 1] ?? performance.now()); // safety (IME etc.)
  drawLive();
});

/* ---------- Visual cadence ---------- */
function drawBars(expected, actual, scores) {
  const box = $('bars'); box.textContent = '';
  const n = Math.max(expected.length, actual.length);
  const max = Math.max(1, ...expected, ...actual);
  for (let i = 0; i < n; i++) {
    const beat = document.createElement('div'); beat.className = 'beat';
    const e = document.createElement('b'); e.className = 'e';
    e.style.height = (expected[i] ? expected[i] / max * 100 : 0) + '%';
    beat.append(e);
    if (i < actual.length) {
      const a = document.createElement('b');
      a.className = 'a ' + (scores[i] >= 0.5 ? 'ok' : 'bad');
      a.style.height = Math.min(100, actual[i] / max * 100) + '%';
      beat.append(a);
    }
    const s = document.createElement('span'); s.textContent = i + 1; beat.append(s);
    beat.title = `Gap ${i + 1}: expected ${Math.round(expected[i] || 0)} ms` + (i < actual.length ? `, actual ${Math.round(actual[i])} ms` : '');
    box.append(beat);
  }
}
function drawLive() {
  const exp = profile ? profile.intervals : (reps[0] || []);
  if (!exp.length) return;
  const act = getIntervals(times).slice(0, exp.length);
  const r = similarity(exp, act);
  drawBars(exp, r.a, r.scores);
}

/* ---------- UI state ---------- */
function setStage() {
  $('stage-title').textContent = profile ? 'Unlock' : 'Enroll your rhythm';
  $('stage-help').textContent = profile
    ? 'Type your passphrase with your usual rhythm, then press Enter.'
    : `Type a passphrase (at least ${MIN_LEN} characters), then press Enter. Repeat it ${REPS} times, identically.`;
  $('submit').textContent = profile ? 'Unlock' : 'Submit rep';
  [...$('steps').children].forEach((li, i) => li.classList.toggle('done', profile ? true : i < reps.length));
  if (profile) drawBars(profile.intervals, [], []);
}
function say(msg, cls) { result.textContent = msg; result.className = 'result ' + cls; }
function renderHistory() {
  const ul = $('history'); ul.textContent = '';
  if (!history.length) { ul.innerHTML = '<li class="none">No attempts yet.</li>'; return; }
  history.forEach(h => {
    const li = document.createElement('li'); li.className = h.ok ? 'p' : 'f';
    li.textContent = `${h.time}  ${h.ok ? 'unlocked' : 'denied'}`;
    const s = document.createElement('span'); s.textContent = h.pct.toFixed(1) + '%'; li.append(s); ul.append(li);
  });
}
function clearTyping() { input.value = ''; times = []; input.focus(); }

/* ---------- Submit ---------- */
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const typed = input.value, iv = getIntervals(times);
  if (profile) return verify(typed, iv);
  enroll(typed, iv);
});

function enroll(typed, iv) {
  if (!reps.length) {
    if (typed.length < MIN_LEN) return say(`Passphrase needs at least ${MIN_LEN} characters.`, 'fail');
    phrase = typed;
  } else if (typed !== phrase) {
    return say('That did not match your passphrase. Type it again exactly.', 'fail'), clearTyping();
  }
  reps.push(iv);
  if (reps.length === REPS) {
    const avg = iv.map((_, i) => reps.reduce((s, r) => s + r[i], 0) / REPS);
    profile = { phrase, intervals: avg, enrolledAt: Date.now() };
    save(KEY, profile); reps = [];
    say('Profile saved. Now type the passphrase to unlock.', 'pass');
  } else say(`Rep ${reps.length} of ${REPS} saved.`, 'pass');
  setStage(); clearTyping();
}

function verify(typed, iv) {
  let pct = 0, scores = [], a = iv;
  if (typed === profile.phrase) { ({ pct, scores, a } = similarity(profile.intervals, iv)); }
  const ok = typed === profile.phrase && pct >= PASS_MARK;
  drawBars(profile.intervals, a, scores);
  say(typed === profile.phrase
    ? `${ok ? 'Unlocked' : 'Denied'}: rhythm match ${pct.toFixed(1)}% (needs ${PASS_MARK}%).`
    : 'Denied: wrong passphrase (0%).', ok ? 'pass' : 'fail');
  history = [{ ok, pct, time: new Date().toLocaleTimeString() }, ...history].slice(0, 5);
  save(HKEY, history); renderHistory(); clearTyping();
}

$('reset').addEventListener('click', () => {
  profile = null; reps = []; phrase = ''; history = [];
  try { localStorage.removeItem(KEY); localStorage.removeItem(HKEY); } catch { /* ignore */ }
  $('bars').textContent = ''; renderHistory(); setStage(); say('Profile cleared. Enroll again.', 'idle'); clearTyping();
});
tol.addEventListener('input', () => { $('tolOut').textContent = tol.value + '%'; drawLive(); });
norm.addEventListener('change', drawLive);

setStage(); renderHistory();