/**
 * One dish for each kind of food on Hanoi Eats: it names the photo shown for that kind of food,
 * and (unless `postcard: false`) makes a "Dishes to try" postcard. `cuisine` matches an
 * eatery's cuisine exactly.
 */
export const SIGNATURE_DISHES = [
  { cuisine: "Phở", vi: "Phở bò", en: "Beef noodle soup" },
  { cuisine: "Bún chả", vi: "Bún chả", en: "Grilled pork, rice noodles" },
  { cuisine: "Bánh mì", vi: "Bánh mì", en: "The Hà Nội baguette" },
  { cuisine: "Coffee", vi: "Cà phê trứng", en: "Egg coffee" },
  { cuisine: "Seafood", vi: "Chả cá", en: "Turmeric fish with dill" },
  { cuisine: "Hotpot", vi: "Lẩu", en: "Hotpot to share" },
  { cuisine: "Home cooking", vi: "Cơm nhà", en: "A family meal" },
  { cuisine: "Vegetarian", vi: "Rau muống xào tỏi", en: "Morning glory, garlic" },
  { cuisine: "Sticky rice", vi: "Xôi xéo", en: "Sticky rice, mung bean" },
  { cuisine: "Beer & snacks", vi: "Bia hơi", en: "Fresh draught beer" },
  { cuisine: "Desserts", vi: "Chè", en: "Sweet soup" },
  { cuisine: "Vietnamese", vi: "Bò lúc lắc", en: "Shaking beef" },
  { cuisine: "Noodles", vi: "Bún riêu", en: "Crab noodle soup" },
  { cuisine: "Grill & BBQ", vi: "Nem nướng", en: "Grilled pork skewers" },
  { cuisine: "Tea & juice", vi: "Nước mía", en: "Sugarcane juice", postcard: false },
  // Photos for kinds of food a visitor doesn't come to Hà Nội for: on rows, not as postcards.
  { cuisine: "Other", vi: "Gỏi cuốn", en: "Fresh spring rolls", postcard: false },
  { cuisine: "Western", vi: "Pizza", en: "Pizza", postcard: false },
  { cuisine: "Japanese", vi: "Sushi", en: "Sushi", postcard: false },
  { cuisine: "Korean", vi: "Bibimbap", en: "Bibimbap", postcard: false },
  { cuisine: "Chinese", vi: "Dim sum", en: "Dim sum", postcard: false },
  { cuisine: "Asian", vi: "Pad thai", en: "Pad thai", postcard: false },
  { cuisine: "Bars", vi: "Cocktail", en: "Cocktail", postcard: false },
];

export function signatureDish(cuisine) {
  return SIGNATURE_DISHES.find((dish) => dish.cuisine === cuisine) ?? null;
}
