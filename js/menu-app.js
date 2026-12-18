(function () {
  const Store = window.RestaurantStore;
  const esc = Store.escapeHtml;

  let state = Store.loadState();
  let cart = Store.loadCart();
  let favs = Store.loadFavs();

  const urlParams = new URLSearchParams(window.location.search);
  const initialTable = urlParams.get("table") || "";
  const initialMode = urlParams.get("mode") || (initialTable ? "dinein" : "dinein");

  let ui = {
    category: "all",
    diet: "all",
    spicyOnly: false,
    favOnly: false,
    search: "",
    orderType: ["dinein", "takeaway", "delivery"].includes(initialMode) ? initialMode : "dinein",
    customerDraft: {
      name: "",
      phone: "",
      tableNumber: initialTable,
      guests: "2",
      address: "",
      pickupTime: "ASAP (15-20 mins)",
      paymentMethod: "Pay at Counter / UPI",
      notes: ""
    },
    activeDishId: null,
    detailVariantIdx: 0,
    detailAddons: new Set(),
    detailQty: 1,
    detailNotes: "",
    confirmedOrder: null
  };

  // DOM refs
  const els = {
    brandLogo: document.getElementById("brandLogo"),
    brandName: document.getElementById("brandName"),
    openDot: document.getElementById("openDot"),
    brandHours: document.getElementById("brandHours"),
    tablePillBtn: document.getElementById("tablePillBtn"),
    tablePillText: document.getElementById("tablePillText"),
    trackOrderBtn: document.getElementById("trackOrderBtn"),
    infoBtn: document.getElementById("infoBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    categoryStrip: document.getElementById("categoryStrip"),
    dietaryPills: document.getElementById("dietaryPills"),
    spicyFilterBtn: document.getElementById("spicyFilterBtn"),
    favFilterBtn: document.getElementById("favFilterBtn"),
    sectionTitle: document.getElementById("sectionTitle"),
    sectionSubtitle: document.getElementById("sectionSubtitle"),
    resultCount: document.getElementById("resultCount"),
    menuGrid: document.getElementById("menuGrid"),
    emptyMenuState: document.getElementById("emptyMenuState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    footerAddress: document.getElementById("footerAddress"),
    openOrderBarBtn: document.getElementById("openOrderBarBtn"),
    orderBarCount: document.getElementById("orderBarCount"),
    orderBarTotal: document.getElementById("orderBarTotal"),
    dishModal: document.getElementById("dishModal"),
    dishModalTitle: document.getElementById("dishModalTitle"),
    dishModalBody: document.getElementById("dishModalBody"),
    dishModalFooter: document.getElementById("dishModalFooter"),
    closeDishModal: document.getElementById("closeDishModal"),
    orderModal: document.getElementById("orderModal"),
    orderModalTitle: document.getElementById("orderModalTitle"),
    orderModalBody: document.getElementById("orderModalBody"),
    orderModalFooter: document.getElementById("orderModalFooter"),
    closeOrderModal: document.getElementById("closeOrderModal"),
    infoModal: document.getElementById("infoModal"),
    infoModalBody: document.getElementById("infoModalBody"),
    closeInfoModal: document.getElementById("closeInfoModal"),
    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2400);
  }

  function money(val) {
    return Store.formatMoney(val, state.restaurant);
  }

  function dietLabel(diet) {
    if (diet === "veg") return "Veg";
    if (diet === "nonveg") return "Non-Veg";
    if (diet === "vegan") return "Vegan";
    if (diet === "egg") return "Egg";
    return "Veg";
  }

  function openModal(backdrop) {
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeModal(backdrop) {
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".modal-backdrop.open")) {
      document.body.style.overflow = "";
    }
  }

  function renderHeader() {
    const r = state.restaurant;
    document.title = `${r.name} • Digital QR Menu`;
    els.brandName.textContent = r.name;
    els.brandHours.textContent = `${r.isOpen ? "Open" : "Closed"} • ${r.hours || "Daily"}`;
    els.openDot.classList.toggle("closed", !r.isOpen);
    els.footerAddress.textContent = `${r.address || ""} ${r.phone ? "• " + r.phone : ""}`;

    if (r.logoUrl) {
      els.brandLogo.innerHTML = `<img src="${esc(r.logoUrl)}" alt="${esc(r.name)} logo" />`;
    } else {
      const initials = (r.logoText || r.name || "R").slice(0, 2).toUpperCase();
      els.brandLogo.textContent = initials;
    }

    if (ui.customerDraft.tableNumber) {
      els.tablePillBtn.classList.remove("hidden");
      els.tablePillText.textContent = `Table ${ui.customerDraft.tableNumber}`;
    } else {
      els.tablePillBtn.classList.add("hidden");
    }

    const lastId = Store.loadLastOrderId();
    const hasLast = lastId && state.orders.some((o) => o.id === lastId);
    els.trackOrderBtn.classList.toggle("hidden", !hasLast);
  }

  function renderCategories() {
    const cats = [...state.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    const list = [
      { id: "all", name: "All", icon: "✨", timing: "Full Menu" },
      { id: "popular", name: "Popular", icon: "🔥", timing: "Guest Favorites" },
      ...cats
    ];

    els.categoryStrip.innerHTML = list
      .map((c) => {
        const active = ui.category === c.id ? "active" : "";
        return `
          <button class="cat-item ${active}" data-cat="${esc(c.id)}" type="button">
            <span class="cat-icon-tile">${esc(c.icon || "🍽️")}</span>
            <span class="cat-label">${esc(c.name)}</span>
          </button>
        `;
      })
      .join("");
  }

  function getFilteredItems() {
    const q = ui.search.trim().toLowerCase();
    return state.items.filter((item) => {
      if (ui.category === "popular" && !item.popular) return false;
      if (ui.category !== "all" && ui.category !== "popular" && item.categoryId !== ui.category) return false;
      if (ui.diet !== "all") {
        // Note: vegan items also satisfy "veg" if desired, or keep strict? Keep veg + vegan under Veg?
        // Actually in Indian & global menus, vegan dishes are strictly vegetarian too, while veg filter shows veg + vegan!
        if (ui.diet === "veg") {
          if (item.diet !== "veg" && item.diet !== "vegan") return false;
        } else if (item.diet !== ui.diet) {
          return false;
        }
      }
      if (ui.spicyOnly && !item.spicy) return false;
      if (ui.favOnly && !favs.includes(item.id)) return false;
      if (q) {
        const hay = `${item.name} ${item.description || ""} ${dietLabel(item.diet)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getDishQtyInCart(dishId) {
    return cart.reduce((sum, line) => (line.dishId === dishId ? sum + line.qty : sum), 0);
  }

  function renderMenuGrid() {
    const items = getFilteredItems();

    // Update heading
    if (ui.category === "all") {
      els.sectionTitle.textContent = "All Menu Items";
      els.sectionSubtitle.textContent = state.restaurant.tagline || "Freshly prepared to order";
    } else if (ui.category === "popular") {
      els.sectionTitle.textContent = "Popular Picks";
      els.sectionSubtitle.textContent = "Most loved dishes by our guests";
    } else {
      const cat = state.categories.find((c) => c.id === ui.category);
      els.sectionTitle.textContent = cat ? cat.name : "Menu";
      els.sectionSubtitle.textContent = cat && cat.timing ? `Served: ${cat.timing}` : "";
    }

    els.resultCount.textContent = `${items.length} dish${items.length === 1 ? "" : "es"}`;

    if (!items.length) {
      els.menuGrid.innerHTML = "";
      els.emptyMenuState.classList.remove("hidden");
      return;
    }

    els.emptyMenuState.classList.add("hidden");
    els.menuGrid.innerHTML = items
      .map((item) => {
        const isFav = favs.includes(item.id);
        const qtyInCart = getDishQtyInCart(item.id);
        const fallbackImg = window.makeDishFallbackSvg
          ? window.makeDishFallbackSvg("🍽️", "#f3f4f6", "#e5e7eb", item.name)
          : "";
        const imgSrc = item.image || fallbackImg;
        const soldOutClass = item.available === false ? "sold-out" : "";

        return `
          <article class="dish-card ${soldOutClass}" data-dish-id="${esc(item.id)}">
            <div class="dish-media">
              <img src="${esc(imgSrc)}" data-fallback="${esc(fallbackImg)}" alt="${esc(item.name)}" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.fallback" />
              <div class="dish-top-badges">
                <span class="diet-mark ${esc(item.diet || "veg")}" title="${esc(dietLabel(item.diet))}"></span>
                ${item.available === false ? `<span class="tag-badge soldout">Sold Out</span>` : ""}
                ${item.popular && item.available !== false ? `<span class="tag-badge popular">Popular</span>` : ""}
                ${item.spicy && item.available !== false ? `<span class="tag-badge spicy">🌶️ Spicy</span>` : ""}
              </div>
              <button class="fav-btn ${isFav ? "active" : ""}" data-fav-id="${esc(item.id)}" type="button" aria-label="Toggle favourite">
                ${isFav ? "♥" : "♡"}
              </button>
            </div>
            <div class="dish-body">
              <div class="dish-title-row">
                <h3 class="dish-name">${esc(item.name)}</h3>
              </div>
              <p class="dish-desc">${esc(item.description || "")}</p>
              <div class="dish-footer">
                <span class="dish-price">${esc(money(item.price))}</span>
                ${
                  item.available === false
                    ? `<button class="quick-add-btn" type="button" disabled>Unavailable</button>`
                    : qtyInCart > 0
                    ? `<div class="qty-pill-inline" data-inline-dish="${esc(item.id)}">
                        <button type="button" data-dec-dish="${esc(item.id)}" aria-label="Decrease">−</button>
                        <span>${qtyInCart}</span>
                        <button type="button" data-inc-dish="${esc(item.id)}" aria-label="Increase">+</button>
                      </div>`
                    : `<button class="quick-add-btn" data-quick-add="${esc(item.id)}" type="button">+ Add</button>`
                }
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderOrderBar() {
    const count = cart.reduce((s, c) => s + c.qty, 0);
    const subtotal = cart.reduce((s, c) => s + c.unitPrice * c.qty, 0);
    if (count > 0) {
      els.orderBarCount.classList.remove("hidden");
      els.orderBarCount.textContent = `${count} item${count === 1 ? "" : "s"}`;
      els.orderBarTotal.textContent = money(subtotal);
    } else {
      els.orderBarCount.classList.add("hidden");
      els.orderBarTotal.textContent = "View Cart";
    }
  }

  function addSimpleDishToCart(dishId) {
    const dish = state.items.find((d) => d.id === dishId);
    if (!dish || dish.available === false) return;
    if (!state.restaurant.isOpen) {
      showToast("Restaurant is currently closed for orders.");
      return;
    }
    const variants = Array.isArray(dish.variants) && dish.variants.length ? dish.variants : [{ name: "Regular", priceDelta: 0 }];
    const defaultVariant = variants[0];
    const unitPrice = Number(dish.price) + Number(defaultVariant.priceDelta || 0);
    const key = `${dish.id}__${defaultVariant.name}____`;

    const existing = cart.find((c) => c.key === key);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({
        key,
        dishId: dish.id,
        name: dish.name,
        diet: dish.diet,
        variant: defaultVariant.name,
        addons: [],
        notes: "",
        unitPrice,
        qty: 1
      });
    }
    Store.saveCart(cart);
    renderMenuGrid();
    renderOrderBar();
    showToast(`Added ${dish.name}`);
  }

  function adjustSimpleDishQty(dishId, delta) {
    for (let i = cart.length - 1; i >= 0; i--) {
      if (cart[i].dishId === dishId) {
        cart[i].qty += delta;
        if (cart[i].qty <= 0) cart.splice(i, 1);
        break;
      }
    }
    Store.saveCart(cart);
    renderMenuGrid();
    renderOrderBar();
  }

  // ==================== DISH DETAIL MODAL ====================
  function openDishDetail(dishId) {
    const dish = state.items.find((d) => d.id === dishId);
    if (!dish) return;
    ui.activeDishId = dishId;
    ui.detailVariantIdx = 0;
    ui.detailAddons = new Set();
    ui.detailQty = 1;
    ui.detailNotes = "";
    renderDishDetailModal();
    openModal(els.dishModal);
  }

  function renderDishDetailModal() {
    const dish = state.items.find((d) => d.id === ui.activeDishId);
    if (!dish) return;
    const variants = Array.isArray(dish.variants) && dish.variants.length ? dish.variants : [{ name: "Regular", priceDelta: 0 }];
    const addons = Array.isArray(dish.addons) ? dish.addons : [];
    const selectedVariant = variants[ui.detailVariantIdx] || variants[0];

    let addonTotal = 0;
    addons.forEach((a, idx) => {
      if (ui.detailAddons.has(idx)) addonTotal += Number(a.price || 0);
    });
    const unitPrice = Number(dish.price) + Number(selectedVariant.priceDelta || 0) + addonTotal;
    const totalPrice = unitPrice * ui.detailQty;
    const fallbackImg = window.makeDishFallbackSvg
      ? window.makeDishFallbackSvg("🍽️", "#f3f4f6", "#e5e7eb", dish.name)
      : "";

    els.dishModalTitle.textContent = dish.name;
    els.dishModalBody.innerHTML = `
      <div class="detail-hero">
        <img src="${esc(dish.image || fallbackImg)}" data-fallback="${esc(fallbackImg)}" alt="${esc(dish.name)}" onerror="this.onerror=null;this.src=this.dataset.fallback" />
      </div>
      <div class="detail-meta-row">
        <span class="meta-pill"><span class="diet-mark ${esc(dish.diet || "veg")}"></span> ${esc(dietLabel(dish.diet))}</span>
        ${dish.prepTime ? `<span class="meta-pill">⏱️ ${esc(dish.prepTime)}</span>` : ""}
        ${dish.spicy ? `<span class="meta-pill">🌶️ Spicy</span>` : ""}
        ${dish.popular ? `<span class="meta-pill">⭐ Popular</span>` : ""}
      </div>
      <p style="margin: 6px 0 0; font-size: 13.5px; color: var(--text-secondary);">${esc(dish.description || "")}</p>
      ${
        dish.allergens && dish.allergens.length
          ? `<p style="margin: 8px 0 0; font-size: 12px; color: var(--text-muted);">Allergens: ${esc(dish.allergens.join(", "))}</p>`
          : ""
      }

      ${
        variants.length > 1 || (variants[0] && variants[0].name !== "Regular")
          ? `<div class="option-group">
              <div class="option-group-title">Choose Option / Portion</div>
              <div class="option-list">
                ${variants
                  .map(
                    (v, i) => `
                  <button class="option-chip ${i === ui.detailVariantIdx ? "selected" : ""}" data-var-idx="${i}" type="button">
                    <span>${esc(v.name)}</span>
                    ${v.priceDelta ? `<span>(+${esc(money(v.priceDelta))})</span>` : ""}
                  </button>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      ${
        addons.length
          ? `<div class="option-group">
              <div class="option-group-title">Optional Add-ons</div>
              <div class="option-list">
                ${addons
                  .map(
                    (a, i) => `
                  <button class="option-chip ${ui.detailAddons.has(i) ? "selected" : ""}" data-addon-idx="${i}" type="button">
                    <span>${ui.detailAddons.has(i) ? "✓ " : "+ "}${esc(a.name)}</span>
                    <span>(+${esc(money(a.price))})</span>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      <div class="option-group">
        <label class="field-label" for="dishNoteInput">Special Cooking Instructions (Optional)</label>
        <input id="dishNoteInput" class="input" type="text" placeholder="e.g. Less spicy, no onion, extra crispy..." value="${esc(ui.detailNotes)}" />
      </div>
    `;

    if (dish.available === false) {
      els.dishModalFooter.innerHTML = `<button class="btn btn-outline btn-full" disabled>Currently Sold Out</button>`;
    } else {
      els.dishModalFooter.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="qty-box" style="height:42px;">
            <button id="detailQtyMinus" type="button" style="width:36px;">−</button>
            <span style="min-width:30px; font-size:14px;">${ui.detailQty}</span>
            <button id="detailQtyPlus" type="button" style="width:36px;">+</button>
          </div>
          <button id="addConfiguredDishBtn" class="btn btn-primary" style="flex:1;" type="button">
            Add to Order • ${esc(money(totalPrice))}
          </button>
        </div>
      `;
    }
  }

  // ==================== ORDER & CHECKOUT MODAL ====================
  function calculateTotals() {
    const subtotal = cart.reduce((s, item) => s + item.unitPrice * item.qty, 0);
    const taxRate = Number(state.restaurant.taxPercent || 0);
    const tax = Math.round((subtotal * taxRate) / 100 * 100) / 100;
    const deliveryFee = ui.orderType === "delivery" && cart.length > 0 ? Number(state.restaurant.deliveryFee || 0) : 0;
    const total = Math.round((subtotal + tax + deliveryFee) * 100) / 100;
    return { subtotal, tax, deliveryFee, total };
  }

  function openOrderModal(showOrderObj) {
    ui.confirmedOrder = showOrderObj || null;
    renderOrderModal();
    openModal(els.orderModal);
  }

  function renderOrderModal() {
    if (ui.confirmedOrder) {
      renderOrderConfirmation(ui.confirmedOrder);
      return;
    }

    els.orderModalTitle.textContent = "Your Order";
    if (!cart.length) {
      els.orderModalBody.innerHTML = `
        <div class="empty-state">
          <div class="emoji">🛒</div>
          <p><strong>Your cart is empty</strong></p>
          <p style="font-size:13px;">Browse Breakfast, Lunch, Fast Food or Dinner and tap <strong>+ Add</strong> to start ordering.</p>
        </div>
      `;
      els.orderModalFooter.innerHTML = `<button id="browseMenuBtn" class="btn btn-primary btn-full" type="button">Browse Menu</button>`;
      return;
    }

    const totals = calculateTotals();
    const d = ui.customerDraft;
    const orderTypeFields =
      ui.orderType === "dinein"
        ? `
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="custTable">Table Number <span class="req">*</span></label>
              <input id="custTable" class="input" type="text" placeholder="e.g. 5" value="${esc(d.tableNumber)}" />
            </div>
            <div>
              <label class="field-label" for="custGuests">No. of Guests</label>
              <input id="custGuests" class="input" type="number" min="1" max="30" value="${esc(d.guests)}" />
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="custName">Your Name <span class="req">*</span></label>
              <input id="custName" class="input" type="text" placeholder="Full name" value="${esc(d.name)}" />
            </div>
            <div>
              <label class="field-label" for="custPhone">Phone Number <span class="req">*</span></label>
              <input id="custPhone" class="input" type="tel" placeholder="10-digit mobile number" value="${esc(d.phone)}" />
            </div>
          </div>
        `
        : ui.orderType === "takeaway"
        ? `
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="custName">Your Name <span class="req">*</span></label>
              <input id="custName" class="input" type="text" placeholder="Full name" value="${esc(d.name)}" />
            </div>
            <div>
              <label class="field-label" for="custPhone">Phone Number <span class="req">*</span></label>
              <input id="custPhone" class="input" type="tel" placeholder="10-digit mobile number" value="${esc(d.phone)}" />
            </div>
          </div>
          <div>
            <label class="field-label" for="custPickup">Pickup Time</label>
            <select id="custPickup" class="select">
              ${["ASAP (15-20 mins)", "In 30 mins", "In 45 mins", "In 1 hour"]
                .map((t) => `<option value="${esc(t)}" ${d.pickupTime === t ? "selected" : ""}>${esc(t)}</option>`)
                .join("")}
            </select>
          </div>
        `
        : `
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="custName">Your Name <span class="req">*</span></label>
              <input id="custName" class="input" type="text" placeholder="Full name" value="${esc(d.name)}" />
            </div>
            <div>
              <label class="field-label" for="custPhone">Phone Number (Required for Delivery) <span class="req">*</span></label>
              <input id="custPhone" class="input" type="tel" placeholder="e.g. +91 98765 43210" value="${esc(d.phone)}" />
            </div>
          </div>
          <div>
            <label class="field-label" for="custAddress">Full Delivery Address <span class="req">*</span></label>
            <textarea id="custAddress" class="textarea" placeholder="House / Flat No., Building, Street, Landmark...">${esc(d.address)}</textarea>
          </div>
          <div>
            <label class="field-label" for="custPayment">Payment Method</label>
            <select id="custPayment" class="select">
              ${["Cash on Delivery", "UPI / QR on Delivery", "Card on Delivery"]
                .map((p) => `<option value="${esc(p)}" ${d.paymentMethod === p ? "selected" : ""}>${esc(p)}</option>`)
                .join("")}
            </select>
          </div>
        `;

    els.orderModalBody.innerHTML = `
      <!-- Cart Items -->
      <div style="margin-bottom:14px;">
        ${cart
          .map(
            (line, idx) => `
          <div class="cart-item-row">
            <div class="cart-item-info">
              <div class="cart-item-title">
                <span class="diet-mark ${esc(line.diet || "veg")}"></span>
                <span>${esc(line.name)}</span>
              </div>
              <div class="cart-item-sub">
                ${esc(line.variant)}${line.addons && line.addons.length ? " • + " + esc(line.addons.join(", ")) : ""}
                ${line.notes ? `<br/><em>Note: ${esc(line.notes)}</em>` : ""}
              </div>
            </div>
            <div class="cart-item-controls">
              <div class="qty-box">
                <button type="button" data-cart-dec="${idx}">−</button>
                <span>${line.qty}</span>
                <button type="button" data-cart-inc="${idx}">+</button>
              </div>
              <strong style="font-size:13px; min-width:54px; text-align:right;">${esc(money(line.unitPrice * line.qty))}</strong>
            </div>
          </div>`
          )
          .join("")}
      </div>

      <!-- Order Type Tabs (Dine in / Takeaway / Delivery) -->
      <div class="order-type-tabs" role="tablist">
        <button class="order-type-btn ${ui.orderType === "dinein" ? "active" : ""}" data-otype="dinein" type="button">
          <span>🍽️</span>
          <span>Dine In</span>
        </button>
        <button class="order-type-btn ${ui.orderType === "takeaway" ? "active" : ""}" data-otype="takeaway" type="button">
          <span>🛍️</span>
          <span>Takeaway</span>
        </button>
        <button class="order-type-btn ${ui.orderType === "delivery" ? "active" : ""}" data-otype="delivery" type="button">
          <span>🛵</span>
          <span>Delivery</span>
        </button>
      </div>

      <!-- Customer Details Form -->
      <div class="form-grid">
        ${orderTypeFields}
        <div>
          <label class="field-label" for="custNotes">Order Notes (Optional)</label>
          <input id="custNotes" class="input" type="text" placeholder="Cutlery, spice preference, landmark..." value="${esc(d.notes)}" />
        </div>
      </div>

      <!-- Bill Summary -->
      <div class="bill-summary">
        <div class="bill-row"><span>Item Subtotal</span><span>${esc(money(totals.subtotal))}</span></div>
        ${totals.tax > 0 ? `<div class="bill-row"><span>Taxes (${esc(state.restaurant.taxPercent)}%)</span><span>${esc(money(totals.tax))}</span></div>` : ""}
        ${ui.orderType === "delivery" ? `<div class="bill-row"><span>Delivery Fee</span><span>${esc(money(totals.deliveryFee))}</span></div>` : ""}
        <div class="bill-row total"><span>Grand Total</span><span>${esc(money(totals.total))}</span></div>
      </div>
    `;

    els.orderModalFooter.innerHTML = `
      <button id="placeOrderBtn" class="btn btn-primary btn-full" type="button">
        Place ${ui.orderType === "dinein" ? "Dine-In" : ui.orderType === "takeaway" ? "Takeaway" : "Delivery"} Order • ${esc(money(totals.total))}
      </button>
    `;
  }

  function captureCustomerInputs() {
    const g = (id) => document.getElementById(id);
    if (g("custName")) ui.customerDraft.name = g("custName").value;
    if (g("custPhone")) ui.customerDraft.phone = g("custPhone").value;
    if (g("custTable")) ui.customerDraft.tableNumber = g("custTable").value;
    if (g("custGuests")) ui.customerDraft.guests = g("custGuests").value;
    if (g("custAddress")) ui.customerDraft.address = g("custAddress").value;
    if (g("custPickup")) ui.customerDraft.pickupTime = g("custPickup").value;
    if (g("custPayment")) ui.customerDraft.paymentMethod = g("custPayment").value;
    if (g("custNotes")) ui.customerDraft.notes = g("custNotes").value;
  }

  function placeOrder() {
    captureCustomerInputs();
    if (!state.restaurant.isOpen) {
      showToast("Restaurant is currently closed.");
      return;
    }
    const d = ui.customerDraft;
    const name = d.name.trim();
    const phone = d.phone.trim();
    const cleanDigits = phone.replace(/\D/g, "");

    if (!name) {
      showToast("Please enter your name.");
      document.getElementById("custName")?.focus();
      return;
    }
    if (cleanDigits.length < 7) {
      showToast("Please enter a valid phone number.");
      document.getElementById("custPhone")?.focus();
      return;
    }
    if (ui.orderType === "dinein" && !d.tableNumber.trim()) {
      showToast("Please enter your Table Number.");
      document.getElementById("custTable")?.focus();
      return;
    }
    if (ui.orderType === "delivery" && d.address.trim().length < 6) {
      showToast("Please enter your full delivery address.");
      document.getElementById("custAddress")?.focus();
      return;
    }

    const totals = calculateTotals();
    const order = {
      id: Store.getNextOrderId(state.orders),
      createdAt: new Date().toISOString(),
      orderType: ui.orderType,
      status: "new",
      customer: {
        name,
        phone,
        tableNumber: ui.orderType === "dinein" ? d.tableNumber.trim() : "",
        guests: ui.orderType === "dinein" ? d.guests : "",
        address: ui.orderType === "delivery" ? d.address.trim() : "",
        pickupTime: ui.orderType === "takeaway" ? d.pickupTime : "",
        paymentMethod: ui.orderType === "delivery" ? d.paymentMethod : "Pay at Counter",
        notes: d.notes.trim()
      },
      items: cart.map((c) => ({
        dishId: c.dishId,
        name: c.name,
        diet: c.diet,
        variant: c.variant,
        addons: c.addons,
        notes: c.notes,
        qty: c.qty,
        unitPrice: c.unitPrice
      })),
      subtotal: totals.subtotal,
      tax: totals.tax,
      deliveryFee: totals.deliveryFee,
      total: totals.total
    };

    state = Store.addOrder(order);
    cart = [];
    Store.saveCart(cart);
    ui.confirmedOrder = order;
    renderHeader();
    renderMenuGrid();
    renderOrderBar();
    renderOrderModal();
  }

  function buildWhatsAppMessage(order) {
    const typeLabel = order.orderType === "dinein" ? "Dine In" : order.orderType === "takeaway" ? "Takeaway" : "Delivery";
    const lines = [
      `*New Order: ${order.id}* (${typeLabel})`,
      `*Restaurant:* ${state.restaurant.name}`,
      `*Customer:* ${order.customer.name}`,
      `*Phone:* ${order.customer.phone}`
    ];
    if (order.orderType === "dinein") lines.push(`*Table:* ${order.customer.tableNumber} (${order.customer.guests || 1} guests)`);
    if (order.orderType === "takeaway") lines.push(`*Pickup:* ${order.customer.pickupTime}`);
    if (order.orderType === "delivery") {
      lines.push(`*Address:* ${order.customer.address}`);
      lines.push(`*Payment:* ${order.customer.paymentMethod}`);
    }
    lines.push("", "*Items:*");
    order.items.forEach((it) => {
      lines.push(`• ${it.qty}x ${it.name} (${it.variant}) - ${money(it.unitPrice * it.qty)}`);
    });
    if (order.customer.notes) lines.push("", `*Notes:* ${order.customer.notes}`);
    lines.push("", `*Total:* ${money(order.total)}`);
    return lines.join("\n");
  }

  function renderOrderConfirmation(order) {
    els.orderModalTitle.textContent = `Order ${order.id}`;
    const typeLabel = order.orderType === "dinein" ? "🍽️ Dine In" : order.orderType === "takeaway" ? "🛍️ Takeaway" : "🛵 Delivery";
    const waNum = (state.restaurant.whatsapp || "").replace(/\D/g, "");
    const waUrl = waNum
      ? `https://wa.me/${waNum}?text=${encodeURIComponent(buildWhatsAppMessage(order))}`
      : "";

    els.orderModalBody.innerHTML = `
      <div class="confirm-banner">
        <div style="font-size:28px; margin-bottom:4px;">✅</div>
        <strong style="font-size:16px;">Order Placed Successfully!</strong>
        <div style="font-size:12.5px; margin-top:4px;">
          Order ID: <strong>${esc(order.id)}</strong> • Status: <span class="status-badge status-${esc(order.status)}">${esc(order.status)}</span>
        </div>
      </div>

      <div class="receipt-card">
        <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
          <strong>${esc(typeLabel)}</strong>
          <span>${esc(new Date(order.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}</span>
        </div>
        <div style="font-size:12.5px; color:var(--text-secondary); margin-bottom:10px;">
          <div><strong>Name:</strong> ${esc(order.customer.name)}</div>
          <div><strong>Phone:</strong> ${esc(order.customer.phone)}</div>
          ${order.customer.tableNumber ? `<div><strong>Table:</strong> ${esc(order.customer.tableNumber)}</div>` : ""}
          ${order.customer.pickupTime ? `<div><strong>Pickup:</strong> ${esc(order.customer.pickupTime)}</div>` : ""}
          ${order.customer.address ? `<div><strong>Address:</strong> ${esc(order.customer.address)}</div>` : ""}
          ${order.customer.notes ? `<div><strong>Notes:</strong> ${esc(order.customer.notes)}</div>` : ""}
        </div>
        <div style="border-top:1px dashed var(--border-strong); padding-top:8px;">
          ${order.items
            .map(
              (it) => `
            <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
              <span>${it.qty} × ${esc(it.name)} <small style="color:var(--text-muted);">(${esc(it.variant)})</small></span>
              <strong>${esc(money(it.unitPrice * it.qty))}</strong>
            </div>`
            )
            .join("")}
        </div>
        <div class="bill-summary" style="margin-top:10px;">
          <div class="bill-row"><span>Subtotal</span><span>${esc(money(order.subtotal))}</span></div>
          ${order.tax ? `<div class="bill-row"><span>Tax</span><span>${esc(money(order.tax))}</span></div>` : ""}
          ${order.deliveryFee ? `<div class="bill-row"><span>Delivery</span><span>${esc(money(order.deliveryFee))}</span></div>` : ""}
          <div class="bill-row total"><span>Total</span><span>${esc(money(order.total))}</span></div>
        </div>
      </div>
    `;

    els.orderModalFooter.innerHTML = `
      <div style="display:grid; gap:8px;">
        ${
          waUrl
            ? `<a href="${esc(waUrl)}" target="_blank" rel="noopener" class="btn btn-success btn-full">📲 Send Order on WhatsApp</a>`
            : ""
        }
        <div style="display:flex; gap:8px;">
          <button id="printReceiptBtn" class="btn btn-outline" style="flex:1;" type="button">🖨️ Print Receipt</button>
          <button id="doneOrderBtn" class="btn btn-primary" style="flex:1;" type="button">Back to Menu</button>
        </div>
      </div>
    `;
  }

  // ==================== RESTAURANT INFO MODAL ====================
  function openInfoModal() {
    const r = state.restaurant;
    const shareUrl = window.location.href.split("#")[0];
    els.infoModalBody.innerHTML = `
      <div style="display:grid; gap:12px;">
        <div>
          <h4 style="margin:0 0 4px; font-size:17px;">${esc(r.name)}</h4>
          <p style="margin:0; font-size:13px; color:var(--text-secondary);">${esc(r.tagline || "")}</p>
        </div>
        <div class="receipt-card" style="display:grid; gap:8px;">
          <div><strong>🕒 Hours:</strong> ${esc(r.hours || "Daily")}</div>
          <div><strong>📍 Address:</strong> ${esc(r.address || "—")}</div>
          <div><strong>📞 Phone:</strong> <a href="tel:${esc(r.phone)}" style="text-decoration:underline;">${esc(r.phone || "—")}</a></div>
          ${r.whatsapp ? `<div><strong>💬 WhatsApp:</strong> +${esc(r.whatsapp.replace(/\D/g, ""))}</div>` : ""}
        </div>
        <div style="text-align:center; padding:10px; border:1px solid var(--border-light); border-radius:12px;">
          <div style="font-size:12.5px; font-weight:700; margin-bottom:8px;">Share Menu QR Code</div>
          <canvas id="infoQrCanvas" style="margin:0 auto; max-width:170px;"></canvas>
          <div style="font-size:11px; color:var(--text-muted); margin-top:6px; word-break:break-all;">${esc(shareUrl)}</div>
        </div>
      </div>
    `;
    openModal(els.infoModal);
    try {
      window.QRGen.renderToCanvas(document.getElementById("infoQrCanvas"), shareUrl, 180);
    } catch (_) {}
  }

  // ==================== EVENT WIRING ====================
  els.categoryStrip.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    ui.category = btn.getAttribute("data-cat");
    renderCategories();
    renderMenuGrid();
  });

  els.dietaryPills.addEventListener("click", (e) => {
    const dietBtn = e.target.closest("[data-diet]");
    if (dietBtn) {
      ui.diet = dietBtn.getAttribute("data-diet");
      els.dietaryPills.querySelectorAll("[data-diet]").forEach((b) => {
        b.classList.remove("active", "active-veg", "active-nonveg", "active-vegan");
      });
      if (ui.diet === "veg") dietBtn.classList.add("active-veg");
      else if (ui.diet === "nonveg") dietBtn.classList.add("active-nonveg");
      else if (ui.diet === "vegan") dietBtn.classList.add("active-vegan");
      else dietBtn.classList.add("active");
      renderMenuGrid();
    }
  });

  els.spicyFilterBtn.addEventListener("click", () => {
    ui.spicyOnly = !ui.spicyOnly;
    els.spicyFilterBtn.classList.toggle("active", ui.spicyOnly);
    renderMenuGrid();
  });

  els.favFilterBtn.addEventListener("click", () => {
    ui.favOnly = !ui.favOnly;
    els.favFilterBtn.classList.toggle("active", ui.favOnly);
    renderMenuGrid();
  });

  els.searchInput.addEventListener("input", () => {
    ui.search = els.searchInput.value;
    els.clearSearchBtn.classList.toggle("hidden", !ui.search);
    renderMenuGrid();
  });

  els.clearSearchBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    ui.search = "";
    els.clearSearchBtn.classList.add("hidden");
    renderMenuGrid();
  });

  els.resetFiltersBtn.addEventListener("click", () => {
    ui.category = "all";
    ui.diet = "all";
    ui.spicyOnly = false;
    ui.favOnly = false;
    ui.search = "";
    els.searchInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    els.spicyFilterBtn.classList.remove("active");
    els.favFilterBtn.classList.remove("active");
    els.dietaryPills.querySelectorAll("[data-diet]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-diet") === "all");
      b.classList.remove("active-veg", "active-nonveg", "active-vegan");
    });
    renderCategories();
    renderMenuGrid();
  });

  els.menuGrid.addEventListener("click", (e) => {
    const favBtn = e.target.closest("[data-fav-id]");
    if (favBtn) {
      e.stopPropagation();
      const id = favBtn.getAttribute("data-fav-id");
      if (favs.includes(id)) favs = favs.filter((x) => x !== id);
      else favs.push(id);
      Store.saveFavs(favs);
      renderMenuGrid();
      return;
    }
    const quickAdd = e.target.closest("[data-quick-add]");
    if (quickAdd) {
      e.stopPropagation();
      addSimpleDishToCart(quickAdd.getAttribute("data-quick-add"));
      return;
    }
    const incBtn = e.target.closest("[data-inc-dish]");
    if (incBtn) {
      e.stopPropagation();
      adjustSimpleDishQty(incBtn.getAttribute("data-inc-dish"), 1);
      return;
    }
    const decBtn = e.target.closest("[data-dec-dish]");
    if (decBtn) {
      e.stopPropagation();
      adjustSimpleDishQty(decBtn.getAttribute("data-dec-dish"), -1);
      return;
    }
    const card = e.target.closest("[data-dish-id]");
    if (card) {
      openDishDetail(card.getAttribute("data-dish-id"));
    }
  });

  // Dish Detail Modal events
  els.dishModalBody.addEventListener("click", (e) => {
    const varBtn = e.target.closest("[data-var-idx]");
    if (varBtn) {
      ui.detailVariantIdx = parseInt(varBtn.getAttribute("data-var-idx"), 10);
      ui.detailNotes = document.getElementById("dishNoteInput")?.value || "";
      renderDishDetailModal();
      return;
    }
    const addBtn = e.target.closest("[data-addon-idx]");
    if (addBtn) {
      const idx = parseInt(addBtn.getAttribute("data-addon-idx"), 10);
      if (ui.detailAddons.has(idx)) ui.detailAddons.delete(idx);
      else ui.detailAddons.add(idx);
      ui.detailNotes = document.getElementById("dishNoteInput")?.value || "";
      renderDishDetailModal();
    }
  });

  els.dishModalFooter.addEventListener("click", (e) => {
    if (e.target.id === "detailQtyMinus") {
      ui.detailQty = Math.max(1, ui.detailQty - 1);
      ui.detailNotes = document.getElementById("dishNoteInput")?.value || "";
      renderDishDetailModal();
    } else if (e.target.id === "detailQtyPlus") {
      ui.detailQty += 1;
      ui.detailNotes = document.getElementById("dishNoteInput")?.value || "";
      renderDishDetailModal();
    } else if (e.target.id === "addConfiguredDishBtn") {
      const dish = state.items.find((d) => d.id === ui.activeDishId);
      if (!dish) return;
      if (!state.restaurant.isOpen) {
        showToast("Restaurant is currently closed for orders.");
        return;
      }
      const variants = Array.isArray(dish.variants) && dish.variants.length ? dish.variants : [{ name: "Regular", priceDelta: 0 }];
      const addons = Array.isArray(dish.addons) ? dish.addons : [];
      const chosenVar = variants[ui.detailVariantIdx] || variants[0];
      const chosenAddons = [];
      let addonPrice = 0;
      ui.detailAddons.forEach((idx) => {
        if (addons[idx]) {
          chosenAddons.push(addons[idx].name);
          addonPrice += Number(addons[idx].price || 0);
        }
      });
      const notes = (document.getElementById("dishNoteInput")?.value || "").trim();
      const unitPrice = Number(dish.price) + Number(chosenVar.priceDelta || 0) + addonPrice;
      const key = `${dish.id}__${chosenVar.name}__${chosenAddons.join(",")}__${notes}`;

      const existing = cart.find((c) => c.key === key);
      if (existing) existing.qty += ui.detailQty;
      else {
        cart.push({
          key,
          dishId: dish.id,
          name: dish.name,
          diet: dish.diet,
          variant: chosenVar.name,
          addons: chosenAddons,
          notes,
          unitPrice,
          qty: ui.detailQty
        });
      }
      Store.saveCart(cart);
      closeModal(els.dishModal);
      renderMenuGrid();
      renderOrderBar();
      showToast(`Added ${ui.detailQty} × ${dish.name}`);
    }
  });

  // Order Modal events
  els.openOrderBarBtn.addEventListener("click", () => openOrderModal(null));
  els.trackOrderBtn.addEventListener("click", () => {
    state = Store.loadState();
    const lastId = Store.loadLastOrderId();
    const order = state.orders.find((o) => o.id === lastId);
    if (order) openOrderModal(order);
  });

  els.orderModalBody.addEventListener("click", (e) => {
    const typeBtn = e.target.closest("[data-otype]");
    if (typeBtn) {
      captureCustomerInputs();
      ui.orderType = typeBtn.getAttribute("data-otype");
      renderOrderModal();
      return;
    }
    const inc = e.target.closest("[data-cart-inc]");
    if (inc) {
      captureCustomerInputs();
      const idx = parseInt(inc.getAttribute("data-cart-inc"), 10);
      if (cart[idx]) cart[idx].qty += 1;
      Store.saveCart(cart);
      renderMenuGrid();
      renderOrderBar();
      renderOrderModal();
      return;
    }
    const dec = e.target.closest("[data-cart-dec]");
    if (dec) {
      captureCustomerInputs();
      const idx = parseInt(dec.getAttribute("data-cart-dec"), 10);
      if (cart[idx]) {
        cart[idx].qty -= 1;
        if (cart[idx].qty <= 0) cart.splice(idx, 1);
      }
      Store.saveCart(cart);
      renderMenuGrid();
      renderOrderBar();
      renderOrderModal();
    }
  });

  els.orderModalFooter.addEventListener("click", (e) => {
    if (e.target.id === "browseMenuBtn" || e.target.id === "doneOrderBtn") {
      ui.confirmedOrder = null;
      closeModal(els.orderModal);
    } else if (e.target.id === "placeOrderBtn") {
      placeOrder();
    } else if (e.target.id === "printReceiptBtn") {
      window.print();
    }
  });

  els.tablePillBtn.addEventListener("click", () => {
    ui.orderType = "dinein";
    openOrderModal(null);
  });

  els.infoBtn.addEventListener("click", openInfoModal);
  els.closeDishModal.addEventListener("click", () => closeModal(els.dishModal));
  els.closeOrderModal.addEventListener("click", () => closeModal(els.orderModal));
  els.closeInfoModal.addEventListener("click", () => closeModal(els.infoModal));

  [els.dishModal, els.orderModal, els.infoModal].forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  // Initial render + check published config / cloud menu
  async function init() {
    renderHeader();
    renderCategories();
    renderMenuGrid();
    renderOrderBar();

    const published = await Store.tryLoadPublishedConfig();
    if (published) {
      state.restaurant = Object.assign({}, state.restaurant, published.restaurant);
      state.categories = published.categories || state.categories;
      state.items = published.items || state.items;
      Store.saveState(state);
      renderHeader();
      renderCategories();
      renderMenuGrid();
    }

    if (state.restaurant.cloudSyncUrl) {
      const cloudMenu = await Store.fetchMenuFromCloud(state.restaurant.cloudSyncUrl);
      if (cloudMenu) {
        state.restaurant = Object.assign({}, state.restaurant, cloudMenu.restaurant || {});
        state.categories = cloudMenu.categories || state.categories;
        state.items = cloudMenu.items || state.items;
        Store.saveState(state);
        renderHeader();
        renderCategories();
        renderMenuGrid();
      }
    }
  }

  init();
})();
