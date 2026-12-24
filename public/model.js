(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.Tracker = model;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  const MINUTE = 60000;
  const HOUR = 60 * MINUTE;
  const colors = ['#e55559', '#357cdb', '#159b83', '#a16ce0', '#ef9b36', '#197c9a', '#d361a4', '#76869c'];
  const defaults = [
    { id: 'p1', name: 'Program Alpha', code: 'PRJ-1001', color: colors[0] },
    { id: 'p2', name: 'Program Bravo', code: 'PRJ-2002', color: colors[1] },
    { id: 'p3', name: 'Program Charlie', code: 'PRJ-3003', color: colors[2] }
  ];

  function dateKey(t) {
    const d = new Date(t);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }
  function dayBounds(key) {
    const [year, month, day] = key.split('-').map(Number);
    return [new Date(year, month - 1, day).getTime(), new Date(year, month - 1, day + 1).getTime()];
  }
  function atTime(key, hour, minute = 0) {
    const d = new Date(dayBounds(key)[0]);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }
  function create() {
    return { programs: defaults.map(p => ({ ...p })), sessions: [], active: null };
  }
  function start(state, id, now) {
    if (state.active?.program.id === id) { stop(state, now); return; }
    const program = state.programs.find(p => p.id === id);
    if (!program) return;
    stop(state, now);
    state.active = { program: { ...program }, start: now };
  }
  function stop(state, now) {
    if (!state.active) return;
    const { program, start } = state.active;
    if (now > start) state.sessions.push({ program, start, end: now });
    state.active = null;
  }
  function blocks(state, key, now) {
    const [begin, end] = dayBounds(key);
    const sessions = state.sessions.concat(state.active && now > state.active.start
      ? [{ ...state.active, end: now, running: true }] : []);
    return sessions.filter(s => s.end > begin && s.start < end)
      .map(s => ({ ...s, start: Math.max(begin, s.start), end: Math.min(end, s.end) }))
      .sort((a, b) => a.start - b.start);
  }
  function summaries(entries) {
    const map = new Map();
    for (const entry of entries) {
      const key = entry.program.code.trim().toUpperCase();
      if (!map.has(key)) map.set(key, { ...entry.program, milliseconds: 0, blocks: 0 });
      const row = map.get(key);
      row.milliseconds += entry.end - entry.start;
      row.blocks++;
    }
    return [...map.values()].map(row => ({ ...row, hours: Math.round(row.milliseconds / HOUR * 10) / 10 }));
  }
  function minutes(ms) { return Math.floor(Math.max(0, ms) / MINUTE); }
  function duration(ms) {
    const m = minutes(ms);
    return (m >= 60 ? Math.floor(m / 60) + 'h ' : '') + (m % 60) + 'm';
  }
  function tickingDuration(ms) {
    const seconds = Math.floor(Math.max(0, ms) / 1000);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function sample(key) {
    const state = create();
    state.sessions = [
      { program: { ...state.programs[0] }, start: atTime(key, 9), end: atTime(key, 10) },
      { program: { ...state.programs[1] }, start: atTime(key, 10), end: atTime(key, 10, 15) }
    ];
    return state;
  }
  function csvCell(value) {
    const safe = String(value ?? '');
    return '"' + ( /^[=+\-@\t\r]/.test(safe) ? "'" + safe : safe).replace(/"/g, '""') + '"';
  }
  function csv(rows, key) {
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: '2-digit', day: '2-digit' }).format(new Date(dayBounds(key)[0]));
    const headings = ['Code', day, 'Total Hours', 'Project / Work Order', 'Reporting Group', 'Operation Num', 'Remove Holiday', 'Employee Approved', 'Comments'];
    const lines = rows.map(row => ['Work', row.hours.toFixed(1), row.hours.toFixed(1), row.code, '', '', '', '', '']);
    return '\uFEFF' + [headings, ...lines, ['Total Hours', rows.reduce((n, r) => n + r.hours, 0).toFixed(1), rows.reduce((n, r) => n + r.hours, 0).toFixed(1)]]
      .map(row => row.map(csvCell).join(',')).join('\r\n');
  }
  return { MINUTE, HOUR, colors, dateKey, dayBounds, atTime, create, start, stop, blocks, summaries, duration, tickingDuration, sample, csv };
});
