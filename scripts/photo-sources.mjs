/**
 * What scripts/fetch-photos.mjs fetches for each site. For every id, the English Wikipedia
 * article whose lead image shows it; `files` names a Commons file instead where that image
 * is wrong for us (a logo, an old aerial view, the wrong dish).
 */
export const PHOTO_SOURCES = {
  tours: {
    dir: "img/places",
    note: "Lead image of each sight's English Wikipedia article, kept only under a free licence.",
    articles: {
      "hoan-kiem-lake": "Hoàn Kiếm Lake",
      "ngoc-son-temple": "Ngọc Sơn Temple",
      "temple-of-literature": "Temple of Literature, Hanoi",
      "hoa-lo-prison": "Hỏa Lò Prison",
      "ho-chi-minh-mausoleum": "Ho Chi Minh Mausoleum",
      "one-pillar-pagoda": "One Pillar Pagoda",
      "imperial-citadel": "Imperial Citadel of Thăng Long",
      "long-bien-bridge": "Long Biên Bridge",
      "dong-xuan-market": "Đồng Xuân Market",
      "st-josephs-cathedral": "St. Joseph's Cathedral, Hanoi",
      "tran-quoc-pagoda": "Trấn Quốc Pagoda",
      "museum-of-ethnology": "Vietnam Museum of Ethnology",
      "water-puppet-theatre": "Water puppetry",
      "weekend-night-market": "Old Quarter, Hanoi",
      "train-street": "Hanoi Train Street",
    },
    files: {
      "imperial-citadel": "Doan Gate of Thang Long Citadel, Hanoi, southwest aspect (27141701170).jpg",
      "hoa-lo-prison": "Hoa Lo Prison (Maison Centrale), Hanoi (6923115824).jpg",
    },
  },
  eats: {
    dir: "img/dishes",
    note: "One photo per kind of food, to show the dish: not taken at the listed places.",
    articles: {
      "pho": "Phở",
      "bun-cha": "Bún chả",
      "banh-mi": "Bánh mì",
      "coffee": "Egg coffee",
      "home-cooking": "Vietnamese cuisine",
      "seafood": "Chả cá",
      "hotpot": "Lẩu",
      "vegetarian": "Buddhist cuisine",
      "sticky-rice": "Xôi",
      "beer-snacks": "Bia hơi",
      "desserts": "Chè",
      "vietnamese": "Bò lúc lắc",
      "noodles": "Bún riêu",
      "grill-bbq": "Nem nướng",
      "tea-juice": "Sugarcane juice",
      "other": "Nước chấm",
      "western": "Pizza",
      "japanese": "Sushi",
      "korean": "Bibimbap",
      "chinese": "Dim sum",
      "asian": "Pad thai",
      "bars": "Cocktail",
    },
    // Picked by hand: the lead images showed people's faces, a real café's logo, or nothing.
    files: {
      "coffee": "Egg Coffee (6923068614).jpg",
      "home-cooking": "Vietnamese family daily meal.jpg",
      "seafood": "Chả cá Lã Vọng Hà Nội tháng 2 năm 2018 (1).jpg",
      "hotpot": "Lẩu hải sản tại Aellmall năm 2016 (6).jpg",
      "vegetarian": "Rau muống xào tỏi.jpg",
      "sticky-rice": "Xôi xéo.jpg",
      "beer-snacks": "FRESH BEER HANOI VIETNAM FEB 2012 (6833111598).jpg",
    },
  },
};
