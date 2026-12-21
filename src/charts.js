'use strict';

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function niceMax(n) {
  if (n <= 0) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(n)));
  const unit = n / pow;
  const step = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;
  return step * pow;
}

function barChart(rows, opts) {
  const o = Object.assign({ width: 760, height: 220, pad: 30 }, opts || {});
  const values = rows.map((r) => Number(r.revenue || r.value || 0));
  const max = niceMax(Math.max.apply(null, values.concat([1])));
  const innerW = o.width - o.pad * 2;
  const innerH = o.height - o.pad * 2;
  const bw = innerW / rows.length;
  const bars = rows.map((r, i) => {
    const v = Number(r.revenue || r.value || 0);
    const h = Math.max(1, (v / max) * innerH);
    const x = o.pad + i * bw + bw * 0.18;
    const y = o.pad + innerH - h;
    const hi = i === rows.length - 1;
    return `<rect class="bar${hi ? ' hi' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"></rect>`;
  }).join('');
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = o.pad + innerH - f * innerH;
    return `<line class="grid-line" x1="${o.pad}" x2="${o.width - o.pad}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"></line>
      <text class="axis" x="${o.pad - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${Math.round(max * f)}</text>`;
  }).join('');
  const labels = rows.map((r, i) => {
    if (i % Math.ceil(rows.length / 7) !== 0 && i !== rows.length - 1) return '';
    const x = o.pad + i * bw + bw / 2;
    return `<text class="axis" x="${x.toFixed(1)}" y="${o.height - 8}" text-anchor="middle">${esc(r.label || '')}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${o.width} ${o.height}" preserveAspectRatio="none" role="img">${grid}${bars}${labels}</svg>`;
}

function lineChart(rows, opts) {
  const o = Object.assign({ width: 760, height: 220, pad: 30 }, opts || {});
  const values = rows.map((r) => Number(r.value || r.revenue || 0));
  const max = niceMax(Math.max.apply(null, values.concat([1])));
  const innerW = o.width - o.pad * 2;
  const innerH = o.height - o.pad * 2;
  const step = innerW / Math.max(1, rows.length - 1);
  const pts = values.map((v, i) => [o.pad + i * step, o.pad + innerH - (v / max) * innerH]);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${d} L${(o.pad + innerW).toFixed(1)},${(o.pad + innerH).toFixed(1)} L${o.pad},${(o.pad + innerH).toFixed(1)} Z`;
  const grid = [0, 0.5, 1].map((f) => {
    const y = o.pad + innerH - f * innerH;
    return `<line class="grid-line" x1="${o.pad}" x2="${o.width - o.pad}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"></line>`;
  }).join('');
  const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.4" fill="#a23b1f"></circle>`).join('');
  return `<svg class="chart" viewBox="0 0 ${o.width} ${o.height}" role="img">${grid}<path class="area" d="${area}"></path><path class="line" d="${d}"></path>${dots}</svg>`;
}

function donut(segments, opts) {
  const o = Object.assign({ size: 150, thickness: 20 }, opts || {});
  const total = segments.reduce((s, x) => s + Number(x.value || 0), 0) || 1;
  const r = (o.size - o.thickness) / 2;
  const c = o.size / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const colors = ['#1b1917', '#a23b1f', '#6b7f68', '#c9a227', '#7a6a55', '#9d9a92'];
  const arcs = segments.map((s, i) => {
    const frac = Number(s.value || 0) / total;
    const dash = `${(frac * circ).toFixed(1)} ${(circ - frac * circ).toFixed(1)}`;
    const el = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="${o.thickness}" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset * circ).toFixed(1)}" transform="rotate(-90 ${c} ${c})"></circle>`;
    offset += frac;
    return el;
  }).join('');
  return `<svg width="${o.size}" height="${o.size}" viewBox="0 0 ${o.size} ${o.size}" role="img">${arcs}</svg>`;
}

module.exports = { barChart, lineChart, donut, esc, niceMax };
