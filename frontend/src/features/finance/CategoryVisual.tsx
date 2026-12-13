import type { Category } from './api';
import { categoryIcon, UiIcon, type IconName } from './UiIcon';
import './category-visual.css';

export const categoryIcons: { key: IconName; label: string }[] = [
  { key:'food', label:'Alimentación' }, { key:'cart', label:'Supermercado' }, { key:'car', label:'Transporte' },
  { key:'fuel', label:'Combustible' }, { key:'home', label:'Vivienda' }, { key:'services', label:'Servicios' },
  { key:'health', label:'Salud' }, { key:'education', label:'Educación' }, { key:'technology', label:'Tecnología' },
  { key:'entertainment', label:'Entretenimiento' }, { key:'shopping', label:'Compras' }, { key:'travel', label:'Viajes' },
  { key:'gift', label:'Regalos' }, { key:'pets', label:'Mascotas' }, { key:'sports', label:'Deportes' },
  { key:'salary', label:'Salario' }, { key:'business', label:'Negocios' }, { key:'investment', label:'Inversiones' }, { key:'more', label:'Otros' }
];
export const categoryColors = [
  { key:'blue', label:'Azul' }, { key:'violet', label:'Violeta' }, { key:'pink', label:'Rosa' },
  { key:'red', label:'Rojo' }, { key:'orange', label:'Naranja' }, { key:'amber', label:'Ámbar' },
  { key:'green', label:'Verde' }, { key:'teal', label:'Turquesa' }, { key:'slate', label:'Gris' }
];
type Appearance = Pick<Category, 'name' | 'iconKey' | 'colorKey'>;
export function visualIcon(category?: Appearance, fallback = ''): IconName {
  return categoryIcons.find(i => i.key === category?.iconKey)?.key ?? categoryIcon(category?.name ?? fallback);
}
export function visualColor(category?: Appearance): string {
  return categoryColors.find(c => c.key === category?.colorKey)?.key ?? 'blue';
}
export function CategorySymbol({ category, fallback = '' }: { category?: Appearance; fallback?: string }) {
  return <span className={`category-symbol category-color-${visualColor(category)}`}><UiIcon name={visualIcon(category, fallback)} /></span>;
}
export function CategorySelection({ category }: { category?: Category }) {
  return category ? <div className="category-selection"><CategorySymbol category={category} /><span>{category.name}</span></div> : null;
}
export function CategoryAppearancePicker({ name, iconKey, colorKey, disabled, onChange }: { name: string; iconKey: string; colorKey: string; disabled: boolean; onChange: (value: {iconKey?: string; colorKey?: string}) => void }) {
  const appearance = { name, iconKey, colorKey };
  return <section className="category-customization" aria-label="Personalizar categoría">
    <fieldset disabled={disabled}><legend>Icono</legend><div className="icon-picker">{categoryIcons.map(icon => <button type="button" key={icon.key} aria-label={icon.label} aria-pressed={visualIcon(appearance) === icon.key} onClick={() => onChange({iconKey:icon.key})}><UiIcon name={icon.key} /></button>)}</div></fieldset>
    <fieldset disabled={disabled}><legend>Color</legend><div className="color-picker">{categoryColors.map(color => <button type="button" key={color.key} className={`category-color-${color.key}`} aria-label={`Color ${color.label}`} aria-pressed={visualColor(appearance) === color.key} onClick={() => onChange({colorKey:color.key})}><span aria-hidden="true">{visualColor(appearance) === color.key ? '✓' : ''}</span></button>)}</div></fieldset>
    <div className="category-preview" aria-label="Vista previa de categoría"><CategorySymbol category={appearance} /><span>{name.trim() || 'Tu categoría'}</span></div>
  </section>;
}
