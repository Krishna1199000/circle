const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export const price = (n: number, currency = 'INR') =>
  n === 0
    ? 'Free'
    : currency === 'INR'
      ? `₹${inr.format(n)}`
      : new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);

/** "From ₹1,499", or a nudge to the ticketing site when a live event has no listed price */
export const fromPrice = (e: { price_from: number; currency?: string; ticket_url?: string }) =>
  e.ticket_url && !e.price_from ? 'See tickets' : `From ${price(e.price_from, e.currency)}`;

export const compact = (n: number) =>
  n >= 100000 ? `${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)}L` : n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);

/** "57.1M monthly listeners" ("57.1M listeners" when short), in millions the way Spotify shows it */
export const listenersLabel = (n: number | null | undefined, short = false) => {
  if (!n) return null;
  const amount = n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 100_000_000 ? 0 : 1)}M` : `${Math.round(n / 1000)}K`;
  return short ? `${amount} listeners` : `${amount} monthly listeners`;
};

export function dayLabel(iso: string, now = new Date()) {
  const d = new Date(iso);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const that = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((that.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return 'Tonight';
  if (diff === 1) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export const whenLabel = (iso: string) => `${dayLabel(iso)} · ${timeLabel(iso)}`;

export const distance = (km: number | null) =>
  km === null ? null : km < 1 ? `${Math.round(km * 1000)} m` : km > 50 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;

/** Next `n` days as ISO dates (local midnight) for date pickers */
export function nextDays(n: number) {
  const out: Date[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < n; i++) {
    out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Combines a date with a "8:30 PM" slot into an ISO string */
export function withSlot(day: Date, slot: string | null) {
  const d = new Date(day);
  if (!slot) {
    d.setHours(21, 0, 0, 0);
    return d.toISOString();
  }
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(slot.trim());
  if (m) {
    let h = Number(m[1]) % 12;
    if (m[3].toUpperCase() === 'PM') h += 12;
    d.setHours(h, Number(m[2]), 0, 0);
  }
  return d.toISOString();
}
