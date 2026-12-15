const paths = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01" stroke-width="3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  link: '<path d="m9 15 6-6m-5-2 2-2a5 5 0 1 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2"/>',
  edit: '<path d="m4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM14 6l5 5"/>',
  flow: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/><path d="M10 6h5a3 3 0 0 1 3 3v5M6 10v5a3 3 0 0 0 3 3h5"/>',
  pulse: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  test: '<path d="M8 3h8M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 13h8"/>',
  send: '<path d="m3 10 18-7-7 18-3-8zM11 13 21 3"/>',
  comment: '<path d="M21 11a9 9 0 0 1-12 9l-6 1 1-5A9 9 0 1 1 21 11Z"/>',
  eye: '<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>',
  reel: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M4 9h16M8 3l3 6m3-6 3 6m-7 3 5 3-5 3z"/>',
};

export function icons(root) {
  for (const node of root.querySelectorAll('[data-icon]')) {
    node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[node.dataset.icon]}</svg>`;
  }
}

// Small original poster designs for the sample Reels.
const designs = [
  '<text x="5" y="52" font-family="Georgia,serif" font-size="46" letter-spacing="-3">Aa</text>',
  '<g><circle fill="#fff090" cx="32" cy="26" r="20"/><circle fill="#ea4634" cx="21" cy="46" r="20"/><circle fill="#407dfc" cx="43" cy="46" r="20"/></g>',
  '<g stroke="currentColor" stroke-width="1" fill="none"><path d="M9 0v76M32 0v76M55 0v76M0 15h64M0 38h64M0 61h64"/><circle cx="32" cy="38" r="23"/><path d="M9 61 55 15"/></g><path d="M9 15h23v23H9zM32 38h23v23H32z"/>',
  '<path d="M32 7 37 26 54 16 44 33 63 38 44 43 54 60 37 50 32 69 27 50 10 60 20 43 1 38 20 33 10 16 27 26Z"/>',
  '<g stroke="#fff" stroke-width="1.6" fill="none">' + Array.from({ length: 10 }, (_, i) =>
    `<ellipse cx="32" cy="38" rx="27" ry="12" transform="rotate(${i * 13 - 85} 32 38)"/>`).join('') + '</g>',
];

export function cover(element, media, demo) {
  const index = demo ? Number(media) - 18001 : -1;
  if (designs[index]) {
    element.classList.add('poster-' + index);
    element.innerHTML = `<svg viewBox="0 0 64 76" aria-hidden="true" fill="currentColor">${designs[index]}</svg>`;
  } else {
    element.classList.add('poster-' + Number(media.slice(-1)) % designs.length);
    element.innerHTML = '<i data-icon="reel"></i>';
    icons(element);
  }
}
