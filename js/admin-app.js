(function () {
  const Store = window.RestaurantStore;
  const esc = Store.escapeHtml;

  const firebaseConfig = {
    apiKey: "AIzaSyCzY4P17AtvgmQk7a-tdL5nfeyTH_hMdAA",
    authDomain: "nutan-restaurant.firebaseapp.com",
    databaseURL: "https://nutan-restaurant-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "nutan-restaurant",
    storageBucket: "nutan-restaurant.firebasestorage.app",
    messagingSenderId: "621173108959",
    appId: "1:621173108959:web:15fa895b9126d17b93bf6a"
  };

  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }
  const auth = firebase.auth();

  let state = Store.loadState();

  const defaultMenuUrl = (() => {
    const href = window.location.href.split("#")[0].split("?")[0];
    return href.replace(/admin\.html$/i, "index.html");
  })();

  let ui = {
    tab: "orders",
    orderFilterStatus: "all",
    orderFilterType: "all",
    orderSearch: "",
    showCustomerDirectory: false,
    menuFilterCat: "all",
    menuFilterDiet: "all",
    menuSearch: "",
    qrBaseUrl: defaultMenuUrl,
    qrTableCount: 6,
    editingDish: null,
    editingCat: null
  };

  const els = {
    adminBrandLogo: document.getElementById("adminBrandLogo"),
    adminBrandName: document.getElementById("adminBrandName"),
    logoutBtn: document.getElementById("logoutBtn"),
    pinGate: document.getElementById("pinGate"),
    pinForm: document.getElementById("pinForm"),
    emailInput: document.getElementById("emailInput"),
    pinInput: document.getElementById("pinInput"),
    rememberPinChk: document.getElementById("rememberPinChk"),
    adminDashboard: document.getElementById("adminDashboard"),
    tabContent: document.getElementById("tabContent"),
    dishEditorModal: document.getElementById("dishEditorModal"),
    dishEditorTitle: document.getElementById("dishEditorTitle"),
    dishEditorBody: document.getElementById("dishEditorBody"),
    dishEditorFooter: document.getElementById("dishEditorFooter"),
    closeDishEditor: document.getElementById("closeDishEditor"),
    catEditorModal: document.getElementById("catEditorModal"),
    catEditorTitle: document.getElementById("catEditorTitle"),
    catEditorBody: document.getElementById("catEditorBody"),
    catEditorFooter: document.getElementById("catEditorFooter"),
    closeCatEditor: document.getElementById("closeCatEditor"),
    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2500);
  }

  function money(v) {
    return Store.formatMoney(v, state.restaurant);
  }

  function openModal(m) {
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeModal(m) {
    m.classList.remove("open");
    m.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".modal-backdrop.open")) {
      document.body.style.overflow = "";
    }
  }

  function renderAdminHeader() {
    const r = state.restaurant;
    els.adminBrandName.textContent = `${r.name} • Owner Portal`;
    if (r.logoUrl) {
      els.adminBrandLogo.innerHTML = `<img src="${esc(r.logoUrl)}" alt="Logo" />`;
    } else {
      els.adminBrandLogo.textContent = (r.logoText || r.name || "R").slice(0, 2).toUpperCase();
    }
  }

  function checkAuthAndRender(user) {
    renderAdminHeader();
    if (user) {
      els.pinGate.classList.add("hidden");
      els.adminDashboard.classList.remove("hidden");
      els.logoutBtn.classList.remove("hidden");
      renderActiveTab();
      if (state.restaurant.cloudSyncUrl) syncCloudOrders(true);
    } else {
      els.pinGate.classList.remove("hidden");
      els.adminDashboard.classList.add("hidden");
      els.logoutBtn.classList.add("hidden");
    }
  }

  auth.onAuthStateChanged((user) => {
    checkAuthAndRender(user);
  });

  els.pinForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = els.emailInput.value.trim();
    const password = els.pinInput.value;
    try {
      const persistence = els.rememberPinChk.checked
        ? firebase.auth.Auth.Persistence.LOCAL
        : firebase.auth.Auth.Persistence.SESSION;
      await auth.setPersistence(persistence);
      await auth.signInWithEmailAndPassword(email, password);
      els.pinInput.value = "";
      showToast("Signed in!");
    } catch (err) {
      showToast("Invalid email or password.");
      els.pinInput.focus();
    }
  });

  els.logoutBtn.addEventListener("click", async () => {
    await auth.signOut();
    Store.clearOwnerAuth();
    showToast("Signed out.");
  });

  // Live cross-tab updates if customer places an order in another tab
  window.addEventListener("storage", (e) => {
    if (e.key === "rqm_state_v1") {
      state = Store.loadState();
      if (Store.isOwnerAuthenticated() && ui.tab === "orders") {
        renderActiveTab();
      }
    }
  });

  document.querySelectorAll(".admin-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.tab = btn.getAttribute("data-tab");
      document.querySelectorAll(".admin-tab").forEach((b) => b.classList.toggle("active", b === btn));
      renderActiveTab();
    });
  });

  function renderActiveTab() {
    if (ui.tab === "orders") renderOrdersTab();
    else if (ui.tab === "menu") renderMenuTab();
    else if (ui.tab === "categories") renderCategoriesTab();
    else if (ui.tab === "qr") renderQrTab();
    else if (ui.tab === "settings") renderSettingsTab();
  }

  // ==================== 1. ORDERS & CUSTOMER DETAILS TAB ====================
  function computeCustomersSummary(orders) {
    const map = new Map();
    for (const o of orders) {
      const phone = (o.customer?.phone || "").trim();
      const name = (o.customer?.name || "Guest").trim();
      const key = phone ? phone.replace(/\D/g, "").slice(-10) || phone : name.toLowerCase();
      const existing = map.get(key) || {
        name,
        phone: phone || "—",
        ordersCount: 0,
        totalSpent: 0,
        lastOrderType: o.orderType,
        lastAddress: o.customer?.address || (o.customer?.tableNumber ? `Table ${o.customer.tableNumber}` : ""),
        lastOrderAt: o.createdAt
      };
      existing.ordersCount += 1;
      if (o.status !== "cancelled") existing.totalSpent += Number(o.total || 0);
      if (new Date(o.createdAt) > new Date(existing.lastOrderAt)) {
        existing.lastOrderAt = o.createdAt;
        existing.name = name || existing.name;
        existing.lastOrderType = o.orderType;
        if (o.customer?.address) existing.lastAddress = o.customer.address;
      }
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => new Date(b.lastOrderAt) - new Date(a.lastOrderAt));
  }

  function renderOrdersTab() {
    state = Store.loadState();
    const orders = state.orders || [];
    const customers = computeCustomersSummary(orders);
    const activeOrders = orders.filter((o) => ["new", "preparing", "ready"].includes(o.status));
    const totalRevenue = orders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + Number(o.total || 0), 0);

    const filtered = orders.filter((o) => {
      if (ui.orderFilterStatus !== "all" && o.status !== ui.orderFilterStatus) return false;
      if (ui.orderFilterType !== "all" && o.orderType !== ui.orderFilterType) return false;
      const q = ui.orderSearch.trim().toLowerCase();
      if (q) {
        const hay = `${o.id} ${o.customer?.name || ""} ${o.customer?.phone || ""} ${o.customer?.tableNumber || ""} ${o.customer?.address || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    els.tabContent.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Total Orders</div>
          <div class="stat-value">${orders.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Active / Pending</div>
          <div class="stat-value" style="color:#b45309;">${activeOrders.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Revenue</div>
          <div class="stat-value" style="color:#16833c;">${esc(money(totalRevenue))}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Unique Customers</div>
          <div class="stat-value">${customers.length}</div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">${ui.showCustomerDirectory ? "Customer Directory & Contact Details" : "Customer Orders"}</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button id="toggleCustDirBtn" class="btn btn-outline btn-sm" type="button">
              ${ui.showCustomerDirectory ? "📋 View Orders List" : `👥 Customer Directory (${customers.length})`}
            </button>
            ${
              state.restaurant.cloudSyncUrl
                ? `<button id="syncCloudOrdersBtn" class="btn btn-yellow btn-sm" type="button">🔄 Sync Cloud Orders</button>`
                : ""
            }
            <button id="exportCustomersCsvBtn" class="btn btn-outline btn-sm" type="button">⬇️ Export Customers CSV</button>
          </div>
        </div>

        ${
          ui.showCustomerDirectory
            ? renderCustomerDirectoryHtml(customers)
            : `
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
            <input id="orderSearchInput" class="input" style="flex:1; min-width:210px;" type="search" placeholder="Search by customer name, phone, table, or order ID..." value="${esc(ui.orderSearch)}" />
            <select id="orderStatusSelect" class="select" style="width:auto;">
              <option value="all" ${ui.orderFilterStatus === "all" ? "selected" : ""}>All Statuses</option>
              <option value="new" ${ui.orderFilterStatus === "new" ? "selected" : ""}>New</option>
              <option value="preparing" ${ui.orderFilterStatus === "preparing" ? "selected" : ""}>Preparing</option>
              <option value="ready" ${ui.orderFilterStatus === "ready" ? "selected" : ""}>Ready</option>
              <option value="completed" ${ui.orderFilterStatus === "completed" ? "selected" : ""}>Completed</option>
              <option value="cancelled" ${ui.orderFilterStatus === "cancelled" ? "selected" : ""}>Cancelled</option>
            </select>
            <select id="orderTypeSelect" class="select" style="width:auto;">
              <option value="all" ${ui.orderFilterType === "all" ? "selected" : ""}>All Types</option>
              <option value="dinein" ${ui.orderFilterType === "dinein" ? "selected" : ""}>Dine In</option>
              <option value="takeaway" ${ui.orderFilterType === "takeaway" ? "selected" : ""}>Takeaway</option>
              <option value="delivery" ${ui.orderFilterType === "delivery" ? "selected" : ""}>Delivery</option>
            </select>
          </div>

          ${
            !filtered.length
              ? `<div class="empty-state"><div class="emoji">🧾</div><p>No orders found for this filter.</p></div>`
              : filtered.map((o) => renderOrderCardHtml(o)).join("")
          }
        `
        }
      </div>
    `;

    // Wire events
    document.getElementById("toggleCustDirBtn")?.addEventListener("click", () => {
      ui.showCustomerDirectory = !ui.showCustomerDirectory;
      renderOrdersTab();
    });
    document.getElementById("syncCloudOrdersBtn")?.addEventListener("click", () => syncCloudOrders(false));
    document.getElementById("exportCustomersCsvBtn")?.addEventListener("click", () => exportCustomersCsv(customers));

    document.getElementById("orderSearchInput")?.addEventListener("input", (e) => {
      ui.orderSearch = e.target.value;
      renderOrdersTab();
      const inp = document.getElementById("orderSearchInput");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    });
    document.getElementById("orderStatusSelect")?.addEventListener("change", (e) => {
      ui.orderFilterStatus = e.target.value;
      renderOrdersTab();
    });
    document.getElementById("orderTypeSelect")?.addEventListener("change", (e) => {
      ui.orderFilterType = e.target.value;
      renderOrdersTab();
    });

    els.tabContent.querySelectorAll("[data-set-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [orderId, newStatus] = btn.getAttribute("data-set-status").split("|");
        state = Store.updateOrderStatus(orderId, newStatus);
        showToast(`Order ${orderId} marked as ${newStatus}`);
        renderOrdersTab();
      });
    });

    els.tabContent.querySelectorAll("[data-delete-order]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const orderId = btn.getAttribute("data-delete-order");
        if (!confirm(`Delete order ${orderId}?`)) return;
        state.orders = state.orders.filter((o) => o.id !== orderId);
        Store.saveState(state);
        renderOrdersTab();
      });
    });

    els.tabContent.querySelectorAll("[data-print-order]").forEach((btn) => {
      btn.addEventListener("click", () => printOrderBill(btn.getAttribute("data-print-order")));
    });
  }

  function renderOrderCardHtml(o) {
    const typeText = o.orderType === "dinein" ? "🍽️ Dine In" : o.orderType === "takeaway" ? "🛍️ Takeaway" : "🛵 Delivery";
    const c = o.customer || {};
    const dt = new Date(o.createdAt);
    const phoneDigits = String(c.phone || "").replace(/\D/g, "");
    return `
      <div class="order-card">
        <div class="order-card-top">
          <div>
            <strong style="font-size:15px;">${esc(o.id)}</strong>
            <span class="meta-pill" style="margin-left:6px;">${esc(typeText)}</span>
            <span class="status-badge status-${esc(o.status)}" style="margin-left:6px;">${esc(o.status)}</span>
            <div style="font-size:11.5px; color:var(--text-muted); margin-top:3px;">
              ${esc(dt.toLocaleDateString())} • ${esc(dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}
            </div>
          </div>
          <div style="text-align:right;">
            <strong style="font-size:17px;">${esc(money(o.total))}</strong>
            <div style="font-size:11px; color:var(--text-secondary);">${esc(c.paymentMethod || "Pay at Counter")}</div>
          </div>
        </div>

        <div class="customer-box">
          <div><strong>👤 Customer:</strong> ${esc(c.name || "Guest")}</div>
          <div>
            <strong>📞 Phone:</strong>
            ${
              c.phone
                ? `<a href="tel:${esc(c.phone)}" style="text-decoration:underline; font-weight:700;">${esc(c.phone)}</a>
                   ${phoneDigits.length >= 10 ? ` • <a href="https://wa.me/${esc(phoneDigits)}" target="_blank" rel="noopener" style="color:#16833c; font-weight:700;">WhatsApp</a>` : ""}`
                : "—"
            }
          </div>
          ${o.orderType === "dinein" ? `<div><strong>🪑 Table:</strong> ${esc(c.tableNumber || "—")} (${esc(c.guests || "1")} guests)</div>` : ""}
          ${o.orderType === "takeaway" ? `<div><strong>⏰ Pickup:</strong> ${esc(c.pickupTime || "ASAP")}</div>` : ""}
          ${o.orderType === "delivery" ? `<div style="grid-column: 1 / -1;"><strong>📍 Address:</strong> ${esc(c.address || "—")}</div>` : ""}
          ${c.notes ? `<div style="grid-column: 1 / -1; color:#9a3412;"><strong>📝 Customer Note:</strong> ${esc(c.notes)}</div>` : ""}
        </div>

        <div style="font-size:13px; margin-bottom:10px;">
          ${(o.items || [])
            .map(
              (it) => `
            <div style="display:flex; justify-content:space-between; padding:3px 0; border-bottom:1px dashed var(--border-light);">
              <span>
                <span class="diet-mark ${esc(it.diet || "veg")}" style="vertical-align:middle; margin-right:4px;"></span>
                <strong>${it.qty}×</strong> ${esc(it.name)}
                <small style="color:var(--text-secondary);">(${esc(it.variant)}${it.addons && it.addons.length ? ", + " + esc(it.addons.join(", ")) : ""})</small>
                ${it.notes ? `<small style="color:#9a3412;"> — "${esc(it.notes)}"</small>` : ""}
              </span>
              <strong>${esc(money(it.unitPrice * it.qty))}</strong>
            </div>`
            )
            .join("")}
        </div>

        <div class="no-print" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          ${o.status !== "preparing" ? `<button class="btn btn-outline btn-sm" data-set-status="${esc(o.id)}|preparing" type="button">👨‍🍳 Preparing</button>` : ""}
          ${o.status !== "ready" ? `<button class="btn btn-outline btn-sm" data-set-status="${esc(o.id)}|ready" type="button">🔔 Ready</button>` : ""}
          ${o.status !== "completed" ? `<button class="btn btn-success btn-sm" data-set-status="${esc(o.id)}|completed" type="button">✅ Completed</button>` : ""}
          ${o.status !== "cancelled" ? `<button class="btn btn-danger btn-sm" data-set-status="${esc(o.id)}|cancelled" type="button">✕ Cancel</button>` : ""}
          <button class="btn btn-outline btn-sm" data-print-order="${esc(o.id)}" type="button">🖨️ Print Bill</button>
          <button class="btn btn-outline btn-sm" style="margin-left:auto;" data-delete-order="${esc(o.id)}" type="button">🗑️</button>
        </div>
      </div>
    `;
  }

  function renderCustomerDirectoryHtml(customers) {
    if (!customers.length) {
      return `<div class="empty-state"><div class="emoji">👥</div><p>No customer records yet.</p></div>`;
    }
    return `
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:13px;">
          <thead>
            <tr style="text-align:left; border-bottom:2px solid var(--border-light); color:var(--text-secondary);">
              <th style="padding:8px;">Customer Name</th>
              <th style="padding:8px;">Phone Number</th>
              <th style="padding:8px;">Last Type</th>
              <th style="padding:8px;">Address / Table</th>
              <th style="padding:8px;">Orders</th>
              <th style="padding:8px;">Total Spent</th>
            </tr>
          </thead>
          <tbody>
            ${customers
              .map(
                (cu) => `
              <tr style="border-bottom:1px solid var(--border-light);">
                <td style="padding:9px 8px; font-weight:700;">${esc(cu.name)}</td>
                <td style="padding:9px 8px;"><a href="tel:${esc(cu.phone)}" style="text-decoration:underline;">${esc(cu.phone)}</a></td>
                <td style="padding:9px 8px; text-transform:capitalize;">${esc(cu.lastOrderType)}</td>
                <td style="padding:9px 8px; color:var(--text-secondary);">${esc(cu.lastAddress || "—")}</td>
                <td style="padding:9px 8px;">${cu.ordersCount}</td>
                <td style="padding:9px 8px; font-weight:700;">${esc(money(cu.totalSpent))}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function exportCustomersCsv(customers) {
    const rows = [["Name", "Phone", "Last Order Type", "Address / Table", "Total Orders", "Total Spent", "Last Order Date"]];
    customers.forEach((c) => {
      rows.push([
        c.name,
        c.phone,
        c.lastOrderType,
        c.lastAddress || "",
        c.ordersCount,
        c.totalSpent,
        new Date(c.lastOrderAt).toLocaleString()
      ]);
    });
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "restaurant-customers.csv";
    a.click();
    showToast("Customers CSV downloaded.");
  }

  function printOrderBill(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    const w = window.open("", "_blank", "width=420,height=640");
    if (!w) return window.print();
    w.document.write(`
      <html><head><title>Receipt ${esc(order.id)}</title>
      <style>body{font-family:monospace;padding:18px;max-width:340px;margin:0 auto;}h2,p{margin:4px 0;}hr{border:none;border-top:1px dashed #444;margin:10px 0;}table{width:100%;font-size:13px;}td:last-child{text-align:right;}</style>
      </head><body>
      <h2>${esc(state.restaurant.name)}</h2>
      <p>${esc(state.restaurant.address || "")}</p>
      <p>${esc(state.restaurant.phone || "")}</p>
      <hr/>
      <p><strong>Order:</strong> ${esc(order.id)} (${esc(order.orderType.toUpperCase())})</p>
      <p><strong>Date:</strong> ${esc(new Date(order.createdAt).toLocaleString())}</p>
      <p><strong>Customer:</strong> ${esc(order.customer?.name)} | ${esc(order.customer?.phone)}</p>
      ${order.customer?.tableNumber ? `<p><strong>Table:</strong> ${esc(order.customer.tableNumber)}</p>` : ""}
      ${order.customer?.address ? `<p><strong>Address:</strong> ${esc(order.customer.address)}</p>` : ""}
      <hr/>
      <table>
        ${order.items.map((it) => `<tr><td>${it.qty}x ${esc(it.name)} (${esc(it.variant)})</td><td>${esc(money(it.unitPrice * it.qty))}</td></tr>`).join("")}
      </table>
      <hr/>
      <table>
        <tr><td>Subtotal</td><td>${esc(money(order.subtotal))}</td></tr>
        <tr><td>Tax</td><td>${esc(money(order.tax || 0))}</td></tr>
        ${order.deliveryFee ? `<tr><td>Delivery</td><td>${esc(money(order.deliveryFee))}</td></tr>` : ""}
        <tr><td><strong>TOTAL</strong></td><td><strong>${esc(money(order.total))}</strong></td></tr>
      </table>
      <p style="margin-top:16px;text-align:center;">Thank you for dining with us!</p>
      <script>window.print();</script>
      </body></html>
    `);
    w.document.close();
  }

  async function syncCloudOrders(silent) {
    const cloudOrders = await Store.fetchOrdersFromCloud(state.restaurant.cloudSyncUrl);
    if (!cloudOrders) {
      if (!silent) showToast("Could not reach Cloud Sync URL.");
      return;
    }
    const mergedMap = new Map();
    for (const o of state.orders) mergedMap.set(o.id, o);
    for (const o of cloudOrders) {
      if (o && o.id) mergedMap.set(o.id, o);
    }
    state.orders = Array.from(mergedMap.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    Store.saveState(state);
    if (!silent) showToast(`Synced ${cloudOrders.length} cloud order(s).`);
    if (ui.tab === "orders") renderOrdersTab();
  }

  // ==================== 2. MENU & PHOTOS TAB ====================
  function renderMenuTab() {
    state = Store.loadState();
    const cats = [...state.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));

    const filtered = state.items.filter((item) => {
      if (ui.menuFilterCat !== "all" && item.categoryId !== ui.menuFilterCat) return false;
      if (ui.menuFilterDiet !== "all" && item.diet !== ui.menuFilterDiet) return false;
      const q = ui.menuSearch.trim().toLowerCase();
      if (q && !`${item.name} ${item.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });

    els.tabContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Menu Items &amp; Photos (${state.items.length})</h2>
            <div style="font-size:12px; color:var(--text-secondary);">Add, edit, upload photos, or mark dishes Sold Out for Breakfast, Lunch, Fast Food &amp; Dinner.</div>
          </div>
          <button id="addDishBtn" class="btn btn-primary btn-sm" type="button">+ Add Food Item</button>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          <input id="menuSearchInput" class="input" style="flex:1; min-width:200px;" type="search" placeholder="Search food items..." value="${esc(ui.menuSearch)}" />
          <select id="menuCatSelect" class="select" style="width:auto;">
            <option value="all">All Categories</option>
            ${cats.map((c) => `<option value="${esc(c.id)}" ${ui.menuFilterCat === c.id ? "selected" : ""}>${esc(c.icon)} ${esc(c.name)}</option>`).join("")}
          </select>
          <select id="menuDietSelect" class="select" style="width:auto;">
            <option value="all">All Diet Types</option>
            <option value="veg" ${ui.menuFilterDiet === "veg" ? "selected" : ""}>Veg</option>
            <option value="nonveg" ${ui.menuFilterDiet === "nonveg" ? "selected" : ""}>Non-Veg</option>
            <option value="vegan" ${ui.menuFilterDiet === "vegan" ? "selected" : ""}>Vegan</option>
            <option value="egg" ${ui.menuFilterDiet === "egg" ? "selected" : ""}>Egg</option>
          </select>
        </div>

        <div class="admin-menu-table">
          ${
            !filtered.length
              ? `<div class="empty-state"><div class="emoji">🍽️</div><p>No menu items match your filter.</p></div>`
              : filtered
                  .map((item) => {
                    const cat = catMap[item.categoryId];
                    return `
                  <div class="admin-dish-row">
                    <img class="admin-dish-thumb" src="${esc(item.image || "")}" alt="${esc(item.name)}" />
                    <div style="flex:1; min-width:190px;">
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span class="diet-mark ${esc(item.diet || "veg")}"></span>
                        <strong style="font-size:14px;">${esc(item.name)}</strong>
                        ${item.popular ? `<span class="tag-badge popular">Popular</span>` : ""}
                        ${item.available === false ? `<span class="tag-badge soldout">Sold Out</span>` : ""}
                      </div>
                      <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
                        ${esc(cat ? `${cat.icon} ${cat.name}` : item.categoryId)} • <strong>${esc(money(item.price))}</strong>
                      </div>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      <button class="btn btn-outline btn-sm" data-toggle-avail="${esc(item.id)}" type="button">
                        ${item.available === false ? "✅ Mark Available" : "⏸️ Sold Out"}
                      </button>
                      <button class="btn btn-outline btn-sm" data-edit-dish="${esc(item.id)}" type="button">✏️ Edit / Photo</button>
                      <button class="btn btn-danger btn-sm" data-del-dish="${esc(item.id)}" type="button">🗑️</button>
                    </div>
                  </div>`;
                  })
                  .join("")
          }
        </div>
      </div>
    `;

    document.getElementById("addDishBtn").addEventListener("click", () => openDishEditor(null));
    document.getElementById("menuSearchInput").addEventListener("input", (e) => {
      ui.menuSearch = e.target.value;
      renderMenuTab();
      const inp = document.getElementById("menuSearchInput");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    });
    document.getElementById("menuCatSelect").addEventListener("change", (e) => {
      ui.menuFilterCat = e.target.value;
      renderMenuTab();
    });
    document.getElementById("menuDietSelect").addEventListener("change", (e) => {
      ui.menuFilterDiet = e.target.value;
      renderMenuTab();
    });

    els.tabContent.querySelectorAll("[data-toggle-avail]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-toggle-avail");
        const item = state.items.find((x) => x.id === id);
        if (item) {
          item.available = item.available === false ? true : false;
          Store.saveState(state);
          showToast(`${item.name} is now ${item.available ? "Available" : "Sold Out"}`);
          renderMenuTab();
        }
      });
    });

    els.tabContent.querySelectorAll("[data-edit-dish]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-edit-dish"));
        if (item) openDishEditor(item);
      });
    });

    els.tabContent.querySelectorAll("[data-del-dish]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-dish");
        const item = state.items.find((x) => x.id === id);
        if (!item || !confirm(`Delete "${item.name}" from menu?`)) return;
        state.items = state.items.filter((x) => x.id !== id);
        Store.saveState(state);
        showToast("Dish deleted.");
        renderMenuTab();
      });
    });
  }

  function openDishEditor(item) {
    const cats = [...state.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    const draft = item
      ? JSON.parse(JSON.stringify(item))
      : {
          id: "dish-" + Date.now(),
          name: "",
          categoryId: cats[0]?.id || "breakfast",
          diet: "veg",
          price: 120,
          description: "",
          image: "",
          prepTime: "12-15 min",
          popular: false,
          spicy: false,
          available: true,
          allergens: [],
          variants: [{ name: "Regular", priceDelta: 0 }],
          addons: []
        };
    ui.editingDish = draft;
    els.dishEditorTitle.textContent = item ? `Edit: ${item.name}` : "Add New Food Item";

    const variantsText = (draft.variants || [])
      .map((v) => `${v.name}:${v.priceDelta || 0}`)
      .join("\n");
    const addonsText = (draft.addons || [])
      .map((a) => `${a.name}:${a.price || 0}`)
      .join("\n");

    els.dishEditorBody.innerHTML = `
      <div class="form-grid">
        <div>
          <label class="field-label" for="edName">Food Item Name <span class="req">*</span></label>
          <input id="edName" class="input" type="text" placeholder="e.g. Paneer Butter Masala" value="${esc(draft.name)}" />
        </div>
        <div class="form-grid-2">
          <div>
            <label class="field-label" for="edCat">Category</label>
            <select id="edCat" class="select">
              ${cats.map((c) => `<option value="${esc(c.id)}" ${draft.categoryId === c.id ? "selected" : ""}>${esc(c.icon)} ${esc(c.name)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="field-label" for="edDiet">Veg / Non-Veg Type</label>
            <select id="edDiet" class="select">
              <option value="veg" ${draft.diet === "veg" ? "selected" : ""}>🟢 Veg</option>
              <option value="nonveg" ${draft.diet === "nonveg" ? "selected" : ""}>🔴 Non-Veg</option>
              <option value="vegan" ${draft.diet === "vegan" ? "selected" : ""}>🌱 Vegan</option>
              <option value="egg" ${draft.diet === "egg" ? "selected" : ""}>🟡 Egg</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div>
            <label class="field-label" for="edPrice">Base Price (${esc(state.restaurant.currency)}) <span class="req">*</span></label>
            <input id="edPrice" class="input" type="number" step="0.01" min="0" value="${esc(draft.price)}" />
          </div>
          <div>
            <label class="field-label" for="edPrep">Prep Time</label>
            <input id="edPrep" class="input" type="text" placeholder="e.g. 15 min" value="${esc(draft.prepTime || "")}" />
          </div>
        </div>
        <div>
          <label class="field-label" for="edDesc">Description</label>
          <textarea id="edDesc" class="textarea" placeholder="Ingredients, taste, serving size...">${esc(draft.description || "")}</textarea>
        </div>

        <div class="panel-card" style="padding:12px; margin:0; background:#fafafa;">
          <div class="field-label">Dish Photo (Upload from Phone/PC or Paste URL)</div>
          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-top:6px;">
            <img id="edImgPreview" src="${esc(draft.image || (window.makeDishFallbackSvg ? window.makeDishFallbackSvg("🍽️", "#f3f4f6", "#e5e7eb", "Photo Preview") : ""))}" style="width:88px; height:68px; object-fit:cover; border-radius:8px; border:1px solid var(--border-light); background:#fff;" />
            <div style="flex:1; min-width:190px; display:grid; gap:6px;">
              <input id="edPhotoFile" type="file" accept="image/*" style="font-size:12px;" />
              <input id="edPhotoUrl" class="input" type="url" placeholder="Or paste photo URL (https://...)" value="${esc(draft.image && !draft.image.startsWith("data:image/svg") ? draft.image : "")}" />
            </div>
          </div>
        </div>

        <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:13px;">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input id="edAvail" type="checkbox" ${draft.available !== false ? "checked" : ""} /> In Stock</label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input id="edPopular" type="checkbox" ${draft.popular ? "checked" : ""} /> Popular Badge</label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input id="edSpicy" type="checkbox" ${draft.spicy ? "checked" : ""} /> 🌶️ Spicy</label>
        </div>

        <div class="form-grid-2">
          <div>
            <label class="field-label" for="edVariants">Portions / Variants (one per line: Name:ExtraPrice)</label>
            <textarea id="edVariants" class="textarea" placeholder="Regular:0&#10;Large:60">${esc(variantsText)}</textarea>
          </div>
          <div>
            <label class="field-label" for="edAddons">Add-ons (one per line: Name:Price)</label>
            <textarea id="edAddons" class="textarea" placeholder="Extra Cheese:30&#10;Garlic Naan:45">${esc(addonsText)}</textarea>
          </div>
        </div>
      </div>
    `;

    els.dishEditorFooter.innerHTML = `
      <div style="display:flex; gap:8px;">
        <button id="cancelDishEditBtn" class="btn btn-outline" style="flex:1;" type="button">Cancel</button>
        <button id="saveDishEditBtn" class="btn btn-primary" style="flex:2;" type="button">Save Food Item</button>
      </div>
    `;

    document.getElementById("edPhotoFile").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const compressed = await Store.compressImageFile(file, 640, 0.76);
        ui.editingDish.image = compressed;
        document.getElementById("edImgPreview").src = compressed;
        document.getElementById("edPhotoUrl").value = "";
        showToast("Photo ready!");
      } catch (err) {
        showToast("Could not process image file.");
      }
    });

    document.getElementById("edPhotoUrl").addEventListener("input", (e) => {
      const val = e.target.value.trim();
      if (val) {
        ui.editingDish.image = val;
        document.getElementById("edImgPreview").src = val;
      }
    });

    document.getElementById("cancelDishEditBtn").addEventListener("click", () => closeModal(els.dishEditorModal));
    document.getElementById("saveDishEditBtn").addEventListener("click", () => {
      const name = document.getElementById("edName").value.trim();
      const price = parseFloat(document.getElementById("edPrice").value);
      if (!name) return showToast("Please enter a food item name.");
      if (isNaN(price) || price < 0) return showToast("Please enter a valid price.");

      const parseLines = (txt, keyName) =>
        txt
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => {
            const [n, p] = line.split(":");
            return { name: (n || "").trim(), [keyName]: parseFloat(p) || 0 };
          })
          .filter((x) => x.name);

      const urlOverride = document.getElementById("edPhotoUrl").value.trim();
      const finalImg =
        urlOverride ||
        ui.editingDish.image ||
        (window.makeDishFallbackSvg ? window.makeDishFallbackSvg("🍽️", "#fff3d6", "#ffe3a8", name) : "");

      const variants = parseLines(document.getElementById("edVariants").value, "priceDelta");
      const savedItem = {
        id: ui.editingDish.id,
        name,
        categoryId: document.getElementById("edCat").value,
        diet: document.getElementById("edDiet").value,
        price,
        prepTime: document.getElementById("edPrep").value.trim(),
        description: document.getElementById("edDesc").value.trim(),
        image: finalImg,
        available: document.getElementById("edAvail").checked,
        popular: document.getElementById("edPopular").checked,
        spicy: document.getElementById("edSpicy").checked,
        allergens: ui.editingDish.allergens || [],
        variants: variants.length ? variants : [{ name: "Regular", priceDelta: 0 }],
        addons: parseLines(document.getElementById("edAddons").value, "price")
      };

      const idx = state.items.findIndex((x) => x.id === savedItem.id);
      if (idx >= 0) state.items[idx] = savedItem;
      else state.items.unshift(savedItem);

      if (!Store.saveState(state)) {
        showToast("Warning: browser storage full! Use smaller photos or image URLs.");
        return;
      }
      closeModal(els.dishEditorModal);
      showToast(`Saved "${savedItem.name}"`);
      renderMenuTab();
    });

    openModal(els.dishEditorModal);
  }

  // ==================== 3. CATEGORIES TAB ====================
  function renderCategoriesTab() {
    state = Store.loadState();
    const cats = [...state.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    els.tabContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Menu Categories (${cats.length})</h2>
            <div style="font-size:12px; color:var(--text-secondary);">Manage Breakfast, Lunch, Fast Food, Dinner, Drinks, or add new categories.</div>
          </div>
          <button id="addCatBtn" class="btn btn-primary btn-sm" type="button">+ Add Category</button>
        </div>

        <div class="admin-menu-table">
          ${cats
            .map((c) => {
              const count = state.items.filter((i) => i.categoryId === c.id).length;
              return `
              <div class="admin-dish-row">
                <div class="cat-icon-tile" style="width:46px; height:46px; font-size:22px;">${esc(c.icon || "🍽️")}</div>
                <div style="flex:1; min-width:160px;">
                  <strong>${esc(c.name)}</strong>
                  <div style="font-size:12px; color:var(--text-secondary);">
                    ${esc(c.timing || "All Day")} • ${count} dish${count === 1 ? "" : "es"} • Order #${c.order || 1}
                  </div>
                </div>
                <div style="display:flex; gap:6px;">
                  <button class="btn btn-outline btn-sm" data-edit-cat="${esc(c.id)}" type="button">✏️ Edit</button>
                  <button class="btn btn-danger btn-sm" data-del-cat="${esc(c.id)}" type="button">🗑️</button>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </div>
    `;

    document.getElementById("addCatBtn").addEventListener("click", () => openCatEditor(null));
    els.tabContent.querySelectorAll("[data-edit-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = state.categories.find((c) => c.id === btn.getAttribute("data-edit-cat"));
        if (cat) openCatEditor(cat);
      });
    });
    els.tabContent.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-cat");
        const count = state.items.filter((i) => i.categoryId === id).length;
        if (count > 0) {
          showToast(`Move or delete the ${count} item(s) in this category first.`);
          return;
        }
        if (!confirm("Delete this category?")) return;
        state.categories = state.categories.filter((c) => c.id !== id);
        Store.saveState(state);
        renderCategoriesTab();
      });
    });
  }

  function openCatEditor(cat) {
    const draft = cat
      ? JSON.parse(JSON.stringify(cat))
      : { id: "cat-" + Date.now(), name: "", icon: "🍽️", timing: "All Day", order: state.categories.length + 1 };
    ui.editingCat = draft;
    els.catEditorTitle.textContent = cat ? `Edit Category: ${cat.name}` : "Add New Category";
    els.catEditorBody.innerHTML = `
      <div class="form-grid">
        <div>
          <label class="field-label" for="catName">Category Name <span class="req">*</span></label>
          <input id="catName" class="input" type="text" placeholder="e.g. Breakfast, South Indian, Combos" value="${esc(draft.name)}" />
        </div>
        <div class="form-grid-2">
          <div>
            <label class="field-label" for="catIcon">Emoji Icon</label>
            <input id="catIcon" class="input" type="text" placeholder="🍳" value="${esc(draft.icon)}" />
          </div>
          <div>
            <label class="field-label" for="catOrder">Sort Order</label>
            <input id="catOrder" class="input" type="number" min="1" value="${esc(draft.order || 1)}" />
          </div>
        </div>
        <div>
          <label class="field-label" for="catTiming">Serving Hours / Subtitle</label>
          <input id="catTiming" class="input" type="text" placeholder="e.g. 7:00 AM – 11:30 AM or All Day" value="${esc(draft.timing || "")}" />
        </div>
      </div>
    `;
    els.catEditorFooter.innerHTML = `
      <div style="display:flex; gap:8px;">
        <button id="cancelCatBtn" class="btn btn-outline" style="flex:1;" type="button">Cancel</button>
        <button id="saveCatBtn" class="btn btn-primary" style="flex:2;" type="button">Save Category</button>
      </div>
    `;
    document.getElementById("cancelCatBtn").addEventListener("click", () => closeModal(els.catEditorModal));
    document.getElementById("saveCatBtn").addEventListener("click", () => {
      const name = document.getElementById("catName").value.trim();
      if (!name) return showToast("Category name is required.");
      const updated = {
        id: ui.editingCat.id,
        name,
        icon: document.getElementById("catIcon").value.trim() || "🍽️",
        timing: document.getElementById("catTiming").value.trim() || "All Day",
        order: parseInt(document.getElementById("catOrder").value, 10) || 1
      };
      const idx = state.categories.findIndex((c) => c.id === updated.id);
      if (idx >= 0) state.categories[idx] = updated;
      else state.categories.push(updated);
      Store.saveState(state);
      closeModal(els.catEditorModal);
      showToast(`Saved category "${updated.name}"`);
      renderCategoriesTab();
    });
    openModal(els.catEditorModal);
  }

  // ==================== 4. QR CODE STUDIO TAB ====================
  function renderQrTab() {
    state = Store.loadState();
    els.tabContent.innerHTML = `
      <div class="panel-card no-print">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">QR Code Generator &amp; Table Tent Cards</h2>
            <div style="font-size:12px; color:var(--text-secondary);">
              Generate scannable QR codes for each table, takeaway counter, or your restaurant entrance.
            </div>
          </div>
          <button id="printAllQrBtn" class="btn btn-primary btn-sm" type="button">🖨️ Print All QR Cards</button>
        </div>
        <div class="form-grid-2">
          <div>
            <label class="field-label" for="qrBaseInput">Website Menu URL (Update this once hosted online)</label>
            <input id="qrBaseInput" class="input" type="url" value="${esc(ui.qrBaseUrl)}" />
          </div>
          <div>
            <label class="field-label" for="qrTablesInput">Number of Tables</label>
            <div style="display:flex; gap:8px;">
              <input id="qrTablesInput" class="input" type="number" min="1" max="30" value="${esc(ui.qrTableCount)}" />
              <button id="regenQrBtn" class="btn btn-yellow btn-sm" type="button">Generate</button>
            </div>
          </div>
        </div>
      </div>

      <div id="qrGrid" class="qr-grid"></div>
    `;

    function drawQrCards() {
      const grid = document.getElementById("qrGrid");
      const base = ui.qrBaseUrl.trim() || defaultMenuUrl;
      const sep = base.includes("?") ? "&" : "?";
      const cards = [
        { title: "General Menu & Delivery QR", subtitle: "Scan to view full menu", url: base, filename: "menu-qr-general.png" }
      ];
      for (let t = 1; t <= ui.qrTableCount; t++) {
        cards.push({
          title: `Table ${t}`,
          subtitle: "Scan to order from your table",
          url: `${base}${sep}table=${t}`,
          filename: `menu-qr-table-${t}.png`
        });
      }

      grid.innerHTML = cards
        .map(
          (c, i) => `
        <div class="qr-card">
          <div style="font-size:11px; font-weight:700; text-transform:uppercase; color:var(--text-muted);">${esc(state.restaurant.name)}</div>
          <strong style="font-size:16px;">${esc(c.title)}</strong>
          <canvas id="qrCanvas-${i}"></canvas>
          <div style="font-size:11.5px; color:var(--text-secondary);">${esc(c.subtitle)}</div>
          <div style="font-size:10px; color:var(--text-muted); word-break:break-all;">${esc(c.url)}</div>
          <button class="btn btn-outline btn-sm no-print" data-dl-qr="${i}" data-fn="${esc(c.filename)}" type="button">⬇️ Download PNG</button>
        </div>`
        )
        .join("");

      cards.forEach((c, i) => {
        const canvas = document.getElementById(`qrCanvas-${i}`);
        try {
          window.QRGen.renderToCanvas(canvas, c.url, 260);
        } catch (err) {
          const ctx = canvas.getContext("2d");
          ctx.font = "12px sans-serif";
          ctx.fillText("URL too long for QR", 10, 40);
        }
      });

      grid.querySelectorAll("[data-dl-qr]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = btn.getAttribute("data-dl-qr");
          const canvas = document.getElementById(`qrCanvas-${idx}`);
          const a = document.createElement("a");
          a.href = canvas.toDataURL("image/png");
          a.download = btn.getAttribute("data-fn");
          a.click();
        });
      });
    }

    drawQrCards();

    document.getElementById("regenQrBtn").addEventListener("click", () => {
      ui.qrBaseUrl = document.getElementById("qrBaseInput").value.trim() || defaultMenuUrl;
      ui.qrTableCount = Math.max(1, Math.min(30, parseInt(document.getElementById("qrTablesInput").value, 10) || 6));
      drawQrCards();
      showToast("QR codes updated.");
    });

    document.getElementById("printAllQrBtn").addEventListener("click", () => window.print());
  }

  // ==================== 5. RESTAURANT & PUBLISH SETTINGS TAB ====================
  function renderSettingsTab() {
    state = Store.loadState();
    const r = state.restaurant;
    els.tabContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">Restaurant Name &amp; Details</h2>
          <button id="saveSettingsBtn" class="btn btn-primary btn-sm" type="button">💾 Save Restaurant Details</button>
        </div>
        <div class="form-grid">
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setName">Restaurant Name</label>
              <input id="setName" class="input" type="text" value="${esc(r.name)}" />
            </div>
            <div>
              <label class="field-label" for="setTagline">Tagline / Subtitle</label>
              <input id="setTagline" class="input" type="text" value="${esc(r.tagline || "")}" />
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setPhone">Restaurant Phone</label>
              <input id="setPhone" class="input" type="text" value="${esc(r.phone || "")}" />
            </div>
            <div>
              <label class="field-label" for="setWhatsapp">WhatsApp Order Number (with country code, e.g. 919876543210)</label>
              <input id="setWhatsapp" class="input" type="text" value="${esc(r.whatsapp || "")}" />
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setAddress">Restaurant Address</label>
              <input id="setAddress" class="input" type="text" value="${esc(r.address || "")}" />
            </div>
            <div>
              <label class="field-label" for="setHours">Opening Hours</label>
              <input id="setHours" class="input" type="text" value="${esc(r.hours || "")}" />
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setLogoText">Logo Initials (2 letters)</label>
              <input id="setLogoText" class="input" type="text" maxlength="3" value="${esc(r.logoText || "SG")}" />
            </div>
            <div>
              <label class="field-label" for="setLogoFile">Upload Logo Image (Optional)</label>
              <input id="setLogoFile" type="file" accept="image/*" style="font-size:12px; margin-top:6px;" />
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setCurrency">Currency Symbol (₹, $, £, €)</label>
              <input id="setCurrency" class="input" type="text" maxlength="4" value="${esc(r.currency || "₹")}" />
            </div>
            <div>
              <label class="field-label" for="setCurrencyPos">Currency Position</label>
              <select id="setCurrencyPos" class="select">
                <option value="before" ${r.currencyPosition !== "after" ? "selected" : ""}>Before price (₹120)</option>
                <option value="after" ${r.currencyPosition === "after" ? "selected" : ""}>After price (9.50 £)</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setTax">Tax %</label>
              <input id="setTax" class="input" type="number" step="0.5" min="0" value="${esc(r.taxPercent || 0)}" />
            </div>
            <div>
              <label class="field-label" for="setDeliveryFee">Delivery Fee</label>
              <input id="setDeliveryFee" class="input" type="number" step="1" min="0" value="${esc(r.deliveryFee || 0)}" />
            </div>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="setPin">Owner Dashboard PIN</label>
              <input id="setPin" class="input" type="text" value="${esc(r.ownerPin || "1234")}" />
            </div>
            <div style="display:flex; align-items:flex-end; padding-bottom:8px;">
              <label style="display:flex; align-items:center; gap:8px; font-size:13.5px; font-weight:700; cursor:pointer;">
                <input id="setIsOpen" type="checkbox" ${r.isOpen ? "checked" : ""} />
                Restaurant is Currently Open for Orders
              </label>
            </div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">Publish Changes &amp; Live Multi-Device Sync</h2>
        </div>
        <p style="font-size:13px; color:var(--text-secondary); margin-top:0;">
          <strong>1. Static Hosting (Free on Netlify / GitHub Pages / Vercel):</strong> Whenever you update your menu, photos, or restaurant name here, click <strong>Download menu-config.json</strong> and place it in your website folder so every customer scanning your QR code sees your latest menu.<br/>
          <strong>2. Live Orders from Customer Phones:</strong> Enter your WhatsApp number above (customers can send orders directly to your WhatsApp), OR paste a free <strong>Firebase Realtime Database URL</strong> below so customer orders appear automatically inside your Orders tab.
        </p>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end; margin-bottom:14px;">
          <div style="flex:1; min-width:240px;">
            <label class="field-label" for="setCloudUrl">Optional Cloud Sync URL (Firebase Realtime DB)</label>
            <input id="setCloudUrl" class="input" type="url" placeholder="https://your-project-default-rtdb.firebaseio.com" value="${esc(r.cloudSyncUrl || "")}" />
          </div>
          <button id="pushCloudMenuBtn" class="btn btn-yellow btn-sm" type="button">☁️ Publish Menu to Cloud</button>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button id="downloadConfigBtn" class="btn btn-outline btn-sm" type="button">📦 Download menu-config.json</button>
          <button id="exportBackupBtn" class="btn btn-outline btn-sm" type="button">⬇️ Export Full Backup</button>
          <label class="btn btn-outline btn-sm" style="cursor:pointer;">
            ⬆️ Import Backup JSON
            <input id="importBackupFile" type="file" accept="application/json,.json" class="hidden" />
          </label>
          <button id="resetDemoBtn" class="btn btn-danger btn-sm" type="button">↺ Reset Demo Data</button>
        </div>
      </div>
    `;

    let pendingLogoUrl = r.logoUrl || "";
    document.getElementById("setLogoFile").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        pendingLogoUrl = await Store.compressImageFile(f, 256, 0.85);
        showToast("Logo ready — click Save Restaurant Details.");
      } catch (_) {
        showToast("Invalid logo image.");
      }
    });

    document.getElementById("saveSettingsBtn").addEventListener("click", () => {
      state.restaurant = {
        ...state.restaurant,
        name: document.getElementById("setName").value.trim() || "My Restaurant",
        tagline: document.getElementById("setTagline").value.trim(),
        phone: document.getElementById("setPhone").value.trim(),
        whatsapp: document.getElementById("setWhatsapp").value.trim(),
        address: document.getElementById("setAddress").value.trim(),
        hours: document.getElementById("setHours").value.trim(),
        logoText: document.getElementById("setLogoText").value.trim() || "R",
        logoUrl: pendingLogoUrl,
        currency: document.getElementById("setCurrency").value.trim() || "₹",
        currencyPosition: document.getElementById("setCurrencyPos").value,
        taxPercent: parseFloat(document.getElementById("setTax").value) || 0,
        deliveryFee: parseFloat(document.getElementById("setDeliveryFee").value) || 0,
        ownerPin: document.getElementById("setPin").value.trim() || "1234",
        isOpen: document.getElementById("setIsOpen").checked,
        cloudSyncUrl: document.getElementById("setCloudUrl").value.trim()
      };
      Store.saveState(state);
      renderAdminHeader();
      showToast("Restaurant settings saved!");
    });

    document.getElementById("pushCloudMenuBtn").addEventListener("click", async () => {
      state.restaurant.cloudSyncUrl = document.getElementById("setCloudUrl").value.trim();
      Store.saveState(state);
      if (!state.restaurant.cloudSyncUrl) return showToast("Enter a Cloud Sync URL first.");
      const ok = await Store.pushMenuToCloud(state);
      showToast(ok ? "Menu published to Cloud!" : "Cloud publish failed — check URL/rules.");
    });

    document.getElementById("downloadConfigBtn").addEventListener("click", () => {
      const pub = {
        restaurant: Object.assign({}, state.restaurant, { ownerPin: "1234" }),
        categories: state.categories,
        items: state.items
      };
      downloadJson(pub, "menu-config.json");
      showToast("Downloaded menu-config.json");
    });

    document.getElementById("exportBackupBtn").addEventListener("click", () => {
      downloadJson(state, "restaurant-full-backup.json");
      showToast("Downloaded full backup.");
    });

    document.getElementById("importBackupFile").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.restaurant || !Array.isArray(parsed.items)) throw new Error("Invalid format");
          state = {
            restaurant: Object.assign({}, state.restaurant, parsed.restaurant),
            categories: parsed.categories || state.categories,
            items: parsed.items,
            orders: parsed.orders || state.orders
          };
          Store.saveState(state);
          renderAdminHeader();
          renderSettingsTab();
          showToast("Backup imported successfully!");
        } catch (_) {
          showToast("Invalid JSON backup file.");
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("resetDemoBtn").addEventListener("click", () => {
      if (!confirm("Reset menu, settings, and orders back to the original demo data?")) return;
      state = Store.resetToDefaults();
      renderAdminHeader();
      renderSettingsTab();
      showToast("Demo data restored.");
    });
  }

  function downloadJson(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  // Modal close handlers
  els.closeDishEditor.addEventListener("click", () => closeModal(els.dishEditorModal));
  els.closeCatEditor.addEventListener("click", () => closeModal(els.catEditorModal));
  [els.dishEditorModal, els.catEditorModal].forEach((m) => {
    m.addEventListener("click", (e) => {
      if (e.target === m) closeModal(m);
    });
  });

 
})();
