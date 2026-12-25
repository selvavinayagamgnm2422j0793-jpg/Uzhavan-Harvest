export interface FoodCategoryDefinition {
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  subcategories: string[];
}

export const FOOD_MEDIA_ASSETS = {
  hero: '/src/assets/images/hero_harvest_market_1797850989053.jpg',
  vegetables: '/src/assets/images/product_fresh_vegetables_1797850990706.jpg',
  fruits: '/src/assets/images/product_tropical_fruits_1797850990283.jpg',
  grains: '/src/assets/images/product_rice_grain_1797850988258.jpg',
  pulses: '/src/assets/images/category_pulses_legumes_1797853710378.jpg',
  spices: '/src/assets/images/product_turmeric_spices_1797850990123.jpg',
  organic: '/src/assets/images/category_organic_natural_1797853708235.jpg',
  dairy: '/src/assets/images/category_dairy_farm_1797853710337.jpg',
  processed: '/src/assets/images/category_processed_foods_1797853713930.jpg',
  farmer: '/src/assets/images/farmer_portrait_verified_1797850991926.jpg',
} as const;

export const FOOD_CATEGORIES: FoodCategoryDefinition[] = [
  {
    slug: 'vegetables',
    name: 'Fresh Vegetables',
    description: 'Farm-picked tomatoes, onions, leafy greens, and seasonal vegetables.',
    imageUrl: FOOD_MEDIA_ASSETS.vegetables,
    subcategories: [
      'Tomato',
      'Onion',
      'Potato',
      'Brinjal',
      'Drumstick',
      'Carrot',
      'Beans',
      'Cabbage',
      'Cauliflower',
      'Green Chilli',
      'Ladies Finger',
      'Bitter Gourd',
      'Bottle Gourd',
      'Pumpkin',
      'Spinach',
      'Coriander Leaves',
      'Mint Leaves',
    ],
  },
  {
    slug: 'fruits',
    name: 'Fresh Fruits',
    description: 'Tree-ripened mangoes, bananas, melons, citrus, and tender coconuts.',
    imageUrl: FOOD_MEDIA_ASSETS.fruits,
    subcategories: [
      'Banana',
      'Mango',
      'Apple',
      'Orange',
      'Papaya',
      'Guava',
      'Watermelon',
      'Pomegranate',
      'Grapes',
      'Pineapple',
      'Coconut',
      'Lemon',
    ],
  },
  {
    slug: 'grains',
    name: 'Grains & Cereals',
    description: 'Traditional paddy, heirloom rice, wheat, maize, ragi, and millets.',
    imageUrl: FOOD_MEDIA_ASSETS.grains,
    subcategories: [
      'Rice',
      'Paddy',
      'Wheat',
      'Maize',
      'Ragi',
      'Pearl Millet',
      'Sorghum',
      'Barley',
    ],
  },
  {
    slug: 'pulses',
    name: 'Pulses & Legumes',
    description: 'Protein-rich green gram, black gram, red gram, chickpeas, and groundnuts.',
    imageUrl: FOOD_MEDIA_ASSETS.pulses,
    subcategories: [
      'Green Gram',
      'Black Gram',
      'Red Gram',
      'Bengal Gram',
      'Chickpeas',
      'Groundnut',
      'Cowpea',
    ],
  },
  {
    slug: 'spices',
    name: 'Spices & Masala',
    description: 'Sun-cured turmeric, pepper, cardamom, chillies, and aromatic whole spices.',
    imageUrl: FOOD_MEDIA_ASSETS.spices,
    subcategories: [
      'Turmeric',
      'Dry Chilli',
      'Black Pepper',
      'Cardamom',
      'Cloves',
      'Coriander Seeds',
      'Cumin',
      'Mustard Seeds',
      'Fennel Seeds',
    ],
  },
  {
    slug: 'organic',
    name: 'Organic & Natural',
    description: 'Certified organic crops, raw honey, cane jaggery, and cold-pressed oils.',
    imageUrl: FOOD_MEDIA_ASSETS.organic,
    subcategories: [
      'Organic Vegetables',
      'Organic Fruits',
      'Organic Rice',
      'Organic Millets',
      'Natural Honey',
      'Jaggery',
      'Cold-Pressed Groundnut Oil',
      'Coconut Oil',
    ],
  },
  {
    slug: 'dairy',
    name: 'Dairy & Farm Products',
    description: 'Fresh farm milk, clay-pot curd, golden ghee, paneer, and country eggs.',
    imageUrl: FOOD_MEDIA_ASSETS.dairy,
    subcategories: [
      'Milk',
      'Curd',
      'Ghee',
      'Butter',
      'Paneer',
      'Country Eggs',
    ],
  },
  {
    slug: 'processed',
    name: 'Processed Farm Foods',
    description: 'Stone-ground flours, wood-pressed oils, banana chips, pickles, and snacks.',
    imageUrl: FOOD_MEDIA_ASSETS.processed,
    subcategories: [
      'Rice Flour',
      'Ragi Flour',
      'Millet Flour',
      'Groundnut Oil',
      'Coconut Oil',
      'Banana Chips',
      'Pickles',
      'Traditional Snacks',
      'Jaggery Products',
    ],
  },
  {
    slug: 'oil-seeds',
    name: 'Oil Seeds',
    description: 'Cold-pressed ready groundnut, sesame, sunflower, mustard, and castor oil seeds.',
    imageUrl: FOOD_MEDIA_ASSETS.pulses,
    subcategories: [
      'Groundnut Oil Seeds',
      'Sesame Seeds',
      'Sunflower Seeds',
      'Mustard Seeds',
      'Castor Seeds',
      'Cotton Seeds',
      'Flax Seeds',
      'Soybean',
    ],
  },
  {
    slug: 'seeds',
    name: 'Seeds',
    description: 'High-germination paddy, vegetable, fruit, flower, and native heirloom farm seeds.',
    imageUrl: FOOD_MEDIA_ASSETS.grains,
    subcategories: [
      'Paddy Seeds',
      'Vegetable Seeds',
      'Hybrid Seeds',
      'Native Heirloom Seeds',
      'Millet Seeds',
      'Pulse Seeds',
      'Fodder Seeds',
      'Flower Seeds',
    ],
  },
  {
    slug: 'fertilizers',
    name: 'Fertilizers',
    description: 'Vermicompost, neem cake, bio-fertilizers, organic manure, and soil nutrients.',
    imageUrl: FOOD_MEDIA_ASSETS.organic,
    subcategories: [
      'Vermicompost',
      'Organic Manure',
      'Neem Cake',
      'Bio-Fertilizers',
      'Panchagavya',
      'NPK Nutrients',
      'Liquid Seaweed',
      'Micronutrients',
    ],
  },
  {
    slug: 'agri-products',
    name: 'Agricultural Products',
    description: 'Farm tools, shade nets, grow bags, drip irrigation kits, and crop care essentials.',
    imageUrl: FOOD_MEDIA_ASSETS.hero,
    subcategories: [
      'Grow Bags',
      'Drip Irrigation Kits',
      'Shade Nets',
      'Farm Tools',
      'Coco Peat',
      'Organic Pesticides',
      'Sprayers',
      'Tarpaulins',
    ],
  },
];

export const PRICING_UNITS = [
  'kg',
  '500g',
  '250g',
  'litre',
  'packet',
  'piece',
  'dozen',
  'bundle',
  'basket',
  'crate',
] as const;

export const QUALITY_GRADES = [
  'Grade A (Premium)',
  'Export Quality',
  'Farm Fresh',
  'Heirloom Select',
  'Standard',
] as const;

export function getCategoryBySlug(slug: string): FoodCategoryDefinition | undefined {
  return FOOD_CATEGORIES.find((c) => c.slug === slug);
}

export function getCategoryImage(slug: string): string {
  return getCategoryBySlug(slug)?.imageUrl || FOOD_MEDIA_ASSETS.vegetables;
}
