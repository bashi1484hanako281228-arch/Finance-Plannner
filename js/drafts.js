// A tab-local form draft survives reloads. IndexedDB owns committed balances.
const prefix = 'finance-planner-draft:' + new URL('../', import.meta.url).pathname;
let key = prefix;
export function draftContext(id) { key = id ? prefix + ":" + id : prefix; }
export function clearDrafts() {
    try {
        for (const k of Object.keys(sessionStorage))
            if (k === prefix || k.startsWith(prefix + ":"))
                sessionStorage.removeItem(k);
    }
    catch { }
}
export function remember(form, editing, revision, month) {
    const fields = Array.from(form.elements)
        .filter(input => input.name)
        .map(input => ({
        name: input.name,
        value: input.value,
        checked: input.type === 'checkbox' ? input.checked : null
    }));
    try {
        sessionStorage.setItem(key, JSON.stringify({
            kind: editing.kind, id: editing.id, revision, month, fields
        }));
        return true;
    }
    catch {
        return false;
    }
}
export function forget() {
    try {
        sessionStorage.removeItem(key);
    }
    catch { /* Storage can be disabled. */ }
}
export function recover(revision) {
    try {
        const draft = JSON.parse(sessionStorage.getItem(key));
        if (draft?.revision === revision && Array.isArray(draft.fields))
            return draft;
    }
    catch { /* A damaged draft never affects committed data. */ }
    forget();
    return null;
}
export function refill(form, draft) {
    const inputs = Array.from(form.elements).filter(input => input.name);
    for (const field of draft.fields) {
        const input = inputs.find(el => el.name === field.name &&
            (field.checked === null || el.value === field.value));
        if (!input)
            continue;
        if (field.checked === null)
            input.value = field.value;
        else
            input.checked = field.checked;
    }
}
