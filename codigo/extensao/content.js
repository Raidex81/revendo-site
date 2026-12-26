// Revendo content script: adds one button on Vinted item pages that saves the item's
// title, price and link to the user's own tracker. It only READS the page; it never
// clicks, posts or changes anything on Vinted.
(() => {
  if (document.getElementById("revendo-save")) return;

  const LABELS = {
    pt: { save: "Guardar no Revendo", saved: "Guardado ✓", dup: "Já está no Revendo", limit: "Limite grátis atingido", err: "Não foi possível guardar" },
    es: { save: "Guardar en Revendo", saved: "Guardado ✓", dup: "Ya está en Revendo", limit: "Límite gratuito alcanzado", err: "No se pudo guardar" },
    en: { save: "Save to Revendo", saved: "Saved ✓", dup: "Already in Revendo", limit: "Free limit reached", err: "Couldn't save" }
  };
  const l = (navigator.language || "en").slice(0, 2);
  const L = LABELS[l] || LABELS.en;

  function meta(sel) {
    const n = document.querySelector(sel);
    return n ? (n.getAttribute("content") || "").trim() : "";
  }

  function readItem() {
    const name = meta('meta[property="og:title"]') || document.title.split("|")[0].trim();
    let price = meta('meta[property="product:price:amount"]') || meta('meta[itemprop="price"]');
    if (!price) {
      const n = document.querySelector('[itemprop="price"]');
      if (n) price = n.getAttribute("content") || n.textContent || "";
    }
    const url = location.origin + location.pathname;
    return { name, price, url };
  }

  function toCents(v) {
    const n = Number(String(v || "").replace(/[^\d.,]/g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
  }

  const btn = document.createElement("button");
  btn.id = "revendo-save";
  btn.type = "button";
  btn.textContent = "R · " + L.save;

  btn.addEventListener("click", async () => {
    try {
      const data = readItem();
      const d = await chrome.storage.local.get(["items", "license"]);
      const items = Array.isArray(d.items) ? d.items : [];
      const pro = !!(d.license && d.license.pro);
      if (items.some(i => i.url === data.url)) { btn.textContent = L.dup; return; }
      if (!pro && items.length >= 15) { btn.textContent = L.limit; return; }
      items.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        name: String(data.name || "—").slice(0, 140),
        url: data.url,
        costCents: 0,
        priceCents: toCents(data.price),
        extraCents: 0,
        status: "forsale",
        soldCents: 0,
        soldAt: "",
        createdAt: new Date().toISOString()
      });
      await chrome.storage.local.set({ items });
      btn.textContent = L.saved;
    } catch (e) {
      btn.textContent = L.err;
    }
  });

  document.body.appendChild(btn);
})();
