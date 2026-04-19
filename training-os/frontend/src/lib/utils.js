export function formatKg(kg) {
  if (kg == null) return '—';
  const n = Number(kg);
  return Number.isInteger(n) ? `${n} kg` : `${n.toFixed(1)} kg`;
}

export function formatDate(d) {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatRelative(d) {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  const days = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return formatDate(d);
}

export function parseTempo(tempo) {
  if (!tempo || tempo.length !== 4) return null;
  return {
    eccentric: tempo[0],
    pauseBottom: tempo[1],
    concentric: tempo[2],
    pauseTop: tempo[3]
  };
}

// Confidence badge color
export function confidenceColor(c) {
  return c === 'high'   ? 'text-emerald-400'
       : c === 'medium' ? 'text-amber-400'
       :                  'text-zinc-500';
}

// Phase label
export function phaseLabel(p) {
  return p === 1 ? 'Accumulation'
       : p === 2 ? 'Transmutation'
       : p === 3 ? 'Realization'
       : '—';
}
