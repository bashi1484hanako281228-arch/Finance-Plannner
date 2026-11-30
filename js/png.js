import { localDay, yen } from './model.js';
import { flow, totals, monthEnd, incomeBetween, expenseBetween, active } from './engine.js';
import { monthName, expLabels, priceLabel } from './format.js';
const WIDTH = 1170, PAD = 62, MAX = 9000;
export function reportRows(d, sim, m, o) {
    const rows = [], s = d.settings, f = flow(d, m), sum = totals(d.plans);
    const title = t => rows.push({ kind: 'section', t });
    const line = (t, v = '') => rows.push({ kind: 'row', t, v });
    if (o.income) {
        title('収入の内訳');
        d.incomes.filter(x => !s.confirmed || x.confirmed).forEach((x, i) => line(o.private ? '収入源 ' + (i + 1) : x.name, yen(incomeBetween(x, m + '-01', monthEnd(m), d.shiftOverrides))));
        line('月間予定収入', yen(f.income));
    }
    if (o.expenses) {
        title('固定費・支出');
        d.expenses.forEach((x, i) => line(o.private ? expLabels[x.type] + ' ' + (i + 1) : x.name + '（' + expLabels[x.type] + '）', yen(expenseBetween(x, m + '-01', monthEnd(m)))));
        line('自由に使える予算', yen(s.spending));
        line('月間予定支出', yen(f.expenses));
    }
    if (o.savings) {
        title('貯金');
        line('月間貯金可能額', yen(f.surplus));
        line('毎月の貯金予定額', yen(s.target));
    }
    if (o.plans) {
        title('購入計画');
        d.plans.filter(active).forEach((p, i) => { const e = sim.purchases.get(p.id); line((o.private ? '商品 ' + (i + 1) : p.name) + '（' + (p.extra ? '別枠' : '基本') + '）', yen(p[s.price])); rows.push({ kind: 'note', t: '購入可能時期　' + (e ? monthName(e.month) : p.extra && !s.extra ? '対象外' : '期間内に未達') }); });
        if (!d.plans.some(active))
            line('対象商品なし');
    }
    if (o.totals) {
        title('購入予算の合計');
        for (const [label, b] of [['基本予算', sum.base], ['別枠予算', sum.extra]])
            line(label, b.low === b.high ? yen(b.low) : yen(b.low) + ' 〜 ' + yen(b.high));
    }
    return rows;
}
export function wrapped(ctx, text, width) {
    const pieces = [];
    let line = '';
    for (const ch of Array.from(text)) {
        if (ch === '\n' || (line && ctx.measureText(line + ch).width > width)) {
            pieces.push(line);
            line = '';
            if (ch === '\n')
                continue;
        }
        line += ch;
    }
    pieces.push(line);
    return pieces;
}
const font = (weight, size) => weight + ' ' + size + 'px -apple-system, BlinkMacSystemFont, "Yu Gothic", Meiryo, sans-serif';
export async function renderReport(d, sim, m, o) {
    await document.fonts?.ready;
    const rows = reportRows(d, sim, m, o);
    if (!rows.length)
        throw new Error('出力する項目を選んでください。');
    const ctx = document.createElement('canvas').getContext('2d');
    const chunks = [[]];
    let used = 0;
    for (const row of rows) {
        ctx.font = font(650, 32);
        const vw = row.v ? Math.ceil(ctx.measureText(row.v).width) + 32 : 0;
        ctx.font = font(500, 30);
        row.lines = wrapped(ctx, row.t, WIDTH - PAD * 2 - vw);
        row.h = row.kind === 'section' ? 100 : row.kind === 'note' ? 58 : row.lines.length * 45 + 27;
        if (used + row.h > MAX - 325) {
            chunks.push([]);
            used = 0;
        }
        chunks.at(-1).push(row);
        used += row.h;
    }
    const pages = [];
    for (const [index, chunk] of chunks.entries()) {
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = Math.max(1400, 254 + chunk.reduce((n, r) => n + r.h, 0) + 70);
        const c = canvas.getContext('2d'), dark = o.theme === 'dark';
        const bg = dark ? '#14261f' : '#fafcf9', ink = dark ? '#eaf4e9' : '#1e3228', muted = dark ? '#b1c3b6' : '#52665a', rule = dark ? '#3c5144' : '#dfe8df';
        c.fillStyle = bg;
        c.fillRect(0, 0, WIDTH, canvas.height);
        c.fillStyle = '#194434';
        c.fillRect(0, 0, WIDTH, 230);
        c.fillStyle = '#c5e7bf';
        c.font = font(650, 30);
        c.fillText('Finance Planner', PAD, 64);
        c.fillStyle = '#ffffff';
        c.font = font(700, 52);
        c.fillText(monthName(m) + 'の資金計画', PAD, 141);
        c.font = font(500, 23);
        c.fillText([sLabel(d.settings), priceLabel[d.settings.price], d.settings.confirmed ? '確定収入のみ' : '予定収入を含む'].join('  /  '), PAD, 194);
        let y = 254;
        for (const row of chunk) {
            if (row.kind === 'section') {
                c.fillStyle = dark ? '#a9d6ae' : '#286246';
                c.font = font(700, 36);
                c.fillText(row.t, PAD, y + 62);
            }
            else if (row.kind === 'note') {
                c.fillStyle = muted;
                c.font = font(500, 25);
                c.fillText(row.t, PAD + 12, y + 36);
            }
            else {
                c.fillStyle = ink;
                c.font = font(500, 30);
                row.lines.forEach((line, i) => c.fillText(line, PAD, y + 41 + i * 45));
                c.textAlign = 'right';
                c.font = font(650, 32);
                c.fillText(row.v || '', WIDTH - PAD, y + 41);
                c.textAlign = 'left';
                c.fillStyle = rule;
                c.fillRect(PAD, y + row.h - 1, WIDTH - PAD * 2, 1);
            }
            y += row.h;
        }
        c.font = font(500, 23);
        c.fillStyle = muted;
        c.fillText('出力日 ' + localDay() + '   ·   ' + (index + 1) + ' / ' + chunks.length, PAD, canvas.height - 27);
        const blob = await new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('画像を作成できませんでした。')), 'image/png'));
        pages.push(blob);
        canvas.width = canvas.height = 1;
    }
    return pages;
}
const sLabel = s => s.extra ? '基本＋別枠' : '基本予算のみ';
