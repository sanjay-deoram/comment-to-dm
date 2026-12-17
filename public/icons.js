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
  phone: '<path d="M5.9 2.7c1.4-.6 2.2.3 2.7 1.5l1.2 3c.4 1 0 1.6-.6 2.2l-1 1c1.1 2.2 3 4.1 5.3 5.3l1.1-1.1c.6-.6 1.2-.9 2.1-.5l3.2 1.3c1.3.5 1.8 1.3 1.3 2.7-.8 2.2-2.4 3.5-4.9 3.2C10 20.4 3.6 14 2.7 7.7c-.3-2.3.8-4.1 3.2-5Z"/>',
  video: '<rect x="2" y="5" width="13.5" height="14" rx="4"/><path d="m15.5 10 5.1-3.8c.6-.4 1.4-.1 1.4.7v10.2c0 .8-.8 1.1-1.4.7L15.5 14"/>',
  camera: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M9 3h6l2 2.5h2A3 3 0 0 1 22 8.5V18a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8.5a3 3 0 0 1 3-3h2zm3 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z"/>',
  mic: '<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/>',
  sticker: '<path d="M13 22H9q-7 0-7-7V9q0-7 7-7h6q7 0 7 7v4q0 2-2 4l-3 3q-2 2-4 2ZM14 22v-4a4 4 0 0 1 4-4h4M8 9h.1M16 9h.1M8 14q1 2 3 2"/>',
  more: '<circle cx="12" cy="12" r="10"/><path d="M7 12h10m-5-5v10"/>',
  comment: '<path d="M21 11a9 9 0 0 1-12 9l-6 1 1-5A9 9 0 1 1 21 11Z"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>',
  photo: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m3 17 4-4 4 4 5-6 5 5"/>',
  heart: '<path d="M12 20.5c-2.6-1.7-9-6-9-11.2C3 6.4 5.2 4 8 4c1.8 0 3.2 1 4 2.4C12.8 5 14.2 4 16 4c2.8 0 5 2.4 5 5.3 0 5.2-6.4 9.5-9 11.2Z"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path class="pane" d="M9.5 4H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h3.5z" fill="currentColor" stroke="none" opacity=".35"/><path class="divider" d="M9.5 4v16"/>',
  reel: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M4 9h16M8 3l3 6m3-6 3 6m-7 3 5 3-5 3z"/>',
};

export function icons(root) {
  for (const node of root.querySelectorAll('[data-icon]')) {
    node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths[node.dataset.icon]}</svg>`;
  }
}
