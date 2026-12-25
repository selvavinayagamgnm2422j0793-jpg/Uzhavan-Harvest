/**
 * Default category & sub-category fallback imagery for Uzhavan Harvest.
 * Every URL points to a locally served, high-resolution, text-free studio or
 * natural harvest photograph (never external hosts).
 */

export const DEFAULT_HARVEST_IMAGE = '/images/default-harvest.jpg';

const ASSETS = {
  // Category defaults (already bundled under /src/assets/images)
  vegetables: '/src/assets/images/product_fresh_vegetables_1797850990706.jpg',
  fruits: '/src/assets/images/product_tropical_fruits_1797850990283.jpg',
  grains: '/src/assets/images/product_rice_grain_1797850988258.jpg',
  pulses: '/src/assets/images/category_pulses_legumes_1797853710378.jpg',
  spices: '/src/assets/images/product_turmeric_spices_1797850990123.jpg',
  organic: '/src/assets/images/category_organic_natural_1797853708235.jpg',
  dairy: '/src/assets/images/category_dairy_farm_1797853710337.jpg',
  processed: '/src/assets/images/category_processed_foods_1797853713930.jpg',
  farmer: '/src/assets/images/farmer_portrait_verified_1797850991926.jpg',

  // Studio sub-category sets (clean 4:3 farm/grocery photography, off-white background)
  tomatoes: '/src/assets/images/subcat_fresh_tomatoes_1797932081647.jpg',
  leafyGreens: '/src/assets/images/subcat_leafy_greens_1797932082020.jpg',
  rootOnions: '/src/assets/images/subcat_root_onions_1797932082563.jpg',
  mangoBanana: '/src/assets/images/subcat_mango_banana_1797932082446.jpg',
  honeyOilJaggery: '/src/assets/images/subcat_honey_oil_jaggery_1797932084100.jpg',
  dairyEggs: '/src/assets/images/subcat_dairy_eggs_1797932083240.jpg',
} as const;

export const CATEGORY_DEFAULT_IMAGES: Record<string, string> = {
  // Slugs
  vegetables: ASSETS.vegetables,
  fruits: ASSETS.fruits,
  grains: ASSETS.grains,
  pulses: ASSETS.pulses,
  spices: ASSETS.spices,
  organic: ASSETS.organic,
  dairy: ASSETS.dairy,
  processed: ASSETS.processed,
  'oil-seeds': ASSETS.pulses,
  seeds: ASSETS.grains,
  fertilizers: ASSETS.organic,
  'agri-products': DEFAULT_HARVEST_IMAGE,
  // Display names (normalized lower-case keys)
  'fresh vegetables': ASSETS.vegetables,
  'all fresh vegetables': ASSETS.vegetables,
  'fresh fruits': ASSETS.fruits,
  'all fresh fruits': ASSETS.fruits,
  'grains & cereals': ASSETS.grains,
  'all grains & cereals': ASSETS.grains,
  'grains and cereals': ASSETS.grains,
  'rice & grains': ASSETS.grains,
  'pulses & legumes': ASSETS.pulses,
  'all pulses & legumes': ASSETS.pulses,
  'pulses and legumes': ASSETS.pulses,
  'pulses & lentils': ASSETS.pulses,
  'spices & masala': ASSETS.spices,
  'all spices & masala': ASSETS.spices,
  'spices and masala': ASSETS.spices,
  'organic & natural': ASSETS.organic,
  'all organic & natural': ASSETS.organic,
  'organic and natural': ASSETS.organic,
  'organic products': ASSETS.organic,
  'dairy & farm products': ASSETS.dairy,
  'all dairy & farm products': ASSETS.dairy,
  'dairy and farm products': ASSETS.dairy,
  'dairy products': ASSETS.dairy,
  'processed farm foods': ASSETS.processed,
  'oil seeds': ASSETS.pulses,
  'agricultural products': DEFAULT_HARVEST_IMAGE,
  'agri products': DEFAULT_HARVEST_IMAGE,
};

export const SUBCATEGORY_DEFAULT_IMAGES: Record<string, string> = {
  // ── Fresh Vegetables ──
  'all fresh vegetables': ASSETS.vegetables,
  tomato: ASSETS.tomatoes,
  onion: ASSETS.rootOnions,
  potato: ASSETS.rootOnions,
  brinjal: ASSETS.rootOnions,
  'bottle gourd': ASSETS.vegetables,
  carrot: ASSETS.rootOnions,
  beans: ASSETS.leafyGreens,
  cabbage: ASSETS.rootOnions,
  cauliflower: ASSETS.rootOnions,
  'ladies finger': ASSETS.leafyGreens,
  'bitter gourd': ASSETS.leafyGreens,
  'green chilli': ASSETS.leafyGreens,
  pumpkin: ASSETS.vegetables,
  spinach: ASSETS.leafyGreens,
  'coriander leaves': ASSETS.leafyGreens,
  'mint leaves': ASSETS.leafyGreens,
  drumstick: ASSETS.leafyGreens,

  // ── Fresh Fruits ──
  'all fresh fruits': ASSETS.fruits,
  banana: ASSETS.mangoBanana,
  mango: ASSETS.mangoBanana,
  apple: ASSETS.fruits,
  orange: ASSETS.fruits,
  papaya: ASSETS.mangoBanana,
  guava: ASSETS.mangoBanana,
  watermelon: ASSETS.fruits,
  pomegranate: ASSETS.fruits,
  grapes: ASSETS.fruits,
  pineapple: ASSETS.fruits,
  coconut: ASSETS.honeyOilJaggery,
  lemon: ASSETS.mangoBanana,

  // ── Grains & Cereals ──
  'all grains & cereals': ASSETS.grains,
  rice: ASSETS.grains,
  paddy: ASSETS.grains,
  wheat: ASSETS.grains,
  maize: ASSETS.grains,
  ragi: ASSETS.grains,
  'pearl millet': ASSETS.grains,
  sorghum: ASSETS.grains,
  barley: ASSETS.grains,

  // ── Pulses & Legumes ──
  'all pulses & legumes': ASSETS.pulses,
  'green gram': ASSETS.pulses,
  'black gram': ASSETS.pulses,
  'red gram': ASSETS.pulses,
  'bengal gram': ASSETS.pulses,
  chickpeas: ASSETS.pulses,
  groundnut: ASSETS.pulses,
  cowpea: ASSETS.pulses,

  // ── Spices & Masala ──
  'all spices & masala': ASSETS.spices,
  turmeric: ASSETS.spices,
  'dry chilli': ASSETS.spices,
  'black pepper': ASSETS.spices,
  cardamom: ASSETS.spices,
  cloves: ASSETS.spices,
  'coriander seeds': ASSETS.spices,
  cumin: ASSETS.spices,
  'mustard seeds': ASSETS.spices,
  'fennel seeds': ASSETS.spices,

  // ── Organic & Natural ──
  'all organic & natural': ASSETS.organic,
  'organic vegetables': ASSETS.vegetables,
  'organic fruits': ASSETS.fruits,
  'organic rice': ASSETS.grains,
  'organic millets': ASSETS.grains,
  'natural honey': ASSETS.honeyOilJaggery,
  jaggery: ASSETS.honeyOilJaggery,
  'cold-pressed groundnut oil': ASSETS.honeyOilJaggery,
  'coconut oil': ASSETS.honeyOilJaggery,

  // ── Dairy & Farm Products ──
  'all dairy & farm products': ASSETS.dairyEggs,
  milk: ASSETS.dairyEggs,
  curd: ASSETS.dairyEggs,
  ghee: ASSETS.dairyEggs,
  butter: ASSETS.dairyEggs,
  paneer: ASSETS.dairyEggs,
  'country eggs': ASSETS.dairyEggs,

  // ── Processed Farm Foods (extra catalog support) ──
  'rice flour': ASSETS.grains,
  'ragi flour': ASSETS.grains,
  'millet flour': ASSETS.grains,
  'groundnut oil': ASSETS.honeyOilJaggery,
  'banana chips': ASSETS.processed,
  pickles: ASSETS.processed,
  'traditional snacks': ASSETS.processed,
  'jaggery products': ASSETS.honeyOilJaggery,

  // ── Oil Seeds ──
  'groundnut oil seeds': ASSETS.pulses,
  'sesame seeds': ASSETS.pulses,
  'sunflower seeds': ASSETS.pulses,
  'castor seeds': ASSETS.pulses,
  'cotton seeds': ASSETS.pulses,
  'flax seeds': ASSETS.pulses,
  soybean: ASSETS.pulses,

  // ── Seeds ──
  'paddy seeds': ASSETS.grains,
  'vegetable seeds': ASSETS.grains,
  'hybrid seeds': ASSETS.grains,
  'native heirloom seeds': ASSETS.grains,
  'millet seeds': ASSETS.grains,
  'pulse seeds': ASSETS.pulses,
  'fodder seeds': ASSETS.grains,
  'flower seeds': ASSETS.organic,

  // ── Fertilizers ──
  vermicompost: ASSETS.organic,
  'organic manure': ASSETS.organic,
  'neem cake': ASSETS.organic,
  'bio-fertilizers': ASSETS.organic,
  panchagavya: ASSETS.honeyOilJaggery,
  'npk nutrients': ASSETS.organic,
  'liquid seaweed': ASSETS.organic,
  micronutrients: ASSETS.organic,

  // ── Agricultural Products ──
  'grow bags': DEFAULT_HARVEST_IMAGE,
  'drip irrigation kits': DEFAULT_HARVEST_IMAGE,
  'shade nets': DEFAULT_HARVEST_IMAGE,
  'farm tools': DEFAULT_HARVEST_IMAGE,
  'coco peat': ASSETS.organic,
  'organic pesticides': ASSETS.organic,
  sprayers: DEFAULT_HARVEST_IMAGE,
  tarpaulins: DEFAULT_HARVEST_IMAGE,
};

const TITLE_KEYWORD_TO_SUBCATEGORY: Array<{ keywords: string[]; subcategory: string }> = [
  { keywords: ['tomato', 'thakkali'], subcategory: 'tomato' },
  { keywords: ['onion', 'shallot', 'vengayam'], subcategory: 'onion' },
  { keywords: ['potato', 'urulai'], subcategory: 'potato' },
  { keywords: ['brinjal', 'eggplant', 'kathirikai'], subcategory: 'brinjal' },
  { keywords: ['carrot'], subcategory: 'carrot' },
  { keywords: ['cabbage', 'muttaikose'], subcategory: 'cabbage' },
  { keywords: ['cauliflower'], subcategory: 'cauliflower' },
  { keywords: ['bottle gourd', 'lauki', 'sorakkai'], subcategory: 'bottle gourd' },
  { keywords: ['bitter gourd', 'karela', 'pavakkai'], subcategory: 'bitter gourd' },
  { keywords: ['ladies finger', 'okra', 'bhindi', 'vendakkai'], subcategory: 'ladies finger' },
  { keywords: ['green chilli', 'green chili', 'pachai milagai'], subcategory: 'green chilli' },
  { keywords: ['pumpkin', 'poosanikai'], subcategory: 'pumpkin' },
  { keywords: ['spinach', 'keerai', 'palak'], subcategory: 'spinach' },
  { keywords: ['coriander leave', 'cilantro', 'kothamalli'], subcategory: 'coriander leaves' },
  { keywords: ['mint', 'pudina'], subcategory: 'mint leaves' },
  { keywords: ['drumstick', 'moringa', 'murungakkai'], subcategory: 'drumstick' },
  { keywords: ['beans', 'french bean', 'cluster bean'], subcategory: 'beans' },

  { keywords: ['mango', 'alphonso', 'banganapalli', 'maampazham'], subcategory: 'mango' },
  { keywords: ['banana', 'plantain', 'vazhaipazham'], subcategory: 'banana' },
  { keywords: ['papaya', 'pappali'], subcategory: 'papaya' },
  { keywords: ['guava', 'koyya'], subcategory: 'guava' },
  { keywords: ['lemon', 'lime', 'elumichai'], subcategory: 'lemon' },
  { keywords: ['apple'], subcategory: 'apple' },
  { keywords: ['orange'], subcategory: 'orange' },
  { keywords: ['watermelon'], subcategory: 'watermelon' },
  { keywords: ['pomegranate'], subcategory: 'pomegranate' },
  { keywords: ['grape'], subcategory: 'grapes' },
  { keywords: ['pineapple'], subcategory: 'pineapple' },
  { keywords: ['coconut', 'thengai'], subcategory: 'coconut' },

  { keywords: ['honey', 'then'], subcategory: 'natural honey' },
  { keywords: ['jaggery', 'vellam', 'karupatti'], subcategory: 'jaggery' },
  { keywords: ['groundnut oil', 'peanut oil', 'cold-pressed', 'cold pressed', 'wood-pressed'], subcategory: 'cold-pressed groundnut oil' },
  { keywords: ['coconut oil'], subcategory: 'coconut oil' },

  { keywords: ['egg', 'muttai'], subcategory: 'country eggs' },
  { keywords: ['milk', 'paal'], subcategory: 'milk' },
  { keywords: ['curd', 'yogurt', 'thayir'], subcategory: 'curd' },
  { keywords: ['ghee', 'ney'], subcategory: 'ghee' },
  { keywords: ['butter', 'vennai'], subcategory: 'butter' },
  { keywords: ['paneer'], subcategory: 'paneer' },

  { keywords: ['turmeric', 'manjal', 'haldi'], subcategory: 'turmeric' },
  { keywords: ['dry chilli', 'red chilli', 'guntur chilli'], subcategory: 'dry chilli' },
  { keywords: ['pepper', 'milagu'], subcategory: 'black pepper' },
  { keywords: ['cardamom', 'elachi', 'elakkai'], subcategory: 'cardamom' },
  { keywords: ['clove', 'krambu'], subcategory: 'cloves' },
  { keywords: ['coriander seed', 'dhania'], subcategory: 'coriander seeds' },
  { keywords: ['cumin', 'jeera', 'seeragam'], subcategory: 'cumin' },
  { keywords: ['mustard', 'kadugu'], subcategory: 'mustard seeds' },
  { keywords: ['fennel', 'sombu'], subcategory: 'fennel seeds' },

  { keywords: ['green gram', 'moong'], subcategory: 'green gram' },
  { keywords: ['black gram', 'urad'], subcategory: 'black gram' },
  { keywords: ['red gram', 'toor'], subcategory: 'red gram' },
  { keywords: ['bengal gram', 'chana'], subcategory: 'bengal gram' },
  { keywords: ['chickpea', 'kabuli'], subcategory: 'chickpeas' },
  { keywords: ['groundnut', 'peanut'], subcategory: 'groundnut' },
  { keywords: ['cowpea', 'lobia', 'thatta payiru'], subcategory: 'cowpea' },

  { keywords: ['organic rice'], subcategory: 'organic rice' },
  { keywords: ['organic millet'], subcategory: 'organic millets' },
  { keywords: ['organic veg'], subcategory: 'organic vegetables' },
  { keywords: ['organic fruit'], subcategory: 'organic fruits' },
  { keywords: ['rice', 'ponni', 'basmati', 'mappillai', 'arisi'], subcategory: 'rice' },
  { keywords: ['paddy', 'nel'], subcategory: 'paddy' },
  { keywords: ['wheat', 'godhumai'], subcategory: 'wheat' },
  { keywords: ['maize', 'corn', 'makkacholam'], subcategory: 'maize' },
  { keywords: ['ragi', 'finger millet', 'kezhvaragu'], subcategory: 'ragi' },
  { keywords: ['pearl millet', 'bajra', 'kambu'], subcategory: 'pearl millet' },
  { keywords: ['sorghum', 'jowar', 'cholam'], subcategory: 'sorghum' },
  { keywords: ['barley'], subcategory: 'barley' },

  { keywords: ['sesame', 'gingelly', 'ellu'], subcategory: 'sesame seeds' },
  { keywords: ['sunflower seed'], subcategory: 'sunflower seeds' },
  { keywords: ['soybean', 'soya'], subcategory: 'soybean' },
  { keywords: ['flax seed', 'linseed'], subcategory: 'flax seeds' },
  { keywords: ['castor'], subcategory: 'castor seeds' },
  { keywords: ['paddy seed', 'seed'], subcategory: 'vegetable seeds' },
  { keywords: ['vermicompost', 'compost'], subcategory: 'vermicompost' },
  { keywords: ['neem cake', 'manure', 'fertilizer', 'urea', 'npk'], subcategory: 'organic manure' },
  { keywords: ['panchagavya'], subcategory: 'panchagavya' },
  { keywords: ['grow bag', 'drip', 'shade net', 'coco peat', 'sprayer', 'tarpaulin'], subcategory: 'grow bags' },
];

function normalizeKey(raw?: string | null): string {
  return (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isUsableImageUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:image/')
  );
}

export function getSubcategoryFallbackImage(
  subcategory?: string | null,
  title?: string | null
): string | null {
  const subKey = normalizeKey(subcategory);
  if (subKey && SUBCATEGORY_DEFAULT_IMAGES[subKey]) {
    return SUBCATEGORY_DEFAULT_IMAGES[subKey];
  }

  const titleKey = normalizeKey(title);
  if (titleKey) {
    for (const entry of TITLE_KEYWORD_TO_SUBCATEGORY) {
      if (entry.keywords.some((kw) => titleKey.includes(kw))) {
        return SUBCATEGORY_DEFAULT_IMAGES[entry.subcategory] || null;
      }
    }
  }
  return null;
}

export function getCategoryFallbackImage(category?: string | null): string | null {
  const key = normalizeKey(category);
  if (!key) return null;
  if (CATEGORY_DEFAULT_IMAGES[key]) return CATEGORY_DEFAULT_IMAGES[key];

  if (key.includes('veg')) return ASSETS.vegetables;
  if (key.includes('fruit')) return ASSETS.fruits;
  if (key.includes('grain') || key.includes('cereal') || key.includes('rice') || key.includes('millet')) {
    return ASSETS.grains;
  }
  if (key.includes('pulse') || key.includes('legume') || key.includes('dal')) return ASSETS.pulses;
  if (key.includes('spice') || key.includes('masala')) return ASSETS.spices;
  if (key.includes('organic') || key.includes('natural')) return ASSETS.organic;
  if (key.includes('dairy') || key.includes('egg') || key.includes('milk')) return ASSETS.dairy;
  if (key.includes('oil seed') || key.includes('oil-seed')) return ASSETS.pulses;
  if (key.includes('seed')) return ASSETS.grains;
  if (key.includes('fertiliz') || key.includes('compost') || key.includes('manure')) return ASSETS.organic;
  if (key.includes('agri') || key.includes('tool') || key.includes('irrigat')) return DEFAULT_HARVEST_IMAGE;
  if (key.includes('process') || key.includes('snack') || key.includes('oil')) return ASSETS.processed;
  return null;
}

/**
 * Returns the ordered, deduplicated fallback image chain:
 * 1. Product's own photo (when usable)
 * 2. Sub-category default image (exact match or inferred from title)
 * 3. Category default image
 * 4. Global default harvest image (`/images/default-harvest.jpg`)
 */
export function resolveProductImageChain(params: {
  src?: string | null;
  category?: string | null;
  subcategory?: string | null;
  title?: string | null;
  fallbackSrc?: string | null;
}): string[] {
  const candidates: string[] = [];
  if (isUsableImageUrl(params.src)) {
    candidates.push(params.src!.trim());
  }
  if (isUsableImageUrl(params.fallbackSrc)) {
    candidates.push(params.fallbackSrc!.trim());
  }
  const subImg = getSubcategoryFallbackImage(params.subcategory, params.title);
  if (subImg) candidates.push(subImg);
  const catImg = getCategoryFallbackImage(params.category);
  if (catImg) candidates.push(catImg);
  candidates.push(DEFAULT_HARVEST_IMAGE);

  return Array.from(new Set(candidates));
}

export function resolveProductFallbackImage(params: {
  category?: string | null;
  subcategory?: string | null;
  title?: string | null;
}): string {
  return (
    getSubcategoryFallbackImage(params.subcategory, params.title) ||
    getCategoryFallbackImage(params.category) ||
    DEFAULT_HARVEST_IMAGE
  );
}

/**
 * Global capturing `error` handler for every <img> element across the app.
 * Uses data-subcategory / data-category / data-fallback-title when present and
 * guarantees zero infinite loops via data-fallback-step tracking.
 */
export function installGlobalImageFallbackHandler(): () => void {
  const onImageError = (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLImageElement)) return;
    // SmartImage manages its own React state fallback chain
    if (target.dataset.smartImage === 'true') return;

    const step = Number(target.dataset.fallbackStep || '0');
    const chain = resolveProductImageChain({
      category: target.dataset.category,
      subcategory: target.dataset.subcategory,
      title: target.dataset.fallbackTitle || target.alt,
      fallbackSrc: target.dataset.fallbackSrc,
    });

    const currentUrl = target.currentSrc || target.getAttribute('src') || '';
    // Find the first candidate after the current step that differs from what just failed
    for (let i = step; i < chain.length; i++) {
      const next = chain[i];
      if (!currentUrl.endsWith(next) && currentUrl !== next) {
        target.dataset.fallbackStep = String(i + 1);
        target.src = next;
        return;
      }
    }
    if (target.dataset.fallbackDone !== 'true' && !currentUrl.endsWith(DEFAULT_HARVEST_IMAGE)) {
      target.dataset.fallbackDone = 'true';
      target.src = DEFAULT_HARVEST_IMAGE;
    }
  };

  window.addEventListener('error', onImageError, true);
  return () => window.removeEventListener('error', onImageError, true);
}
