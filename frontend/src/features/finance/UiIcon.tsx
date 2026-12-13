export type IconName = 'home' | 'activity' | 'summary' | 'settings' | 'user' | 'plus' | 'back' | 'close' | 'wallet' | 'food' | 'cart' | 'car' | 'health' | 'more' | 'note' | 'bank' | 'tag' | 'card' | 'calendar' | 'chevron' | 'lock' | 'arrow' | 'eye' | 'eye-off' | 'check' | 'warning' | 'info' | 'spinner' | 'fuel' | 'services' | 'education' | 'technology' | 'entertainment' | 'shopping' | 'travel' | 'gift' | 'pets' | 'sports' | 'salary' | 'business' | 'investment';
const paths: Record<IconName, string> = {
 check:'m4 12 5 5L20 5', warning:'M12 3 2 21h20ZM12 9v5m0 3h.01', info:'M12 11v7m0-11h.01M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0', spinner:'M21 12a9 9 0 1 1-9-9',
 fuel:'M4 21V4h10v17M4 10h10m0-4h3l3 4v8a2 2 0 0 1-4 0v-4h-2M2 21h14', services:'m13 2-9 12h7l-1 8 10-13h-8Z', education:'m2 8 10-5 10 5-10 5Zm4 3v6c4 4 8 4 12 0v-6m4-3v10', technology:'M3 3h18v14H3Zm4 19h10m-5-5v5', entertainment:'M6 7h12l4 11-3 3-5-5h-4l-5 5-3-3Zm0 5h5m-2-2v5m7-4h.01m3 3h.01', shopping:'M4 7h16l1 14H3ZM8 8V6a4 4 0 0 1 8 0v2', travel:'m2 14 8-4V3l2-2 2 2v7l8 4v3l-8-2v5l3 2H7l3-2v-5l-8 2Z', gift:'M3 9h18v4H3Zm2 4v8h14v-8M12 9v12M12 9C2 9 5 0 9 4Zm0 0c10 0 7-9 3-5Z', pets:'M7 14c4-6 6-6 10 0 7 9-17 9-10 0ZM3 7a2 3 0 1 0 4 0 2 3 0 0 0-4 0M9 4h.01M15 4h.01M18 7a2 3 0 1 0 4 0 2 3 0 0 0-4 0', sports:'M2 9v6m4-10v14m0-7h12m0-7v14m4-10v6', salary:'M3 5h18v14H3Zm9 3v8m3-7c-6-3-8 4-2 3 6-1 3 6-3 3', business:'M3 7h18v14H3Zm5 0V3h8v4M3 12h18m-9 0v3', investment:'M3 21V3m0 18h18M6 15l5-5 4 3 6-9m-5 0h5v5',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  'eye-off': 'm3 3 18 18M10 5c6-1 12 7 12 7a22 22 0 0 1-4 4M6 6a24 24 0 0 0-4 6s4 7 10 7a12 12 0 0 0 5-1M9 9a4 4 0 0 0 6 6',
  lock: 'M6 10V7a6 6 0 0 1 12 0v3M4 10h16v12H4Zm8 5v3', arrow: 'M4 12h16m-7-7 7 7-7 7',
  bank: 'M3 9 12 3l9 6ZM5 11v8m7-8v8m7-8v8M3 21h18', tag: 'M3 3h8l10 10-8 8L3 11ZM7 7h.01', card: 'M3 5h18v14H3Zm0 5h18M6 15h3', calendar: 'M4 5h16v16H4Zm0 5h16M8 2v6m8-6v6M8 14h2m4 0h2m-8 4h2', chevron: 'm9 5 7 7-7 7',
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z', activity: 'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4',
  summary: 'M4 14h3v7H4Zm7-5h3v12h-3Zm7-6h3v18h-3Z', settings: 'm9 3-1 3-3 1-2 3 2 2v3l2 3 3 1 2 2 3-2 3-1 2-3v-3l2-2-2-3-3-1-1-3Zm0 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  user: 'M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0M4 22v-3a8 8 0 0 1 16 0v3', plus: 'M12 5v14M5 12h14',
  back: 'M20 12H4m7-7-7 7 7 7', close: 'm6 6 12 12M18 6 6 18', wallet: 'M20 8V5H5a3 3 0 0 0 0 6h16v10H5a3 3 0 0 1-3-3V8m19 7h-6v3h6',
  food: 'M4 3v6m3-6v6m3-6v6M4 7h6v3l-3 3v8M20 3c-5 1-6 10 0 10V3Zm0 10v8',
  cart: 'M2 3h3l3 12h11l3-9H6M9 20h.01M18 20h.01', car: 'm5 7 2-4h10l2 4 3 3v8h-3v-2H5v2H2v-8Zm0 0h14M6 12h1m10 0h1',
  health: 'M12 21 3 12C-3 3 8-1 12 6c4-7 15-3 9 6ZM5 12h4l2-4 3 8 2-4h3',
  more: 'M4 12h.01M12 12h.01M20 12h.01', note: 'm4 16-1 5 5-1L21 7l-4-4ZM14 6l4 4'
};
export function UiIcon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={className} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /><path d={paths[name]} strokeWidth="5" opacity=".08" /></svg>;
}
export function categoryIcon(name: string): IconName {
  const value = name.toLocaleLowerCase('es');
  if (/comida|aliment|café|restaur/.test(value)) return 'food';
  if (/compra|supermerc/.test(value)) return 'cart';
  if (/transpor|combust|auto/.test(value)) return 'car';
  if (/hogar|vivienda|alquil/.test(value)) return 'home';
  if (/salud|médic/.test(value)) return 'health';
  return 'more';
}
