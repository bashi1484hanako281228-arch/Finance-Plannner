import { firebaseConfig, ownerUid } from './firebase-config.js';
import { fresh, parseBackup } from './model.js';
import { cloudState, cloudWrite, cloudBackups, read } from './storage.js';
import { pending, reconcile } from './merge.js';
import { clearDrafts } from './drafts.js';
const configured = Boolean(ownerUid && Object.values(firebaseConfig).every(Boolean));
const sdk = 'https://www.gstatic.com/firebasejs/11.10.0/';
const logoutKey = 'finance-logout:' + new URL('../', import.meta.url).pathname;
const pauseKey = logoutKey + '-paused';
let auth, A, F, db, user, ref, stop, meta, local, remote, apply, status = '未同期', detail = '', busy = false, connected = false, timer, again = false, ready = false, choice = false;
const channel = new BroadcastChannel('finance-cloud:' + new URL('../', import.meta.url).pathname);
channel.onmessage = e => { if (e.data === 'logout') {
    clearDrafts();
    location.reload();
}
else
    schedule(); };
function count() { return local ? (meta ? pending(meta.base, local.data) : local.revision ? 1 : 0) : 0; }
function draw() {
    const box = document.querySelector('#cloud-panel');
    if (!box)
        return;
    box.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = 'クラウド同期';
    box.append(title);
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = [user ? 'Google ログイン済み' : '未ログイン', navigator.onLine ? status : 'オフライン', connected ? '接続中' : '未接続', '未同期 ' + count() + '件', '最終同期 ' + (meta?.at ? new Date(meta.at).toLocaleString('ja-JP') : '—')].join(' · ');
    box.append(p);
    function button(name, fn, disabled = false) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = name; b.disabled = disabled || busy; b.onclick = () => Promise.resolve().then(fn).catch(fail); box.append(b); }
    if (!user)
        button(ready ? 'Googleでログイン' : '接続を準備', ready ? () => A.signInWithPopup(auth, new A.GoogleAuthProvider()) : init, !configured);
    else {
        button('手動同期', () => { localStorage.removeItem(pauseKey); return sync(); });
        button('ログアウト', logout);
    }
    if (choice && user) {
        for (const [label, mode] of [['安全に統合', 'merge'], ['端末を採用', 'local'], ['クラウドを採用', 'remote']])
            button(label, () => sync(mode));
        button('キャンセル', () => { choice = false; localStorage.setItem(pauseKey, '1'); detail = '同期を保留しました。手動同期で再開できます。'; draw(); });
    }
    button('移行前バックアップを保存', async () => { const records = await cloudBackups(); if (!records.length) {
        alert('バックアップはありません。');
        return;
    } download(records); });
    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = configured ? detail : 'firebase-config.js に接続先と本人UIDを設定してください。';
    box.append(note);
}
function download(value) { const url = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'finance-planner-migration.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
function fail(e) { status = 'エラー'; detail = String(e.code || e.message || '接続失敗'); connected = false; draw(); }
export function cloudPanel() { const box = document.createElement('section'); box.id = 'cloud-panel'; box.className = 'card pad'; document.querySelector('main .stack')?.prepend(box); draw(); }
export function changed(data, revision) { local = { data, revision }; status = '未同期'; schedule(); draw(); }
function schedule() { clearTimeout(timer); if (user && ref && navigator.onLine && !localStorage.getItem(pauseKey))
    timer = setTimeout(() => sync().catch(fail), 500); }
export async function startCloud(callback) { apply = callback; local = await read(); meta = await cloudState(); draw(); if (configured && navigator.onLine)
    await init().catch(fail); }
async function init() {
    if (ready)
        return;
    const [app, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(x => import(sdk + x)));
    A = a;
    F = f;
    const instance = app.getApps()[0] || app.initializeApp(firebaseConfig);
    auth = A.getAuth(instance);
    await A.setPersistence(auth, A.browserLocalPersistence);
    if (localStorage.getItem(logoutKey)) {
        await A.signOut(auth);
        localStorage.removeItem(logoutKey);
    }
    db = F.initializeFirestore(instance, { localCache: F.memoryLocalCache() });
    ready = true;
    A.onAuthStateChanged(auth, u => {
        stop?.();
        stop = null;
        ref = null;
        user = u;
        remote = null;
        connected = false;
        choice = false;
        if (u && u.uid === ownerUid) {
            ref = F.doc(db, 'users', u.uid, 'planner', 'state');
            listen();
        }
        else if (u) {
            A.signOut(auth).catch(fail);
            detail = '登録された本人アカウントを選んでください。';
        }
        draw();
    });
    draw();
}
function listen() {
    stop?.();
    stop = F.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) {
            connected = false;
            draw();
            return;
        }
        try {
            connected = true;
            remote = decode(snap);
            schedule();
        }
        catch (e) {
            remote = null;
            fail(e);
        }
    }, e => { remote = null; stop = null; fail(e); });
}
function decode(snap) { if (!snap.exists())
    return { rev: 0, data: null }; const v = snap.data(); if (!Number.isSafeInteger(v.rev) || v.rev < 1)
    throw Error('クラウドの版番号が不正です。'); return { rev: v.rev, data: parseBackup(v.body) }; }
async function sync(mode) {
    if (busy) {
        again = true;
        return;
    }
    if (!ref || !user || !navigator.onLine)
        return;
    if (!document.body.dataset.scenario && document.querySelector('dialog[open]')) {
        document.querySelector('dialog').addEventListener('close', schedule, { once: true });
        return;
    }
    const target = ref;
    busy = true;
    const offered = remote;
    status = '同期中';
    draw();
    try {
        if (!stop)
            listen();
        const current = await read(), saved = await cloudState();
        if (local?.revision !== current.revision)
            apply(current.data, current.revision);
        local = current;
        meta = saved;
        const head = mode || !remote || !connected || saved?.rev > remote.rev ? decode(await F.getDocFromServer(target)) : remote;
        if (mode && offered?.rev !== head.rev) {
            remote = head;
            throw Error('判断中にクラウドが更新されました。再確認してください。');
        }
        remote = head;
        if (saved && saved.uid !== user.uid)
            throw Error('別アカウントの端末データがあります。');
        if (saved && head.rev < saved.rev)
            throw Error('クラウドの版が戻っています。バックアップを確認してください。');
        const both = !saved && current.revision > 0 && head.data;
        const merged = head.data ? reconcile(saved?.base, current.data, head.data) : { result: current.data, conflicts: [] };
        const conflict = Boolean(saved && merged.conflicts.length);
        if ((both || conflict) && !mode) {
            choice = true;
            status = conflict ? '競合あり' : '未同期';
            detail = '採用する内容を選んでください。 ' + merged.conflicts.join('、');
            return;
        }
        if (mode === 'merge' && merged.conflicts.length) {
            choice = true;
            status = '競合あり';
            detail = '自動統合できない項目があります。双方をバックアップしてから採用する側を選択してください。 ' + merged.conflicts.join('、');
            return;
        }
        let result = mode === 'local' ? current.data : mode === 'remote' ? head.data : !saved && !current.revision && head.data ? head.data : merged.result;
        if (!result)
            throw Error('クラウドにデータがありません。');
        let rev = current.revision;
        if (!saved || mode) {
            if (mode && !confirm('双方のバックアップを端末に保存し、選択した内容で同期しますか？'))
                return;
            rev = await cloudWrite(rev, current.data, saved, { at: Date.now(), local: current.data, cloud: head.data });
            apply(current.data, rev);
        }
        const dirty = !head.data || pending(head.data, result) > 0;
        let cloudRev = head.rev;
        if (dirty) {
            const body = JSON.stringify(result);
            if (new TextEncoder().encode(body).length > 850000)
                throw Error('クラウドの容量上限850KBを超えています。端末に保持しました。');
            await F.runTransaction(db, async (tx) => {
                const seen = decode(await tx.get(target));
                if (seen.rev !== head.rev)
                    throw Error('同時更新を検出しました。再同期してください。');
                tx.set(target, { body, rev: head.rev + 1, updatedAt: F.serverTimestamp() });
            });
            cloudRev++;
        }
        if (target !== ref)
            throw Error('認証状態が変わりました。');
        if (!saved || saved.rev !== cloudRev || pending(current.data, result) || pending(saved.base, result)) {
            const next = { uid: user.uid, base: result, rev: cloudRev, at: Date.now() };
            rev = await cloudWrite(rev, result, next);
            meta = next;
            local = { data: result, revision: rev };
            apply(result, rev);
            channel.postMessage('changed');
        }
        if (!remote || remote.rev <= cloudRev)
            remote = { rev: cloudRev, data: result };
        else
            again = true;
        status = '同期済み';
        choice = false;
        detail = '';
        connected = true;
    }
    finally {
        busy = false;
        draw();
        if (again) {
            again = false;
            schedule();
        }
    }
}
async function logout() {
    if (busy)
        return;
    local = await read();
    meta = await cloudState();
    if (meta && count()) {
        throw Error('端末の未同期データがあります。同期を完了してからログアウトしてください。');
    }
    if (!confirm(meta ? 'ログアウトして、この端末の財務データ・仮プラン・移行前バックアップを消去しますか？' : '同期を開始せずログアウトしますか？既存の端末データは保持し、仮プランと移行前バックアップは消去します。'))
        return;
    busy = true;
    stop?.();
    ref = null;
    clearTimeout(timer);
    try {
        await cloudWrite(local.revision, meta ? fresh() : local.data, null, null, true);
        localStorage.setItem(logoutKey, '1');
        clearDrafts();
        await A.signOut(auth);
        localStorage.removeItem(logoutKey);
        localStorage.removeItem(pauseKey);
        channel.postMessage('logout');
    }
    finally {
        location.reload();
    }
}
window.addEventListener('offline', () => { connected = false; draw(); });
window.addEventListener('online', () => { if (configured && !ready)
    init().catch(fail);
else
    schedule(); });
