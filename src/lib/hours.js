// Opening hours, as written on OpenStreetMap (e.g. "Mo-Fr 09:00-18:00; Sa 10:00-14:00")
// or typed by hand. We show them nicely, and work out "open now" for the
// common simple forms. Anything we can't read is just shown as written.

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY_NAMES = { Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun', PH: 'Holidays' };

export function prettyHours(text) {
  if (!text) return [];
  if (text.trim() === '24/7') return ['Open 24 hours'];
  return text
    .split(';')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) =>
      r
        .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAY_NAMES[d])
        .replace(/\boff\b|\bclosed\b/gi, 'closed')
        .replace(/-/g, '–')
        .replace(/,(?=\S)/g, ', ')
    );
}

function parseDays(spec) {
  const out = new Set();
  for (const part of spec.split(',')) {
    const m = part.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return null;
    const a = DAYS.indexOf(m[1]);
    const b = m[2] ? DAYS.indexOf(m[2]) : a;
    for (let i = a; ; i = (i + 1) % 7) {
      out.add(i);
      if (i === b) break;
    }
  }
  return out;
}

const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** true / false when we can tell, null when we can't. */
export function isOpenAt(text, date = new Date()) {
  if (!text) return null;
  const t = text.trim();
  if (t === '24/7') return true;
  const day = (date.getDay() + 6) % 7; // Monday = 0
  const prevDay = (day + 6) % 7;
  const now = date.getHours() * 60 + date.getMinutes();
  let result = false;
  let matchedToday = false;
  for (const raw of t.split(';').map((r) => r.trim()).filter(Boolean)) {
    if (/^PH\b/.test(raw)) continue; // holidays: ignore
    const m = raw.match(/^(?:([A-Za-z,-]+)\s+)?(.+)$/);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1]) : new Set([0, 1, 2, 3, 4, 5, 6]);
    if (!days) return null;
    const times = m[2].trim();
    const closed = /^(off|closed)$/i.test(times);
    const ranges = closed ? [] : times.split(',').map((s) => s.trim());
    for (const r of ranges) if (!/^\d{1,2}:\d{2}-\d{1,2}:\d{2}\+?$/.test(r)) return null;
    // later rules override earlier ones for the same day
    if (days.has(day)) {
      matchedToday = true;
      result = ranges.some((r) => {
        const [a, b] = r.replace('+', '').split('-').map(toMin);
        return b > a ? now >= a && now < b : now >= a; // past midnight: open from a until midnight today
      });
    }
    // a range that ran past midnight yesterday
    if (!closed && days.has(prevDay) && !result) {
      result = ranges.some((r) => {
        const [a, b] = r.replace('+', '').split('-').map(toMin);
        return b <= a && now < b;
      });
    }
  }
  return matchedToday || result ? result : false;
}
