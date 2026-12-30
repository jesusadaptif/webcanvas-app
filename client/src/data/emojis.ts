export interface EmojiItem {
  char: string;
  name: string;
  keywords: string;
}

export interface EmojiCategory {
  id: string;
  icon: string;
  labelEn: string;
  labelEs: string;
  emojis: EmojiItem[];
}

interface RawEmojiMartEmoji {
  id: string;
  name: string;
  keywords?: string[];
  skins: Array<{ native: string }>;
}

interface RawEmojiMartData {
  categories: Array<{ id: string; emojis: string[] }>;
  emojis: Record<string, RawEmojiMartEmoji>;
}

const CATEGORY_META: Record<
  string,
  { icon: string; labelEn: string; labelEs: string }
> = {
  people: { icon: '😀', labelEn: 'Smileys & People', labelEs: 'Caritas y personas' },
  nature: { icon: '🐶', labelEn: 'Animals & Nature', labelEs: 'Animales y naturaleza' },
  foods: { icon: '🍕', labelEn: 'Food & Drink', labelEs: 'Comida y bebida' },
  activity: { icon: '⚽', labelEn: 'Activities', labelEs: 'Actividades' },
  places: { icon: '✈️', labelEn: 'Travel & Places', labelEs: 'Viajes y lugares' },
  objects: { icon: '💡', labelEn: 'Objects', labelEs: 'Objetos' },
  symbols: { icon: '❤️', labelEn: 'Symbols', labelEs: 'Símbolos' },
  flags: { icon: '🏳️', labelEn: 'Flags', labelEs: 'Banderas' },
};

let cachedCategories: EmojiCategory[] | null = null;
let cachedAll: EmojiItem[] | null = null;
let loadingPromise: Promise<{ categories: EmojiCategory[]; all: EmojiItem[] }> | null = null;

export function getCachedEmojiData(): {
  categories: EmojiCategory[];
  all: EmojiItem[];
} | null {
  if (!cachedCategories || !cachedAll) return null;
  return { categories: cachedCategories, all: cachedAll };
}

export function loadEmojiData(): Promise<{
  categories: EmojiCategory[];
  all: EmojiItem[];
}> {
  if (cachedCategories && cachedAll) {
    return Promise.resolve({ categories: cachedCategories, all: cachedAll });
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = import('@emoji-mart/data').then((mod) => {
    const raw = (mod.default ?? mod) as unknown as RawEmojiMartData;
    const all: EmojiItem[] = [];
    const categories: EmojiCategory[] = [];

    for (const cat of raw.categories) {
      const meta = CATEGORY_META[cat.id];
      if (!meta) continue;
      const items: EmojiItem[] = [];
      for (const id of cat.emojis) {
        const entry = raw.emojis[id];
        const char = entry?.skins?.[0]?.native;
        if (!entry || !char) continue;
        const item: EmojiItem = {
          char,
          name: entry.name,
          keywords: `${entry.id} ${entry.name} ${(entry.keywords || []).join(' ')}`.toLowerCase(),
        };
        items.push(item);
        all.push(item);
      }
      categories.push({
        id: cat.id,
        icon: meta.icon,
        labelEn: meta.labelEn,
        labelEs: meta.labelEs,
        emojis: items,
      });
    }

    cachedCategories = categories;
    cachedAll = all;
    return { categories, all };
  });

  return loadingPromise;
}
