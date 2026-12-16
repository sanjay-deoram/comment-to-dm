const paths = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01" stroke-width="3"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 10-13h-8z"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  active: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z" fill="currentColor" stroke-width="1"/>',
  paused: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6m4-6v6"/>',
  error: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.75"/><path d="m16 16 5 5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  link: '<path d="m9 15 6-6m-5-2 2-2a5 5 0 1 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2"/>',
  edit: '<path d="m4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM14 6l5 5"/>',
  flow: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/><path d="M10 6h5a3 3 0 0 1 3 3v5M6 10v5a3 3 0 0 0 3 3h5"/>',
  pulse: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  reply: '<path d="M9 5 3 11l6 6M3 11h10a8 8 0 0 1 8 8v1"/>',
  shield: '<path d="m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  send: '<path d="m3 10 18-7-7 18-3-8zM11 13 21 3"/>',
  comment: '<path d="M21 11a9 9 0 0 1-12 9l-6 1 1-5A9 9 0 1 1 21 11Z"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>',
  photo: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m3 17 4-4 4 4 5-6 5 5"/>',
  reel: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M4 9h16M8 3l3 6m3-6 3 6m-7 3 5 3-5 3z"/>',
};

export function icons(root) {
  for (const node of root.querySelectorAll('[data-icon]')) {
    node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths[node.dataset.icon]}</svg>`;
  }
}
