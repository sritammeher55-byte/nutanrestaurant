(function (global) {
  const STATE_KEY = "rqm_state_v1";
  const CART_KEY = "rqm_cart_v1";
  const FAVS_KEY = "rqm_favs_v1";
  const LAST_ORDER_KEY = "rqm_last_order_v1";
  const AUTH_KEY = "rqm_owner_auth_v1";

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = clone(global.RESTAURANT_DEFAULTS);
        return {
          restaurant: Object.assign({}, def.restaurant, parsed.restaurant || {}),
          categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : def.categories,
          items: Array.isArray(parsed.items) ? parsed.items : def.items,
          orders: Array.isArray(parsed.orders) ? parsed.orders : def.orders
        };
      }
    } catch (err) {
      console.warn("Could not read saved state, using defaults:", err);
    }
    const fresh = clone(global.RESTAURANT_DEFAULTS);
    saveState(fresh);
    return fresh;
  }

  function saveState(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error("Storage save failed (likely quota exceeded from large images):", err);
      return false;
    }
  }

  function resetToDefaults() {
    const fresh = clone(global.RESTAURANT_DEFAULTS);
    saveState(fresh);
    return fresh;
  }

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart(cart) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (_) {}
  }

  function loadFavs() {
    try {
      const raw = localStorage.getItem(FAVS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveFavs(favs) {
    try {
      localStorage.setItem(FAVS_KEY, JSON.stringify(favs));
    } catch (_) {}
  }

  function saveLastOrderId(id) {
    try {
      localStorage.setItem(LAST_ORDER_KEY, id || "");
    } catch (_) {}
  }

  function loadLastOrderId() {
    try {
      return localStorage.getItem(LAST_ORDER_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function isOwnerAuthenticated() {
    try {
      return sessionStorage.getItem(AUTH_KEY) === "1" || localStorage.getItem(AUTH_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  function setOwnerAuthenticated(remember) {
    try {
      sessionStorage.setItem(AUTH_KEY, "1");
      if (remember) localStorage.setItem(AUTH_KEY, "1");
    } catch (_) {}
  }

  function clearOwnerAuth() {
    try {
      sessionStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(AUTH_KEY);
    } catch (_) {}
  }

  function formatMoney(amount, restaurant) {
    const r = restaurant || loadState().restaurant;
    const num = Number(amount || 0);
    const fixed = Number.isInteger(num) ? String(num) : num.toFixed(2);
    const sym = r.currency || "₹";
    return r.currencyPosition === "after" ? `${fixed} ${sym}` : `${sym}${fixed}`;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function compressImageFile(file, maxWidth = 680, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("No file selected"));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file"));
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function normalizeCloudUrl(url) {
    if (!url) return "";
    return String(url).trim().replace(/\/+$/, "");
  }

  async function tryLoadPublishedConfig() {
    if (window.location.protocol === "file:") return null;
    try {
      const res = await fetch("menu-config.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.restaurant && Array.isArray(data.items)) {
        return data;
      }
    } catch (_) {}
    return null;
  }

  async function getAuthQuery() {
    try {
      if (global.firebase && global.firebase.auth && global.firebase.auth().currentUser) {
        const token = await global.firebase.auth().currentUser.getIdToken();
        return `?auth=${encodeURIComponent(token)}`;
      }
    } catch (_) {}
    return "";
  }

  async function pushOrderToCloud(order, cloudSyncUrl) {
    const base = normalizeCloudUrl(cloudSyncUrl);
    if (!base) return false;
    try {
      const authQ = await getAuthQuery();
      const res = await fetch(`${base}/orders/${encodeURIComponent(order.id)}.json${authQ}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order)
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  async function fetchOrdersFromCloud(cloudSyncUrl) {
    const base = normalizeCloudUrl(cloudSyncUrl);
    if (!base) return null;
    try {
      const authQ = await getAuthQuery();
      const res = await fetch(`${base}/orders.json${authQ}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || typeof data !== "object") return [];
      return Object.values(data).filter(Boolean);
    } catch (_) {
      return null;
    }
  }

  async function pushMenuToCloud(state) {
    const base = normalizeCloudUrl(state.restaurant && state.restaurant.cloudSyncUrl);
    if (!base) return false;
    try {
      const authQ = await getAuthQuery();
      const payload = {
        restaurant: Object.assign({}, state.restaurant, { ownerPin: undefined }),
        categories: state.categories,
        items: state.items,
        updatedAt: new Date().toISOString()
      };
      const res = await fetch(`${base}/menu.json${authQ}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }
  async function fetchMenuFromCloud(cloudSyncUrl) {
    const base = normalizeCloudUrl(cloudSyncUrl);
    if (!base) return null;
    try {
      const res = await fetch(`${base}/menu.json`);
      if (!res.ok) return null;
      const data = await res.json();
      return data && Array.isArray(data.items) ? data : null;
    } catch (_) {
      return null;
    }
  }

  function addOrder(order) {
    const state = loadState();
    state.orders.unshift(order);
    saveState(state);
    saveLastOrderId(order.id);
    if (state.restaurant.cloudSyncUrl) {
      pushOrderToCloud(order, state.restaurant.cloudSyncUrl);
    }
    return state;
  }

  function updateOrderStatus(orderId, status) {
    const state = loadState();
    const target = state.orders.find((o) => o.id === orderId);
    if (target) {
      target.status = status;
      target.updatedAt = new Date().toISOString();
      saveState(state);
      if (state.restaurant.cloudSyncUrl) {
        pushOrderToCloud(target, state.restaurant.cloudSyncUrl);
      }
    }
    return state;
  }

  function getNextOrderId() {
    return "ORD-" + Date.now().toString().slice(-6);
  }

  global.RestaurantStore = {
    loadState,
    saveState,
    resetToDefaults,
    loadCart,
    saveCart,
    loadFavs,
    saveFavs,
    saveLastOrderId,
    loadLastOrderId,
    isOwnerAuthenticated,
    setOwnerAuthenticated,
    clearOwnerAuth,
    formatMoney,
    escapeHtml,
    compressImageFile,
    tryLoadPublishedConfig,
    pushOrderToCloud,
    fetchOrdersFromCloud,
    pushMenuToCloud,
    fetchMenuFromCloud,
    addOrder,
    updateOrderStatus,
    getNextOrderId
  };
})(window);
