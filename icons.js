const paths={
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  down:'m6 9 6 6 6-6',keyboard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
  gallery:'M7 3h13q1 0 1 1v13q0 1-1 1H7q-1 0-1-1V4q0-1 1-1ZM2 7v12q0 3 3 3h12M6 15l4-4 3 3 3-4 5 5M12 7.5a1.3 1.3 0 1 0-2.6 0 1.3 1.3 0 1 0 2.6 0',
  expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  maximize:'M4 10V4h6m4 16h6v-6M4 4l6 6m4 4 6 6M14 4h6v6M4 14v6h6',
  minimize:'M4 10h6V4m4 16v-6h6M4 4l6 6m4 4 6 6',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 6v4',
  focus:'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  height:'M6 2h12M6 22h12M12 5v14M9 8l3-3 3 3M9 16l3 3 3-3',
  play:'M6 3 20 12 6 21Z',pause:'M6 4h3v16H6ZM15 4h3v16h-3Z',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 3 3 4-5 6 7M10 8a1.6 1.6 0 1 0-3.2 0 1.6 1.6 0 0 0 3.2 0',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2ZM16 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
  crop:'M7 2v13q0 2 2 2h13M2 7h13q2 0 2 2v13M17 7l4-4M3 21l4-4',
  close:'M5 5l14 14M19 5 5 19',
  off:'M2 4h20v16H2ZM5 19 19 5',
  thirds:'M2 4h20v16H2ZM8.67 4v16m6.66 0V4M2 9.33h20m0 5.34H2',
  diag:'M2 4h20v16H2ZM2 4l20 16M2 20 22 4',
  golden:'M2 4h20v16H2ZM9.64 4v16m4.72 0V4M2 10.1h20m0 3.8H2',
  stand:'M14 4a2 2 0 1 0-4 0 2 2 0 0 0 4 0M6 10l6-2 6 2M12 8v6l-4 8m4-8 4 8',
  crouch:'M16 5a2 2 0 1 0-4 0 2 2 0 1 0 4 0M12 9l-5 6h9l-2 7M10 11l4 2 5-3M7 15l-3 6h5',
  low:'M16 10a2 2 0 1 0-4 0 2 2 0 0 0 4 0M12 14l-6 4 8 3M11 15l4 2 5-3M3 21h5',
  check:'m4 12 5 5 11-11'
};
export const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
export function initIcons(){
  document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i));
}
