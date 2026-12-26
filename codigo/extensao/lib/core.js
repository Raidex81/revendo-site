// Revendo – shared logic (storage, money math, limits, i18n).
// Everything stays in chrome.storage.local on the user's own browser.

const REVENDO = (() => {
  const FREE_ITEM_LIMIT = 15;
  const FREE_TEMPLATE_LIMIT = 3;

  // Filled in when the licence backend goes live. Empty = Pro cannot be activated yet.
  const LICENSE_API = "https://hblndwtdksnxlzlhiqir.supabase.co/functions/v1/revendo-license";
  const RECHECK_DAYS = 7;
  const BUY_URL = "https://buy.stripe.com/cNi9AT7wf9IS8XH3PMcs800";

  const DEFAULT_TEMPLATES = [
    { id: "t1", title: "Ainda disponível", text: "Olá! Sim, o artigo ainda está disponível. Se tiver alguma dúvida, diga 🙂" },
    { id: "t2", title: "Desconto em lote", text: "Olá! Se levar mais de um artigo faço desconto no conjunto. Diga-me quais lhe interessam." },
    { id: "t3", title: "Obrigado pela compra", text: "Obrigado pela compra! Envio nos próximos dias úteis. Boas compras!" }
  ];

  const STRINGS = {
    pt: {
      items: "Artigos", replies: "Respostas", summary: "Resumo", pro: "Pro",
      name: "Nome do artigo", cost: "Custo de compra (€)", price: "Preço anunciado (€)",
      extra: "Outros custos (€)", costShort: "Custo €", priceShort: "Preço €", extraShort: "Extras €", add: "Adicionar", forSale: "À venda", sold: "Vendido",
      markSold: "Marcar vendido", soldPrice: "Vendido por (€)", remove: "Apagar",
      profit: "Lucro", expected: "Lucro previsto", empty: "Ainda sem artigos. Adicione aqui ou use o botão Revendo na página de um artigo do Vinted.",
      limitItems: "A versão gratuita guarda até {n} artigos. Passe a Pro para ilimitados.",
      limitTemplates: "A versão gratuita guarda até {n} respostas. Passe a Pro para ilimitadas.",
      title: "Título", text: "Texto", copy: "Copiar", copied: "Copiado!", save: "Guardar",
      thisMonth: "Este mês", soldCount: "Vendidos", revenue: "Faturação", totalProfit: "Lucro",
      stock: "Em stock", stockCost: "Investido em stock", avgMargin: "Margem média",
      allTime: "Desde sempre", exportCsv: "Exportar CSV (Pro)",
      proTitle: "Revendo Pro", proText: "Artigos e respostas ilimitados e exportação CSV. Pagamento único.",
      licenseKey: "Chave de licença", activate: "Ativar", buy: "Comprar Pro",
      proActive: "Pro ativo. Obrigado!", proSoon: "A compra do Pro abre em breve.",
      invalidKey: "Chave inválida.", checking: "A verificar…",
      privacy: "Os seus dados ficam só neste browser. O Revendo não automatiza nada no Vinted."
    },
    es: {
      items: "Artículos", replies: "Respuestas", summary: "Resumen", pro: "Pro",
      name: "Nombre del artículo", cost: "Coste de compra (€)", price: "Precio anunciado (€)",
      extra: "Otros costes (€)", costShort: "Coste €", priceShort: "Precio €", extraShort: "Extras €", add: "Añadir", forSale: "En venta", sold: "Vendido",
      markSold: "Marcar vendido", soldPrice: "Vendido por (€)", remove: "Borrar",
      profit: "Beneficio", expected: "Beneficio previsto", empty: "Aún no hay artículos. Añádelos aquí o usa el botón Revendo en la página de un artículo de Vinted.",
      limitItems: "La versión gratuita guarda hasta {n} artículos. Pásate a Pro para ilimitados.",
      limitTemplates: "La versión gratuita guarda hasta {n} respuestas. Pásate a Pro para ilimitadas.",
      title: "Título", text: "Texto", copy: "Copiar", copied: "¡Copiado!", save: "Guardar",
      thisMonth: "Este mes", soldCount: "Vendidos", revenue: "Facturación", totalProfit: "Beneficio",
      stock: "En stock", stockCost: "Invertido en stock", avgMargin: "Margen medio",
      allTime: "Desde siempre", exportCsv: "Exportar CSV (Pro)",
      proTitle: "Revendo Pro", proText: "Artículos y respuestas ilimitados y exportación CSV. Pago único.",
      licenseKey: "Clave de licencia", activate: "Activar", buy: "Comprar Pro",
      proActive: "Pro activo. ¡Gracias!", proSoon: "La compra de Pro abre pronto.",
      invalidKey: "Clave no válida.", checking: "Comprobando…",
      privacy: "Tus datos se quedan solo en este navegador. Revendo no automatiza nada en Vinted."
    },
    en: {
      items: "Items", replies: "Replies", summary: "Summary", pro: "Pro",
      name: "Item name", cost: "Purchase cost (€)", price: "Listed price (€)",
      extra: "Other costs (€)", costShort: "Cost €", priceShort: "Price €", extraShort: "Extras €", add: "Add", forSale: "For sale", sold: "Sold",
      markSold: "Mark sold", soldPrice: "Sold for (€)", remove: "Delete",
      profit: "Profit", expected: "Expected profit", empty: "No items yet. Add one here or use the Revendo button on a Vinted item page.",
      limitItems: "The free version keeps up to {n} items. Go Pro for unlimited.",
      limitTemplates: "The free version keeps up to {n} replies. Go Pro for unlimited.",
      title: "Title", text: "Text", copy: "Copy", copied: "Copied!", save: "Save",
      thisMonth: "This month", soldCount: "Sold", revenue: "Revenue", totalProfit: "Profit",
      stock: "In stock", stockCost: "Invested in stock", avgMargin: "Average margin",
      allTime: "All time", exportCsv: "Export CSV (Pro)",
      proTitle: "Revendo Pro", proText: "Unlimited items and replies plus CSV export. One-time payment.",
      licenseKey: "Licence key", activate: "Activate", buy: "Buy Pro",
      proActive: "Pro active. Thank you!", proSoon: "Pro purchase opens soon.",
      invalidKey: "Invalid key.", checking: "Checking…",
      privacy: "Your data stays in this browser only. Revendo automates nothing on Vinted."
    }
  };

  function lang() {
    const l = (navigator.language || "pt").slice(0, 2).toLowerCase();
    return STRINGS[l] ? l : (l === "ca" || l === "gl" ? "es" : "en");
  }
  function t(key, vars) {
    let s = (STRINGS[lang()] || STRINGS.en)[key] || STRINGS.en[key] || key;
    if (vars) for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
    return s;
  }

  // Money is stored in integer cents to avoid floating-point errors.
  function toCents(value) {
    if (value === null || value === undefined || value === "") return 0;
    const n = Number(String(value).replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
  }
  function fmt(cents) {
    const locale = lang() === "en" ? "en-IE" : lang() === "es" ? "es-ES" : "pt-PT";
    return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format((cents || 0) / 100);
  }

  function pct(n) {
    const locale = lang() === "en" ? "en-IE" : lang() === "es" ? "es-ES" : "pt-PT";
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n || 0) + "%";
  }

  function itemProfit(item) {
    const revenue = item.status === "sold" ? item.soldCents : item.priceCents;
    return (revenue || 0) - (item.costCents || 0) - (item.extraCents || 0);
  }

  function summarize(items, now = new Date()) {
    const ym = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    const sold = items.filter(i => i.status === "sold");
    const month = sold.filter(i => (i.soldAt || "").slice(0, 7) === ym);
    const stock = items.filter(i => i.status !== "sold");
    const sum = (arr, f) => arr.reduce((a, i) => a + f(i), 0);
    const marginOf = arr => {
      const rev = sum(arr, i => i.soldCents || 0);
      return rev > 0 ? Math.round((sum(arr, itemProfit) / rev) * 1000) / 10 : 0;
    };
    return {
      month: { count: month.length, revenue: sum(month, i => i.soldCents || 0), profit: sum(month, itemProfit) },
      all: { count: sold.length, revenue: sum(sold, i => i.soldCents || 0), profit: sum(sold, itemProfit), margin: marginOf(sold) },
      stock: { count: stock.length, cost: sum(stock, i => (i.costCents || 0) + (i.extraCents || 0)) }
    };
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  const store = {
    async get() {
      const d = await chrome.storage.local.get(["items", "templates", "license"]);
      return {
        items: Array.isArray(d.items) ? d.items : [],
        templates: Array.isArray(d.templates) ? d.templates : DEFAULT_TEMPLATES.slice(),
        license: d.license || { pro: false }
      };
    },
    async set(patch) { await chrome.storage.local.set(patch); }
  };

  async function addItem(data) {
    const { items, license } = await store.get();
    if (!license.pro && items.length >= FREE_ITEM_LIMIT) {
      return { ok: false, reason: "limit" };
    }
    if (data.url && items.some(i => i.url && i.url === data.url)) {
      return { ok: false, reason: "duplicate" };
    }
    const item = {
      id: uid(),
      name: String(data.name || "").slice(0, 140).trim() || "—",
      url: data.url || "",
      costCents: data.costCents || 0,
      priceCents: data.priceCents || 0,
      extraCents: data.extraCents || 0,
      status: "forsale",
      soldCents: 0,
      soldAt: "",
      createdAt: new Date().toISOString()
    };
    items.unshift(item);
    await store.set({ items });
    return { ok: true, item };
  }

  function toCsv(items) {
    const esc = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const head = ["name", "status", "cost", "listed", "other_costs", "sold_for", "sold_at", "profit", "url"];
    const rows = items.map(i => [
      i.name, i.status, i.costCents / 100, i.priceCents / 100, i.extraCents / 100,
      i.soldCents / 100, i.soldAt, itemProfit(i) / 100, i.url
    ].map(esc).join(";"));
    return [head.join(";")].concat(rows).join("\r\n");
  }

  async function verifyLicense(key) {
    if (!LICENSE_API) return { ok: false, reason: "unavailable" };
    try {
      const res = await fetch(LICENSE_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: String(key).trim().toUpperCase() })
      });
      const data = await res.json();
      return data && data.valid ? { ok: true } : { ok: false, reason: "invalid" };
    } catch (e) {
      return { ok: false, reason: "network" };
    }
  }

  // Re-checks an active licence once a week so refunded/revoked keys stop working.
  // A network failure never removes Pro (the user may simply be offline).
  async function recheckLicense() {
    const { license } = await store.get();
    if (!license.pro || !license.key) return license;
    const last = Date.parse(license.checkedAt || 0) || 0;
    if (Date.now() - last < RECHECK_DAYS * 86400000) return license;
    const res = await verifyLicense(license.key);
    if (res.ok) {
      license.checkedAt = new Date().toISOString();
      await store.set({ license });
    } else if (res.reason === "invalid") {
      await store.set({ license: { pro: false } });
      return { pro: false };
    }
    return license;
  }

  return {
    FREE_ITEM_LIMIT, FREE_TEMPLATE_LIMIT, LICENSE_API, BUY_URL,
    t, toCents, fmt, pct, itemProfit, summarize, uid, store, addItem, toCsv, verifyLicense, recheckLicense
  };
})();

if (typeof module !== "undefined") module.exports = REVENDO;
