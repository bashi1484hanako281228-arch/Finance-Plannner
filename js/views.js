import { icon } from './icons.js';
import { monthName, priceLabel, expLabels } from './format.js';
import { yen, localDay } from './model.js';
import { flow, incomeBetween, expenseBetween, monthEnd, totals, weekBounds, active } from './engine.js';
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = n => new Intl.NumberFormat('ja-JP').format(n);
export const tabs = { overview: ['概要', 'OVERVIEW', '資金ダッシュボード'], income: ['収入', 'INCOME', '収入管理'], expenses: ['支出', 'EXPENSES', '支出管理'], plans: ['購入計画', 'PLANS', '購入計画'], settings: ['設定', 'SETTINGS', '設定'] };
export const btn = (action, label, ico = '', cl = 'btn', args = '') => '<button type="button" class="' + cl + '" data-action="' + action + '" ' + args + '>' + (ico ? icon(ico, 17) : '') + label + '</button>';
const nav = (tab, label) => btn('navigate', label, '', 'linkbtn', 'data-dest="' + tab + '"');
export const tile = (key, color = '') => '<span class="tile ' + color + '">' + icon(key) + '</span>';
const money = n => '<span>' + num(n) + '</span><span class="unit">円</span>';
export const tag = s => '<span class="tag">' + esc(s) + '</span>';
const range = b => b.low === b.high ? yen(b.low) : num(b.low) + '〜' + yen(b.high);
export const newBtn = (kind, label) => btn('add', label, 'plus', 'btn sm', 'data-kind="' + kind + '"');
const edit = (kind, id) => btn('edit', icon('edit', 17), '', 'iconbtn', 'aria-label="編集" data-kind="' + kind + '" data-id="' + id + '"');
const metric = (label, n, ico, color) => '<div class="card metric">' + tile(ico, color) + '<div><label>' + label + '</label><div class="metric-val">' + money(n) + '</div></div></div>';
const empty = (ico, title, action = '') => '<div class="empty">' + tile(ico) + '<h3>' + title + '</h3>' + action + '</div>';
const heading = (title, action = '') => '<div class="section-title"><h2>' + title + '</h2>' + action + '</div>';
const section = (title, action, body) => '<section class="card pad">' + heading(title, action) + body + '</section>';
const row = (a, b) => '<div class="setting-line"><span>' + a + '</span><span class="setting-value">' + b + '</span></div>';
const sub = (s) => '<p class="note">' + s + '</p>';
export function header(tab, m, action = '') {
    const [, en, jp] = tabs[tab];
    const calendar = '<div class="monthbar">' + btn('prev', icon('left', 14), '', 'iconbtn', 'aria-label="前の月"') + '<span>' + icon('calendar', 15) + monthName(m) + '</span>' + btn('next', icon('right', 14), '', 'iconbtn', 'aria-label="次の月"') + '</div>';
    return '<div class="pagehead"><div><p class="eyebrow" lang="en">' + en + '</p><h1>' + jp + '</h1></div>' + (action || (['overview', 'income', 'expenses'].includes(tab) ? calendar : '')) + '</div>';
}
function contour() {
    const lines = Array.from({ length: 35 }, (_, i) => { const x = i * 5; return '<path d="M' + (50 + x) + ' -18 C' + (156 + x) + ' 36 ' + (-58 + x) + ' 88 ' + (80 + x) + ' 147 S' + (124 + x) + ' 206 ' + (82 + x) + ' 245"/>'; }).join('');
    return '<svg class="contour" preserveAspectRatio="xMaxYMid slice" viewBox="0 0 260 200" aria-hidden="true"><g fill="none" stroke="#99c79b" stroke-width=".8">' + lines + '</g></svg>';
}
export function chart(months, width = 620, gradient = "fill") {
    const h = 170, l = 54, r = 18, t = 13, b = 28, w = Math.max(265, width), vals = months.map(x => x.after);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), raw = (hi - lo || 30000) / 3, unit = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 5, 10].find(v => v * unit >= raw) || 10) * unit, low = Math.floor(lo / step) * step, high = Math.max(low + step * 3, Math.ceil(hi / step) * step);
    const y = n => t + (high - n) / (high - low) * (h - t - b), x = i => l + i * (w - l - r) / 11;
    const points = vals.map((v, i) => x(i) + ',' + y(v)).join(' ');
    let axis = '';
    for (let v = low; v <= high; v += step) {
        axis += '<line x1="' + l + '" x2="' + (w - r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke-dasharray="3 4"/><text x="' + (l - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (Math.abs(v) >= 1e8 ? +(v / 1e8).toFixed(1) + '億' : Math.abs(v) >= 10000 ? +(v / 10000).toFixed(1) + '万' : num(v)) + '</text>';
    }
    for (const i of (w < 400 ? [0, 3, 6, 9, 11] : [0, 2, 4, 6, 8, 11]))
        axis += '<text x="' + x(i) + '" y="' + (h - 3) + '" text-anchor="middle">' + Number(months[i].month.slice(5)) + '月</text>';
    return '<svg role="img" aria-label="12か月の購入後月末残高。数値は月別明細で確認できます" class="chart" viewBox="0 0 ' + w + ' ' + h + '"><defs><linearGradient id="' + gradient + '" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#82b897" stop-opacity=".32"/><stop offset="1" stop-color="#82b897" stop-opacity=".03"/></linearGradient></defs>' + axis + '<polygon points="' + x(0) + ',' + y(low) + ' ' + points + ' ' + x(11) + ',' + y(low) + '" fill="url(#' + gradient + ')"/><polyline points="' + points + '" fill="none" stroke="#57916d" stroke-width="2.5"/>' + vals.map((v, i) => '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="3.1" fill="var(--surface)" stroke="#57916d" stroke-width="1.8"/>').join('') + '</svg>';
}
export function overview(d, sim, m) {
    const s = d.settings, f = flow(d, m), next = sim.queue[0], est = next && sim.purchases.get(next.id), months = sim.months.slice(0, 12);
    const preview = next ? '<div class="tags">' + tag(next.category || '未分類') + tag(next.status) + '</div><h3 class="next-name">' + esc(next.name) + '</h3><div class="value">' + money(next[s.price]) + '</div>' + row('購入可能時期', est ? monthName(est.month) : '期間内に未達') + nav('plans', '購入順を見る') : empty('bag', '購入予定の商品はありません', newBtn('plans', '商品を追加'));
    return header('overview', m) + '<div class="hero-grid"><section class="card balance">' + contour() + '<div class="label-line">' + icon('wallet') + '現在の貯金残高</div><div class="big">' + money(s.balance) + '</div><div class="balance-foot"><span>' + esc(s.asOf.replaceAll('-', '.')) + ' 時点</span>' + btn('balance', '残高を編集', 'edit', 'on-dark') + '</div></section><section class="card progress-card"><div class="label-line">' + icon('target') + '購入目標の達成率</div><div class="progress-row"><span class="percent">' + sim.progress + '</span><small>%</small></div><div class="track"><i style="width:' + sim.progress + '%"></i></div><div class="progress-caption"><span>対象の購入計画 ' + sim.queue.length + '件</span><b>' + yen(sim.cost) + '</b></div></section></div>' +
        '<div class="metrics">' + metric('月間予定収入', f.income, 'income', '') + metric('月間予定支出', f.expenses, 'expenses', 'orange') + metric('月間貯金可能額', f.surplus, 'save', 'purple') + '</div>' +
        '<div class="lower-grid"><section class="card pad chartbox">' + heading('資産推移', '<span class="legend">購入後の残高</span>') + '<div class="meta">' + monthName(months[0].month) + ' 〜 ' + monthName(months[11].month) + '</div><div id="plot">' + chart(months) + '</div><details><summary>月別の計算明細</summary><div class="tablewrap"><table><thead><tr><th>年月</th><th>貯金増減</th><th>購入額</th><th>月末残高</th></tr></thead><tbody>' + months.map(x => '<tr><td>' + monthName(x.month) + '</td><td>' + yen(x.savings) + '</td><td>' + yen(x.purchased) + '</td><td>' + yen(x.after) + '</td></tr>').join('') + '</tbody></table></div></details></section><section class="card pad next-card">' + heading('次の購入予定', icon('plans', 20)) + preview + '</section></div>' +
        '<section class="card scenario"><div><h2>シミュレーション条件</h2><div class="tags wave-note">' + tag(s.extra ? '別枠を含む' : '基本予算のみ') + tag(s.confirmed ? '確定収入のみ' : '予定収入を含む') + tag(priceLabel[s.price]) + '</div></div>' + btn('simulation', '条件を変更', 'settings', 'btn sm') + '</section>';
}
export function income(d, m) {
    const pivot = localDay().startsWith(m) ? localDay() : m + '-01', week = weekBounds(pivot), year = m.slice(0, 4);
    const sources = d.incomes.filter(x => !d.settings.confirmed || x.confirmed);
    const calc = (a, b) => sources.reduce((n, x) => n + incomeBetween(x, a, b, d.shiftOverrides), 0);
    const actuals = d.actuals.filter(a => a.date.startsWith(m)).sort((a, b) => b.date.localeCompare(a.date));
    const weekdays = '日月火水木金土';
    return header('income', m) + '<div class="metrics">' + metric('週間予定収入', calc(...week), 'calendar', '') + metric('月間予定収入', calc(m + '-01', monthEnd(m)), 'income', '') + metric('年間予定収入', calc(year + '-01-01', year + '-12-31'), 'coin', 'purple') + '</div>' + sub('週間は ' + week[0] + ' 〜 ' + week[1] + '。' + (d.settings.confirmed ? '確定収入のみを集計中。' : '')) + '<div class="stack">' +
        section('収入源', newBtn('incomes', '収入源を追加'), d.incomes.length ? d.incomes.map(x => '<div class="entry">' + tile('income') + '<div class="info"><h3>' + esc(x.name) + '</h3><div class="meta">' + (x.type === 'monthly' ? '月額 ' + yen(x.amount) + ' · ' + x.payday + '日払い' : x.days.map(i => weekdays[i]).join('・') + ' ' + esc(x.start) + '–' + esc(x.end) + ' · 時給 ' + yen(x.amount)) + '</div><div class="tags">' + tag(x.confirmed ? '確定' : '予定') + tag(x.kind === 'fixed' ? '固定収入' : '変動収入') + '</div></div><div class="right"><span class="value">' + yen(incomeBetween(x, m + '-01', monthEnd(m), d.shiftOverrides)) + '</span></div>' + (x.type==='hourly'?btn('shifts','勤務予定','calendar','btn sm','data-id="'+x.id+'"'):'') + edit('incomes', x.id) + '</div>').join('') : empty('income', '収入源を登録してください', sub('時給の勤務と毎月の定額収入を登録できます。'))) +
        section('給与実績', d.incomes.length ? newBtn('actuals', '実績を登録') : '', row('受取額の合計', yen(actuals.reduce((n, x) => n + x.amount, 0))) + sub('受取日で集計します。予測には予定収入を使います。') + (actuals.map(x => '<div class="entry"><div class="info"><h3>' + esc(d.incomes.find(i => i.id === x.source)?.name) + '</h3><small>' + x.date + '</small></div><b>' + yen(x.amount) + '</b>' + edit('actuals', x.id) + '</div>').join('') || '<p class="meta">この月の給与実績はありません。</p>')) + '</div>';
}
export function expenses(d, m) {
    const f = flow(d, m);
    return header('expenses', m) + '<div class="metrics">' + metric('月間予定支出', f.expenses, 'expenses', 'orange') + metric('自由に使える予算', d.settings.spending, 'wallet', '') + metric('毎月の貯金目標', d.settings.target, 'save', 'purple') + '</div><div class="stack">' + section('支出の内訳', newBtn('expenses', '支出を追加'), (d.expenses.map(x => '<div class="entry">' + tile('expenses', 'orange') + '<div class="info"><h3>' + esc(x.name) + '</h3><small>' + expLabels[x.type] + ' · ' + x.date + (x.type === 'annual' ? ' から毎年 / 月平均 ' + yen(Math.round(x.amount / 12)) : x.type === 'monthly' ? ' から毎月' : '') + '</small></div><div class="right"><b>' + yen(x.amount) + '</b><div class="meta">対象月 ' + yen(expenseBetween(x, m + '-01', monthEnd(m))) + '</div></div>' + edit('expenses', x.id) + '</div>').join('') || empty('list', '支出はまだ登録されていません'))) + section('毎月の予算', btn('budget', '編集', 'edit', 'btn sm'), row('自由に使える予算（予定支出に加算）', yen(d.settings.spending)) + row('貯金予定額', yen(d.settings.target)) + row('予測へ積み立てる金額', d.settings.cap ? '貯金予定額を上限にする' : '余剰額をすべて積み立てる')) + '</div>';
}
export function plans(d, sim) {
    const { base, extra } = totals(d.plans), groups = new Map();
    for (const p of d.plans.filter(active)) {
        if (p.group)
            groups.set(p.group, (groups.get(p.group) || 0) + p.budget);
    }
    const summaries = Array.from(groups, ([g, n]) => tag(g + ' · ' + yen(n))).join('');
    const list = d.plans.map((p, i) => {
        const est = sim.purchases.get(p.id);
        const result = p.status === '購入済み' ? '実購入額 ' + (p.paid === null ? '未入力' : yen(p.paid)) : p.status === '保留' ? '計算対象外' : p.extra && !d.settings.extra ? '別枠・対象外' : est ? monthName(est.month) + ' 購入可 / 残高 ' + yen(est.after) : '予測期間内に未達';
        return '<article class="entry"><div class="info"><h3>' + esc(p.name) + '</h3><div class="tags">' + tag(p.status) + tag(p.extra ? '別枠' : '基本') + (p.group ? tag(p.group) : '') + '</div><div class="meta">' + esc(result) + '</div></div><div class="right"><b>' + yen(p.budget) + '</b><div class="meta">' + (p.low !== p.high ? range(p) : '優先度 ' + p.priority) + '</div></div><div class="tools">' + ['up', 'down'].map((k, j) => btn('move', icon(k, 16), '', 'iconbtn', 'aria-label="' + (j ? '後へ' : '先へ') + '" data-id="' + p.id + '" data-step="' + (j ? 1 : -1) + '" ' + ((j ? i === d.plans.length - 1 : i === 0) ? 'disabled' : ''))).join('') + edit('plans', p.id) + '</div></article>';
    }).join('');
    return header('plans', '', newBtn('plans', '商品を追加')) + '<div class="two-col"><div class="card pad">' + heading('基本予算', tag(base.count + '件')) + '<b class="value">' + range(base) + '</b></div><div class="card pad">' + heading('別枠予算', tag(extra.count + '件')) + '<b class="value">' + range(extra) + '</b></div></div><div class="stack wave-note">' + section('購入順', btn('simulation', '計算条件', 'settings', 'btn sm'), sub('上から順に購入します。購入済み・保留は合計から除きます。') + (list || empty('plans', '購入計画はまだありません', newBtn('plans', '最初の商品を追加')))) + section('購入完了の見込み', '', row('全商品の購入完了', sim.completed ? monthName(sim.completed) : sim.queue.length ? '予測期間内に未達' : '対象商品なし') + row('基本・別枠の合計', range({ low: base.low + extra.low, high: base.high + extra.high })) + (summaries ? sub('グループ内訳（予算額）') + '<div class="group-summary">' + summaries + '</div>' : '')) + '</div>';
}
export function settings(d) {
    const s = d.settings;
    return header('settings', '') + '<div class="stack">' + section('残高とシミュレーション', btn('simulation', '計算条件', 'settings', 'btn sm'), row('現在の貯金残高', yen(s.balance) + ' ' + btn('balance', '編集', '', 'btn sm')) + row('残高の基準日', s.asOf) + row('最低限残す貯金', yen(s.reserve)) + row('予測期間', s.horizon + 'か月') + row('商品の価格', priceLabel[s.price])) +
        section('表示設定', '', row('テーマ', '<select aria-label="テーマ" id="theme" class="scenario-select">' + [['system', 'システム連動'], ['light', 'ライト'], ['dark', 'ダーク']].map(([v, l]) => '<option value="' + v + '" ' + (s.theme === v ? 'selected' : '') + '>' + l + '</option>').join('') + '</select>')) +
        section('バックアップと復元', '', sub('この端末のブラウザに自動保存します。機種変更やブラウザデータの消去に備えてJSONを保管してください。') + '<div class="actions">' + btn('backup', 'JSONを保存', 'download') + btn('restore', 'JSONから復元', 'list') + '<input id="import-file" type="file" accept=".json,application/json" hidden></div>') +
        section('画像出力', btn('export-png', 'PNGを作成', 'image', 'btn sm'), sub('出力項目と配色を選び、プレビューから保存・共有できます。')) +
        section('アプリ情報', '', row('Finance Planner', 'バージョン 1.2.0') + row('保存先', 'この端末の IndexedDB') + row('オフライン利用', '<span id="offline-state">準備中</span>')) + '</div>';
}
