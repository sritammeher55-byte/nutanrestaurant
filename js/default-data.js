(function (global) {
  function makeDishSvg(emoji, bg1, bg2, label) {
    const safeLabel = String(label || "").replace(/[<>&"']/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#g)"/>
      <circle cx="200" cy="142" r="96" fill="#ffffff" fill-opacity="0.92"/>
      <circle cx="200" cy="142" r="82" fill="none" stroke="#ececef" stroke-width="3"/>
      <text x="200" y="164" text-anchor="middle" font-size="84">${emoji}</text>
      <text x="200" y="272" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#4b4b54" opacity="0.78">${safeLabel}</text>
    </svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  }

  const DEFAULT_DATA = {
    restaurant: {
      name: "Spice Garden Kitchen",
      tagline: "Freshly cooked Breakfast, Lunch, Fast Food & Dinner",
      logoText: "SG",
      logoUrl: "",
      phone: "+91 98765 43210",
      whatsapp: "919876543210",
      email: "orders@spicegarden.example",
      address: "124 Market Road, City Center",
      hours: "7:00 AM – 11:00 PM Daily",
      currency: "₹",
      currencyPosition: "before",
      taxPercent: 5,
      deliveryFee: 30,
      isOpen: true,
      ownerPin: "54321",
      cloudSyncUrl: "https://nutan-restaurant-default-rtdb.asia-southeast1.firebasedatabase.app",
    },
    categories: [
      { id: "breakfast", name: "Breakfast", icon: "🍳", timing: "7:00 AM – 11:30 AM", order: 1 },
      { id: "lunch", name: "Lunch", icon: "🍛", timing: "12:00 PM – 3:30 PM", order: 2 },
      { id: "fastfood", name: "Fast Food", icon: "🍔", timing: "All Day", order: 3 },
      { id: "dinner", name: "Dinner", icon: "🍽️", timing: "6:30 PM – 11:00 PM", order: 4 },
      { id: "sides", name: "Starters & Sides", icon: "🥟", timing: "All Day", order: 5 },
      { id: "drinks", name: "Drinks", icon: "🥤", timing: "All Day", order: 6 },
      { id: "desserts", name: "Desserts", icon: "🍨", timing: "All Day", order: 7 }
    ],
    items: [
      // BREAKFAST
      {
        id: "dish-bf-1",
        name: "Classic Masala Dosa",
        categoryId: "breakfast",
        diet: "veg",
        price: 120,
        description: "Crispy golden rice crepe stuffed with spiced potato masala, served with coconut chutney & hot sambar.",
        image: makeDishSvg("🥞", "#fff3d6", "#ffe3a8", "South Indian Classic"),
        prepTime: "10-12 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: ["Mustard"],
        variants: [
          { name: "Regular", priceDelta: 0 },
          { name: "Butter Ghee Roast", priceDelta: 30 }
        ],
        addons: [
          { name: "Extra Chutney & Sambar", price: 20 },
          { name: "Cheese Topping", price: 35 }
        ]
      },
      {
        id: "dish-bf-2",
        name: "Aloo Paratha Platter",
        categoryId: "breakfast",
        diet: "veg",
        price: 110,
        description: "Two flaky whole-wheat flatbreads stuffed with herb-spiced potatoes, served with white butter, curd & pickle.",
        image: makeDishSvg("🫓", "#fef1dc", "#f9d8a7", "Morning Special"),
        prepTime: "12-15 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: ["Gluten", "Dairy"],
        variants: [
          { name: "2 Parathas", priceDelta: 0 },
          { name: "3 Parathas", priceDelta: 45 }
        ],
        addons: [{ name: "Extra Curd Bowl", price: 25 }]
      },
      {
        id: "dish-bf-3",
        name: "Farmhouse Masala Omelette & Toast",
        categoryId: "breakfast",
        diet: "egg",
        price: 135,
        description: "3-egg fluffy omelette with onions, tomatoes, coriander & green chillies, served with 2 toasted buttered breads.",
        image: makeDishSvg("🍳", "#fff8d6", "#fce68f", "High Protein"),
        prepTime: "8-10 min",
        popular: false,
        spicy: false,
        available: true,
        allergens: ["Eggs", "Gluten", "Dairy"],
        variants: [
          { name: "3 Eggs", priceDelta: 0 },
          { name: "Double Cheese", priceDelta: 35 }
        ],
        addons: [{ name: "Chicken Sausage Side", price: 60 }]
      },
      {
        id: "dish-bf-4",
        name: "Grilled Chicken & Egg Breakfast Bowl",
        categoryId: "breakfast",
        diet: "nonveg",
        price: 210,
        description: "Herb-grilled chicken breast strips, scrambled eggs, roasted cherry tomatoes, hash browns & toasted sourdough.",
        image: makeDishSvg("🥓", "#ffe8e6", "#ffd1cc", "Hearty Breakfast"),
        prepTime: "15 min",
        popular: false,
        spicy: false,
        available: true,
        allergens: ["Eggs", "Gluten"],
        variants: [{ name: "Standard Bowl", priceDelta: 0 }],
        addons: [{ name: "Avocado Slice", price: 50 }]
      },

      // LUNCH
      {
        id: "dish-ln-1",
        name: "Royal Veg Deluxe Thali",
        categoryId: "lunch",
        diet: "veg",
        price: 240,
        description: "Paneer butter masala, dal tadka, seasonal veg, jeera rice, 2 butter naans, raita, salad & gulab jamun.",
        image: makeDishSvg("🍱", "#e8f8ec", "#cdeed6", "Complete Meal"),
        prepTime: "15-18 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: ["Dairy", "Gluten"],
        variants: [
          { name: "Regular Thali", priceDelta: 0 },
          { name: "Special Jumbo Thali", priceDelta: 70 }
        ],
        addons: [{ name: "Sweet Lassi", price: 55 }]
      },
      {
        id: "dish-ln-2",
        name: "Hyderabadi Chicken Dum Biryani",
        categoryId: "lunch",
        diet: "nonveg",
        price: 280,
        description: "Long-grain basmati rice slow-cooked on dum with saffron, caramelized onions & tender spiced chicken, with mirchi ka salan & raita.",
        image: makeDishSvg("🍛", "#fde8e8", "#fad0d0", "Chef Signature"),
        prepTime: "18-20 min",
        popular: true,
        spicy: true,
        available: true,
        allergens: ["Dairy"],
        variants: [
          { name: "Single Plate", priceDelta: 0 },
          { name: "Family Pack (Serves 2-3)", priceDelta: 240 }
        ],
        addons: [
          { name: "Extra Boiled Egg", price: 25 },
          { name: "Extra Salan & Raita", price: 30 }
        ]
      },
      {
        id: "dish-ln-3",
        name: "Teriyaki Tofu & Edamame Donburi",
        categoryId: "lunch",
        diet: "vegan",
        price: 250,
        description: "Steamed sticky rice bowl topped with crispy glazed tofu, edamame, pickled ginger, sesame seeds & wok greens.",
        image: makeDishSvg("🥗", "#e6f7f5", "#c8eeea", "100% Plant Based"),
        prepTime: "12-15 min",
        popular: false,
        spicy: false,
        available: true,
        allergens: ["Soy", "Sesame"],
        variants: [{ name: "Regular Bowl", priceDelta: 0 }],
        addons: [{ name: "Extra Glazed Tofu", price: 55 }]
      },
      {
        id: "dish-ln-4",
        name: "Paneer Tikka Rice Bowl",
        categoryId: "lunch",
        diet: "veg",
        price: 225,
        description: "Char-grilled smoky paneer cubes over spiced jeera pulao with makhani gravy & mint yogurt drizzle.",
        image: makeDishSvg("🍚", "#fff2e0", "#ffe1b8", "Lunch Favorite"),
        prepTime: "14 min",
        popular: false,
        spicy: true,
        available: true,
        allergens: ["Dairy"],
        variants: [{ name: "Regular", priceDelta: 0 }],
        addons: [{ name: "Extra Paneer Cubes", price: 60 }]
      },

      // FAST FOOD
      {
        id: "dish-ff-1",
        name: "Crispy Peri-Peri Chicken Burger",
        categoryId: "fastfood",
        diet: "nonveg",
        price: 175,
        description: "Crunchy buttermilk fried chicken fillet, melted cheddar, peri-peri mayo & crisp iceberg in a brioche bun.",
        image: makeDishSvg("🍔", "#ffe7e0", "#ffc9b8", "Bestseller"),
        prepTime: "10-12 min",
        popular: true,
        spicy: true,
        available: true,
        allergens: ["Gluten", "Dairy", "Eggs"],
        variants: [
          { name: "Burger Only", priceDelta: 0 },
          { name: "Meal (Fries + Coke)", priceDelta: 85 }
        ],
        addons: [
          { name: "Extra Cheese Slice", price: 25 },
          { name: "Jalapenos", price: 20 }
        ]
      },
      {
        id: "dish-ff-2",
        name: "Double Cheese Margherita Pizza",
        categoryId: "fastfood",
        diet: "veg",
        price: 230,
        description: "Hand-tossed stone-baked crust with San Marzano style tomato sauce, fresh mozzarella & sweet basil.",
        image: makeDishSvg("🍕", "#fff1db", "#ffddb0", "Fresh Baked"),
        prepTime: "14-16 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: ["Gluten", "Dairy"],
        variants: [
          { name: "Regular 8 inch", priceDelta: 0 },
          { name: "Medium 10 inch", priceDelta: 90 },
          { name: "Large 12 inch", priceDelta: 170 }
        ],
        addons: [
          { name: "Extra Mozzarella", price: 50 },
          { name: "Olives & Corn", price: 40 }
        ]
      },
      {
        id: "dish-ff-3",
        name: "Veg Loaded Club Sandwich",
        categoryId: "fastfood",
        diet: "veg",
        price: 145,
        description: "Triple-decker grilled sandwich layered with spiced paneer, coleslaw, cucumber, tomato & melted cheese, served with fries.",
        image: makeDishSvg("🥪", "#edf9e8", "#d4f0c9", "Quick Bite"),
        prepTime: "8-10 min",
        popular: false,
        spicy: false,
        available: true,
        allergens: ["Gluten", "Dairy"],
        variants: [{ name: "Grilled (3 Slices)", priceDelta: 0 }],
        addons: [{ name: "Peri-Peri Fries Upgrade", price: 35 }]
      },
      {
        id: "dish-ff-4",
        name: "Schezwan Veg Hakka Noodles",
        categoryId: "fastfood",
        diet: "vegan",
        price: 165,
        description: "Wok-tossed noodles with crunchy cabbage, bell peppers, spring onions & fiery house Schezwan sauce.",
        image: makeDishSvg("🍜", "#fff0e5", "#ffd6bd", "Street Style"),
        prepTime: "10-12 min",
        popular: false,
        spicy: true,
        available: true,
        allergens: ["Gluten", "Soy"],
        variants: [
          { name: "Veg", priceDelta: 0 },
          { name: "With Crispy Veg Manchurian", priceDelta: 65 }
        ],
        addons: [{ name: "Extra Chilli Oil", price: 15 }]
      },

      // DINNER
      {
        id: "dish-dn-1",
        name: "Old Delhi Butter Chicken",
        categoryId: "dinner",
        diet: "nonveg",
        price: 320,
        description: "Charcoal-roasted tandoori chicken simmered in velvety tomato-cashew butter gravy finished with cream & kasuri methi.",
        image: makeDishSvg("🍗", "#ffe6e2", "#ffcabf", "Dinner Favorite"),
        prepTime: "18-20 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: ["Dairy", "Tree Nuts"],
        variants: [
          { name: "Half (Boneless)", priceDelta: 0 },
          { name: "Full (Boneless)", priceDelta: 190 }
        ],
        addons: [
          { name: "2 Garlic Naans", price: 90 },
          { name: "Steamed Basmati Rice", price: 95 }
        ]
      },
      {
        id: "dish-dn-2",
        name: "Kadai Paneer & Garlic Naan Combo",
        categoryId: "dinner",
        diet: "veg",
        price: 270,
        description: "Cottage cheese cubes tossed with bell peppers, crushed coriander & tomato gravy, paired with 2 crisp butter garlic naans.",
        image: makeDishSvg("🥘", "#eaf7ed", "#cdebd4", "Chef Special"),
        prepTime: "15-18 min",
        popular: true,
        spicy: true,
        available: true,
        allergens: ["Dairy", "Gluten"],
        variants: [{ name: "Regular Combo", priceDelta: 0 }],
        addons: [{ name: "1 Extra Garlic Naan", price: 45 }]
      },
      {
        id: "dish-dn-3",
        name: "Grilled Herb Salmon / Fish Steak",
        categoryId: "dinner",
        diet: "nonveg",
        price: 390,
        description: "Pan-seared fillet with lemon-garlic butter glaze, creamy mashed potatoes & sautéed asparagus.",
        image: makeDishSvg("🐟", "#e8f3ff", "#cce3ff", "Signature Grill"),
        prepTime: "20 min",
        popular: false,
        spicy: false,
        available: true,
        allergens: ["Fish", "Dairy"],
        variants: [{ name: "Regular Fillet", priceDelta: 0 }],
        addons: [{ name: "Extra Herb Butter", price: 25 }]
      },

      // SIDES & STARTERS
      {
        id: "dish-sd-1",
        name: "Crispy Veg Steamed & Pan-Fried Momos",
        categoryId: "sides",
        diet: "vegan",
        price: 130,
        description: "8 handmade dumplings filled with spiced cabbage, carrot & ginger, served with fiery red garlic chutney.",
        image: makeDishSvg("🥟", "#f4f6f9", "#e1e7ef", "6 / 8 Pcs"),
        prepTime: "10 min",
        popular: true,
        spicy: true,
        available: true,
        allergens: ["Gluten", "Soy"],
        variants: [
          { name: "Steamed (8 pcs)", priceDelta: 0 },
          { name: "Kurkure Crispy (8 pcs)", priceDelta: 30 }
        ],
        addons: [{ name: "Extra Spicy Mayo", price: 20 }]
      },
      {
        id: "dish-sd-2",
        name: "Peri-Peri Loaded Cheese Fries",
        categoryId: "sides",
        diet: "veg",
        price: 140,
        description: "Golden crispy skin-on fries dusted with peri-peri spice and drizzled with warm melted cheese sauce.",
        image: makeDishSvg("🍟", "#fff5d9", "#ffe7a3", "Shareable"),
        prepTime: "8 min",
        popular: false,
        spicy: true,
        available: true,
        allergens: ["Dairy"],
        variants: [
          { name: "Regular", priceDelta: 0 },
          { name: "Large Share Box", priceDelta: 55 }
        ],
        addons: []
      },

      // DRINKS
      {
        id: "dish-dr-1",
        name: "Fresh Mint Virgin Mojito",
        categoryId: "drinks",
        diet: "vegan",
        price: 95,
        description: "Chilled sparkling cooler muddled with garden-fresh mint leaves, zesty lime wedges & crushed ice.",
        image: makeDishSvg("🍹", "#e7faf2", "#c4f1df", "Chilled Cooler"),
        prepTime: "4 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: [],
        variants: [{ name: "350 ml Glass", priceDelta: 0 }],
        addons: []
      },
      {
        id: "dish-dr-2",
        name: "Belgian Iced Cold Coffee",
        categoryId: "drinks",
        diet: "veg",
        price: 125,
        description: "Rich espresso blended with chilled milk, dark cocoa & vanilla ice cream.",
        image: makeDishSvg("🥤", "#f2ece4", "#e3d6c5", "Barista Choice"),
        prepTime: "5 min",
        popular: false,
        spicy: false,
        available: true,
        allergens: ["Dairy"],
        variants: [
          { name: "Regular", priceDelta: 0 },
          { name: "With Vanilla Scoop", priceDelta: 35 }
        ],
        addons: []
      },

      // DESSERTS
      {
        id: "dish-ds-1",
        name: "Warm Chocolate Brownie & Ice Cream",
        categoryId: "desserts",
        diet: "veg",
        price: 160,
        description: "Fudgy dark chocolate walnut brownie served warm with a scoop of Madagascar vanilla bean ice cream.",
        image: makeDishSvg("🍨", "#f7ebf5", "#ecd0e7", "Sweet Treat"),
        prepTime: "6 min",
        popular: true,
        spicy: false,
        available: true,
        allergens: ["Dairy", "Gluten", "Tree Nuts"],
        variants: [{ name: "Single Portion", priceDelta: 0 }],
        addons: [{ name: "Hot Chocolate Fudge", price: 30 }]
      }
    ],
    orders: [
      {
        id: "ORD-1001",
        createdAt: new Date(Date.now() - 42 * 60000).toISOString(),
        orderType: "dinein",
        status: "preparing",
        customer: {
          name: "Aarav Sharma",
          phone: "+91 98111 22334",
          tableNumber: "4",
          guests: "3",
          address: "",
          pickupTime: "",
          paymentMethod: "Pay at Table",
          notes: "Less spicy on the biryani please"
        },
        items: [
          {
            dishId: "dish-ln-2",
            name: "Hyderabadi Chicken Dum Biryani",
            diet: "nonveg",
            variant: "Single Plate",
            addons: ["Extra Salan & Raita"],
            qty: 1,
            unitPrice: 310
          },
          {
            dishId: "dish-dr-1",
            name: "Fresh Mint Virgin Mojito",
            diet: "vegan",
            variant: "350 ml Glass",
            addons: [],
            qty: 2,
            unitPrice: 95
          }
        ],
        subtotal: 500,
        tax: 25,
        deliveryFee: 0,
        total: 525
      },
      {
        id: "ORD-1002",
        createdAt: new Date(Date.now() - 18 * 60000).toISOString(),
        orderType: "delivery",
        status: "new",
        customer: {
          name: "Priya Nair",
          phone: "+91 99001 44556",
          tableNumber: "",
          guests: "",
          address: "Flat 302, Greenview Residency, MG Road",
          pickupTime: "",
          paymentMethod: "UPI / QR on Delivery",
          notes: "Ring doorbell twice"
        },
        items: [
          {
            dishId: "dish-ff-2",
            name: "Double Cheese Margherita Pizza",
            diet: "veg",
            variant: "Medium 10 inch",
            addons: ["Olives & Corn"],
            qty: 1,
            unitPrice: 360
          },
          {
            dishId: "dish-sd-2",
            name: "Peri-Peri Loaded Cheese Fries",
            diet: "veg",
            variant: "Regular",
            addons: [],
            qty: 1,
            unitPrice: 140
          }
        ],
        subtotal: 500,
        tax: 25,
        deliveryFee: 30,
        total: 555
      }
    ]
  };

  global.RESTAURANT_DEFAULTS = DEFAULT_DATA;
  global.makeDishFallbackSvg = makeDishSvg;
})(window);
