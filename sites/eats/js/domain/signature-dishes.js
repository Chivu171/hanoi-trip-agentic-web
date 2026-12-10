/**
 * One dish to know for each kind of food on Hanoi Eats, for the "Dishes to try" postcards.
 * `cuisine` matches an eatery's cuisine exactly.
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
  { cuisine: "French-Vietnamese", vi: "Bò lúc lắc", en: "Shaking beef" },
];

export function signatureDish(cuisine) {
  return SIGNATURE_DISHES.find((dish) => dish.cuisine === cuisine) ?? null;
}
