import { fresh, validate } from './model.js';
const dbName = 'finance-planner@' + new URL('../', import.meta.url).pathname;
let db;
export async function openStore() {
    db = await new Promise((resolve, reject) => {
        const r = indexedDB.open(dbName, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('state');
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
        r.onsuccess = () => { try {
            resolve(r.result ? { data: validate(r.result.data), revision: r.result.revision } : { data: fresh(), revision: 0 });
        }
        catch (e) {
            reject(e);
        } };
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
    return new Promise((resolve,reject)=>{
        const r=db.transaction('state').objectStore('state').get('cloud');
        r.onsuccess=()=>resolve(r.result||null);
        r.onerror=()=>reject(r.error);
    });
}
export function cloudWrite(revision,data,metadata,backup=null,purge=false) {
    validate(data);
    return new Promise((resolve,reject)=>{
        const tx=db.transaction('state','readwrite'), store=tx.objectStore('state');
        const r=store.get('current');
        r.onsuccess=()=>{
            if((r.result?.revision??0)!==revision){tx.abort();return;}
            if(purge)store.clear();
            if(backup)store.put(backup,'backup-'+crypto.randomUUID());
            store.put({data,revision:revision+1},'current');
            store.put(metadata,'cloud');
        };
        tx.oncomplete=()=>resolve(revision+1);
        tx.onabort=()=>reject(new Error('端末の状態が変更されました。再同期してください。'));
    });
}
export function cloudBackups(){
    return new Promise((resolve,reject)=>{
        const out=[],r=db.transaction('state').objectStore('state').openCursor(IDBKeyRange.bound('backup-','backup-\uffff'));
        r.onsuccess=()=>{const c=r.result;if(c){out.push(c.value);c.continue();}else resolve(out);};
        r.onerror=()=>reject(r.error);
    });
}
