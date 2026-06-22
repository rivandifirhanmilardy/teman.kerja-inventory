import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Coffee,
  Database,
  LayoutDashboard,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCcw,
  Save,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { createDemoState } from "./data/demoData";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

const STORAGE_KEY = "teman-kerja-state-v1";
const WORKSPACE_TABLE = "teman_kerja_workspace";
const WORKSPACE_ID = "teman-kerja-main";

const moneyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

const today = () => new Date().toISOString().slice(0, 10);

const defaultIngredientForm = {
  name: "",
  unit: "gram",
  stock: "",
  minStock: "",
  avgCost: "",
};

const defaultProductForm = {
  name: "",
  category: "Signature",
  price: "",
  active: true,
};

const defaultRecipeForm = {
  ingredientId: "",
  qty: "",
};

const defaultPurchaseForm = {
  date: today(),
  supplier: "",
  ingredientId: "",
  qty: "",
  unitCost: "",
};

const defaultSaleForm = {
  date: today(),
  channel: "Dine In",
  customer: "Walk-in",
  payment: "QRIS",
};

const defaultCartForm = {
  productId: "",
  qty: 1,
  unitPrice: "",
};

const tabs = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "ingredients", label: "Bahan Baku", icon: Boxes },
  { id: "products", label: "Produk", icon: Coffee },
  { id: "recipes", label: "Resep", icon: ClipboardList },
  { id: "purchases", label: "Pembelian", icon: PackagePlus },
  { id: "sales", label: "Penjualan", icon: ShoppingCart },
  { id: "reports", label: "Laporan", icon: BarChart3 },
];

function toNumber(value) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function currency(value) {
  return moneyFormatter.format(toNumber(value));
}

function qty(value) {
  return numberFormatter.format(toNumber(value));
}

function uid(prefix) {
  const randomId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}_${randomId}`;
}

function normalizeState(payload) {
  const base = createDemoState();
  return {
    ingredients: Array.isArray(payload?.ingredients) ? payload.ingredients : base.ingredients,
    products: Array.isArray(payload?.products) ? payload.products : base.products,
    recipes: Array.isArray(payload?.recipes) ? payload.recipes : base.recipes,
    purchases: Array.isArray(payload?.purchases) ? payload.purchases : base.purchases,
    sales: Array.isArray(payload?.sales) ? payload.sales : base.sales,
  };
}

function loadLocalState() {
  if (typeof window === "undefined") {
    return createDemoState();
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? normalizeState(JSON.parse(stored)) : createDemoState();
  } catch {
    return createDemoState();
  }
}

function getIngredient(state, ingredientId) {
  return state.ingredients.find((ingredient) => ingredient.id === ingredientId);
}

function getProduct(state, productId) {
  return state.products.find((product) => product.id === productId);
}

function getProductHpp(state, productId) {
  return state.recipes
    .filter((line) => line.productId === productId)
    .reduce((total, line) => {
      const ingredient = getIngredient(state, line.ingredientId);
      return total + toNumber(line.qty) * toNumber(ingredient?.avgCost);
    }, 0);
}

function getAvailability(state, productId) {
  const lines = state.recipes.filter((line) => line.productId === productId);

  if (lines.length === 0) {
    return 0;
  }

  const possible = lines.map((line) => {
    const ingredient = getIngredient(state, line.ingredientId);
    const needed = toNumber(line.qty);
    if (!ingredient || needed <= 0) {
      return 0;
    }
    return Math.floor(toNumber(ingredient.stock) / needed);
  });

  return Math.min(...possible);
}

function getCartUsage(state, cart) {
  return cart.reduce((usage, item) => {
    state.recipes
      .filter((line) => line.productId === item.productId)
      .forEach((line) => {
        usage[line.ingredientId] =
          (usage[line.ingredientId] || 0) + toNumber(line.qty) * toNumber(item.qty);
      });
    return usage;
  }, {});
}

function getShortages(state, cart) {
  const usage = getCartUsage(state, cart);

  return Object.entries(usage)
    .map(([ingredientId, required]) => {
      const ingredient = getIngredient(state, ingredientId);
      const stock = toNumber(ingredient?.stock);
      return {
        ingredient,
        required,
        stock,
        missing: Math.max(0, required - stock),
      };
    })
    .filter((item) => item.missing > 0);
}

function getReportRangeDefaults() {
  const end = today();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 6);
  return { start: startDate.toISOString().slice(0, 10), end };
}

function SummaryCard({ title, value, caption, icon: Icon, tone = "mint" }) {
  const tones = {
    mint: "bg-teal-50 text-teal-700",
    ink: "bg-slate-100 text-slate-700",
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-rose-50 text-rose-700",
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">{value}</p>
        </div>
        <span className={`rounded-lg p-2 ${tones[tone]}`}>
          <Icon size={20} />
        </span>
      </div>
      {caption ? <p className="mt-3 text-sm text-slate-500">{caption}</p> : null}
    </section>
  );
}

function Panel({ title, description, children, action }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-soft">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
          {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-600">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center">
      <p className="font-medium text-slate-700">{title}</p>
      {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
    </div>
  );
}

function StatusBadge({ syncStatus }) {
  const className =
    syncStatus.type === "cloud"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : syncStatus.type === "error"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : syncStatus.type === "syncing"
          ? "border-sky-200 bg-sky-50 text-sky-700"
          : "border-slate-200 bg-white text-slate-600";

  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${className}`}>
      {syncStatus.type === "cloud" ? <CheckCircle2 size={15} /> : <Database size={15} />}
      {syncStatus.text}
    </span>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [state, setState] = useState(loadLocalState);
  const [ingredientForm, setIngredientForm] = useState(defaultIngredientForm);
  const [editingIngredientId, setEditingIngredientId] = useState(null);
  const [productForm, setProductForm] = useState(defaultProductForm);
  const [editingProductId, setEditingProductId] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState(state.products[0]?.id || "");
  const [recipeForm, setRecipeForm] = useState(defaultRecipeForm);
  const [purchaseForm, setPurchaseForm] = useState(defaultPurchaseForm);
  const [saleForm, setSaleForm] = useState(defaultSaleForm);
  const [cartForm, setCartForm] = useState(defaultCartForm);
  const [cart, setCart] = useState([]);
  const [saleError, setSaleError] = useState("");
  const [reportFilters, setReportFilters] = useState(getReportRangeDefaults);
  const [syncStatus, setSyncStatus] = useState({
    type: isSupabaseConfigured ? "syncing" : "local",
    text: isSupabaseConfigured ? "Menghubungkan Supabase" : "Mode lokal",
  });

  const hydratedRef = useRef(false);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function hydrateSupabase() {
      if (!isSupabaseConfigured) {
        hydratedRef.current = true;
        return;
      }

      try {
        setSyncStatus({ type: "syncing", text: "Mengambil data Supabase" });
        const { data, error } = await supabase
          .from(WORKSPACE_TABLE)
          .select("payload")
          .eq("id", WORKSPACE_ID)
          .maybeSingle();

        if (error && error.code !== "PGRST116") {
          throw error;
        }

        if (cancelled) {
          return;
        }

        if (data?.payload) {
          setState(normalizeState(data.payload));
        } else {
          await supabase.from(WORKSPACE_TABLE).upsert({
            id: WORKSPACE_ID,
            payload: state,
            updated_at: new Date().toISOString(),
          });
        }

        hydratedRef.current = true;
        setSyncStatus({ type: "cloud", text: "Supabase aktif" });
      } catch (error) {
        hydratedRef.current = true;
        setSyncStatus({
          type: "error",
          text: "Supabase belum tersambung",
        });
        console.error(error);
      }
    }

    hydrateSupabase();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    if (!isSupabaseConfigured || !hydratedRef.current) {
      return undefined;
    }

    window.clearTimeout(saveTimerRef.current);
    setSyncStatus({ type: "syncing", text: "Menyimpan perubahan" });

    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const { error } = await supabase.from(WORKSPACE_TABLE).upsert({
          id: WORKSPACE_ID,
          payload: state,
          updated_at: new Date().toISOString(),
        });

        if (error) {
          throw error;
        }

        setSyncStatus({ type: "cloud", text: "Supabase aktif" });
      } catch (error) {
        setSyncStatus({ type: "error", text: "Gagal simpan Supabase" });
        console.error(error);
      }
    }, 700);

    return () => window.clearTimeout(saveTimerRef.current);
  }, [state]);

  useEffect(() => {
    if (!selectedProductId && state.products[0]?.id) {
      setSelectedProductId(state.products[0].id);
    }
  }, [selectedProductId, state.products]);

  const productRows = useMemo(
    () =>
      state.products.map((product) => {
        const hpp = getProductHpp(state, product.id);
        const margin = product.price ? ((product.price - hpp) / product.price) * 100 : 0;
        return {
          ...product,
          hpp,
          margin,
          available: getAvailability(state, product.id),
        };
      }),
    [state]
  );

  const dashboard = useMemo(() => {
    const totalRevenue = state.sales.reduce((total, sale) => total + toNumber(sale.totalRevenue), 0);
    const totalCogs = state.sales.reduce((total, sale) => total + toNumber(sale.totalCogs), 0);
    const totalProfit = totalRevenue - totalCogs;
    const stockValue = state.ingredients.reduce(
      (total, ingredient) => total + toNumber(ingredient.stock) * toNumber(ingredient.avgCost),
      0
    );
    const lowStock = state.ingredients.filter(
      (ingredient) => toNumber(ingredient.stock) <= toNumber(ingredient.minStock)
    );

    return {
      totalRevenue,
      totalCogs,
      totalProfit,
      stockValue,
      lowStock,
      salesCount: state.sales.length,
      margin: totalRevenue ? (totalProfit / totalRevenue) * 100 : 0,
    };
  }, [state]);

  const selectedProduct = getProduct(state, selectedProductId);
  const selectedRecipeLines = state.recipes.filter((line) => line.productId === selectedProductId);
  const selectedProductHpp = getProductHpp(state, selectedProductId);
  const cartTotals = cart.reduce(
    (totals, item) => ({
      revenue: totals.revenue + toNumber(item.subtotal),
      cogs: totals.cogs + toNumber(item.cogs),
      profit: totals.profit + toNumber(item.profit),
      qty: totals.qty + toNumber(item.qty),
    }),
    { revenue: 0, cogs: 0, profit: 0, qty: 0 }
  );

  const filteredSales = useMemo(
    () =>
      state.sales.filter((sale) => {
        const afterStart = !reportFilters.start || sale.date >= reportFilters.start;
        const beforeEnd = !reportFilters.end || sale.date <= reportFilters.end;
        return afterStart && beforeEnd;
      }),
    [reportFilters, state.sales]
  );

  const reportTotals = useMemo(() => {
    const totals = filteredSales.reduce(
      (result, sale) => ({
        revenue: result.revenue + toNumber(sale.totalRevenue),
        cogs: result.cogs + toNumber(sale.totalCogs),
        profit: result.profit + toNumber(sale.totalProfit),
        transactions: result.transactions + 1,
      }),
      { revenue: 0, cogs: 0, profit: 0, transactions: 0 }
    );

    const byProduct = filteredSales.reduce((result, sale) => {
      sale.items.forEach((item) => {
        const current = result[item.productId] || {
          productName: item.productName,
          qty: 0,
          revenue: 0,
          cogs: 0,
          profit: 0,
        };

        current.qty += toNumber(item.qty);
        current.revenue += toNumber(item.subtotal);
        current.cogs += toNumber(item.cogs);
        current.profit += toNumber(item.profit);
        result[item.productId] = current;
      });
      return result;
    }, {});

    const byDate = filteredSales.reduce((result, sale) => {
      const current = result[sale.date] || { date: sale.date, revenue: 0, profit: 0 };
      current.revenue += toNumber(sale.totalRevenue);
      current.profit += toNumber(sale.totalProfit);
      result[sale.date] = current;
      return result;
    }, {});

    return {
      ...totals,
      byProduct: Object.values(byProduct).sort((a, b) => b.revenue - a.revenue),
      byDate: Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }, [filteredSales]);

  function resetDemoData() {
    const confirmed = window.confirm("Reset data ke contoh awal Teman Kerja?");
    if (!confirmed) {
      return;
    }
    const demoState = createDemoState();
    setState(demoState);
    setIngredientForm(defaultIngredientForm);
    setProductForm(defaultProductForm);
    setEditingIngredientId(null);
    setEditingProductId(null);
    setSelectedProductId(demoState.products[0]?.id || "");
    setRecipeForm(defaultRecipeForm);
    setPurchaseForm(defaultPurchaseForm);
    setSaleForm(defaultSaleForm);
    setCart([]);
    setCartForm(defaultCartForm);
    setSaleError("");
  }

  function handleIngredientSubmit(event) {
    event.preventDefault();
    const entry = {
      id: editingIngredientId || uid("ing"),
      name: ingredientForm.name.trim(),
      unit: ingredientForm.unit.trim(),
      stock: toNumber(ingredientForm.stock),
      minStock: toNumber(ingredientForm.minStock),
      avgCost: toNumber(ingredientForm.avgCost),
    };

    if (!entry.name || !entry.unit) {
      return;
    }

    setState((current) => ({
      ...current,
      ingredients: editingIngredientId
        ? current.ingredients.map((ingredient) =>
            ingredient.id === editingIngredientId ? entry : ingredient
          )
        : [...current.ingredients, entry],
    }));

    setIngredientForm(defaultIngredientForm);
    setEditingIngredientId(null);
  }

  function editIngredient(ingredient) {
    setIngredientForm({
      name: ingredient.name,
      unit: ingredient.unit,
      stock: ingredient.stock,
      minStock: ingredient.minStock,
      avgCost: ingredient.avgCost,
    });
    setEditingIngredientId(ingredient.id);
  }

  function deleteIngredient(ingredientId) {
    const usedInRecipe = state.recipes.some((line) => line.ingredientId === ingredientId);
    if (usedInRecipe) {
      window.alert("Bahan baku masih dipakai di resep. Hapus dari resep dulu.");
      return;
    }

    setState((current) => ({
      ...current,
      ingredients: current.ingredients.filter((ingredient) => ingredient.id !== ingredientId),
    }));
  }

  function handleProductSubmit(event) {
    event.preventDefault();
    const entry = {
      id: editingProductId || uid("prod"),
      name: productForm.name.trim(),
      category: productForm.category.trim(),
      price: toNumber(productForm.price),
      active: Boolean(productForm.active),
    };

    if (!entry.name) {
      return;
    }

    setState((current) => ({
      ...current,
      products: editingProductId
        ? current.products.map((product) => (product.id === editingProductId ? entry : product))
        : [...current.products, entry],
    }));

    setProductForm(defaultProductForm);
    setEditingProductId(null);
  }

  function editProduct(product) {
    setProductForm({
      name: product.name,
      category: product.category,
      price: product.price,
      active: product.active,
    });
    setEditingProductId(product.id);
  }

  function deleteProduct(productId) {
    const sold = state.sales.some((sale) => sale.items.some((item) => item.productId === productId));
    if (sold) {
      window.alert("Produk sudah memiliki riwayat penjualan. Nonaktifkan saja agar laporan tetap rapi.");
      return;
    }

    setState((current) => ({
      ...current,
      products: current.products.filter((product) => product.id !== productId),
      recipes: current.recipes.filter((line) => line.productId !== productId),
    }));
  }

  function handleRecipeSubmit(event) {
    event.preventDefault();
    if (!selectedProductId || !recipeForm.ingredientId || toNumber(recipeForm.qty) <= 0) {
      return;
    }

    setState((current) => {
      const existing = current.recipes.find(
        (line) =>
          line.productId === selectedProductId && line.ingredientId === recipeForm.ingredientId
      );
      const line = {
        id: existing?.id || uid("rec"),
        productId: selectedProductId,
        ingredientId: recipeForm.ingredientId,
        qty: toNumber(recipeForm.qty),
      };

      return {
        ...current,
        recipes: existing
          ? current.recipes.map((item) => (item.id === existing.id ? line : item))
          : [...current.recipes, line],
      };
    });

    setRecipeForm(defaultRecipeForm);
  }

  function deleteRecipeLine(recipeId) {
    setState((current) => ({
      ...current,
      recipes: current.recipes.filter((line) => line.id !== recipeId),
    }));
  }

  function handlePurchaseSubmit(event) {
    event.preventDefault();
    const ingredient = getIngredient(state, purchaseForm.ingredientId);
    const quantity = toNumber(purchaseForm.qty);
    const unitCost = toNumber(purchaseForm.unitCost);

    if (!ingredient || quantity <= 0 || unitCost <= 0) {
      return;
    }

    setState((current) => {
      const latestIngredient = getIngredient(current, purchaseForm.ingredientId);
      const currentStock = toNumber(latestIngredient.stock);
      const currentValue = currentStock * toNumber(latestIngredient.avgCost);
      const addedValue = quantity * unitCost;
      const newStock = currentStock + quantity;
      const newAvgCost = newStock > 0 ? (currentValue + addedValue) / newStock : unitCost;

      return {
        ...current,
        ingredients: current.ingredients.map((item) =>
          item.id === purchaseForm.ingredientId
            ? { ...item, stock: newStock, avgCost: newAvgCost }
            : item
        ),
        purchases: [
          {
            id: uid("pur"),
            date: purchaseForm.date,
            supplier: purchaseForm.supplier.trim() || "-",
            ingredientId: latestIngredient.id,
            ingredientName: latestIngredient.name,
            qty: quantity,
            unitCost,
            total: addedValue,
          },
          ...current.purchases,
        ],
      };
    });

    setPurchaseForm({ ...defaultPurchaseForm, date: purchaseForm.date });
  }

  function handleCartProductChange(productId) {
    const product = getProduct(state, productId);
    setCartForm((current) => ({
      ...current,
      productId,
      unitPrice: product?.price || "",
    }));
  }

  function addCartItem(event) {
    event.preventDefault();
    setSaleError("");

    const product = getProduct(state, cartForm.productId);
    const quantity = toNumber(cartForm.qty);
    const unitPrice = toNumber(cartForm.unitPrice || product?.price);

    if (!product || quantity <= 0 || unitPrice <= 0) {
      return;
    }

    const recipeLines = state.recipes.filter((line) => line.productId === product.id);
    if (recipeLines.length === 0) {
      setSaleError("Produk ini belum punya resep, jadi stok belum bisa dikurangi otomatis.");
      return;
    }

    const hpp = getProductHpp(state, product.id);
    const newItem = {
      id: uid("cart"),
      productId: product.id,
      productName: product.name,
      qty: quantity,
      unitPrice,
      hpp,
      subtotal: quantity * unitPrice,
      cogs: quantity * hpp,
      profit: quantity * (unitPrice - hpp),
    };
    const nextCart = [...cart, newItem];
    const shortages = getShortages(state, nextCart);

    if (shortages.length > 0) {
      setSaleError(
        `Stok ${shortages[0].ingredient.name} kurang ${qty(shortages[0].missing)} ${shortages[0].ingredient.unit}.`
      );
      return;
    }

    setCart(nextCart);
    setCartForm({ ...defaultCartForm, productId: product.id, unitPrice: product.price });
  }

  function removeCartItem(itemId) {
    setCart((current) => current.filter((item) => item.id !== itemId));
  }

  function checkoutSale(event) {
    event.preventDefault();
    setSaleError("");

    if (cart.length === 0) {
      setSaleError("Keranjang masih kosong.");
      return;
    }

    const shortages = getShortages(state, cart);
    if (shortages.length > 0) {
      setSaleError(
        `Stok ${shortages[0].ingredient.name} kurang ${qty(shortages[0].missing)} ${shortages[0].ingredient.unit}.`
      );
      return;
    }

    const usage = getCartUsage(state, cart);

    setState((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient) => ({
        ...ingredient,
        stock: toNumber(ingredient.stock) - toNumber(usage[ingredient.id]),
      })),
      sales: [
        {
          id: uid("sale"),
          date: saleForm.date,
          channel: saleForm.channel,
          customer: saleForm.customer.trim() || "Walk-in",
          payment: saleForm.payment,
          items: cart.map(({ id, ...item }) => item),
          totalRevenue: cartTotals.revenue,
          totalCogs: cartTotals.cogs,
          totalProfit: cartTotals.profit,
        },
        ...current.sales,
      ],
    }));

    setCart([]);
    setSaleForm({ ...defaultSaleForm, date: saleForm.date });
  }

  function inputClass(extra = "") {
    return `w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100 ${extra}`;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Coffee size={24} />
            </div>
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.16em] text-teal-700">
                Teman Kerja
              </p>
              <h1 className="text-xl font-semibold text-slate-950">
                Inventory dan Penjualan Kopi
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge syncStatus={syncStatus} />
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-600 hover:text-teal-700"
            >
              <RefreshCcw size={16} />
              Reset demo
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;

            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-slate-950 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {activeTab === "dashboard" ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                title="Omzet"
                value={currency(dashboard.totalRevenue)}
                caption={`${dashboard.salesCount} transaksi tercatat`}
                icon={BarChart3}
              />
              <SummaryCard
                title="Laba Kotor"
                value={currency(dashboard.totalProfit)}
                caption={`Margin ${qty(dashboard.margin)}%`}
                icon={CheckCircle2}
                tone="green"
              />
              <SummaryCard
                title="Nilai Stok"
                value={currency(dashboard.stockValue)}
                caption={`${state.ingredients.length} bahan baku aktif`}
                icon={Boxes}
                tone="ink"
              />
              <SummaryCard
                title="Stok Menipis"
                value={`${dashboard.lowStock.length} item`}
                caption="Berdasarkan batas minimal"
                icon={AlertTriangle}
                tone={dashboard.lowStock.length ? "red" : "mint"}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
              <Panel
                title="Performa Produk"
                description="HPP dihitung dari resep dan harga rata-rata bahan baku."
              >
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Produk</th>
                        <th className="py-2 pr-4">Harga</th>
                        <th className="py-2 pr-4">HPP</th>
                        <th className="py-2 pr-4">Margin</th>
                        <th className="py-2">Bisa dibuat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {productRows.map((product) => (
                        <tr key={product.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900">{product.name}</p>
                            <p className="text-xs text-slate-500">{product.category}</p>
                          </td>
                          <td className="py-3 pr-4">{currency(product.price)}</td>
                          <td className="py-3 pr-4">{currency(product.hpp)}</td>
                          <td className="py-3 pr-4">{qty(product.margin)}%</td>
                          <td className="py-3">{product.available} cup</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel title="Bahan Perlu Dicek" description="Daftar bahan yang menyentuh stok minimal.">
                {dashboard.lowStock.length === 0 ? (
                  <EmptyState title="Stok aman" description="Belum ada bahan baku di bawah batas minimal." />
                ) : (
                  <div className="space-y-3">
                    {dashboard.lowStock.map((ingredient) => (
                      <div
                        key={ingredient.id}
                        className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-2"
                      >
                        <div>
                          <p className="font-medium text-rose-900">{ingredient.name}</p>
                          <p className="text-sm text-rose-700">
                            Stok {qty(ingredient.stock)} {ingredient.unit}
                          </p>
                        </div>
                        <span className="text-sm font-medium text-rose-700">
                          Min {qty(ingredient.minStock)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>

            <Panel title="Transaksi Terbaru" description="Ringkasan penjualan terakhir.">
              {state.sales.length === 0 ? (
                <EmptyState title="Belum ada penjualan" description="Transaksi baru akan muncul di sini." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Tanggal</th>
                        <th className="py-2 pr-4">Channel</th>
                        <th className="py-2 pr-4">Item</th>
                        <th className="py-2 pr-4">Omzet</th>
                        <th className="py-2">Laba</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {state.sales.slice(0, 5).map((sale) => (
                        <tr key={sale.id}>
                          <td className="py-3 pr-4">{sale.date}</td>
                          <td className="py-3 pr-4">{sale.channel}</td>
                          <td className="py-3 pr-4">
                            {sale.items.map((item) => `${item.productName} x${item.qty}`).join(", ")}
                          </td>
                          <td className="py-3 pr-4">{currency(sale.totalRevenue)}</td>
                          <td className="py-3 text-emerald-700">{currency(sale.totalProfit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        ) : null}

        {activeTab === "ingredients" ? (
          <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
            <Panel
              title={editingIngredientId ? "Edit Bahan Baku" : "Tambah Bahan Baku"}
              description="Stok dan harga rata-rata menjadi dasar HPP."
            >
              <form className="grid gap-4" onSubmit={handleIngredientSubmit}>
                <Field label="Nama bahan">
                  <input
                    className={inputClass()}
                    value={ingredientForm.name}
                    onChange={(event) =>
                      setIngredientForm({ ...ingredientForm, name: event.target.value })
                    }
                    placeholder="Contoh: Susu UHT"
                    required
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Satuan">
                    <input
                      className={inputClass()}
                      value={ingredientForm.unit}
                      onChange={(event) =>
                        setIngredientForm({ ...ingredientForm, unit: event.target.value })
                      }
                      placeholder="gram, ml, pcs"
                      required
                    />
                  </Field>
                  <Field label="Harga rata-rata per satuan">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      value={ingredientForm.avgCost}
                      onChange={(event) =>
                        setIngredientForm({ ...ingredientForm, avgCost: event.target.value })
                      }
                      required
                    />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Stok saat ini">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      value={ingredientForm.stock}
                      onChange={(event) =>
                        setIngredientForm({ ...ingredientForm, stock: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <Field label="Minimal stok">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      value={ingredientForm.minStock}
                      onChange={(event) =>
                        setIngredientForm({ ...ingredientForm, minStock: event.target.value })
                      }
                      required
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800">
                    <Save size={16} />
                    Simpan bahan
                  </button>
                  {editingIngredientId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIngredientForm(defaultIngredientForm);
                        setEditingIngredientId(null);
                      }}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                    >
                      Batal
                    </button>
                  ) : null}
                </div>
              </form>
            </Panel>

            <Panel title="Master Bahan Baku" description="Kelola bahan yang dipakai di resep produk.">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Nama</th>
                      <th className="py-2 pr-4">Stok</th>
                      <th className="py-2 pr-4">Minimal</th>
                      <th className="py-2 pr-4">Harga rata-rata</th>
                      <th className="py-2">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.ingredients.map((ingredient) => (
                      <tr key={ingredient.id}>
                        <td className="py-3 pr-4 font-medium text-slate-900">{ingredient.name}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={
                              toNumber(ingredient.stock) <= toNumber(ingredient.minStock)
                                ? "font-semibold text-rose-700"
                                : ""
                            }
                          >
                            {qty(ingredient.stock)} {ingredient.unit}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          {qty(ingredient.minStock)} {ingredient.unit}
                        </td>
                        <td className="py-3 pr-4">{currency(ingredient.avgCost)}</td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => editIngredient(ingredient)}
                              className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:text-teal-700"
                              aria-label={`Edit ${ingredient.name}`}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteIngredient(ingredient.id)}
                              className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:text-rose-700"
                              aria-label={`Hapus ${ingredient.name}`}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        ) : null}

        {activeTab === "products" ? (
          <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
            <Panel
              title={editingProductId ? "Edit Produk" : "Tambah Produk"}
              description="Harga jual dibandingkan dengan HPP dari resep."
            >
              <form className="grid gap-4" onSubmit={handleProductSubmit}>
                <Field label="Nama produk">
                  <input
                    className={inputClass()}
                    value={productForm.name}
                    onChange={(event) => setProductForm({ ...productForm, name: event.target.value })}
                    placeholder="Contoh: Kopi Susu Teman"
                    required
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Kategori">
                    <input
                      className={inputClass()}
                      value={productForm.category}
                      onChange={(event) =>
                        setProductForm({ ...productForm, category: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <Field label="Harga jual">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      value={productForm.price}
                      onChange={(event) =>
                        setProductForm({ ...productForm, price: event.target.value })
                      }
                      required
                    />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={productForm.active}
                    onChange={(event) =>
                      setProductForm({ ...productForm, active: event.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Produk aktif dijual
                </label>
                <div className="flex flex-wrap gap-2">
                  <button className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800">
                    <Save size={16} />
                    Simpan produk
                  </button>
                  {editingProductId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProductForm(defaultProductForm);
                        setEditingProductId(null);
                      }}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                    >
                      Batal
                    </button>
                  ) : null}
                </div>
              </form>
            </Panel>

            <Panel title="Master Produk" description="HPP otomatis berubah saat resep atau biaya bahan berubah.">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Produk</th>
                      <th className="py-2 pr-4">Harga</th>
                      <th className="py-2 pr-4">HPP</th>
                      <th className="py-2 pr-4">Laba/cup</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {productRows.map((product) => (
                      <tr key={product.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-900">{product.name}</p>
                          <p className="text-xs text-slate-500">{product.category}</p>
                        </td>
                        <td className="py-3 pr-4">{currency(product.price)}</td>
                        <td className="py-3 pr-4">{currency(product.hpp)}</td>
                        <td className="py-3 pr-4 text-emerald-700">
                          {currency(product.price - product.hpp)}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${
                              product.active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {product.active ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => editProduct(product)}
                              className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:text-teal-700"
                              aria-label={`Edit ${product.name}`}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProduct(product.id)}
                              className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:text-rose-700"
                              aria-label={`Hapus ${product.name}`}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        ) : null}

        {activeTab === "recipes" ? (
          <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
            <Panel title="Atur Resep Produk" description="Masukkan takaran bahan untuk satu cup produk.">
              <div className="grid gap-4">
                <Field label="Pilih produk">
                  <select
                    className={inputClass()}
                    value={selectedProductId}
                    onChange={(event) => setSelectedProductId(event.target.value)}
                  >
                    {state.products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-sm text-slate-500">HPP per cup</p>
                    <p className="mt-1 text-xl font-semibold text-slate-950">
                      {currency(selectedProductHpp)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-sm text-slate-500">Harga jual</p>
                    <p className="mt-1 text-xl font-semibold text-slate-950">
                      {currency(selectedProduct?.price)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-sm text-slate-500">Bisa dibuat</p>
                    <p className="mt-1 text-xl font-semibold text-slate-950">
                      {getAvailability(state, selectedProductId)} cup
                    </p>
                  </div>
                </div>
                <form className="grid gap-4 rounded-lg border border-slate-200 p-4" onSubmit={handleRecipeSubmit}>
                  <Field label="Bahan baku">
                    <select
                      className={inputClass()}
                      value={recipeForm.ingredientId}
                      onChange={(event) =>
                        setRecipeForm({ ...recipeForm, ingredientId: event.target.value })
                      }
                      required
                    >
                      <option value="">Pilih bahan</option>
                      {state.ingredients.map((ingredient) => (
                        <option key={ingredient.id} value={ingredient.id}>
                          {ingredient.name} ({ingredient.unit})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Takaran per cup">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      step="0.01"
                      value={recipeForm.qty}
                      onChange={(event) => setRecipeForm({ ...recipeForm, qty: event.target.value })}
                      placeholder="Contoh: 18"
                      required
                    />
                  </Field>
                  <button className="inline-flex w-fit items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800">
                    <Plus size={16} />
                    Tambah ke resep
                  </button>
                </form>
              </div>
            </Panel>

            <Panel
              title={`Resep ${selectedProduct?.name || ""}`}
              description="Biaya bahan dihitung otomatis dari harga rata-rata master bahan."
            >
              {selectedRecipeLines.length === 0 ? (
                <EmptyState title="Resep belum dibuat" description="Tambahkan bahan agar HPP dan stok bisa dihitung." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Bahan</th>
                        <th className="py-2 pr-4">Takaran</th>
                        <th className="py-2 pr-4">Biaya</th>
                        <th className="py-2">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedRecipeLines.map((line) => {
                        const ingredient = getIngredient(state, line.ingredientId);
                        const cost = toNumber(line.qty) * toNumber(ingredient?.avgCost);
                        return (
                          <tr key={line.id}>
                            <td className="py-3 pr-4 font-medium text-slate-900">
                              {ingredient?.name || "Bahan tidak ditemukan"}
                            </td>
                            <td className="py-3 pr-4">
                              {qty(line.qty)} {ingredient?.unit}
                            </td>
                            <td className="py-3 pr-4">{currency(cost)}</td>
                            <td className="py-3">
                              <button
                                type="button"
                                onClick={() => deleteRecipeLine(line.id)}
                                className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:text-rose-700"
                                aria-label="Hapus bahan dari resep"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        ) : null}

        {activeTab === "purchases" ? (
          <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
            <Panel title="Input Pembelian" description="Pembelian menambah stok dan memperbarui harga rata-rata.">
              <form className="grid gap-4" onSubmit={handlePurchaseSubmit}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tanggal">
                    <input
                      className={inputClass()}
                      type="date"
                      value={purchaseForm.date}
                      onChange={(event) =>
                        setPurchaseForm({ ...purchaseForm, date: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Supplier">
                    <input
                      className={inputClass()}
                      value={purchaseForm.supplier}
                      onChange={(event) =>
                        setPurchaseForm({ ...purchaseForm, supplier: event.target.value })
                      }
                      placeholder="Nama supplier"
                    />
                  </Field>
                </div>
                <Field label="Bahan baku">
                  <select
                    className={inputClass()}
                    value={purchaseForm.ingredientId}
                    onChange={(event) =>
                      setPurchaseForm({ ...purchaseForm, ingredientId: event.target.value })
                    }
                    required
                  >
                    <option value="">Pilih bahan</option>
                    {state.ingredients.map((ingredient) => (
                      <option key={ingredient.id} value={ingredient.id}>
                        {ingredient.name} ({ingredient.unit})
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Jumlah beli">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      step="0.01"
                      value={purchaseForm.qty}
                      onChange={(event) =>
                        setPurchaseForm({ ...purchaseForm, qty: event.target.value })
                      }
                      required
                    />
                  </Field>
                  <Field label="Harga per satuan">
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      step="0.01"
                      value={purchaseForm.unitCost}
                      onChange={(event) =>
                        setPurchaseForm({ ...purchaseForm, unitCost: event.target.value })
                      }
                      required
                    />
                  </Field>
                </div>
                <button className="inline-flex w-fit items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800">
                  <PackagePlus size={16} />
                  Simpan pembelian
                </button>
              </form>
            </Panel>

            <Panel title="Riwayat Pembelian" description="Catatan pembelian bahan baku terakhir.">
              {state.purchases.length === 0 ? (
                <EmptyState title="Belum ada pembelian" description="Pembelian bahan akan tercatat di sini." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Tanggal</th>
                        <th className="py-2 pr-4">Bahan</th>
                        <th className="py-2 pr-4">Jumlah</th>
                        <th className="py-2 pr-4">Harga</th>
                        <th className="py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {state.purchases.map((purchase) => {
                        const ingredient = getIngredient(state, purchase.ingredientId);
                        return (
                          <tr key={purchase.id}>
                            <td className="py-3 pr-4">{purchase.date}</td>
                            <td className="py-3 pr-4">
                              <p className="font-medium text-slate-900">{purchase.ingredientName}</p>
                              <p className="text-xs text-slate-500">{purchase.supplier}</p>
                            </td>
                            <td className="py-3 pr-4">
                              {qty(purchase.qty)} {ingredient?.unit || ""}
                            </td>
                            <td className="py-3 pr-4">{currency(purchase.unitCost)}</td>
                            <td className="py-3">{currency(purchase.total)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        ) : null}

        {activeTab === "sales" ? (
          <div className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
            <Panel title="Input Penjualan" description="Penjualan mengurangi stok berdasarkan resep produk.">
              <form className="grid gap-4" onSubmit={addCartItem}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tanggal">
                    <input
                      className={inputClass()}
                      type="date"
                      value={saleForm.date}
                      onChange={(event) => setSaleForm({ ...saleForm, date: event.target.value })}
                    />
                  </Field>
                  <Field label="Channel">
                    <select
                      className={inputClass()}
                      value={saleForm.channel}
                      onChange={(event) => setSaleForm({ ...saleForm, channel: event.target.value })}
                    >
                      <option>Dine In</option>
                      <option>Take Away</option>
                      <option>Online</option>
                      <option>Event</option>
                    </select>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Pelanggan">
                    <input
                      className={inputClass()}
                      value={saleForm.customer}
                      onChange={(event) => setSaleForm({ ...saleForm, customer: event.target.value })}
                    />
                  </Field>
                  <Field label="Pembayaran">
                    <select
                      className={inputClass()}
                      value={saleForm.payment}
                      onChange={(event) => setSaleForm({ ...saleForm, payment: event.target.value })}
                    >
                      <option>QRIS</option>
                      <option>Tunai</option>
                      <option>Debit</option>
                      <option>Transfer</option>
                    </select>
                  </Field>
                </div>
                <div className="rounded-lg border border-slate-200 p-4">
                  <div className="grid gap-4 sm:grid-cols-[1fr_0.45fr_0.65fr]">
                    <Field label="Produk">
                      <select
                        className={inputClass()}
                        value={cartForm.productId}
                        onChange={(event) => handleCartProductChange(event.target.value)}
                        required
                      >
                        <option value="">Pilih produk</option>
                        {productRows
                          .filter((product) => product.active)
                          .map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} - HPP {currency(product.hpp)}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Qty">
                      <input
                        className={inputClass()}
                        type="number"
                        min="1"
                        value={cartForm.qty}
                        onChange={(event) => setCartForm({ ...cartForm, qty: event.target.value })}
                        required
                      />
                    </Field>
                    <Field label="Harga jual">
                      <input
                        className={inputClass()}
                        type="number"
                        min="0"
                        value={cartForm.unitPrice}
                        onChange={(event) =>
                          setCartForm({ ...cartForm, unitPrice: event.target.value })
                        }
                        required
                      />
                    </Field>
                  </div>
                  <button className="mt-4 inline-flex items-center gap-2 rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-50">
                    <Plus size={16} />
                    Tambah ke keranjang
                  </button>
                </div>
              </form>

              {saleError ? (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {saleError}
                </div>
              ) : null}
            </Panel>

            <Panel
              title="Keranjang Penjualan"
              description="Cek omzet, HPP, dan laba sebelum transaksi disimpan."
              action={
                <button
                  type="button"
                  onClick={checkoutSale}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  disabled={cart.length === 0}
                >
                  <ShoppingCart size={16} />
                  Simpan transaksi
                </button>
              }
            >
              {cart.length === 0 ? (
                <EmptyState title="Keranjang kosong" description="Tambahkan produk dari form penjualan." />
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-2 pr-4">Produk</th>
                          <th className="py-2 pr-4">Qty</th>
                          <th className="py-2 pr-4">Omzet</th>
                          <th className="py-2 pr-4">HPP</th>
                          <th className="py-2 pr-4">Laba</th>
                          <th className="py-2">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {cart.map((item) => (
                          <tr key={item.id}>
                            <td className="py-3 pr-4 font-medium text-slate-900">{item.productName}</td>
                            <td className="py-3 pr-4">{qty(item.qty)}</td>
                            <td className="py-3 pr-4">{currency(item.subtotal)}</td>
                            <td className="py-3 pr-4">{currency(item.cogs)}</td>
                            <td className="py-3 pr-4 text-emerald-700">{currency(item.profit)}</td>
                            <td className="py-3">
                              <button
                                type="button"
                                onClick={() => removeCartItem(item.id)}
                                className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:text-rose-700"
                                aria-label={`Hapus ${item.productName}`}
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <p className="text-sm text-slate-500">Total omzet</p>
                      <p className="mt-1 text-xl font-semibold">{currency(cartTotals.revenue)}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <p className="text-sm text-slate-500">Total HPP</p>
                      <p className="mt-1 text-xl font-semibold">{currency(cartTotals.cogs)}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <p className="text-sm text-slate-500">Estimasi laba</p>
                      <p className="mt-1 text-xl font-semibold text-emerald-700">
                        {currency(cartTotals.profit)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          </div>
        ) : null}

        {activeTab === "reports" ? (
          <div className="space-y-6">
            <Panel title="Filter Laporan" description="Laporan omzet dan laba berdasarkan tanggal transaksi.">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Dari tanggal">
                  <input
                    className={inputClass()}
                    type="date"
                    value={reportFilters.start}
                    onChange={(event) =>
                      setReportFilters({ ...reportFilters, start: event.target.value })
                    }
                  />
                </Field>
                <Field label="Sampai tanggal">
                  <input
                    className={inputClass()}
                    type="date"
                    value={reportFilters.end}
                    onChange={(event) =>
                      setReportFilters({ ...reportFilters, end: event.target.value })
                    }
                  />
                </Field>
              </div>
            </Panel>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                title="Omzet periode"
                value={currency(reportTotals.revenue)}
                caption={`${reportTotals.transactions} transaksi`}
                icon={BarChart3}
              />
              <SummaryCard
                title="HPP periode"
                value={currency(reportTotals.cogs)}
                caption="Total biaya bahan terjual"
                icon={Boxes}
                tone="ink"
              />
              <SummaryCard
                title="Laba kotor"
                value={currency(reportTotals.profit)}
                caption={`Margin ${qty(reportTotals.revenue ? (reportTotals.profit / reportTotals.revenue) * 100 : 0)}%`}
                icon={CheckCircle2}
                tone="green"
              />
              <SummaryCard
                title="Rata-rata transaksi"
                value={currency(reportTotals.transactions ? reportTotals.revenue / reportTotals.transactions : 0)}
                caption="Berdasarkan omzet periode"
                icon={ShoppingCart}
                tone="mint"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
              <Panel title="Grafik Harian" description="Perbandingan omzet dan laba per tanggal.">
                {reportTotals.byDate.length === 0 ? (
                  <EmptyState title="Tidak ada data" description="Ubah filter tanggal atau input penjualan baru." />
                ) : (
                  <div className="space-y-4">
                    {reportTotals.byDate.map((day) => {
                      const maxRevenue = Math.max(...reportTotals.byDate.map((item) => item.revenue));
                      const revenueWidth = maxRevenue ? (day.revenue / maxRevenue) * 100 : 0;
                      const profitWidth = maxRevenue ? (day.profit / maxRevenue) * 100 : 0;

                      return (
                        <div key={day.date}>
                          <div className="mb-1 flex items-center justify-between text-sm">
                            <span className="font-medium text-slate-700">{day.date}</span>
                            <span className="text-slate-500">{currency(day.revenue)}</span>
                          </div>
                          <div className="space-y-1">
                            <div className="h-3 rounded-full bg-slate-100">
                              <div
                                className="h-3 rounded-full bg-teal-700"
                                style={{ width: `${revenueWidth}%` }}
                              />
                            </div>
                            <div className="h-2 rounded-full bg-slate-100">
                              <div
                                className="h-2 rounded-full bg-emerald-500"
                                style={{ width: `${profitWidth}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>

              <Panel title="Laba per Produk" description="Produk diurutkan berdasarkan omzet tertinggi.">
                {reportTotals.byProduct.length === 0 ? (
                  <EmptyState title="Belum ada produk terjual" description="Data akan muncul setelah penjualan tersimpan." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-2 pr-4">Produk</th>
                          <th className="py-2 pr-4">Qty</th>
                          <th className="py-2 pr-4">Omzet</th>
                          <th className="py-2 pr-4">HPP</th>
                          <th className="py-2">Laba</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {reportTotals.byProduct.map((item) => (
                          <tr key={item.productName}>
                            <td className="py-3 pr-4 font-medium text-slate-900">{item.productName}</td>
                            <td className="py-3 pr-4">{qty(item.qty)}</td>
                            <td className="py-3 pr-4">{currency(item.revenue)}</td>
                            <td className="py-3 pr-4">{currency(item.cogs)}</td>
                            <td className="py-3 text-emerald-700">{currency(item.profit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>

            <Panel title="Detail Transaksi" description="Riwayat penjualan dalam periode laporan.">
              {filteredSales.length === 0 ? (
                <EmptyState title="Tidak ada transaksi" description="Belum ada penjualan pada periode ini." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Tanggal</th>
                        <th className="py-2 pr-4">Pelanggan</th>
                        <th className="py-2 pr-4">Channel</th>
                        <th className="py-2 pr-4">Produk</th>
                        <th className="py-2 pr-4">Omzet</th>
                        <th className="py-2">Laba</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredSales.map((sale) => (
                        <tr key={sale.id}>
                          <td className="py-3 pr-4">{sale.date}</td>
                          <td className="py-3 pr-4">{sale.customer}</td>
                          <td className="py-3 pr-4">{sale.channel}</td>
                          <td className="py-3 pr-4">
                            {sale.items.map((item) => `${item.productName} x${item.qty}`).join(", ")}
                          </td>
                          <td className="py-3 pr-4">{currency(sale.totalRevenue)}</td>
                          <td className="py-3 text-emerald-700">{currency(sale.totalProfit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        ) : null}
      </main>
    </div>
  );
}

export default App;
