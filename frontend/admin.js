const API = "http://127.0.0.1:5000";
const ADMIN_KEY_STORAGE = "smart_lab_admin_key";

const state = {
  users: [],
  items: [],
  transactions: [],
  selectedTransactionId: null
};

const adminAuthPanel = document.getElementById("adminAuthPanel");
const adminWorkspace = document.getElementById("adminWorkspace");
const adminAuthForm = document.getElementById("adminAuthForm");
const adminKeyInput = document.getElementById("adminKeyInput");
const adminAuthFeedback = document.getElementById("adminAuthFeedback");
const logoutBtn = document.getElementById("logoutBtn");

const adminFeedback = document.getElementById("adminFeedback");
const userAdminForm = document.getElementById("userAdminForm");
const itemAdminForm = document.getElementById("itemAdminForm");
const transactionAdminForm = document.getElementById("transactionAdminForm");
const alertAdminForm = document.getElementById("alertAdminForm");
const transactionUserSelect = document.getElementById("transactionUserSelect");
const transactionItemSelect = document.getElementById("transactionItemSelect");
const usersTable = document.getElementById("usersTable");
const itemsTable = document.getElementById("itemsTable");
const transactionsList = document.getElementById("transactionsList");
const userCountPill = document.getElementById("userCountPill");
const itemCountPill = document.getElementById("itemCountPill");
const transactionCountPill = document.getElementById("transactionCountPill");
const itemStatusInput = document.getElementById("itemStatusInput");
const transactionStatusSelect = document.getElementById("transactionStatusSelect");
const alertThresholdInput = document.getElementById("alertThresholdInput");

function getAdminKey() {
  return sessionStorage.getItem(ADMIN_KEY_STORAGE) || "";
}

function setAdminKey(value) {
  sessionStorage.setItem(ADMIN_KEY_STORAGE, value);
}

function clearAdminKey() {
  sessionStorage.removeItem(ADMIN_KEY_STORAGE);
}

function setAdminFeedback(message, isError = false) {
  adminFeedback.textContent = message;
  adminFeedback.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function setAuthFeedback(message, isError = false) {
  adminAuthFeedback.textContent = message;
  adminAuthFeedback.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function getAdminHeaders(extra = {}) {
  return {
    ...extra,
    "X-Admin-Key": getAdminKey()
  };
}

async function requestJson(path, options = {}) {
  const headers = getAdminHeaders(options.headers || {});
  const res = await fetch(API + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || data.message || "Request failed");
  }

  return data;
}

function showAdminWorkspace() {
  adminAuthPanel.classList.add("hidden");
  adminWorkspace.classList.remove("hidden");
}

function showAuthPanel() {
  adminWorkspace.classList.add("hidden");
  adminAuthPanel.classList.remove("hidden");
}

function renderUsers(users) {
  userCountPill.textContent = `${users.length} users`;
  usersTable.innerHTML = users.length
    ? users.map((user) => `
        <article class="data-row">
          <div class="data-row-header">
            <div class="data-main">${user.name}</div>
            <span class="status-pill">ID ${user.id}</span>
          </div>
          <div class="table-subtle"><strong>UID:</strong> ${user.rfid_uid}</div>
        </article>
      `).join("")
    : '<div class="empty-state">No users registered yet.</div>';
}

function renderItems(items) {
  itemCountPill.textContent = `${items.length} items`;
  itemsTable.innerHTML = items.length
    ? items.map((item) => `
        <article class="data-row">
          <div class="data-row-header">
            <div class="data-main">${item.name}</div>
            <span class="status-pill">${item.status}</span>
          </div>
          <div class="table-subtle"><strong>UID:</strong> ${item.rfid_uid}</div>
        </article>
      `).join("")
    : '<div class="empty-state">No items registered yet.</div>';
}

function renderTransactionOptions() {
  transactionUserSelect.innerHTML = state.users.length
    ? state.users.map((user) => `<option value="${user.id}">${user.name} · ${user.rfid_uid}</option>`).join("")
    : '<option value="">No users available</option>';

  transactionItemSelect.innerHTML = state.items.length
    ? state.items.map((item) => `<option value="${item.id}">${item.name} · ${item.status}</option>`).join("")
    : '<option value="">No items available</option>';

  transactionUserSelect.disabled = !state.users.length;
  transactionItemSelect.disabled = !state.items.length;
}

function renderTransactions(transactions) {
  transactionCountPill.textContent = `${transactions.length} records`;

  if (!transactions.length) {
    transactionsList.innerHTML = '<div class="empty-state">No transactions yet. Create one here or scan normally.</div>';
    return;
  }

  transactionsList.innerHTML = transactions.map((transaction) => {
    const badgeClass = transaction.status.toLowerCase() === "returned" ? "returned" : "borrowed";
    const nextStatus = transaction.status === "BORROWED" ? "RETURNED" : "BORROWED";
    const toggleLabel = transaction.status === "BORROWED" ? "Mark Returned" : "Reopen Borrow";
    const isSelected = state.selectedTransactionId === transaction.id;

    return `
      <article class="transaction-card ${isSelected ? "selected-card" : ""}" data-select-transaction="${transaction.id}">
        <div class="transaction-header">
          <div>
            <div class="transaction-title">${transaction.item_name}</div>
            <div class="transaction-note">Handled by ${transaction.user_name}</div>
          </div>
          <span class="transaction-badge ${badgeClass}">${transaction.status}</span>
        </div>
        <div class="transaction-meta">
          <div><strong>Transaction ID:</strong> ${transaction.id}</div>
          <div><strong>User UID:</strong> ${transaction.user_uid}</div>
          <div><strong>Item UID:</strong> ${transaction.item_uid}</div>
          <div><strong>Borrow Time:</strong> ${transaction.borrow_time}</div>
          <div><strong>Return Time:</strong> ${transaction.return_time || "Pending"}</div>
          <div><strong>Item State:</strong> ${transaction.status === "BORROWED" ? "OUT" : "IN"}</div>
        </div>
        <div class="transaction-actions">
          <button class="action-btn secondary" type="button" data-transaction-action="select" data-transaction-id="${transaction.id}">Select</button>
          <button class="action-btn ${transaction.status === "BORROWED" ? "success" : "secondary"}" type="button" data-transaction-action="toggle" data-transaction-id="${transaction.id}" data-next-status="${nextStatus}">${toggleLabel}</button>
          <button class="action-btn secondary" type="button" data-transaction-action="alert" data-transaction-id="${transaction.id}">Send Alert Now</button>
        </div>
      </article>
    `;
  }).join("");
}

async function loadUsers() {
  const data = await requestJson("/users");
  state.users = Array.isArray(data) ? data : [];
  renderUsers(state.users);
  renderTransactionOptions();
}

async function loadItems() {
  const data = await requestJson("/items");
  state.items = Array.isArray(data) ? data : [];
  renderItems(state.items);
  renderTransactionOptions();
}

async function loadTransactions() {
  const data = await requestJson("/transactions");
  state.transactions = Array.isArray(data) ? data : [];
  if (!state.transactions.some((transaction) => transaction.id === state.selectedTransactionId)) {
    state.selectedTransactionId = state.transactions[0]?.id || null;
  }
  renderTransactions(state.transactions);
}

async function loadAllData() {
  await Promise.all([loadUsers(), loadItems(), loadTransactions()]);
}

async function unlockAdmin(event) {
  event.preventDefault();
  const adminKey = adminKeyInput.value.trim();
  if (!adminKey) {
    setAuthFeedback("Admin key is required.", true);
    return;
  }

  setAdminKey(adminKey);
  try {
    await loadAllData();
    showAdminWorkspace();
    setAuthFeedback("Admin access granted.");
    setAdminFeedback("Admin tools ready.");
    adminKeyInput.value = "";
  } catch (error) {
    clearAdminKey();
    setAuthFeedback(error.message || "Unable to verify admin key", true);
  }
}

async function createUser(event) {
  event.preventDefault();
  const formData = new FormData(userAdminForm);

  try {
    const data = await requestJson("/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: String(formData.get("name") || "").trim(),
        uid: String(formData.get("uid") || "").trim()
      })
    });
    userAdminForm.reset();
    setAdminFeedback(data.message || "User created.");
    await Promise.all([loadUsers(), loadTransactions()]);
  } catch (error) {
    setAdminFeedback(error.message || "Unable to create user", true);
  }
}

async function createItem(event) {
  event.preventDefault();
  const formData = new FormData(itemAdminForm);

  try {
    const data = await requestJson("/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: String(formData.get("name") || "").trim(),
        uid: String(formData.get("uid") || "").trim(),
        status: String(formData.get("status") || "IN")
      })
    });
    itemAdminForm.reset();
    itemStatusInput.value = "IN";
    setAdminFeedback(data.message || "Item created.");
    await Promise.all([loadItems(), loadTransactions()]);
  } catch (error) {
    setAdminFeedback(error.message || "Unable to create item", true);
  }
}

async function createTransaction(event) {
  event.preventDefault();
  const formData = new FormData(transactionAdminForm);

  try {
    const data = await requestJson("/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: Number(formData.get("user_id")),
        item_id: Number(formData.get("item_id")),
        status: String(formData.get("status") || "BORROWED")
      })
    });
    transactionAdminForm.reset();
    transactionStatusSelect.value = "BORROWED";
    setAdminFeedback(data.message || "Transaction created.");
    await loadAllData();
  } catch (error) {
    setAdminFeedback(error.message || "Unable to create transaction", true);
  }
}

async function sendOverdueAlert(event) {
  event.preventDefault();
  const thresholdHours = Number(alertThresholdInput.value || 24);

  try {
    const data = await requestJson("/alerts/overdue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threshold_hours: thresholdHours })
    });
    setAdminFeedback(data.message || "Alert processed.");
  } catch (error) {
    setAdminFeedback(error.message || "Unable to send overdue alert", true);
  }
}

async function handleTransactionAction(event) {
  const button = event.target.closest("[data-transaction-action]");
  if (!button) {
    return;
  }

  const action = button.dataset.transactionAction;
  const transactionId = Number(button.dataset.transactionId);
  if (!transactionId) {
    return;
  }

  if (action === "select") {
    state.selectedTransactionId = transactionId;
    renderTransactions(state.transactions);
    setAdminFeedback(`Transaction ${transactionId} selected.`);
    return;
  }

  button.disabled = true;
  try {
    if (action === "toggle") {
      const data = await requestJson(`/transactions/${transactionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: button.dataset.nextStatus })
      });
      setAdminFeedback(data.message || "Transaction updated.");
      await loadAllData();
    }

    if (action === "alert") {
      const data = await requestJson(`/transactions/${transactionId}/alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      state.selectedTransactionId = transactionId;
      renderTransactions(state.transactions);
      setAdminFeedback(data.message || "Transaction alert sent.");
    }
  } catch (error) {
    setAdminFeedback(error.message || "Transaction action failed", true);
  } finally {
    button.disabled = false;
  }
}

function logoutAdmin() {
  clearAdminKey();
  showAuthPanel();
  setAuthFeedback("You have been logged out.");
}

adminAuthForm.addEventListener("submit", unlockAdmin);
userAdminForm.addEventListener("submit", createUser);
itemAdminForm.addEventListener("submit", createItem);
transactionAdminForm.addEventListener("submit", createTransaction);
alertAdminForm.addEventListener("submit", sendOverdueAlert);
transactionsList.addEventListener("click", handleTransactionAction);
logoutBtn.addEventListener("click", logoutAdmin);

if (getAdminKey()) {
  loadAllData()
    .then(() => {
      showAdminWorkspace();
      setAdminFeedback("Admin tools ready.");
    })
    .catch(() => {
      clearAdminKey();
      showAuthPanel();
    });
} else {
  showAuthPanel();
}
