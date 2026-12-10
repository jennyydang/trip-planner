const fmt = (d, opts) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, opts);

export function formatDateRange(start, end) {
  if (!start && !end) return 'Dates not set';
  if (start && !end) return `From ${fmt(start, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  if (!start && end) return `Until ${fmt(end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${fmt(start, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })} – ${fmt(end, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;
}

export function tripDays(start, end) {
  if (!start || !end) return null;
  const days = Math.round((new Date(end) - new Date(start)) / 86400000) + 1;
  return days > 0 ? days : null;
}

export function daysUntil(start) {
  if (!start) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${start}T00:00:00`) - today) / 86400000);
}
