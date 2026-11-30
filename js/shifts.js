import { dayOK, duration, inShiftPeriod, validate, yen } from './model.js';
import { stamp, shiftDay, monthEnd, flow, incomeBetween } from './engine.js';
import { btn, esc } from './views.js';
import { monthName } from './format.js';
const labels = { cancel: '休み', replace: '時間変更', add: '追加勤務', normal: '通常勤務', none: '予定なし' };
const normal = (source, date) => inShiftPeriod(source, date) && source.days.includes(new Date(stamp(date)).getUTCDay());
const find = (data, source, date) => data.shiftOverrides.find(x => x.source === source.id && x.date === date);
const button = (action, label, attrs = '') => btn(action, label, '', 'btn sm', attrs);
const field = (name, label, type, value, attrs = '') => '<label class="field">' + label + '<input required name="' + name + '" type="' + type + '" value="' + esc(value) + '" ' + attrs + '></label>';
export function calendar(data, id, month) {
    const source = data.incomes.find(x => x.id === id);
    const head = month + '-01', end = monthEnd(month);
    const from = source.from > head ? source.from : head;
    const to = source.to && source.to < end ? source.to : end;
    const cells = Array.from({ length: new Date(stamp(head)).getUTCDay() }, () => '<span></span>');
    for (let day = head; day <= end; day = shiftDay(day, 1)) {
        const mode = find(data, source, day)?.mode || (normal(source, day) ? 'normal' : 'none');
        cells.push(button('shift-day', Number(day.slice(8)) + '<small>' + labels[mode] + '</small>', 'data-day="' + day + '" data-mode="' + mode + '" ' + (inShiftPeriod(source, day) ? '' : 'disabled')));
    }
    return '<div class="split">' + button('shift-month', '前月', 'data-step="-1"') + '<b>' + monthName(month) + '</b>' +
        button('shift-month', '翌月', 'data-step="1"') + '</div><div class="shift-calendar">' +
        Array.from('日月火水木金土', d => '<span>' + d + '</span>').join('') + cells.join('') + '</div>' +
        '<form id="shift-range" class="formgrid">' + field('from', '休み開始日', 'date', from <= to ? from : head) + field('to', '休み終了日', 'date', from <= to ? to : end) +
        '<button class="btn full">期間を一括で休みにする</button><p class="error full" role="alert"></p></form>';
}
export function shiftForm(data, source, date) {
    const prior = find(data, source, date), mode = prior?.mode || (normal(source, date) ? 'replace' : 'add');
    const shift = prior && prior.mode !== 'cancel' ? prior : source;
    return '<form id="shift-form" class="formgrid"><label class="field full">勤務の扱い<select name="mode">' +
        ['cancel', normal(source, date) ? 'replace' : 'add', ...(prior && ['replace', 'add'].includes(prior.mode) && prior.mode !== (normal(source, date) ? 'replace' : 'add') ? [prior.mode] : [])].map(m => '<option ' + (m === mode ? 'selected ' : '') + 'value="' + m + '">' + labels[m] + '</option>').join('') +
        '</select></label><div id="shift-times" class="formgrid full">' + field('start', '開始時刻', 'time', shift.start) + field('end', '終了時刻', 'time', shift.end) +
        field('pause', '休憩（分）', 'number', shift.pause, 'min="0" max="1439"') + field('travel', '交通費（円）', 'number', shift.travel, 'min="0" max="999999999"') +
        '</div><p id="shift-estimate" class="form-preview full"></p><p class="error full" role="alert"></p><div class="formfoot full">' +
        (prior ? button('shift-reset', '基本勤務に戻す') : '') + button('shift-back', 'カレンダーに戻る') + '<button class="btn primary">保存</button></div></form>';
}
export function changeShift(data, source, date, form) {
    const next = structuredClone(data);
    const prior = find(data, source, date);
    next.shiftOverrides = next.shiftOverrides.filter(x => x.id !== prior?.id);
    if (form) {
        const f = new FormData(form), mode = f.get('mode');
        const shift = { id: prior?.id || crypto.randomUUID(), source: source.id, date, mode };
        if (mode !== 'cancel')
            Object.assign(shift, { start: f.get('start'), end: f.get('end'), pause: Number(f.get('pause')), travel: Number(f.get('travel')) });
        next.shiftOverrides.push(shift);
    }
    return validate(next);
}
export function previewShift(data, source, date, form) {
    const off = form.elements.mode.value === 'cancel';
    form.querySelector('#shift-times').hidden = off;
    for (const x of form.querySelectorAll('#shift-times input'))
        x.disabled = off;
    const target = form.querySelector('#shift-estimate');
    try {
        const next = changeShift(data, source, date, form);
        const describe = (value) => {
            const change = find(value, source, date);
            const shift = change?.mode === 'cancel' ? null : change || (normal(source, date) ? source : null);
            if (!shift)
                return '0分 · 0円';
            const mins = duration(shift.start, shift.end) - shift.pause;
            return mins + '分 · ' + yen(Math.round(mins * source.amount / 60) + shift.travel);
        };
        const month = date.slice(0, 7), diff = flow(next, month).income - flow(data, month).income;
        const daily = value => yen(incomeBetween(source, date, date, value.shiftOverrides));
        target.textContent = '変更前 ' + describe(data) + ' → 変更後 ' + describe(next) +
            ' ／ 日別計上 ' + daily(data) + ' → ' + daily(next) + ' ／ 月間予定収入 ' + (diff > 0 ? '+' : '') + yen(diff);
    }
    catch {
        target.textContent = '時刻・休憩・交通費を確認してください。';
    }
}
export function rangeOff(data, source, from, to) {
    if (!dayOK(from) || !dayOK(to) || from > to || !inShiftPeriod(source, from) || !inShiftPeriod(source, to) || stamp(to) - stamp(from) > 366 * 86400000)
        throw Error('収入源の適用期間内で、最大367日まで指定できます。');
    const next = structuredClone(data);
    for (let day = from; day <= to; day = shiftDay(day, 1)) {
        const existing = find(next, source, day);
        if (!existing && !normal(source, day))
            continue;
        next.shiftOverrides = next.shiftOverrides.filter(x => x.id !== existing?.id);
        next.shiftOverrides.push({ id: existing?.id || crypto.randomUUID(), source: source.id, date: day, mode: 'cancel' });
    }
    return validate(next);
}
