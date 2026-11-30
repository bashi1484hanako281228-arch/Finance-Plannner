import { fresh, validate, migrate } from './model.js';
const dbName = 'finance-planner@' + new URL('../', import.meta.url).pathname;
let db;
export async function openStore() {
    db = await new Promise((resolve, reject) => {
        const r = indexedDB.open(dbName, 2);
        r.onupgradeneeded = () => {
            if (!r.result.objectStoreNames.contains('state'))
                r.result.createObjectStore('state');
            if (!r.result.objectStoreNames.contains('scenarios'))
                r.result.createObjectStore('scenarios', { keyPath: 'id' });
        };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.onblocked = () => reject(new Error('古いタブを閉じて再度開いてください。'));
    });
    db.onversionchange = () => db.close();
    return read();
}
export function read() {
    return new Promise((resolve, reject) => {
        const r = db.transaction('state').objectStore('state').get('current');
        r.onsuccess = () => {
            try {
                resolve(r.result ? { data: migrate(r.result.data), revision: r.result.revision } : { data: fresh(), revision: 0 });
            }
            catch (e) {
                reject(e);
            }
        };
        r.onerror = () => reject(r.error);
    });
}
export function save(data, revision) {
    validate(data);
    return new Promise((resolve, reject) => {
        const tx = db.transaction('state', 'readwrite'), store = tx.objectStore('state');
        let conflict = false;
        const r = store.get('current');
        r.onsuccess = () => {
            if ((r.result?.revision ?? 0) !== revision) {
                conflict = true;
                tx.abort();
                return;
            }
            store.put({ data, revision: revision + 1 }, 'current');
        };
        tx.oncomplete = () => resolve(revision + 1);
        tx.onabort = () => reject(new Error(conflict ? '別のタブで更新されました。この画面を再読み込みしてから編集してください。' : '保存できませんでした。空き容量とブラウザの設定を確認してください。'));
    });
}
export function cloudState() {
    return new Promise((resolve, reject) => {
        const r = db.transaction('state').objectStore('state').get('cloud');
        r.onsuccess = () => { try {
            resolve(r.result ? { ...r.result, base: migrate(r.result.base) } : null);
        }
        catch (e) {
            reject(e);
        } };
        r.onerror = () => reject(r.error);
    });
}
export function cloudWrite(revision, data, metadata, backup = null, purge = false) {
    validate(data);
    return new Promise((resolve, reject) => {
        const tx = db.transaction(purge ? ['state', 'scenarios'] : ['state'], 'readwrite'), store = tx.objectStore('state');
        const r = store.get('current');
        r.onsuccess = () => {
            if ((r.result?.revision ?? 0) !== revision) {
                tx.abort();
                return;
            }
            if (purge) {
                store.clear();
                tx.objectStore('scenarios').clear();
            }
            if (backup)
                store.put(backup, 'backup-' + crypto.randomUUID());
            store.put({ data, revision: revision + 1 }, 'current');
            store.put(metadata, 'cloud');
        };
        tx.oncomplete = () => resolve(revision + 1);
        tx.onabort = () => reject(new Error('端末の状態が変更されました。再同期してください。'));
    });
}
export function cloudBackups() {
    return new Promise((resolve, reject) => {
        const out = [], r = db.transaction('state').objectStore('state').openCursor(IDBKeyRange.bound('backup-', 'backup-\uffff'));
        r.onsuccess = () => { const c = r.result; if (c) {
            try {
                out.push({ ...c.value, local: migrate(c.value.local), cloud: c.value.cloud ? migrate(c.value.cloud) : null });
            }
            catch (e) {
                reject(e);
                return;
            }
            c.continue();
        }
        else
            resolve(out); };
        r.onerror = () => reject(r.error);
    });
}
export function listScenarios() {
    return new Promise((resolve, reject) => {
        const request = db.transaction('scenarios').objectStore('scenarios').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}
export function writeScenario(record, expected, remove = false) {
    if (!remove) {
        validate(record.data);
        if (!record.name.trim() || record.name.length > 80)
            throw Error('仮プラン名は1〜80文字にしてください。');
    }
    return new Promise((resolve, reject) => {
        const tx = db.transaction('scenarios', 'readwrite');
        const store = tx.objectStore('scenarios');
        const request = store.get(record.id);
        const next = { ...record, revision: expected + 1, updatedAt: Date.now() };
        request.onsuccess = () => {
            if ((request.result?.revision ?? 0) !== expected) {
                tx.abort();
                return;
            }
            if (remove)
                store.delete(record.id);
            else
                store.put(next);
        };
        tx.oncomplete = () => resolve(next);
        tx.onabort = () => reject(Error('仮プランを保存できません。別タブの更新や空き容量を確認してください。'));
    });
}
