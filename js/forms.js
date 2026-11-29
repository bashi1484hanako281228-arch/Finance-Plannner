import { localDay, priorities, statuses } from './model.js';
import { esc } from './views.js';
import { priceLabel, expLabels } from './format.js';
const options = (pairs, value) => pairs.map(item => { const [v, label] = Array.isArray(item) ? item : [item, item]; return '<option value="' + esc(v) + '" ' + (v === value ? 'selected' : '') + '>' + esc(label) + '</option>'; }).join('');
const field = (label, control, full = false) => '<label class="field ' + (full ? 'full' : '') + '"><span>' + label + '</span>' + control + '</label>';
const input = (key, label, value, type = 'text', opts = 'required', full = false) => field(label, '<input name="' + key + '" type="' + type + '" value="' + esc(value) + '" ' + opts + '>', full);
const amount = (key, label, v, required = true) => input(key, label, v ?? '', 'number', (required ? 'required ' : '') + 'min="0" max="999999999" step="1" inputmode="numeric"');
const select = (key, label, pairs, val, full = false) => field(label, '<select name="' + key + '">' + options(pairs, val) + '</select>', full);
const check = (key, label, v) => '<label class="check full"><input type="checkbox" name="' + key + '" ' + (v ? 'checked' : '') + '>' + label + '</label>';
const notice = s => '<p class="meta full">' + s + '</p>';
const pairDate = (key, label, value, optional = false) => input(key, label, value, 'date', (optional ? '' : 'required ') + 'min="1900-01-01" max="2199-12-31"');
const area = (key, label, value) => field(label, '<textarea name="' + key + '" maxlength="2000" rows="3">' + esc(value) + '</textarea>', true);
export const titles = { incomes: '収入源', actuals: '給与実績', expenses: '支出', plans: '商品', balance: '貯金残高', budget: '毎月の予算', simulation: 'シミュレーション条件' };
export function defaults(kind, d, m) {
    const today = localDay(), date = today.startsWith(m) ? today : m + '-01';
    switch (kind) {
        case 'incomes': return { name: '', type: 'hourly', kind: 'variable', confirmed: false, amount: 0, days: [1], start: '09:00', end: '12:00', pause: 0, travel: 0, payday: 25, from: date, to: '' };
        case 'actuals': return { source: d.incomes[0]?.id ?? '', date, amount: 0 };
        case 'expenses': return { name: '', type: 'monthly', amount: 0, date };
        case 'plans': return { name: '', category: '', group: '', budget: 0, low: null, high: null, paid: null, priority: '中', desired: '', status: '購入予定', condition: '未定', extra: false, url: '', note: '' };
        default: return { ...d.settings };
    }
}
export function form(kind, x, d, isEdit) {
    let body = '';
    if (kind === 'incomes')
        body = input('name', '収入源の名称', x.name, 'text', 'required maxlength="160"', true) +
            select('type', '計算方法', [['hourly', '時給 × 勤務時間'], ['monthly', '毎月の定額']], x.type) + select('kind', '収入区分', [['variable', '変動収入'], ['fixed', '固定収入']], x.kind) +
            amount('amount', x.type === 'monthly' ? '月額（円）' : '時給（円）', x.amount) + '<div class="field" data-only="hourly">' + amount('travel', '1勤務の交通費（円）', x.travel) + '</div>' +
            '<fieldset class="full" data-only="hourly"><legend>勤務曜日</legend><div class="weekdays">' + Array.from('日月火水木金土', (l, i) => '<label><input type="checkbox" name="days" value="' + i + '" ' + (x.days.includes(i) ? 'checked' : '') + '>' + l + '</label>').join('') + '</div></fieldset>' +
            '<div data-only="hourly">' + input('start', '勤務開始', x.start, 'time') + '</div><div data-only="hourly">' + input('end', '勤務終了', x.end, 'time') + '</div><div data-only="hourly">' + input('pause', '休憩（分）', x.pause, 'number', 'required min="0" max="1439"') + '</div>' +
            '<div data-only="monthly">' + input('payday', '毎月の支給日', x.payday, 'number', 'required min="1" max="31"') + '</div>' +
            pairDate('from', '適用開始日', x.from) + pairDate('to', '終了日（任意）', x.to, true) + check('confirmed', '確定した収入として計算', x.confirmed) + notice('時給は勤務日ベースで計上します。終了時刻が開始より早い勤務は翌日までとして扱います。');
    if (kind === 'actuals')
        body = select('source', '収入源', d.incomes.map(i => [i.id, i.name]), x.source, true) + pairDate('date', '実際の受取日', x.date) + amount('amount', '実際の給与額（円）', x.amount);
    if (kind === 'expenses')
        body = input('name', '支出名', x.name, 'text', 'required maxlength="160"', true) + select('type', '支出の種類', Object.entries(expLabels), x.type) + amount('amount', '1回の支払額（円）', x.amount) + pairDate('date', '初回の支払日', x.date) + notice('月額・年額は初回の支払日から繰り返します。その月に指定日がない場合は月末払いです。変動費・単発支出は入力日の1回分です。');
    if (kind === 'plans')
        body = input('name', '商品名', x.name, 'text', 'required maxlength="160"', true) + input('category', 'カテゴリー', x.category, 'text', 'maxlength="160" placeholder="例：カメラ"') +
            field('グループ', '<input name="group" list="groups" maxlength="160" value="' + esc(x.group) + '" placeholder="新規または既存を選択"><datalist id="groups">' + [...new Set(d.plans.map(p => p.group).filter(Boolean))].map(g => '<option value="' + esc(g) + '"></option>').join('') + '</datalist>') +
            amount('budget', '予算（円）', x.budget) + select('extra', '予算区分', [['base', '基本予算'], ['extra', '別枠予算']], x.extra ? 'extra' : 'base') + amount('low', '最低価格（任意・円）', x.low, false) + amount('high', '最高価格（任意・円）', x.high, false) +
            notice('価格帯の空欄には予算額を使います。') + select('status', '購入ステータス', statuses, x.status) + select('priority', '優先度', priorities, x.priority) + input('desired', '購入希望時期（任意）', x.desired, 'month', 'min="1900-01" max="2199-12" placeholder="YYYY-MM"') + select('condition', '商品の状態', ['未定', '新品', '中古'], x.condition) + amount('paid', '実際の購入価格（任意・円）', x.paid, false) +
            notice('購入済みにすると予測から除外されます。実際の支払いは設定の貯金残高に反映してください。') + input('url', '商品URL（任意）', x.url, 'url', 'maxlength="2048" placeholder="https://"', true) + (x.url ? '<a class="full" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">商品ページを開く</a>' : '') + area('note', 'メモ', x.note);
    if (kind === 'balance')
        body = input('balance', '現在の貯金残高（円）', x.balance, 'number', 'required min="-999999999" max="999999999" step="1"') + pairDate('asOf', '残高の基準日', x.asOf) + notice('基準日の終了時点の残高を入力してください。予測では翌日以降の収支を加算します。');
    if (kind === 'budget')
        body = amount('spending', '自由に使える予算（月額・円）', x.spending) + amount('target', '貯金予定額（月額・円）', x.target) + check('cap', '積み立て額の上限に貯金予定額を使う', x.cap) + notice('自由に使える予算は毎月の支出に含みます。赤字は予測残高から差し引きます。');
    if (kind === 'simulation')
        body = amount('reserve', '最低限残す貯金（円）', x.reserve) + input('horizon', '予測期間（か月）', x.horizon, 'number', 'required min="12" max="240"') + select('price', '購入価格の想定', Object.entries(priceLabel), x.price, true) + check('extra', '別枠予算の商品を含める', x.extra) + check('confirmed', '確定した収入だけで予測する', x.confirmed) + notice('購入希望月以降、指定した順で月末に購入します。最低残高に届くまで次の商品も待機します。');
    return '<form id="record-form" class="formgrid">' + body + '<p class="error full" role="alert"></p><div class="formfoot full">' + (isEdit ? '<button type="button" class="btn danger" data-action="delete">削除</button>' : '') + '<button type="button" class="btn" data-action="close">キャンセル</button><button class="btn primary" type="submit">保存</button></div></form>';
}
export function syncIncomeForm(form) {
    const type = form.elements.type.value;
    for (const wrap of form.querySelectorAll('[data-only]')) {
        wrap.hidden = wrap.dataset.only !== type;
        for (const input of wrap.querySelectorAll('input'))
            input.disabled = wrap.hidden;
    }
    form.elements.amount.previousElementSibling.textContent = type === 'monthly' ? '月額（円）' : '時給（円）';
}
export function values(kind, form, x) {
    const fd = new FormData(form), out = { ...x };
    for (const [k, v] of fd) {
        if (k === 'days')
            continue;
        if (['balance', 'reserve', 'spending', 'target', 'horizon', 'budget', 'amount', 'travel', 'payday', 'pause', 'low', 'high', 'paid'].includes(k))
            out[k] = v === '' ? null : Number(v);
        else
            out[k] = String(v).trim();
    }
    for (const k of ['confirmed', 'cap', 'extra'])
        if (form.querySelector('input[type="checkbox"][name="' + k + '"]'))
            out[k] = fd.has(k);
    if (kind === 'plans') {
        out.extra = fd.get('extra') === 'extra';
        out.low ??= out.budget;
        out.high ??= out.budget;
    }
    if (kind === 'incomes' && out.type === 'hourly')
        out.days = fd.getAll('days').map(Number);
    return out;
}
