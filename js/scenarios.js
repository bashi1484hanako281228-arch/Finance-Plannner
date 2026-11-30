import { flow, simulate } from './engine.js';
import { yen, parseBackup } from './model.js';
import { esc, btn, chart } from './views.js';
import { monthName } from './format.js';
export function scenarioRecord(name, data, baseRevision) {
    return { id: crypto.randomUUID(), name: name.trim(), data: structuredClone(data), baseRevision, createdAt: Date.now() };
}
export function exportScenario(plan) {
    return { format: 'finance-planner-scenario', version: 1, name: plan.name, data: plan.data };
}
export function importScenario(raw) {
    if (raw.length > 8 * 1024 * 1024)
        throw Error('バックアップは8MB以内にしてください。');
    const doc = JSON.parse(raw);
    if (doc?.format !== 'finance-planner-scenario' || doc.version !== 1 || typeof doc.name !== 'string' || !doc.name.trim() || doc.name.length > 80)
        throw Error('仮プラン用のバックアップを選んでください。');
    return { ...doc, data: parseBackup(JSON.stringify(doc.data)) };
}
export function scenarioMenu(plans, active) {
    const action = (key, label) => btn(key, label, '', 'btn sm');
    return '<label class="field">表示するプラン<select id="scenario-select"><option value="">本プラン</option>' +
        plans.map(p => '<option value="' + p.id + '" ' + (active?.id === p.id ? 'selected' : '') + '>' + esc(p.name) + '</option>').join('') +
        '</select></label><div class="actions scenario-actions">' + action('scenario-new', '本プランから作成') +
        (active ? action('scenario-rename', '名前を変更') + action('scenario-copy', '複製') + action('scenario-delete', '削除') +
            action('scenario-compare', '本プランと比較') + action('scenario-main', '本プランへ戻る') : '') +
        action('scenario-import', '仮プランを復元') + '<input id="scenario-file" hidden type="file" accept=".json,application/json"></div>';
}
export function comparison(main, scenario, month) {
    const docs = [main, scenario.data], runs = docs.map(simulate), flows = docs.map(d => flow(d, month));
    const names = ['本プラン', scenario.name].map(esc);
    const table = (rows) => '<div class="tablewrap"><table><thead><tr><th>項目</th>' + names.map(n => '<th>' + n + '</th>').join('') +
        '</tr></thead><tbody>' + rows.map(([k, ...v]) => '<tr><th scope="row">' + k + '</th>' + v.map(x => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    const dates = docs.map(d => d.settings.asOf), limits = docs.map(d => d.settings.horizon);
    const byId = new Map(docs.flatMap(d => d.plans.map(p => [p.id, p])));
    const rows = [['残高の基準日', ...dates], ['予測期間', ...limits.map(n => n + 'か月')],
        ...[['income', '月間収入'], ['expenses', '月間支出'], ['surplus', '月間貯金可能額']].map(([k, label]) => [label, ...flows.map(f => yen(f[k]))]),
        ['12か月目の月末残高', ...runs.map(r => monthName(r.months[11].month) + ' ' + yen(r.months[11].after))],
        ['購入計画の完了時期', ...runs.map(r => r.completed ? monthName(r.completed) : '—')],
        ...[...byId].map(([id, p]) => [esc(p.name), ...runs.map((r, i) => {
                const item = docs[i].plans.find(x => x.id === id), purchase = r.purchases.get(id);
                return purchase ? monthName(purchase.month) : item ? (r.queue.includes(item) ? '期間内に未達' : '対象外') : '—';
            })])];
    return '<p class="note">' + monthName(month) + 'の収支を比較します。' +
        (dates[0] !== dates[1] || limits[0] !== limits[1] ? '基準日または予測期間が異なります。残高は各列に記載した年月で確認してください。' : '') +
        '</p>' + table(rows) + runs.map((r, i) => '<h3>' + names[i] + ' · ' + monthName(r.months[0].month) + 'から12か月</h3>' +
        chart(r.months.slice(0, 12), 340, 'comparison-' + i)).join('');
}
