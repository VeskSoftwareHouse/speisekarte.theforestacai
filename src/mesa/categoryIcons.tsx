import {
  GlassWater, Coffee, BicepsFlexed, Gift, CupSoda, Citrus, Sparkles, Grape, Flame,
  IceCreamBowl, IceCreamCone, Cherry, Apple, Banana, Carrot, Salad, Soup, Sandwich, Pizza,
  Cookie, Croissant, CakeSlice, Candy, Milk, Beer, Wine, Martini, Utensils, ChefHat, Leaf,
  Heart, Star, Crown, Snowflake, Sun, Zap, Percent, Egg, Popcorn, Wheat, Nut,
  type LucideIcon,
} from 'lucide-react'

// Cada ícone da sidebar ganha um movimento com a cara do que ele representa: a
// chama tremula, o presente chacoalha, o copo balança. O nome vira a classe
// sidebar__item-icon--<motion>, definida no mesa.css. Ícone e movimento moram
// no mesmo registro justamente para não descolarem um do outro.
export type IconMotion = 'flame' | 'bowl' | 'gift' | 'cup' | 'citrus' | 'sparkle' | 'grape' | 'flex'

interface CategoryIcon {
  icon: LucideIcon
  motion: IconMotion
}

const CATEGORY_ICON: Record<string, CategoryIcon> = {
  'Açaí im Becher': { icon: CupSoda, motion: 'bowl' },
  'Açaí  becher 500ml': { icon: CupSoda, motion: 'bowl' },
  'Açaí bowl 300ml': { icon: CupSoda, motion: 'bowl' },
  'Stelle deinen eigenen Açaí-Becher zusammen!': { icon: CupSoda, motion: 'bowl' },
  Kaffee: { icon: Coffee, motion: 'cup' },
  'Protein shake': { icon: BicepsFlexed, motion: 'flex' },
  Kombos: { icon: Gift, motion: 'gift' },
  'Säfte Klassiker': { icon: GlassWater, motion: 'cup' },
  'Säfte Exotisch': { icon: Citrus, motion: 'citrus' },
  'Säfte Premium': { icon: Sparkles, motion: 'sparkle' },
}

const FALLBACK: CategoryIcon = { icon: Grape, motion: 'grape' }

/**
 * Biblioteca que a equipe escolhe no painel (Categorias > editar). A chave é o
 * que fica gravado em categories.icone; o rótulo só aparece no seletor.
 */
export const ICON_LIBRARY: { key: string; label: string; icon: LucideIcon; motion: IconMotion }[] = [
  { key: 'copo', label: 'Copo', icon: CupSoda, motion: 'bowl' },
  { key: 'sorvete-tigela', label: 'Tigela', icon: IceCreamBowl, motion: 'bowl' },
  { key: 'sorvete', label: 'Sorvete', icon: IceCreamCone, motion: 'bowl' },
  { key: 'agua', label: 'Água', icon: GlassWater, motion: 'cup' },
  { key: 'cafe', label: 'Café', icon: Coffee, motion: 'cup' },
  { key: 'leite', label: 'Leite', icon: Milk, motion: 'cup' },
  { key: 'suco', label: 'Suco', icon: Citrus, motion: 'citrus' },
  { key: 'uva', label: 'Uva', icon: Grape, motion: 'grape' },
  { key: 'cereja', label: 'Cereja', icon: Cherry, motion: 'grape' },
  { key: 'maca', label: 'Maçã', icon: Apple, motion: 'citrus' },
  { key: 'banana', label: 'Banana', icon: Banana, motion: 'citrus' },
  { key: 'cenoura', label: 'Cenoura', icon: Carrot, motion: 'citrus' },
  { key: 'folha', label: 'Folha', icon: Leaf, motion: 'grape' },
  { key: 'salada', label: 'Salada', icon: Salad, motion: 'bowl' },
  { key: 'sopa', label: 'Sopa', icon: Soup, motion: 'bowl' },
  { key: 'sanduiche', label: 'Sanduíche', icon: Sandwich, motion: 'gift' },
  { key: 'pizza', label: 'Pizza', icon: Pizza, motion: 'gift' },
  { key: 'croissant', label: 'Croissant', icon: Croissant, motion: 'gift' },
  { key: 'biscoito', label: 'Biscoito', icon: Cookie, motion: 'gift' },
  { key: 'bolo', label: 'Bolo', icon: CakeSlice, motion: 'gift' },
  { key: 'doce', label: 'Doce', icon: Candy, motion: 'sparkle' },
  { key: 'pipoca', label: 'Pipoca', icon: Popcorn, motion: 'sparkle' },
  { key: 'ovo', label: 'Ovo', icon: Egg, motion: 'gift' },
  { key: 'trigo', label: 'Trigo', icon: Wheat, motion: 'grape' },
  { key: 'castanha', label: 'Castanha', icon: Nut, motion: 'grape' },
  { key: 'cerveja', label: 'Cerveja', icon: Beer, motion: 'cup' },
  { key: 'vinho', label: 'Vinho', icon: Wine, motion: 'cup' },
  { key: 'drink', label: 'Drink', icon: Martini, motion: 'cup' },
  { key: 'talheres', label: 'Refeição', icon: Utensils, motion: 'gift' },
  { key: 'chef', label: 'Chef', icon: ChefHat, motion: 'gift' },
  { key: 'forca', label: 'Proteína', icon: BicepsFlexed, motion: 'flex' },
  { key: 'energia', label: 'Energia', icon: Zap, motion: 'flame' },
  { key: 'fogo', label: 'Fogo', icon: Flame, motion: 'flame' },
  { key: 'gelo', label: 'Gelado', icon: Snowflake, motion: 'sparkle' },
  { key: 'sol', label: 'Verão', icon: Sun, motion: 'sparkle' },
  { key: 'brilho', label: 'Brilho', icon: Sparkles, motion: 'sparkle' },
  { key: 'estrela', label: 'Estrela', icon: Star, motion: 'sparkle' },
  { key: 'coroa', label: 'Premium', icon: Crown, motion: 'sparkle' },
  { key: 'coracao', label: 'Favorito', icon: Heart, motion: 'sparkle' },
  { key: 'presente', label: 'Combo', icon: Gift, motion: 'gift' },
  { key: 'promo', label: 'Promoção', icon: Percent, motion: 'sparkle' },
]

const LIBRARY_BY_KEY = new Map(ICON_LIBRARY.map((i) => [i.key, i]))

/** O ícone escolhido no painel (`icone`) vale; sem escolha, vale o do nome da categoria. */
function pick(nome: string, icone?: string | null): CategoryIcon {
  return (icone ? LIBRARY_BY_KEY.get(icone) : undefined) ?? CATEGORY_ICON[nome] ?? FALLBACK
}

export function iconFor(nome: string, icone?: string | null): LucideIcon {
  return pick(nome, icone).icon
}

export function motionFor(nome: string, icone?: string | null): IconMotion {
  return pick(nome, icone).motion
}

export const FeaturedIcon = Flame
export const FEATURED_MOTION: IconMotion = 'flame'
export const FallbackPhotoIcon = Grape
