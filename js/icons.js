const paths = {
    overview: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
    income: '<path d="M4 16l6-6 4 4 6-8m-6 0h6v6"/>', expenses: '<path d="M4 7l6 6 4-4 6 8m-6 0h6v-6"/>',
    plans: '<rect x="4" y="7" width="16" height="14" rx="2.5"/><path d="M8 8V7a4 4 0 0 1 8 0v1"/>',
    settings: '<path d="M4 6h8m4 0h4M4 12h2m4 0h10M4 18h10m4 0h2"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
    wallet: '<path d="M20 9V6a2 2 0 0 0-2-2L5 6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h15V9H6"/><path d="M20 12h-5v5h5"/><circle cx="17" cy="14.5" r=".5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    save: '<path d="M3 11h4l2-3h7l3 3h2v5h-3l-1 3h-3v-2h-4v2H7l-1-4H4z"/><path d="M8 8V5l4 2m0-3h3"/><circle cx="17" cy="11" r=".6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.4"/><path d="m3 17 5-5 4 3 4-6 5 6"/>',
    shield: '<path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
    chart: '<path d="M3 3v17h18M6 15l5-5 4 3 5-7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="m14 6-6 6 6 6"/>', right: '<path d="m10 6 6 6-6 6"/>', up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>',
    edit: '<path d="m15 5 4 4M4 20l1-5L16 4a2 2 0 0 1 4 4L9 19z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', group: '<path d="M3 8V5h7l2 3h9v11H3z"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>', coin: '<circle cx="12" cy="12" r="9"/><path d="m8 7 4 5 4-5m-4 5v6m-4-6h8m-8 3h8"/>',
    bag: '<path d="m4 8 8-4 8 4-8 5zM4 8v9l8 4 8-4V8m-8 5v8"/>',
};
export const icon = (key, size = 20) => '<svg class="icon" aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + (paths[key] || '') + '</svg>';
