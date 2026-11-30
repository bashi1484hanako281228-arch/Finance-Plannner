export const VERSION = 2;
export const localDay = (d = new Date()) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
export const yen = n => new Intl.NumberFormat('ja-JP').format(n) + '円';
export function fresh(day = localDay()) {
    return { schemaVersion: VERSION, settings: { balance: 0, asOf: day, reserve: 0, spending: 0, target: 0, cap: false, extra: false, confirmed: false, price: 'budget', theme: 'system', horizon: 120 }, incomes: [], actuals: [], expenses: [], plans: [], shiftOverrides: [] };
}
export const statuses = ['検討中', '購入予定', '購入確定', '購入済み', '保留'];
export const priorities = ['高', '中', '低'];
const check = (ok, label) => {
    if (!ok)
        throw new Error(label + 'を確認してください。');
};
function obj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
const str = (v, max = 160) => typeof v === 'string' && v.length <= max;
const name = v => str(v) && v.trim().length > 0;
const money = v => Number.isSafeInteger(v) && v >= 0 && v <= 999999999;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const bool = v => typeof v === 'boolean';
export const monthOK = v => typeof v === 'string' && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(v);
export function dayOK(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !monthOK(v.slice(0, 7)))
        return false;
    const d = new Date(v + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === v;
}
const timeOK = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const minutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const duration = (a, b) => (minutes(b) - minutes(a) + 1440) % 1440;
export function migrate(d) {
    if (d?.schemaVersion === 1 && !Object.hasOwn(d, 'shiftOverrides'))
        return validate({ ...d, schemaVersion: VERSION, shiftOverrides: [] });
    return validate(d);
}
export const inShiftPeriod = (source, date) => source?.type === 'hourly' && date >= source.from && (!source.to || date <= source.to);
export function validate(d) {
    check(obj(d) && d.schemaVersion === VERSION, '対応するデータ形式・バージョン');
    const s = d.settings;
    check(obj(s) && Number.isSafeInteger(s.balance) && Math.abs(s.balance) <= 999999999 && [s.reserve, s.spending, s.target].every(money) && dayOK(s.asOf), '残高・予算・基準日');
    check(['system', 'light', 'dark'].includes(s.theme) && ['low', 'budget', 'high'].includes(s.price) && [s.cap, s.extra, s.confirmed].every(bool) && int(s.horizon, 12, 240), 'シミュレーション設定');
    const ids = new Set();
    for (const k of ['incomes', 'actuals', 'expenses', 'plans', 'shiftOverrides']) {
        const limit = k === 'shiftOverrides' ? 5000 : 500;
        check(Array.isArray(d[k]) && d[k].length <= limit, k + ' の件数（上限' + limit + '）');
        for (const x of d[k]) {
            check(obj(x) && str(x.id, 80) && /^[a-zA-Z0-9_-]+$/.test(x.id) && !ids.has(x.id), '識別子');
            ids.add(x.id);
            if (k !== 'actuals' && k !== 'shiftOverrides')
                check(name(x.name), '名称');
        }
    }
    for (const x of d.incomes) {
        check(['hourly', 'monthly'].includes(x.type) && ['fixed', 'variable'].includes(x.kind) && bool(x.confirmed) && dayOK(x.from) && (!x.to ? x.to === '' : dayOK(x.to) && x.to >= x.from), '収入の種類・期間');
        check(money(x.amount) && money(x.travel) && int(x.payday, 1, 31) && Array.isArray(x.days) && x.days.length <= 7 && new Set(x.days).size === x.days.length && x.days.every(n => int(n, 0, 6)), '勤務条件');
        check(timeOK(x.start) && timeOK(x.end) && int(x.pause, 0, 1439), '勤務時刻・休憩');
        if (x.type === 'hourly')
            check(x.days.length && duration(x.start, x.end) > x.pause, '勤務曜日・実働時間');
    }
    const shiftKeys = new Set();
    for (const shift of d.shiftOverrides) {
        const key = shift.source + ':' + shift.date;
        const source = d.incomes.find(x => x.id === shift.source);
        check(dayOK(shift.date) && inShiftPeriod(source, shift.date) && !shiftKeys.has(key) &&
            ['cancel', 'replace', 'add'].includes(shift.mode), '勤務例外の日付・収入源・重複');
        shiftKeys.add(key);
        if (shift.mode === 'cancel')
            check(['start', 'end', 'pause', 'travel'].every(k => !Object.hasOwn(shift, k)), '休みの勤務条件');
        else
            check(timeOK(shift.start) && timeOK(shift.end) && int(shift.pause, 0, 1439) &&
                duration(shift.start, shift.end) > shift.pause && money(shift.travel), '勤務例外の時刻・休憩・交通費');
    }
    for (const x of d.actuals)
        check(d.incomes.some(i => i.id === x.source) && dayOK(x.date) && money(x.amount), '給与実績');
    for (const x of d.expenses)
        check(['monthly', 'annual', 'variable', 'once'].includes(x.type) && money(x.amount) && dayOK(x.date), '支出');
    for (const p of d.plans) {
        check([p.budget, p.low, p.high].every(money) && p.low <= p.budget && p.budget <= p.high && (p.paid === null || money(p.paid)), '価格帯（最低価格 ≦ 予算 ≦ 最高価格）');
        check(statuses.includes(p.status) && priorities.includes(p.priority) && ['新品', '中古', '未定'].includes(p.condition) && bool(p.extra) && (p.desired === '' || monthOK(p.desired)), '購入条件');
        check(str(p.category) && str(p.group) && str(p.note, 2000) && str(p.url, 2048), '商品詳細');
        if (p.url) {
            let u;
            try {
                u = new URL(p.url);
            }
            catch { }
            check(u && ['https:', 'http:'].includes(u.protocol), '商品URL（http / https）');
        }
    }
    return d;
}
// Future schema upgrades run here, before full validation and atomic replacement.
export function parseBackup(raw) {
    if (typeof raw !== 'string' || raw.length > 8 * 1024 * 1024)
        throw new Error('バックアップは8MB以内にしてください。');
    let data;
    try {
        data = JSON.parse(raw);
    }
    catch {
        throw new Error('JSONの形式が正しくありません。');
    }
    return migrate(data);
}
