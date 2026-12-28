// GUARDX Lightweight Interactive SVG Bar Chart (Daily / Weekly / Monthly)

export function buildTrendData(visitors, range = 'Weekly') {
  const now = new Date();
  if (range === 'Daily') {
    const buckets = ['8AM', '10AM', '12PM', '2PM', '4PM', '6PM', '8PM'];
    const counts = new Array(buckets.length).fill(0);
    const todayStr = now.toDateString();
    visitors.forEach(v => {
      const d = new Date(v.entry_time);
      if (d.toDateString() === todayStr) {
        const idx = Math.min(buckets.length - 1, Math.max(0, Math.floor((d.getHours() - 7) / 2)));
        counts[idx]++;
      }
    });
    return buckets.map((label, i) => ({ label, value: counts[i] }));
  }

  if (range === 'Monthly') {
    const buckets = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const counts = [0, 0, 0, 0];
    visitors.forEach(v => {
      const d = new Date(v.entry_time);
      const diffDays = Math.floor((now - d) / 86400000);
      if (diffDays >= 0 && diffDays < 28) {
        const idx = 3 - Math.floor(diffDays / 7);
        counts[idx]++;
      }
    });
    return buckets.map((label, i) => ({ label, value: counts[i] }));
  }

  // Weekly (Mon - Sun)
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const counts = new Array(7).fill(0);
  visitors.forEach(v => {
    const d = new Date(v.entry_time);
    const dayIdx = (d.getDay() + 6) % 7;
    counts[dayIdx]++;
  });
  return days.map((label, i) => ({ label, value: counts[i] }));
}

export function renderBarChart(items, color = '#059669') {
  const maxVal = Math.max(4, ...items.map(i => i.value));
  const bars = items
    .map(item => {
      const pct = Math.max(8, Math.round((item.value / maxVal) * 100));
      return `
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:7px;min-width:34px">
          <div style="font-size:11px;font-weight:600;color:var(--text-muted);font-variant-numeric:tabular-nums">${item.value}</div>
          <div style="width:100%;max-width:30px;height:132px;background:var(--surface-alt);border-radius:9px;display:flex;align-items:flex-end;overflow:hidden">
            <div style="width:100%;height:${pct}%;background:${color};border-radius:8px 8px 0 0;transition:height .4s cubic-bezier(0.16,1,0.3,1)"></div>
          </div>
          <div style="font-size:11.5px;font-weight:500;color:var(--text-muted)">${item.label}</div>
        </div>
      `;
    })
    .join('');

  return `<div style="display:flex;align-items:flex-end;gap:10px;padding:12px 4px 4px;width:100%">${bars}</div>`;
}
