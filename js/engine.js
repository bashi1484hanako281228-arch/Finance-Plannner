import { minutes, duration } from './model.js';
const DAY = 86400000;
export const stamp = s => Date.parse(s + 'T00:00:00Z');
const iso = t => new Date(t).toISOString().slice(0, 10);
export const shiftDay = (s, n) => iso(stamp(s) + n * DAY);
export function shiftMonth(m, n) {
    const d = new Date(stamp(m + '-01'));
    d.setUTCMonth(d.getUTCMonth() + n);
    return iso(+d).slice(0, 7);
}
export const monthEnd = m => shiftDay(shiftMonth(m, 1) + '-01', -1);
export function weekBounds(day) {
    const start = shiftDay(day, -((new Date(stamp(day)).getUTCDay() + 6) % 7));
    return [start, shiftDay(start, 6)];
}
function due(m, day) { return m + '-' + String(Math.min(day, Number(monthEnd(m).slice(8)))).padStart(2, '0'); }
// A shift belongs to its start weekday. Allocate the net wage proportionally
// over the two calendar dates and give the second date the rounding remainder.
export function incomeBetween(x, from, to, overrides = []) {
    if (from > to || to < x.from || (x.to && from > shiftDay(x.to, 1)))
        return 0;
    if (x.type === 'monthly') {
        let sum = 0;
        for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = shiftMonth(m, 1)) {
            const date = due(m, x.payday);
            if (date >= from && date <= to && date >= x.from && (!x.to || date <= x.to))
                sum += x.amount;
        }
        return sum;
    }
    const changes = new Map(overrides.filter(o => o.source === x.id).map(o => [o.date,o]));
    let total = 0;
    const a = stamp(from), b = stamp(to);
    const last = x.to ? Math.min(b, stamp(x.to)) : b;
    for (let t = Math.max(a - DAY, stamp(x.from)); t <= last; t += DAY) {
        const override = changes.get(iso(t));
        if (override?.mode === 'cancel' || (!override && !x.days.includes(new Date(t).getUTCDay())))
            continue;
        const shift = override || x;
        const length = duration(shift.start,shift.end);
        const net = Math.round((length-shift.pause)*x.amount/60);
        const first = Math.round(net*Math.min(1440-minutes(shift.start),length)/length);
        if (t >= a)
            total += first + shift.travel;
        if (t + DAY >= a && t + DAY <= b)
            total += net - first;
    }
    return total;
}
export function expenseBetween(x, from, to) {
    if (from > to || x.date > to)
        return 0;
    if (['once', 'variable'].includes(x.type))
        return x.date >= from ? x.amount : 0;
    let total = 0;
    for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = shiftMonth(m, 1)) {
        if (x.type === 'annual' && m.slice(5) !== x.date.slice(5, 7))
            continue;
        const d = due(m, Number(x.date.slice(8)));
        if (d >= from && d <= to && d >= x.date)
            total += x.amount;
    }
    return total;
}
export function flow(d, m, from = m + '-01') {
    const end = monthEnd(m), days = Number(end.slice(8));
    const fraction = Math.max(0, (stamp(end) - stamp(from)) / DAY + 1) / days;
    const income = d.incomes.reduce((sum, x) => sum + (!d.settings.confirmed || x.confirmed ? incomeBetween(x, from, end, d.shiftOverrides) : 0), 0);
    const costs = d.expenses.reduce((sum, x) => sum + expenseBetween(x, from, end), 0);
    const spending = Math.round(d.settings.spending * fraction), surplus = income - costs - spending;
    const savings = d.settings.cap ? Math.min(surplus, Math.round(d.settings.target * fraction)) : surplus;
    return { income, costs, spending, expenses: costs + spending, surplus, savings };
}
export const active = p => !['保留', '購入済み'].includes(p.status);
export function totals(plans) {
    const bucket = () => ({ low: 0, budget: 0, high: 0, count: 0 });
    const base = bucket(), extra = bucket();
    for (const p of plans.filter(active)) {
        const b = p.extra ? extra : base;
        b.count++;
        for (const k of ['low', 'budget', 'high'])
            b[k] += p[k];
    }
    return { base, extra };
}
export function simulate(d) {
    const s = d.settings, queue = d.plans.filter(p => active(p) && (s.extra || !p.extra));
    const months = [], purchases = new Map();
    let balance = s.balance, index = 0;
    for (let i = 0; i < s.horizon; i++) {
        const m = shiftMonth(s.asOf.slice(0, 7), i);
        const f = flow(d, m, i === 0 ? shiftDay(s.asOf, 1) : m + '-01');
        balance += f.savings;
        const before = balance;
        while (index < queue.length) {
            const p = queue[index], cost = p[s.price];
            if ((p.desired && p.desired > m) || balance - cost < s.reserve)
                break;
            balance -= cost;
            purchases.set(p.id, { month: m, after: balance, cost });
            index++;
        }
        months.push({ month: m, before, after: balance, purchased: before - balance, ...f });
    }
    const cost = queue.reduce((n, p) => n + p[s.price], 0);
    return { months, purchases, queue, cost, progress: cost ? Math.min(100, Math.floor(100 * Math.max(0, s.balance - s.reserve) / cost)) : queue.length ? 100 : 0,
        completed: queue.length && index === queue.length ? purchases.get(queue.at(-1).id).month : null };
}
