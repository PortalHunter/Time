'use strict';
const T = window.Tracker;
const $ = id => document.getElementById(id);
const key = 'time-tracker-v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
const todayKey = T.dateKey(Date.now());
const initialDemoTime = T.atTime(todayKey, 10, 15);
const native = Boolean(window.desktopTracker);
let data = saved && saved.real && saved.demo ? saved : {
  mode: native ? 'real' : 'demo',
  real: T.create(),
  demo: T.sample(todayKey),
  demoTime: initialDemoTime
};
let demoAnchor = data.demoTime || initialDemoTime;
let wallAnchor = Date.now();
let playing = false;
let rate = 60;
let selectedDate = T.dateKey(now());
let editing = [];
let toastTimeout;
let snapshotKey = '';
let lastSave = 0;
let reportSnapshot = null;
let compact = native;
if (native) { document.body.classList.add('desktop-compact','native-app'); $('returnCompact').hidden = false; }
$('speed').value = String(rate);

function now() {
  if (data.mode === 'real') return Date.now();
  return demoAnchor + (playing ? (Date.now() - wallAnchor) * rate : 0);
}
function currentState() { return data[data.mode]; }
function save() {
  data.demoTime = data.mode === 'demo' ? now() : demoAnchor;
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { toast('Local storage is unavailable. Export your work before closing.'); }
  lastSave = Date.now();
}
function reanchor(time) { demoAnchor = time; wallAnchor = Date.now(); }
function fmtTime(t) {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(t));
}
function fmtDate(day) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(T.dayBounds(day)[0]));
}
function timeValue(t) {
  const d = new Date(t);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function esc(value) {
  return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function color(value) { return /^#[0-9a-f]{6}$/i.test(value) ? value : '#357cdb'; }
function validDate(day) { return /^\d{4}-\d{2}-\d{2}$/.test(day); }
function actualDuration(ms) {
  const m = Math.floor(Math.max(0, ms) / T.MINUTE);
  return Math.floor(m / 60) + 'h ' + m % 60 + 'm';
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { $('toast').hidden = true; }, 3400);
}
function getReport(t = now()) {
  const entries = T.blocks(currentState(), selectedDate, t);
  const rows = T.summaries(entries);
  return { entries, rows, total: entries.reduce((sum, entry) => sum + entry.end - entry.start, 0), decimal: rows.reduce((sum, row) => sum + row.hours, 0) };
}
function timelineRange(entries, day, t) {
  const [dayStart, dayEnd] = T.dayBounds(day);
  const earliest = Math.min(T.atTime(day, 8), ...entries.map(e => e.start), ...(T.dateKey(t) === day ? [t] : []));
  const latest = Math.max(T.atTime(day, 17), ...entries.map(e => e.end), ...(T.dateKey(t) === day ? [t] : []));
  const left = new Date(earliest);
  left.setMinutes(0, 0, 0);
  const right = new Date(latest);
  if (right.getMinutes() || right.getSeconds() || right.getMilliseconds()) right.setHours(right.getHours() + 1, 0, 0, 0);
  const start = Math.max(dayStart, left.getTime());
  const end = Math.min(dayEnd, Math.max(start + T.HOUR, right.getTime()));
  const ticks = [];
  const step = end - start > 12 * T.HOUR ? 2 * T.HOUR : T.HOUR;
  for (let tick = start; tick < end; tick += step) ticks.push(tick);
  ticks.push(end);
  return { start, end, ticks, position: time => (time - start) / (end - start) };
}
function renderTimeline(report, t) {
  const { entries, rows } = report;
  const range = timelineRange(entries, selectedDate, t);
  const pct = time => (range.position(time) * 100).toFixed(4) + '%';
  const grid = range.ticks.map(time => '<div class="gridline" style="left:' + pct(time) + '"></div>').join('');
  const blocks = entries.map(entry => {
    const width = (entry.end - entry.start) / (range.end - range.start) * 100;
    const title = entry.program.name + ' · ' + fmtTime(entry.start) + '–' + fmtTime(entry.end) + ' · ' + T.duration(entry.end - entry.start);
    return '<div class="time-block' + (entry.running ? ' running' : '') + '" style="left:' + pct(entry.start) + ';width:' + width.toFixed(4) + '%;background:' + color(entry.program.color) + '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + (width > 8 ? esc(entry.program.name) : '') + '</div>';
  }).join('');
  const marker = T.dateKey(t) === selectedDate && t >= range.start && t <= range.end ? '<div class="now-line" style="left:' + pct(t) + '" title="Current time"></div>' : '';
  $('timeline').innerHTML = '<div class="timeline-grid">' + grid + blocks + marker + '</div><div class="ticks">' + range.ticks.map(time => '<span class="tick" style="left:' + pct(time) + '">' + fmtTime(time).replace(':00','') + '</span>').join('') + '</div>';
  $('legend').innerHTML = rows.length ? rows.map(row => '<span class="legend-item"><span class="swatch" style="background:' + color(row.color) + '"></span>' + esc(row.name) + ' · ' + T.duration(row.milliseconds) + '</span>').join('') : '<span class="legend-empty">Your tracked intervals will appear here.</span>';
  $('activityCount').textContent = entries.length + (entries.length === 1 ? ' interval' : ' intervals');
  $('activity').innerHTML = entries.length ? [...entries].reverse().map(e => '<div class="activity-row"><span class="activity-name"><span class="swatch" style="background:' + color(e.program.color) + '"></span><strong>' + esc(e.program.name) + '</strong></span><span class="charge-label muted">' + esc(e.program.code) + '</span><span>' + fmtTime(e.start) + ' – ' + (e.running && e.end === t ? 'Now' : fmtTime(e.end)) + '</span><strong>' + T.duration(e.end - e.start) + '</strong></div>').join('') : '<div class="empty">No activity yet. Start a charge code to create a time block.</div>';
}
function renderSheet(report) {
  $('dateColumn').textContent = new Intl.DateTimeFormat('en-US', { weekday:'short', month:'2-digit', day:'2-digit' }).format(new Date(T.dayBounds(selectedDate)[0]));
  $('sheetRows').innerHTML = report.rows.length ? report.rows.map(row => '<tr><td>Work</td><td class="highlight">' + row.hours.toFixed(1) + '</td><td>' + row.hours.toFixed(1) + '</td><td class="project-code"><span class="legend-item"><span class="swatch" style="background:' + color(row.color) + '"></span>' + esc(row.code) + '</span></td>' + '<td class="blank-cell">—</td>'.repeat(5) + '</tr>').join('') : '<tr><td colspan="9" class="empty">No timesheet rows for this day.</td></tr>';
  $('sheetTotal').innerHTML = '<tr><td>Total hours</td><td>' + report.decimal.toFixed(1) + '</td><td>' + report.decimal.toFixed(1) + '</td><td colspan="6"></td></tr>';
}
function renderPrograms(t) {
  const state = currentState();
  const rows = T.summaries(T.blocks(state, T.dateKey(t), t));
  $('programButtons').innerHTML = state.programs.length ? state.programs.map(program => {
    const active = state.active?.program.id === program.id;
    const tracked = rows.find(row => row.code.trim().toUpperCase() === program.code.trim().toUpperCase());
    return '<button class="program-button' + (active ? ' active' : '') + '" data-id="' + esc(program.id) + '" style="--program-color:' + color(program.color) + '" aria-pressed="' + active + '"><span class="swatch" style="background:' + color(program.color) + '"></span><span class="program-text"><strong>' + esc(program.name) + '</strong><small>' + esc(program.code) + '</small></span><span class="program-time">' + T.duration(tracked?.milliseconds || 0) + '</span><span class="play-icon">' + (active ? '■' : '▶') + '</span></button>';
  }).join('') : '<div class="empty">Add a charge code in Settings.</div>';
}
function render(force = false) {
  const t = now(); const state = currentState();
  const clockParts = fmtTime(t).split(' ');
  $('clock').innerHTML = esc(clockParts[0]) + ' <small>' + esc(clockParts[1] || '') + '</small>';
  const mode = data.mode === 'demo';
  $('clockLabel').textContent = mode ? 'SIMULATED TIME' : 'LOCAL TIME';
  $('clockStatus').textContent = state.active ? 'Tracking' : 'Idle';
  $('clockStatus').classList.toggle('running', !!state.active);
  $('activeTimer').innerHTML = state.active ? '<strong>' + esc(state.active.program.name) + ' · ' + T.tickingDuration(t - state.active.start) + '</strong>' : 'Select a charge code to start tracking.';
  $('stopTimer').disabled = !state.active;
  if (mode && document.activeElement !== $('demoTime')) $('demoTime').value = timeValue(t);
  const newKey = data.mode + '|' + selectedDate + '|' + Math.floor(t / T.MINUTE) + '|' + state.sessions.length + '|' + (state.active?.program.id || '');
  if (force || newKey !== snapshotKey) {
    snapshotKey = newKey;
    $('reportDate').value = selectedDate;
    $('modeTitle').textContent = mode ? 'Demo mode' : 'Real-time mode';
    $('modeDescription').textContent = mode ? 'Simulated clock · local work data is separate' : 'System clock · activity is saved on this device';
    $('demoActions').hidden = !mode;
    $('exportTimeline').hidden = mode;
    $('exportCsv').hidden = mode;
    $('modeToggle').textContent = mode ? 'Use real time' : 'Switch to demo';
    $('play').textContent = playing ? 'Ⅱ Pause' : '▶ Run';
    const report = getReport(t);
    $('totalTime').textContent = actualDuration(report.total);
    $('decimalHours').innerHTML = report.decimal.toFixed(1) + '<span class="unit"> h</span>';
    $('projectCount').textContent = report.rows.length;
    $('blockCount').textContent = report.entries.length;
    renderTimeline(report, t); renderSheet(report); renderPrograms(t);
  }
  if (Date.now() - lastSave > 5000) save();
}
function update() { save(); render(true); }
function followClock(oldTime) {
  if (selectedDate === T.dateKey(oldTime)) selectedDate = T.dateKey(now());
}
function shiftDate(amount) {
  const d = new Date(T.dayBounds(selectedDate)[0]); d.setDate(d.getDate() + amount);
  selectedDate = T.dateKey(d); render(true);
}
$('prevDay').onclick = () => shiftDate(-1);
$('nextDay').onclick = () => shiftDate(1);
$('today').onclick = () => { selectedDate = T.dateKey(now()); render(true); };
$('reportDate').onchange = e => { if (validDate(e.target.value)) selectedDate = e.target.value; render(true); };
$('programButtons').onclick = e => {
  const button = e.target.closest('button[data-id]');
  if (!button) return;
  T.start(currentState(), button.dataset.id, now()); update();
};
$('stopTimer').onclick = () => { T.stop(currentState(), now()); update(); };
$('play').onclick = () => {
  reanchor(now()); playing = !playing; update();
};
$('speed').onchange = e => { reanchor(now()); rate = Number(e.target.value); update(); };
$('advance').onclick = () => {
  const previous = now(); reanchor(previous + 15 * T.MINUTE); followClock(previous); update();
};
$('demoTime').onchange = e => {
  if (!e.target.value) return;
  const previous = now();
  const [hour, minute] = e.target.value.split(':').map(Number);
  const proposed = T.atTime(T.dateKey(previous), hour, minute);
  const state = currentState();
  const earliestAllowed = Math.max(0, ...state.sessions.map(s => s.end), state.active?.start || 0);
  if (proposed < earliestAllowed) { toast('Choose a time after recorded activity, or reset the demo.'); render(true); return; }
  reanchor(proposed); update();
};
$('resetDemo').onclick = () => {
  const day = T.dateKey(now());
  const programs = data.demo.programs;
  data.demo = T.create(); data.demo.programs = programs;
  reanchor(T.atTime(day, 9)); selectedDate = day; playing = false;
  update(); toast('Demo reset to 9:00 AM.');
};
$('modeToggle').onclick = () => {
  if (data.mode === 'demo') { reanchor(now()); playing = false; data.mode = 'real'; }
  else { data.mode = 'demo'; reanchor(data.demoTime || initialDemoTime); }
  selectedDate = T.dateKey(now()); update();
};
function openSettings() {
  editing = currentState().programs.map(p => ({ ...p }));
  $('settingsError').textContent = '';
  if (compact) window.desktopTracker.expandDialog();
  renderSettings();
  $('settingsDialog').showModal();
}
function readSettings() {
  for (const row of $('settingsRows').children) {
    const program = editing.find(p => p.id === row.dataset.id);
    if (!program) continue;
    program.color = row.querySelector('[type=color]').value;
    program.name = row.querySelector('[name=name]').value;
    program.code = row.querySelector('[name=code]').value;
  }
}
function renderSettings() {
  $('settingsRows').innerHTML = editing.map(p => '<div class="setting-row" data-id="' + esc(p.id) + '"><label>Color<input type="color" value="' + color(p.color) + '" aria-label="Program color"></label><label>Button label<input name="name" value="' + esc(p.name) + '" required maxlength="50"></label><label>Work order<input name="code" value="' + esc(p.code) + '" required maxlength="50"></label><button type="button" class="remove-code" aria-label="Remove charge code">×</button></div>').join('');
}
for (const id of ['settingsTop','widgetSettings','editCodes']) $(id).onclick = openSettings;
$('addCode').onclick = () => {
  readSettings(); editing.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(), name:'', code:'', color:T.colors[editing.length % T.colors.length] }); renderSettings();
};
$('settingsRows').onclick = e => {
  if (!e.target.classList.contains('remove-code')) return;
  readSettings(); editing = editing.filter(p => p.id !== e.target.closest('.setting-row').dataset.id); renderSettings();
};
$('settingsForm').onsubmit = e => {
  if (e.submitter?.value !== 'save') return;
  e.preventDefault(); readSettings();
  const programs = editing.map(p => ({ ...p, name:p.name.trim(), code:p.code.trim() }));
  if (programs.some(p => !p.name || !p.code)) { $('settingsError').textContent = 'Every charge code needs a label and work order.'; return; }
  if (new Set(programs.map(p => p.code.toUpperCase())).size !== programs.length) { $('settingsError').textContent = 'Work order codes must be unique.'; return; }
  currentState().programs = programs;
  $('settingsDialog').close(); update(); toast('Charge code settings saved.');
};
$('settingsDialog').addEventListener('close', () => { if (compact) window.desktopTracker.compact(); });
function svgText(x, y, value, opts = '') {
  return '<text x="' + x + '" y="' + y + '" ' + opts + '>' + esc(value) + '</text>';
}
function timelineSvg(report, t) {
  const range = timelineRange(report.entries, selectedDate, t);
  const width = 1100, left = 58, right = 1042, barY = 122, barHeight = 53;
  const x = time => left + range.position(time) * (right - left);
  const entries = report.entries;
  const height = 284 + Math.max(1, entries.length) * 31;
  const ticks = range.ticks.map(time => '<line x1="' + x(time) + '" x2="' + x(time) + '" y1="' + barY + '" y2="' + (barY + barHeight) + '" stroke="#d4deea"/>' + svgText(x(time), 197, fmtTime(time).replace(':00',''), 'font-size="11" text-anchor="middle" fill="#60758e"')).join('');
  const blocks = entries.map(e => '<rect x="' + x(e.start) + '" y="' + (barY + 6) + '" width="' + Math.max(1, x(e.end) - x(e.start)) + '" height="' + (barHeight - 12) + '" rx="3" fill="' + color(e.program.color) + '"><title>' + esc(e.program.name + ' ' + fmtTime(e.start) + ' – ' + fmtTime(e.end)) + '</title></rect>').join('');
  const activity = entries.map((e, i) => {
    const y = 263 + i * 31;
    return '<rect x="' + left + '" y="' + (y - 11) + '" width="11" height="11" rx="2" fill="' + color(e.program.color) + '"/>' + svgText(77, y, e.program.name.slice(0,50), 'font-size="13" font-weight="600"') + svgText(465, y, e.program.code.slice(0,50), 'font-size="13" fill="#526781"') + svgText(780, y, fmtTime(e.start) + ' – ' + fmtTime(e.end), 'font-size="13"') + svgText(right, y, T.duration(e.end-e.start), 'font-size="13" font-weight="700" text-anchor="end"');
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" font-family="Arial, sans-serif" fill="#172c47"><rect width="100%" height="100%" fill="#fff"/>' + svgText(left, 45, 'Workday timeline', 'font-size="28" font-weight="700"') + svgText(left, 72, fmtDate(selectedDate), 'font-size="14" fill="#60758e"') + svgText(right, 45, actualDuration(report.total) + ' tracked', 'font-size="21" font-weight="700" text-anchor="end"') + svgText(right, 72, report.decimal.toFixed(1) + ' timesheet hours', 'font-size="14" fill="#60758e" text-anchor="end"') + '<rect x="' + left + '" y="' + barY + '" width="' + (right-left) + '" height="' + barHeight + '" rx="6" fill="#f1f4f8"/>' + ticks + blocks + svgText(left, 235, 'ACTIVITY LOG', 'font-size="11" font-weight="700" letter-spacing="1" fill="#60758e"') + (activity || svgText(left, 263, 'No activity recorded', 'font-size="13"')) + '</svg>';
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
function filePair(snapshot = null) {
  if (snapshot) return snapshot;
  const t = now(), report = getReport(t);
  const prefix = 'time-tracker-' + selectedDate;
  return [{ name:prefix + '-timeline.svg', content:timelineSvg(report,t), type:'image/svg+xml' }, { name:prefix + '-timesheet.csv', content:T.csv(report.rows,selectedDate), type:'text/csv;charset=utf-8' }];
}
function exportOne(index, snapshot = null) {
  const file = filePair(snapshot)[index]; download(file.name,file.content,file.type); toast('Exported ' + (index === 0 ? 'visual timeline' : 'timesheet CSV') + '.');
}
// Store both export files in a standards-compatible ZIP without third-party dependencies.
function zipFiles(files) {
  const encoder = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0, centralSize = 0;
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  for (const file of files) {
    const name = encoder.encode(file.name), bytes = encoder.encode(file.content), check = crc32(bytes);
    const local = new Uint8Array(30 + name.length), l = new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(6,0x800,true); l.setUint16(12,33,true);
    l.setUint32(14,check,true); l.setUint32(18,bytes.length,true); l.setUint32(22,bytes.length,true); l.setUint16(26,name.length,true); local.set(name,30);
    const entry = new Uint8Array(46+name.length), c = new DataView(entry.buffer);
    c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true); c.setUint16(6,20,true); c.setUint16(8,0x800,true); c.setUint16(14,33,true);
    c.setUint32(16,check,true); c.setUint32(20,bytes.length,true); c.setUint32(24,bytes.length,true); c.setUint16(28,name.length,true); c.setUint32(42,offset,true); entry.set(name,46);
    chunks.push(local,bytes); central.push(entry); offset += local.length + bytes.length; centralSize += entry.length;
  }
  const end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true); e.setUint16(8,files.length,true); e.setUint16(10,files.length,true); e.setUint32(12,centralSize,true); e.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end], {type:'application/zip'});
}
$('exportTimeline').onclick = () => exportOne(0);
$('exportCsv').onclick = () => exportOne(1);
$('downloadTimeline').onclick = () => exportOne(0, reportSnapshot);
$('downloadCsv').onclick = () => exportOne(1, reportSnapshot);
function showDailyReport() {
  selectedDate = T.dateKey(now());
  render(true);
  const report = getReport();
  $('exportDateLabel').textContent = fmtDate(selectedDate);
  $('reportActual').textContent = actualDuration(report.total);
  $('reportDecimal').textContent = report.decimal.toFixed(1) + ' h';
  $('reportCodes').textContent = report.rows.length;
  $('reportTimeline').innerHTML = $('timeline').innerHTML;
  $('reportLegend').innerHTML = $('legend').innerHTML;
  $('reportActivity').innerHTML = $('activity').innerHTML;
  const table = document.querySelector('.sheet-card table').cloneNode(true);
  for (const element of table.querySelectorAll('[id]')) element.removeAttribute('id');
  $('reportTable').replaceChildren(table);
  $('reportDownloads').hidden = data.mode === 'demo';
  reportSnapshot = filePair();
  if (compact) window.desktopTracker.dashboard();
  $('exportDialog').showModal();
}
$('exportDay').onclick = showDailyReport;
$('closeExport').onclick = $('doneReport').onclick = () => $('exportDialog').close();
$('exportDialog').addEventListener('close', () => { reportSnapshot = null; if (compact) window.desktopTracker.compact(); });
$('downloadBoth').onclick = () => {
  const files = filePair(reportSnapshot);
  download(files[0].name.replace('-timeline.svg','.zip'),zipFiles(files),'application/zip');
  toast('Exported both formats.');
};
$('widgetToggle').onclick = () => {
  if (native) { if (compact) window.desktopTracker.hide(); else window.desktopTracker.showCompact(); return; }
  const collapsed = document.querySelector('.applet').classList.toggle('collapsed');
  $('widgetToggle').textContent = collapsed ? '+' : '−';
  $('widgetToggle').setAttribute('aria-label',collapsed ? 'Expand tracker' : 'Minimize tracker');
};
$('openDashboard').onclick = () => window.desktopTracker.dashboard();
$('returnCompact').onclick = () => window.desktopTracker.showCompact();
if (native) window.desktopTracker.onView(view => {
  compact = view === 'compact';
  document.body.classList.toggle('desktop-compact',compact);
  render(true);
});
let lastClockDay = T.dateKey(now());
setInterval(() => {
  const newDay = T.dateKey(now());
  if (newDay !== lastClockDay && selectedDate === lastClockDay) selectedDate = newDay;
  lastClockDay = newDay;
  render();
}, 500);
window.addEventListener('beforeunload',save);
render(true);
