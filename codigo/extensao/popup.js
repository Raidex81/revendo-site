// Revendo popup. All DOM text is set with textContent (never innerHTML) so user data can't inject code.
const R = REVENDO;
const $ = id => document.getElementById(id);

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of children) if (c) n.appendChild(c);
  return n;
}

function showMsg(id, text) {
  const m = $(id);
  m.textContent = text;
  m.classList.toggle("hidden", !text);
}

function applyI18n() {
  document.querySelectorAll("[data-i18n]").forEach(n => { n.textContent = R.t(n.dataset.i18n); });
  $("fName").placeholder = R.t("name");
  $("fCost").placeholder = R.t("costShort");
  $("fPrice").placeholder = R.t("priceShort");
  $("fExtra").placeholder = R.t("extraShort");
  $("fCost").title = R.t("cost");
  $("fPrice").title = R.t("price");
  $("fExtra").title = R.t("extra");
  $("tTitle").placeholder = R.t("title");
  $("tText").placeholder = R.t("text");
  $("licenseInput").placeholder = R.t("licenseKey");
}

function profitSpan(cents) {
  return el("span", { class: cents >= 0 ? "pos" : "neg", text: R.fmt(cents) });
}

// ---------- Items ----------
async function renderItems() {
  const { items } = await R.store.get();
  const list = $("itemList");
  list.replaceChildren();
  if (!items.length) {
    list.appendChild(el("li", { class: "empty", text: R.t("empty") }));
    return;
  }
  for (const item of items) {
    const sold = item.status === "sold";
    const nameNode = item.url && /^https:\/\/www\.vinted\./.test(item.url)
      ? el("a", { href: item.url, target: "_blank", rel: "noopener", text: item.name })
      : document.createTextNode(item.name);
    const li = el("li", {}, [
      el("div", { class: "top" }, [
        el("div", { class: "name" }, [nameNode]),
        el("span", { class: "tag" + (sold ? " sold" : ""), text: sold ? R.t("sold") : R.t("forSale") })
      ]),
      el("div", { class: "meta" }, [
        document.createTextNode(
          `${R.t("cost").replace(" (€)", "")}: ${R.fmt(item.costCents)} · ` +
          (sold ? `${R.t("soldPrice").replace(" (€)", "")}: ${R.fmt(item.soldCents)}` : `${R.t("price").replace(" (€)", "")}: ${R.fmt(item.priceCents)}`) +
          ` · ${sold ? R.t("profit") : R.t("expected")}: `
        ),
        profitSpan(R.itemProfit(item))
      ])
    ]);

    const actions = el("div", { class: "actions" });
    if (!sold) {
      actions.appendChild(el("button", { text: R.t("markSold"), onclick: () => showSoldRow(li, item) }));
    }
    actions.appendChild(el("button", { text: R.t("remove"), onclick: () => removeItem(item.id) }));
    li.appendChild(actions);
    list.appendChild(li);
  }
}

function showSoldRow(li, item) {
  if (li.querySelector(".soldrow")) return;
  const input = el("input", { inputmode: "decimal", placeholder: R.t("soldPrice") });
  input.value = item.priceCents ? (item.priceCents / 100).toString() : "";
  const btn = el("button", {
    text: R.t("save"),
    onclick: async () => {
      const { items } = await R.store.get();
      const it = items.find(i => i.id === item.id);
      if (!it) return;
      it.status = "sold";
      it.soldCents = R.toCents(input.value);
      it.soldAt = new Date().toISOString();
      await R.store.set({ items });
      renderItems();
    }
  });
  li.appendChild(el("div", { class: "soldrow" }, [input, btn]));
  input.focus();
}

async function removeItem(id) {
  const { items } = await R.store.get();
  await R.store.set({ items: items.filter(i => i.id !== id) });
  renderItems();
}

$("addForm").addEventListener("submit", async e => {
  e.preventDefault();
  const res = await R.addItem({
    name: $("fName").value,
    costCents: R.toCents($("fCost").value),
    priceCents: R.toCents($("fPrice").value),
    extraCents: R.toCents($("fExtra").value)
  });
  if (!res.ok) {
    showMsg("itemMsg", res.reason === "limit" ? R.t("limitItems", { n: R.FREE_ITEM_LIMIT }) : "");
    return;
  }
  showMsg("itemMsg", "");
  e.target.reset();
  renderItems();
});

// ---------- Reply templates ----------
async function renderTemplates() {
  const { templates } = await R.store.get();
  const list = $("tplList");
  list.replaceChildren();
  for (const tpl of templates) {
    const copyBtn = el("button", { text: R.t("copy") });
    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(tpl.text);
      copyBtn.textContent = R.t("copied");
      setTimeout(() => { copyBtn.textContent = R.t("copy"); }, 1200);
    });
    list.appendChild(el("li", {}, [
      el("div", { class: "name", text: tpl.title }),
      el("div", { class: "meta", text: tpl.text }),
      el("div", { class: "actions" }, [
        copyBtn,
        el("button", { text: R.t("remove"), onclick: () => removeTemplate(tpl.id) })
      ])
    ]));
  }
}

async function removeTemplate(id) {
  const { templates } = await R.store.get();
  await R.store.set({ templates: templates.filter(t => t.id !== id) });
  renderTemplates();
}

$("tplForm").addEventListener("submit", async e => {
  e.preventDefault();
  const { templates, license } = await R.store.get();
  if (!license.pro && templates.length >= R.FREE_TEMPLATE_LIMIT) {
    showMsg("tplMsg", R.t("limitTemplates", { n: R.FREE_TEMPLATE_LIMIT }));
    return;
  }
  templates.push({ id: R.uid(), title: $("tTitle").value.trim(), text: $("tText").value.trim() });
  await R.store.set({ templates });
  showMsg("tplMsg", "");
  e.target.reset();
  renderTemplates();
});

// ---------- Summary ----------
async function renderSummary() {
  const { items, license } = await R.store.get();
  const s = R.summarize(items);
  $("sMonthCount").textContent = String(s.month.count);
  $("sMonthRevenue").textContent = R.fmt(s.month.revenue);
  $("sMonthProfit").textContent = R.fmt(s.month.profit);
  $("sAllProfit").textContent = R.fmt(s.all.profit);
  $("sAllMargin").textContent = R.pct(s.all.margin);
  $("sStock").textContent = R.fmt(s.stock.cost);
  $("exportBtn").disabled = !license.pro;
}

$("exportBtn").addEventListener("click", async () => {
  const { items, license } = await R.store.get();
  if (!license.pro) return;
  const blob = new Blob(["\ufeff" + R.toCsv(items)], { type: "text/csv;charset=utf-8" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "revendo.csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// ---------- Pro ----------
async function renderPro() {
  const { license } = await R.store.get();
  $("proBadge").classList.toggle("hidden", !license.pro);
  showMsg("proMsg", license.pro ? R.t("proActive") : "");
}

$("buyBtn").addEventListener("click", () => {
  if (R.BUY_URL) chrome.tabs.create({ url: R.BUY_URL });
  else showMsg("proMsg", R.t("proSoon"));
});

$("activateBtn").addEventListener("click", async () => {
  const key = $("licenseInput").value.trim();
  if (!key) return;
  showMsg("proMsg", R.t("checking"));
  const res = await R.verifyLicense(key);
  if (res.ok) {
    await R.store.set({ license: { pro: true, key, checkedAt: new Date().toISOString() } });
    renderPro();
    renderSummary();
  } else {
    showMsg("proMsg", res.reason === "unavailable" ? R.t("proSoon") : R.t("invalidKey"));
  }
});

// ---------- Tabs ----------
document.querySelectorAll("nav button").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("active", b === btn));
    document.querySelectorAll("main section").forEach(s => s.classList.toggle("hidden", s.id !== "tab-" + btn.dataset.tab));
    if (btn.dataset.tab === "summary") renderSummary();
  });
});

applyI18n();
renderItems();
renderTemplates();
R.recheckLicense().finally(renderPro);
