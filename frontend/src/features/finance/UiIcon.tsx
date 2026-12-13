type IconName = 'home' | 'activity' | 'summary' | 'settings' | 'user' | 'plus' | 'back' | 'close' | 'wallet' | 'food' | 'cart' | 'car' | 'health' | 'more' | 'note' | 'bank' | 'tag' | 'card' | 'calendar' | 'chevron' | 'lock' | 'arrow' | 'eye' | 'eye-off';
const paths: Record<IconName, string> = {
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
