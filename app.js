// fendermoney - simple local-first money tracker

(function () {
  const STORAGE_KEY = "fendermoney:data";
  const SCHEMA_VERSION = 2;

  /** @typedef {{ id:string, date:string, type:'income'|'expense', category:string, description:string, amount:number }} Transaction */

  /** @type {{ version:number, transactions: Transaction[], savings: { target:number, saved:number } }} */
  let state = { version: SCHEMA_VERSION, transactions: [], savings: { target: 0, saved: 0 } };

  const el = {
    year: document.getElementById("year"),
    balanceValue: document.getElementById("balanceValue"),
    incomeValue: document.getElementById("incomeValue"),
    expenseValue: document.getElementById("expenseValue"),
    form: document.getElementById("transactionForm"),
    date: document.getElementById("date"),
    type: document.getElementById("type"),
    category: document.getElementById("category"),
    description: document.getElementById("description"),
    amount: document.getElementById("amount"),
    editId: document.getElementById("editId"),
    tbody: document.getElementById("transactionTbody"),
    search: document.getElementById("search"),
    filterType: document.getElementById("filterType"),
    sortBy: document.getElementById("sortBy"),
    exportBtn: document.getElementById("exportBtn"),
    importFile: document.getElementById("importFile"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    chart: document.getElementById("categoryChart"),
    // savings
    savingsTarget: document.getElementById("savingsTarget"),
    savingsSetBtn: document.getElementById("savingsSetBtn"),
    savingsResetBtn: document.getElementById("savingsResetBtn"),
    savingsDepositAmount: document.getElementById("savingsDepositAmount"),
    savingsDepositBtn: document.getElementById("savingsDepositBtn"),
    savingsSavedValue: document.getElementById("savingsSavedValue"),
    savingsTargetValue: document.getElementById("savingsTargetValue"),
    savingsProgressBar: document.getElementById("savingsProgressBar"),
    savingsProgressText: document.getElementById("savingsProgressText"),
  };

  function formatCurrency(amount) {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
  }

  function uid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        // basic migration hook
        const version = parsed.version || 1;
        const transactions = parsed.transactions || [];
        const savings = parsed.savings || { target: 0, saved: 0 };
        state = { version: SCHEMA_VERSION, transactions, savings };
      }
    } catch (err) {
      console.error("Failed to load data", err);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save data", err);
    }
  }

  function computeSummary(transactions) {
    let income = 0;
    let expense = 0;
    for (const t of transactions) {
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, balance: income - expense };
  }

  function renderSummary() {
    const { income, expense, balance } = computeSummary(state.transactions);
    el.incomeValue.textContent = formatCurrency(income);
    el.expenseValue.textContent = formatCurrency(expense);
    el.balanceValue.textContent = formatCurrency(balance);
  }

  function renderSavings() {
    const target = Math.max(0, Number(state.savings.target) || 0);
    const saved = Math.max(0, Number(state.savings.saved) || 0);
    el.savingsSavedValue.textContent = formatCurrency(saved);
    el.savingsTargetValue.textContent = formatCurrency(target);
    const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    el.savingsProgressBar.style.width = pct + "%";
    el.savingsProgressText.textContent = pct + "%";
    el.savingsProgressBar.setAttribute("aria-valuenow", String(pct));
  }

  function normalizeNumber(str) {
    const n = Number(String(str).replace(/,/g, "."));
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }

  function getFilters() {
    return {
      q: (el.search.value || "").toLowerCase().trim(),
      type: el.filterType.value,
      sort: el.sortBy.value,
    };
  }

  function applyFilters(list) {
    const { q, type, sort } = getFilters();
    let result = list;
    if (q) {
      result = result.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      );
    }
    if (type !== "all") {
      result = result.filter((t) => t.type === type);
    }
    const sorters = {
      date_desc: (a, b) => b.date.localeCompare(a.date),
      date_asc: (a, b) => a.date.localeCompare(b.date),
      amount_desc: (a, b) => b.amount - a.amount,
      amount_asc: (a, b) => a.amount - b.amount,
    };
    return result.slice().sort(sorters[sort] || sorters.date_desc);
  }

  function renderTable() {
    const list = applyFilters(state.transactions);
    el.tbody.innerHTML = "";
    for (const t of list) {
      const tr = document.createElement("tr");
      tr.className = (t.type === "income" ? "row-income" : "row-expense") + " row-appear";
      tr.innerHTML = `
        <td>${t.date}</td>
        <td>${t.type === "income" ? "Pemasukan" : "Pengeluaran"}</td>
        <td>${escapeHtml(t.category)}</td>
        <td>${escapeHtml(t.description || "-")}</td>
        <td class="text-right">${formatCurrency(t.amount)}</td>
        <td>
          <div class="action-cell">
            <button class="action-link" data-action="edit" data-id="${t.id}">Edit</button>
            <button class="action-link" data-action="delete" data-id="${t.id}">Hapus</button>
          </div>
        </td>`;
      el.tbody.appendChild(tr);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"] /g, function (c) {
      const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", " ": "&nbsp;" };
      return map[c] || c;
    }).replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function upsertTransaction(payload) {
    const existingIndex = state.transactions.findIndex((t) => t.id === payload.id);
    if (existingIndex >= 0) {
      state.transactions[existingIndex] = payload;
    } else {
      state.transactions.push(payload);
    }
    save();
    render();
  }

  function deleteTransaction(id) {
    state.transactions = state.transactions.filter((t) => t.id !== id);
    save();
    render();
  }

  function clearAll() {
    if (!confirm("Hapus semua data? Tindakan ini tidak bisa dibatalkan.")) return;
    state = { version: SCHEMA_VERSION, transactions: [], savings: { target: 0, saved: 0 } };
    save();
    render();
  }

  function handleSubmit(e) {
    e.preventDefault();
    const id = el.editId.value || uid();
    const payload = {
      id,
      date: el.date.value || new Date().toISOString().slice(0, 10),
      type: el.type.value === "expense" ? "expense" : "income",
      category: (el.category.value || "Umum").trim() || "Umum",
      description: (el.description.value || "").trim(),
      amount: normalizeNumber(el.amount.value),
    };
    if (!payload.amount) {
      alert("Jumlah harus lebih dari 0");
      return;
    }
    upsertTransaction(payload);
    el.form.reset();
    el.editId.value = "";
  }

  function handleActionClick(e) {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.getAttribute("data-id");
    const action = btn.getAttribute("data-action");
    if (action === "edit") {
      const t = state.transactions.find((x) => x.id === id);
      if (!t) return;
      el.editId.value = t.id;
      el.date.value = t.date;
      el.type.value = t.type;
      el.category.value = t.category;
      el.description.value = t.description;
      el.amount.value = String(t.amount);
      el.date.focus();
    } else if (action === "delete") {
      if (confirm("Hapus transaksi ini?")) deleteTransaction(id);
    }
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fendermoney-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const next = JSON.parse(String(reader.result || "{}"));
        if (!next || typeof next !== "object" || !Array.isArray(next.transactions)) {
          alert("Format file tidak valid.");
          return;
        }
        const savings = sanitizeSavings(next.savings);
        state = { version: SCHEMA_VERSION, transactions: sanitizeTransactions(next.transactions), savings };
        save();
        render();
      } catch (err) {
        alert("Gagal mengimpor data.");
      }
    };
    reader.readAsText(file);
  }

  function sanitizeTransactions(list) {
    const result = [];
    for (const raw of list) {
      const t = {
        id: String(raw.id || uid()),
        date: String(raw.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        type: raw.type === "expense" ? "expense" : "income",
        category: String(raw.category || "Umum").slice(0, 60),
        description: String(raw.description || "").slice(0, 200),
        amount: Math.max(0, Number(raw.amount) || 0),
      };
      result.push(t);
    }
    return result;
  }

  function sanitizeSavings(obj) {
    const o = obj && typeof obj === "object" ? obj : {};
    return {
      target: Math.max(0, Number(o.target) || 0),
      saved: Math.max(0, Number(o.saved) || 0),
    };
  }

  function drawCategoryChart() {
    const ctx = el.chart.getContext("2d");
    const width = el.chart.width;
    const height = el.chart.height;
    ctx.clearRect(0, 0, width, height);

    const expenses = state.transactions.filter((t) => t.type === "expense");
    const byCategory = new Map();
    for (const t of expenses) {
      byCategory.set(t.category, (byCategory.get(t.category) || 0) + t.amount);
    }
    const entries = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]);
    const labels = entries.map((e) => e[0]);
    const values = entries.map((e) => e[1]);

    if (values.length === 0) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "16px Inter, system-ui, sans-serif";
      ctx.fillText("Belum ada pengeluaran", 20, 40);
      return;
    }

    const padding = { top: 20, right: 20, bottom: 40, left: 60 };
    const plotW = width - padding.left - padding.right;
    const plotH = height - padding.top - padding.bottom;
    const maxVal = Math.max(...values) || 1;
    const barW = Math.max(12, Math.min(60, plotW / values.length - 10));
    const gap = Math.max(6, (plotW - barW * values.length) / Math.max(1, values.length - 1));

    // axes
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top);
    ctx.lineTo(padding.left, padding.top + plotH);
    ctx.lineTo(padding.left + plotW, padding.top + plotH);
    ctx.stroke();

    // bars
    for (let i = 0; i < values.length; i++) {
      const x = padding.left + i * (barW + gap);
      const h = Math.round((values[i] / maxVal) * plotH);
      const y = padding.top + plotH - h;
      const grd = ctx.createLinearGradient(0, y, 0, y + h);
      grd.addColorStop(0, "#f43f5e");
      grd.addColorStop(1, "#be123c");
      ctx.fillStyle = grd;
      ctx.fillRect(x, y, barW, h);

      // label value
      ctx.fillStyle = "#e5e7eb";
      ctx.font = "12px Inter, system-ui, sans-serif";
      const label = formatCurrency(values[i]).replace("Rp", "");
      ctx.fillText(label, x, y - 6);

      // category name
      ctx.fillStyle = "#94a3b8";
      const cat = labels[i].length > 10 ? labels[i].slice(0, 10) + "…" : labels[i];
      ctx.save();
      ctx.translate(x + barW / 2, padding.top + plotH + 14);
      ctx.rotate((-20 * Math.PI) / 180);
      ctx.textAlign = "center";
      ctx.fillText(cat, 0, 0);
      ctx.restore();
    }
  }

  function render() {
    renderSummary();
    renderTable();
    renderSavings();
    drawCategoryChart();
  }

  function setSavingsTarget() {
    const target = Math.max(0, normalizeNumber(el.savingsTarget.value));
    state.savings.target = target;
    save();
    renderSavings();
  }

  function resetSavings() {
    if (!confirm("Reset target dan saldo tabungan?")) return;
    state.savings = { target: 0, saved: 0 };
    el.savingsTarget.value = "";
    save();
    renderSavings();
  }

  function depositSavings() {
    const amount = Math.max(0, normalizeNumber(el.savingsDepositAmount.value));
    if (!amount) { alert("Masukkan nominal setoran yang valid"); return; }
    state.savings.saved = Math.max(0, (state.savings.saved || 0) + amount);
    el.savingsDepositAmount.value = "";
    save();
    renderSavings();
  }

  function init() {
    el.year.textContent = String(new Date().getFullYear());
    const today = new Date().toISOString().slice(0, 10);
    el.date.value = today;
    load();
    render();

    // events
    el.form.addEventListener("submit", handleSubmit);
    el.tbody.addEventListener("click", handleActionClick);
    el.search.addEventListener("input", render);
    el.filterType.addEventListener("change", render);
    el.sortBy.addEventListener("change", render);
    el.exportBtn.addEventListener("click", exportData);
    el.importFile.addEventListener("change", (e) => importData(e.target.files && e.target.files[0]));
    el.clearAllBtn.addEventListener("click", clearAll);
    // savings
    el.savingsSetBtn.addEventListener("click", setSavingsTarget);
    el.savingsResetBtn.addEventListener("click", resetSavings);
    el.savingsDepositBtn.addEventListener("click", depositSavings);

    // Reveal animations on appear
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      }
    }, { threshold: 0.15 });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
  }

  document.addEventListener("DOMContentLoaded", init);
})();


