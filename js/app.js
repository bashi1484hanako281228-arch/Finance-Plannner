import { cloudPanel, startCloud, changed } from './cloud.js';
import { openStore, read, save, listScenarios, writeScenario } from './storage.js';
import { localDay, parseBackup, monthOK, validate, yen, inShiftPeriod } from './model.js';
import { simulate, shiftMonth, flow } from './engine.js';
import { monthName } from './format.js';
import { remember, forget, recover, refill, draftContext } from './drafts.js';
import { tabs, overview, income, expenses, plans, settings, btn, esc, chart } from './views.js';
import { titles, defaults, form, syncIncomeForm, values } from './forms.js';
import { icon } from './icons.js';
import { renderReport } from './png.js';
import { modal } from './modal.js';
import { calendar, shiftForm, previewShift, changeShift, rangeOff } from './shifts.js';
import { scenarioMenu, scenarioRecord, comparison, exportScenario, importScenario } from './scenarios.js';
const $ = s => document.querySelector(s), dialog = $('#editor'), body = $('#dialog-body'), main = $('#content');
let data, revision, sim, month = localDay().slice(0, 7), editing = null, saving = false, registration, chartObserver;
const overlay = modal(dialog);
const selectionKey = 'finance-scenario:' + new URL('../', import.meta.url).pathname;
let activePlan = null, switching = false, shiftContext = null, latestMain = null;
let offlineState = '準備中';
let pngUrls = [], pngFiles = [], timer, reportGeneration = 0, previewTimer;
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
function theme() { const t = data.settings.theme; document.documentElement.dataset.theme = t === 'system' ? (themeMedia.matches ? 'dark' : 'light') : t; }
themeMedia.addEventListener('change', () => {
    if (data)
        theme();
});
function status(text, bad = false) { $('#storage-state').textContent = text; $('#storage-state').classList.toggle('bad', bad); }
function toast(t) { $('#toast').textContent = t; $('#toast').classList.add('show'); clearTimeout(timer); timer = setTimeout(() => $('#toast').classList.remove('show'), 3500); }
function showError(e) {
    const msg = e?.message || '操作を完了できませんでした。';
    const slot = dialog.open && body.querySelector('.error');
    if (slot)
        slot.textContent = msg;
    else
        alert(msg);
}
function currentTab() { const key = location.hash.slice(1); return Object.hasOwn(tabs, key) ? key : 'overview'; }
function render() {
    if (!data)
        return;
    const tab = currentTab();
    theme();
    for (const id of ['side-nav', 'mobile-nav'])
        $('#' + id).innerHTML = Object.entries(tabs).map(([key, [label]]) => '<button type="button" data-tab="' + key + '" class="navbtn ' + (key === tab ? 'active' : '') + '" ' + (key === tab ? 'aria-current="page"' : '') + ' aria-label="' + label + '">' + icon(key) + '<span>' + label + '</span></button>').join('');
    $('#crumb').textContent = tabs[tab][0];
    chartObserver?.disconnect();
    main.innerHTML = ({ overview: () => overview(data, sim, month), income: () => income(data, month), expenses: () => expenses(data, month), plans: () => plans(data, sim), settings: () => settings(data) })[tab]();
    $('#plan-context').hidden = false;
    $('#active-plan').textContent = activePlan ? activePlan.name + ' · ローカル専用 · クラウド同期対象外' : '本プラン';
    document.body.dataset.scenario = activePlan?.id || '';
    if (tab === 'settings' && !activePlan)
        cloudPanel();
    if (tab === 'settings' && activePlan) {
        const title = [...main.querySelectorAll('h2')].find(h => h.textContent.includes('バックアップと復元'));
        if (title)
            title.textContent = '仮プランのバックアップと復元';
    }
    if ($('#offline-state'))
        $('#offline-state').textContent = offlineState;
    if (tab === 'overview') {
        const plot = $('#plot'), draw = () => { plot.innerHTML = chart(sim.months.slice(0, 12), plot.clientWidth); };
        draw();
        chartObserver = new ResizeObserver(draw);
        chartObserver.observe(plot);
    }
}
function go(tab) {
    if (currentTab() !== tab)
        location.hash = tab;
    else
        render();
}
window.addEventListener('hashchange', () => {
    main.classList.remove('nav-enter');
    requestAnimationFrame(() => main.classList.add('nav-enter'));
    if (dialog.open)
        closeDialog(true);
    render();
    if (dialog.open)
        dialog.addEventListener('close', () => window.scrollTo(0, 0), { once: true });
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
});
function open(title, html) {
    $('#dialog-title').textContent = title;
    body.innerHTML = html;
    if (!dialog.open)
        overlay.open();
    dialog.scrollTop = 0;
    $('#dialog-title').focus({ preventScroll: true });
}
function freeImages() {
    for (const url of pngUrls)
        URL.revokeObjectURL(url);
    pngUrls = [];
    pngFiles = [];
}
dialog.addEventListener('close', () => {
    if (editing)
        forget();
    editing = null;
    clearTimeout(previewTimer);
    reportGeneration++;
    freeImages();
});
function closeDialog(immediate = false) {
    if (editing)
        forget();
    overlay.close(immediate);
}
dialog.addEventListener('cancel', e => { e.preventDefault(); if (!saving)
    closeDialog(); });
function openForm(kind, id) {
    const old = id ? data[kind].find(x => x.id === id) : defaults(kind, data, month);
    editing = { kind, id, old };
    open(titles[kind] + (id ? 'を編集' : Array.isArray(data[kind]) ? 'を追加' : 'の設定'), form(kind, old, data, Boolean(id)));
    if (kind === 'incomes')
        syncIncomeForm($('#record-form'));
    $('#record-form .formfoot').insertAdjacentHTML('beforebegin', '<div class="form-preview full"><p id="live-estimate"></p><small id="draft-state">入力中はこのタブに下書きを自動保存します。</small></div>');
}
function proposed(form) {
    const { kind, id, old } = editing, next = structuredClone(data), value = values(kind, form, old);
    if (Array.isArray(next[kind])) {
        if (id)
            next[kind][next[kind].findIndex(x => x.id === id)] = value;
        else
            next[kind].push({ ...value, id: crypto.randomUUID() });
    }
    else
        next.settings = { ...next.settings, ...value };
    if (kind === 'incomes' && id)
        next.shiftOverrides = next.shiftOverrides.filter(x => x.source !== id || inShiftPeriod(value, x.date));
    return next;
}
function estimate(form) {
    if (!editing || !dialog.open)
        return;
    const label = $('#live-estimate');
    try {
        const draft = validate(proposed(form));
        if (editing.kind === 'plans') {
            const item = editing.id ? draft.plans.find(p => p.id === editing.id) : draft.plans.at(-1);
            const result = simulate(draft), purchase = result.purchases.get(item.id);
            label.textContent = purchase ? '購入可能時期 ' + monthName(purchase.month) + ' · 購入後 ' + yen(purchase.after) :
                result.queue.some(p => p.id === item.id) ? '予測期間内に購入できません' : '現在の計算条件では対象外です';
        }
        else if (['balance', 'simulation'].includes(editing.kind)) {
            const result = simulate(draft);
            label.textContent = '12か月目の予測残高 ' + yen(result.months[11].after);
        }
        else if (editing.kind !== 'actuals') {
            label.textContent = monthName(month) + 'の貯金可能額 ' + yen(flow(draft, month).surplus);
        }
    }
    catch {
        label.textContent = '';
    }
}
document.addEventListener('input', e => {
    const form = e.target.closest('#record-form');
    if (!form || !editing)
        return;
    $('#draft-state').textContent = remember(form, editing, revision, month) ? '下書き保存済み · 保存すると計画に反映します。' : '下書き保存を利用できません。保存ボタンで確定してください。';
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => estimate(form), 160);
});
async function commit(next) {
    if (saving)
        throw new Error('保存処理中です。');
    saving = true;
    status('保存中');
    try {
        if (activePlan) {
            activePlan = await writeScenario({ ...activePlan, data: next }, revision);
            revision = activePlan.revision;
        }
        else {
            revision = await save(next, revision);
            changed(next, revision);
        }
        data = next;
        sim = simulate(data);
        render();
        status('端末に保存済み');
    }
    catch (e) {
        status('保存できません', true);
        throw e;
    }
    finally {
        saving = false;
    }
}
function download(blob, name) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
function move(id, step) {
    const d = structuredClone(data), i = d.plans.findIndex(p => p.id === id), j = i + step;
    if (i < 0 || j < 0 || j >= d.plans.length)
        return;
    [d.plans[i], d.plans[j]] = [d.plans[j], d.plans[i]];
    return commit(d);
}
async function remove() {
    if (!editing?.id || saving)
        return;
    const { kind, id } = editing;
    const shiftCount = kind === 'incomes' ? data.shiftOverrides.filter(x => x.source === id).length : 0;
    const count = kind === 'incomes' ? data.actuals.filter(x => x.source === id).length : 0;
    if (!confirm(titles[kind] + 'を削除しますか？' + (kind === 'incomes' ? ' 関連する給与実績 ' + count + '件、勤務例外 ' + shiftCount + '件も削除します。' : '')))
        return;
    const d = structuredClone(data);
    d[kind] = d[kind].filter(x => x.id !== id);
    if (count)
        d.actuals = d.actuals.filter(x => x.source !== id);
    if (kind === 'incomes')
        d.shiftOverrides = d.shiftOverrides.filter(x => x.source !== id);
    await commit(d);
    closeDialog();
    toast('削除しました');
}
function openPng() {
    editing = null;
    const options = [['income', '収入の内訳'], ['expenses', '固定費・支出'], ['savings', '貯金可能額'], ['plans', '購入計画・時期'], ['totals', '予算の合計']];
    open('PNG画像の出力', '<form id="png-form" class="formgrid"><label class="field">対象月<input name="month" type="month" value="' + month + '" required></label><label class="field">配色<select name="theme"><option value="light">ライト</option><option value="dark" ' + (document.documentElement.dataset.theme === 'dark' ? 'selected' : '') + '>ダーク</option></select></label><fieldset class="full"><legend>出力する項目</legend><div class="two-col">' + options.map(([k, v]) => '<label class="check"><input name="' + k + '" type="checkbox" checked>' + v + '</label>').join('') + '</div></fieldset><label class="check full"><input type="checkbox" name="private">名称を匿名化する</label><p class="meta full">匿名化すると、収入源・支出・商品名を伏せます。金額と購入可能時期は表示します。</p><button class="btn primary full">プレビューを作成</button><p class="error full" role="alert"></p></form><div id="preview"></div>');
}
async function preview(form) {
    const token = ++reportGeneration, fd = new FormData(form), o = Object.fromEntries(fd);
    if (!monthOK(o.month))
        throw new Error('対象月を確認してください。');
    const el = $('#preview');
    el.textContent = '画像を作成中…';
    freeImages();
    form.querySelector('.error').textContent = '';
    try {
        const blobs = await renderReport(data, sim, o.month, o);
        if (token !== reportGeneration || !dialog.open)
            return;
        pngUrls = blobs.map(b => URL.createObjectURL(b));
        pngFiles = blobs.map((b, i) => new File([b], 'finance-planner-' + o.month + '-' + (i + 1) + '.png', { type: 'image/png' }));
        el.innerHTML = '<h3>出力プレビュー</h3><p class="note">画像を長押しして写真に保存できます。</p>' + pngUrls.map((url, i) => '<img class="png-preview" alt="資金計画の出力画像 ' + (i + 1) + '" src="' + url + '"><div class="actions"><a class="btn" download="' + pngFiles[i].name + '" href="' + url + '">PNGを保存</a>' + (navigator.canShare?.({ files: [pngFiles[i]] }) ? btn('share', '共有', '', 'btn', 'data-index="' + i + '"') : '') + '</div>').join('');
        el.scrollIntoView({ block: 'start' });
    }
    catch (e) {
        if (token === reportGeneration)
            el.textContent = '';
        throw e;
    }
}
document.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving || switching || dialog.classList.contains('closing'))
        return;
    try {
        const form = e.target;
        if (form.id === 'png-form') {
            await preview(form);
            return;
        }
        if (form.id === 'shift-form' || form.id === 'shift-range') {
            const source = data.incomes.find(x => x.id === shiftContext.id);
            const fields = new FormData(form);
            if (form.id === 'shift-range' && !confirm('指定期間内の通常勤務と登録済みの勤務例外を休みに変更しますか？'))
                return;
            await commit(form.id === 'shift-form' ? changeShift(data, source, shiftContext.date, form) :
                rangeOff(data, source, fields.get('from'), fields.get('to')));
            showCalendar();
            return;
        }
        if (form.id !== 'record-form' || !editing)
            return;
        const next = proposed(form);
        const removed = data.shiftOverrides.length - next.shiftOverrides.length;
        if (removed && !confirm('新しい適用期間・勤務方式では使えない勤務例外 ' + removed + '件を削除しますか？'))
            return;
        await commit(next);
        closeDialog();
        toast('保存しました');
    }
    catch (err) {
        showError(err);
    }
});
document.addEventListener('change', async (e) => {
    try {
        if (e.target.id === 'scenario-select') {
            await switchPlan(e.target.value);
            return;
        }
        if (e.target.id === 'scenario-file') {
            const file = e.target.files[0];
            if (!file)
                return;
            switching = true;
            try {
                if (file.size > 8 * 1024 * 1024)
                    throw Error('バックアップは8MB以内にしてください。');
                const restored = importScenario(await file.text());
                const plan = await writeScenario(scenarioRecord(restored.name, restored.data, null), 0);
                await activatePlan(plan);
            }
            finally {
                switching = false;
            }
            return;
        }
        if (e.target.name === 'type' && editing?.kind === 'incomes')
            syncIncomeForm($('#record-form'));
        if (e.target.closest('#png-form')) {
            ++reportGeneration;
            freeImages();
            $('#preview').textContent = '';
        }
        if (e.target.id === 'theme') {
            await commit({ ...data, settings: { ...data.settings, theme: e.target.value } });
            toast('テーマを保存しました');
        }
        if (e.target.id === 'import-file') {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file)
                return;
            if (file.size > 8 * 1024 * 1024)
                throw new Error('バックアップは8MB以内にしてください。');
            const original = activePlan?.id, originalRevision = revision;
            const raw = await file.text();
            if (original !== activePlan?.id || originalRevision !== revision)
                throw Error('プランが変わりました。復元をやり直してください。');
            const replacement = activePlan ? importScenario(raw).data : parseBackup(raw);
            if (confirm('現在の全データを復元ファイルの内容で上書きしますか？ 収入源 ' + replacement.incomes.length + '件、支出 ' + replacement.expenses.length + '件、商品 ' + replacement.plans.length + '件。')) {
                await commit(replacement);
                toast('バックアップを復元しました');
            }
        }
    }
    catch (err) {
        if (e.target.id === 'theme')
            render();
        showError(err);
    }
});
document.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !data || saving || switching || dialog.classList.contains('closing'))
        return;
    try {
        if (b.dataset.tab) {
            go(b.dataset.tab);
            return;
        }
        switch (b.dataset.action) {
            case 'scenario-menu':
                await showPlanMenu();
                break;
            case 'scenario-new':
            case 'scenario-copy':
            case 'scenario-rename':
            case 'scenario-delete':
                await managePlan(b.dataset.action);
                break;
            case 'scenario-main':
                await switchPlan('');
                break;
            case 'scenario-import':
                $('#scenario-file').click();
                break;
            case 'scenario-compare': {
                const current = activePlan, mainData = await read();
                if (activePlan === current && dialog.open && !dialog.classList.contains('closing'))
                    open('本プランと比較', comparison(mainData.data, current, month));
                break;
            }
            case 'shifts':
                shiftContext = { id: b.dataset.id, month };
                showCalendar();
                break;
            case 'shift-month': {
                const next = shiftMonth(shiftContext.month, Number(b.dataset.step));
                if (monthOK(next)) {
                    shiftContext.month = next;
                    showCalendar();
                }
                break;
            }
            case 'shift-day': {
                shiftContext.date = b.dataset.day;
                const source = data.incomes.find(x => x.id === shiftContext.id);
                open(b.dataset.day + ' の勤務', shiftForm(data, source, b.dataset.day));
                updateShiftPreview();
                break;
            }
            case 'shift-reset': {
                const source = data.incomes.find(x => x.id === shiftContext.id);
                await commit(changeShift(data, source, shiftContext.date, null));
                showCalendar();
                break;
            }
            case 'shift-back':
                showCalendar();
                break;
            case 'navigate':
                go(b.dataset.dest);
                break;
            case 'prev':
            case 'next': {
                const next = shiftMonth(month, b.dataset.action === 'prev' ? -1 : 1);
                if (monthOK(next))
                    month = next;
                render();
                break;
            }
            case 'edit':
            case 'add':
                openForm(b.dataset.kind, b.dataset.id);
                break;
            case 'balance':
            case 'simulation':
            case 'budget':
                openForm(b.dataset.action);
                break;
            case 'close':
                closeDialog();
                break;
            case 'delete':
                await remove();
                break;
            case 'move':
                await move(b.dataset.id, Number(b.dataset.step));
                break;
            case 'backup':
                download(new Blob([JSON.stringify(activePlan ? exportScenario(activePlan) : data, null, 2)], { type: 'application/json' }), (activePlan ? 'finance-planner-scenario-' : 'finance-planner-') + localDay() + '.json');
                break;
            case 'restore':
                $('#import-file').click();
                break;
            case 'export-png':
                openPng();
                break;
            case 'share':
                await navigator.share({ files: [pngFiles[Number(b.dataset.index)]] });
                break;
            case 'update':
                if (!dialog.open)
                    registration?.waiting?.postMessage('ACTIVATE');
                break;
        }
    }
    catch (err) {
        if (err?.name !== 'AbortError')
            showError(err);
    }
});
$('#export-top').innerHTML = icon('image', 17) + '<span class="export-label">PNG出力</span>';
$('#export-top').setAttribute('aria-label', 'PNG出力');
async function pwa() {
    const report = text => {
        offlineState = text;
        if ($('#offline-state'))
            $('#offline-state').textContent = text;
    };
    if (!('serviceWorker' in navigator)) {
        report('この環境では利用できません');
        return;
    }
    try {
        registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
        navigator.serviceWorker.ready.then(() => report('オフライン準備完了'));
        const watchInstall = () => {
            const worker = registration.installing;
            worker?.addEventListener('statechange', () => {
                if (worker.state === 'redundant' && !registration.active)
                    report('準備に失敗しました。オンラインで再読み込みしてください。');
            });
        };
        watchInstall();
        registration.addEventListener('updatefound', watchInstall);
        const notify = () => {
            if (registration.waiting && navigator.serviceWorker.controller)
                $('#update').hidden = false;
        };
        registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', notify));
        notify();
        const wasControlled = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (wasControlled) {
                if (dialog.open) {
                    dialog.addEventListener('close', () => location.reload(), { once: true });
                }
                else
                    location.reload();
            }
        });
    }
    catch {
        report('利用できません。HTTPSまたはlocalhostで再読み込みしてください。');
    }
}
try {
    const result = await openStore();
    const selected = sessionStorage.getItem(selectionKey);
    if (selected)
        activePlan = (await listScenarios()).find(p => p.id === selected) || null;
    draftContext(activePlan?.id);
    data = activePlan?.data || result.data;
    revision = activePlan?.revision ?? result.revision;
    startCloud((next, rev) => {
        if (!latestMain || rev > latestMain.revision)
            latestMain = {data:next,revision:rev};
        const refresh = () => { if (!activePlan && !switching && rev >= revision) {
            data = next;
            revision = rev;
            sim = simulate(data);
            render();
        } };
        if (!activePlan && dialog.open && editing)
            dialog.addEventListener('close', refresh, { once: true });
        else
            refresh();
    }).catch(() => { });
    sim = simulate(data);
    render();
    status('端末内に保存');
    pwa();
    const draft = recover(revision);
    if (draft && Object.hasOwn(titles, draft.kind) && (!draft.id || data[draft.kind]?.some(x => x.id === draft.id))) {
        if (monthOK(draft.month))
            month = draft.month;
        openForm(draft.kind, draft.id);
        const form = $('#record-form');
        refill(form, draft);
        if (draft.kind === 'incomes')
            syncIncomeForm(form);
        $('#draft-state').textContent = '前回の下書きを復元しました。';
        estimate(form);
    }
}
catch (e) {
    status('読み込みエラー', true);
    main.innerHTML = '<section class="card pad"><h1>保存データを開けません</h1><p>' + esc(e.message) + '</p><p>ブラウザのストレージを有効にして再読み込みしてください。</p></section>';
}
function showCalendar() {
    const source = data.incomes.find(x => x.id === shiftContext.id);
    open(source.name + ' の勤務予定', calendar(data, source.id, shiftContext.month));
}
function updateShiftPreview() {
    const form = $('#shift-form');
    if (form)
        previewShift(data, data.incomes.find(x => x.id === shiftContext.id), shiftContext.date, form);
}
document.addEventListener('input', e => { if (e.target.closest('#shift-form'))
    updateShiftPreview(); });
document.addEventListener('change', e => { if (e.target.closest('#shift-form'))
    updateShiftPreview(); });
async function showPlanMenu() {
    const source = activePlan;
    open('プラン管理', '<p class="note">読み込み中…</p>');
    const content = body.firstElementChild;
    const records = await listScenarios();
    if (activePlan === source && dialog.open && body.firstElementChild === content && !dialog.classList.contains('closing'))
        open('プラン管理', scenarioMenu(records, activePlan));
}
async function activatePlan(next) {
    if (dialog.open) {
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        closeDialog(true);
        await closed;
    }
    let record = next || await read();
    if (!next && latestMain?.revision > record.revision)
        record=latestMain;
    activePlan = next;
    draftContext(next?.id);
    if (next)
        sessionStorage.setItem(selectionKey, next.id);
    else
        sessionStorage.removeItem(selectionKey);
    data = record.data;
    revision = record.revision;
    sim = simulate(data);
    render();
    const draft = recover(revision);
    if (draft && Object.hasOwn(titles, draft.kind) && (!draft.id || data[draft.kind]?.some(x => x.id === draft.id))) {
        if (monthOK(draft.month))
            month = draft.month;
        openForm(draft.kind, draft.id);
        const form = $('#record-form');
        refill(form, draft);
        if (draft.kind === 'incomes')
            syncIncomeForm(form);
        $('#draft-state').textContent = '前回の下書きを復元しました。';
        estimate(form);
    }
}
async function switchPlan(id) {
    switching = true;
    try {
        const record = id ? (await listScenarios()).find(x => x.id === id) : null;
        if (id && !record)
            throw Error('仮プランは別のタブで削除されました。');
        await activatePlan(record);
    }
    finally {
        switching = false;
    }
}
async function managePlan(action) {
    switching = true;
    try {
        if (action === 'scenario-delete') {
            if (!confirm('「' + activePlan.name + '」をこの端末から削除しますか？'))
                return;
            await writeScenario(activePlan, revision, true);
            await activatePlan(null);
            return;
        }
        const base = action === 'scenario-new' ? await read() : activePlan;
        const name = prompt('仮プラン名', action === 'scenario-new' ? '新しい仮プラン' : base.name + (action === 'scenario-copy' ? ' のコピー' : ''));
        if (name === null)
            return;
        const renaming = action === 'scenario-rename';
        const next = renaming ? { ...base, name: name.trim() } : scenarioRecord(name, base.data, base.baseRevision ?? base.revision);
        await activatePlan(await writeScenario(next, renaming ? base.revision : 0));
    }
    finally {
        switching = false;
    }
}
