/**
 * Which food group a place belongs to, from what the source actually says: words in its name
 * ("Phở", "Bún chả", "Lẩu"), OSM cuisine tags, and failing those its kind (café → Coffee).
 * The groups are the ones the Eats site shows as chips; the first three-quarters match the
 * site's dish photos. When nothing says what a restaurant serves, the group is "Other".
 */
import { wordsPattern } from "../lib/text.mjs";

/** Most specific first: a "Phở" place tagged "vietnamese" is a Phở place. */
export const GROUPS = [
  "Phở", "Bún chả", "Bánh mì", "Sticky rice", "Hotpot", "Seafood", "Grill & BBQ", "Vegetarian",
  "Noodles", "Home cooking", "Japanese", "Korean", "Chinese", "Asian", "Western",
  "Desserts", "Tea & juice", "Coffee", "Beer & snacks", "Bars", "Vietnamese", "Other",
];

/** Words in a place's name. Vietnamese with and without diacritics, plus English. */
const NAME_WORDS = {
  "Phở": ["phở", "pho"],
  "Bún chả": ["bún chả", "bun cha"],
  "Bánh mì": ["bánh mì", "bánh mỳ", "banh mi", "banh my", "banhmi", "bami"],
  "Sticky rice": ["xôi", "xoi"],
  "Hotpot": ["lẩu", "hotpot", "hot pot"],
  "Seafood": ["hải sản", "hai san", "seafood", "chả cá", "cha ca", "quán ốc", "ốc nóng", "ốc luộc"],
  "Grill & BBQ": ["nướng", "bbq", "barbecue", "grill"],
  "Vegetarian": ["chay", "vegan", "vegetarian"],
  "Noodles": ["bún", "miến", "mì", "mỳ", "noodle", "noodles"],
  "Home cooking": ["cơm", "com binh dan", "cơm bình dân"],
  "Japanese": ["sushi", "ramen", "izakaya", "udon", "japanese", "tempura", "bento", "yakitori", "takoyaki"],
  "Korean": ["korean", "hàn quốc", "kimbap", "tokbokki", "kimchi", "韓式"],
  "Chinese": ["vằn thắn", "sủi cảo", "há cảo", "dim sum", "dimsum", "dumpling", "dumplings", "chinese"],
  "Asian": ["indian", "curry", "tandoori", "masala", "thai food", "thai kitchen"],
  "Western": ["pizza", "pizzeria", "steak", "steakhouse", "burger", "burgers", "kebab", "pasta", "trattoria",
    "sandwich", "sandwiches", "fried chicken", "chicken"],
  "Desserts": ["chè", "kem", "ice cream", "gelato", "bakery", "bánh ngọt", "cake", "dessert", "bánh rán", "sữa chua", "yogurt", "pancake", "pancakes"],
  "Tea & juice": ["trà sữa", "milk tea", "bubble tea", "trà chanh", "juice", "sinh tố"],
  "Coffee": ["cà phê", "cafe", "café", "coffee", "caphe", "ca phe", "cafe", "kaffee"],
  "Beer & snacks": ["bia", "bia hơi", "beer", "brewery", "craft beer", "nhậu"],
  // Last in GROUPS: only when nothing more specific matched.
  "Vietnamese": ["bánh cuốn", "cháo", "nem", "đặc sản", "ẩm thực", "vietnamese", "viet nam", "việt nam"],
};
const NAME_PATTERNS = Object.entries(NAME_WORDS).map(([group, words]) => [group, wordsPattern(words)]);
/** "Ốc 66" is a snail place, but "Bún ốc" is a noodle soup: "ốc" counts only at the start of a name. */
const NAME_STARTS = [[/^ốc\s/iu, "Seafood"]];

/** OSM cuisine=* values seen in Hà Nội (lower case, spaces as _). */
const TAGS = {
  "Phở": ["pho", "phở", "beef_noodle"],
  "Bún chả": ["bun_cha", "bún_chả"],
  "Bánh mì": ["banh_mi", "banhmi", "bánh_mì"],
  "Sticky rice": ["xôi", "xoi"],
  "Hotpot": ["hotpot", "hot_pot", "lẩu", "lẩu_nướng", "lẩu_gà_chicken_hotpot", "lẩu_-_nướng_&_các_món_nhậu"],
  "Seafood": ["seafood", "fish", "hải_sản"],
  "Grill & BBQ": ["barbecue", "grill", "nướng", "thịt_nướng", "bò_nầm_nướng", "yakiniku"],
  "Vegetarian": ["vegetarian", "vegan"],
  "Noodles": ["noodle", "noodles", "soup", "bún", "bún_mọc", "bún_bò_huế", "bún_đậu_mắm_tôm"],
  "Home cooking": ["rice", "cơm"],
  "Japanese": ["japanese", "sushi", "ramen", "teppanyaki", "japan_food", "udon"],
  "Korean": ["korean", "hàn_quốc", "hàn"],
  "Chinese": ["chinese", "taiwanese", "dumplings", "cantonese"],
  "Asian": ["asian", "thai", "indian", "north_indian", "curry", "lao", "oriental", "malaysian", "indonesian"],
  "Western": ["burger", "pizza", "italian_pizza", "sandwich", "chicken", "fried_chicken", "american", "hot_dog", "hotdog",
    "italian", "french", "steak_house", "steak", "pasta", "international", "european", "german", "mexican", "tacos", "taco",
    "kebab", "spanish", "tapas", "greek", "mediterranean", "turkish", "lebanese", "arab", "russian", "brazilian", "irish",
    "fish_and_chips", "diner", "deli", "bagel", "fine_dining", "french_tacos", "panini", "balkan", "egyptian", "catalan"],
  "Desserts": ["ice_cream", "dessert", "cake", "pastry", "pastries", "donut", "crepe", "pancake", "pancakes", "yogurt",
    "bakery", "bread", "japanese_pancakes", "souffle_pancake", "chè"],
  "Tea & juice": ["bubble_tea", "tea", "milk_tea", "tea_shop", "juice", "smoothies", "beverages"],
  "Coffee": ["coffee_shop", "coffee", "cafe"],
  "Beer & snacks": ["bia", "beer"],
  "Vietnamese": ["vietnamese", "regional", "local", "hanoian", "traditional"],
};
const TAG_GROUP = new Map(Object.entries(TAGS).flatMap(([group, tags]) => tags.map((t) => [t, group])));

const KIND_GROUP = { cafe: "Coffee", ice_cream: "Desserts", bar: "Bars", pub: "Bars", drink: "Bars" };

/** @param {{ name: string, cuisineTags?: string[], kind?: string, vegetarian?: string|null }} place */
export function cuisineGroup({ name, cuisineTags = [], kind, vegetarian }) {
  const candidates = new Set();
  for (const [group, pattern] of NAME_PATTERNS) if (pattern.test(name ?? "")) candidates.add(group);
  for (const [pattern, group] of NAME_STARTS) if (pattern.test(name ?? "")) candidates.add(group);
  for (const tag of cuisineTags) {
    const group = TAG_GROUP.get(tag.replace(/\s+/g, "_"));
    if (group) candidates.add(group);
  }
  if (vegetarian === "only") candidates.add("Vegetarian");
  const best = GROUPS.find((g) => candidates.has(g));
  return best ?? KIND_GROUP[kind] ?? "Other";
}
