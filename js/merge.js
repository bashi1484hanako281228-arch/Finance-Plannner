import { validate } from './model.js';
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function reconcile(base, local, remote) {
    const conflicts = [];
    function choose(b, l, r, path) {
        if (equal(l, r) || equal(r, b))
            return l;
        if (equal(l, b))
            return r;
        conflicts.push(path);
        return l;
    }
    const result = { schemaVersion: 2, settings: {} };
    for (const key of Object.keys(local.settings))
        result.settings[key] = choose(base?.settings[key], local.settings[key], remote.settings[key], '設定 ' + key);
    for (const type of ['plans', 'incomes', 'actuals', 'expenses', 'shiftOverrides']) {
        const maps = [base?.[type] || [], local[type], remote[type]].map(rows => new Map(rows.map(x => [x.id, x])));
        const ids = new Set(maps.flatMap(m => [...m.keys()]));
        const rows = new Map();
        for (const id of ids) {
            const x = choose(...maps.map(m => m.get(id)), type + ' ' + id);
            if (x)
                rows.set(id, x);
        }
        if (type === 'shiftOverrides') {
            const dates = new Set();
            result[type] = [...rows.values()].sort((a, b) => a.date.localeCompare(b.date) || a.source.localeCompare(b.source) || a.id.localeCompare(b.id));
            for (const row of result[type]) {
                const key = row.source + ':' + row.date;
                if (dates.has(key))
                    conflicts.push(row.date + ' の勤務例外');
                dates.add(key);
            }
            continue;
        }
        const orders = maps.map(m => [...m.keys()].filter(id => rows.has(id)));
        const common = orders[0].filter(id => orders[1].includes(id) && orders[2].includes(id));
        const sequence = choose(...orders.map(order => order.filter(id => common.includes(id))), type + ' の順序');
        const order = [...sequence];
        for (const list of orders.slice(1))
            for (let i = 0; i < list.length; i++) {
                const id = list[i];
                if (!order.includes(id))
                    order.splice(i ? order.indexOf(list[i - 1]) + 1 : 0, 0, id);
            }
        result[type] = order.map(id => rows.get(id));
    }
    try {
        validate(result);
    }
    catch {
        conflicts.push('関連データの整合性');
    }
    return { result, conflicts };
}
export function pending(base, data) {
    if (!base)
        return 1;
    let n = Number(!equal(base.settings, data.settings));
    for (const k of ['plans', 'incomes', 'actuals', 'expenses', 'shiftOverrides']) {
        const before = new Map(base[k].map(x => [x.id, x]));
        for (const x of data[k]) {
            if (!equal(before.get(x.id), x))
                n++;
            before.delete(x.id);
        }
        n += before.size;
        if (k !== 'shiftOverrides' && !equal(base[k].map(x => x.id), data[k].map(x => x.id)) && !n)
            n++;
    }
    return n;
}
