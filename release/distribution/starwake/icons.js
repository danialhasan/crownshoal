const paths={
 menu:'M3 5h18v3H3zm0 6h18v3H3zm0 6h18v3H3z',
 coin:'M7 1h10v2h3v3h2v12h-2v2h-3v2H7v-2H4v-2H2V6h2V3h3z',
 flag:'M3 2h3v1h7v2h9v11h-9v-2H6v9H3z',
 map:'M1 5l7-3 8 3 7-3v17l-7 3-8-3-7 3zm3 2v11l3-1V6zm6-1v11l5 2V8zm8 1v11l3-1V6z',
 focus:'M1 2h8v3H5v4H1zm14 0h8v7h-4V5h-4zM1 15h4v4h4v3H1zm18 0h4v7h-8v-3h4zM9 9h6v6H9z',
 undo:'M11 2v6h6v2h4v3h2v7h-4v-5h-2v-2h-6v6L1 10z',
 crew:'M9 1h6v7H9zM1 6h5v6H1zm17 0h5v6h-5zM8 10h8v2h2v10H6V12h2zm-7 4h3v6H0v-5zm19 0h3v1h1v5h-4z',
 yard:'M10 1h4v3h2v4h-2v2h5v3h-5v6h3v-2h2v-3h4v4h-2v2h-3v2h-4v2h-4v-2H6v-2H3v-2H1v-4h4v3h2v2h3v-6H5v-3h5V8H8V4h2zm1 3v2h2V4z',
 era:'M10 2h4v6h4v2h5v4h-5v2h-4v6h-4v-6H6v-2H1v-4h5V8h4zM2 2h4v4H2zm16 16h4v4h-4z',
 next:'M8 3h4v3h3v3h3v6h-3v3h-3v3H8v-4h3v-3h3v-4h-3V7H8z',
 cancel:'M4 2h3v3h3v3h4V5h3V2h3v5h-3v3h-3v4h3v3h3v5h-3v-3h-3v-3h-4v3H7v3H4v-5h3v-3h3v-4H7V7H4z'
}
export function icon(k,c='currentColor'){
 return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+c+'"><path d="'+paths[k]+'"/>'+(k==='coin'?'<path fill="#bd6d18" d="M7 6h2V4h6v2h2v10h-2v2H9v-2H7z"/><path fill="#ffdf63" d="M10 7h4v8h-4z"/>':'')+'</svg>'
}
