const API = "http://127.0.0.1:5000";

const state = {
  mode: null,
  users: [],
  items: [],
  transactions: []
};

const welcomeScreen = document.getElementById("welcomeScreen");
const dashboardScreen = document.getElementById("dashboardScreen");
const enterAppBtn = document.getElementById("enterAppBtn");
const backBtn = document.getElementById("backBtn");
const modeButtons = document.querySelectorAll(".mode-card");
const scannerForm = document.getElementById("scannerForm");
const scanInput = document.getElementById("scanInput");
const scanLabel = document.getElementById("scanLabel");
const submitScanBtn = document.getElementById("submitScanBtn");
const helperText = document.getElementById("helperText");
const scannerState = document.getElementById("scannerState");
const activeModeTitle = document.getElementById("activeModeTitle");
const feedbackMessage = document.getElementById("feedbackMessage");
const refreshBtn = document.getElementById("refreshBtn");
const logs = document.getElementById("logs");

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

function showScreen(screen) {
  const showWelcome = screen === "welcome";
  welcomeScreen.classList.toggle("active", showWelcome);
  dashboardScreen.classList.toggle("active", !showWelcome);

  if (!showWelcome && state.mode) {
    scanInput.focus();
  }
}

function setFeedback(message, isError = false) {
  feedbackMessage.textContent = message;
  scannerState.textContent = isError ? "Attention Needed" : scannerState.textContent;
  feedbackMessage.style.color = isError ? "var(--danger)" : "var(--text)";
}

function setAdminFeedback(message, isError = false) {
  adminFeedback.textContent = message;
  adminFeedback.style.color = isError ? "var(--danger)" : "var(--muted)";
}

async function requestJson(path, options = {}) {
  const res = await fetch(API + path, options);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || data.message || "Request failed");
  }

  return data;
}

async function syncScannerMode(mode) {
  try {
    await requestJson("/scanner_mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode })
    });
  } catch (error) {
    setFeedback(error.message || "Unable to connect to backend", true);
  }
}

function setMode(mode, { syncBackend = true } = {}) {
  state.mode = mode;

  if (syncBackend) {
    syncScannerMode(mode);
  }

  modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  const isUserMode = mode === "user";
  scanLabel.textContent = isUserMode ? "Ready to scan User ID" : "Ready to scan Item ID";
  scanInput.placeholder = isUserMode ? "Tap user RFID card or type user ID" : "Tap item RFID tag or type item ID";
  helperText.textContent = isUserMode
    ? "Frontend and ESP scanner are armed for user check-in. Press Enter after RFID input or manual entry."
    : "Frontend and ESP scanner are armed for item processing. Press Enter after RFID input or manual entry.";
  scannerState.textContent = isUserMode ? "Scanning User" : "Scanning Item";
  activeModeTitle.textContent = isUserMode ? "User Identification" : "Asset Identification";
  scanInput.disabled = false;
  submitScanBtn.disabled = false;
  submitScanBtn.textContent = isUserMode ? "Scan User" : "Scan Item";
  scanInput.value = "";
  scanInput.focus();
}

async function sendScan(value) {
  if (!state.mode) {
    setFeedback("Select a scan mode first.", true);
    return;
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    setFeedback("RFID value missing. Scan again or enter an ID.", true);
    return;
  }

  const endpoint = state.mode === "user" ? "/scan_user" : "/scan_item";
  const payload = state.mode === "user"
    ? { user_id: trimmedValue }
    : { item_id: trimmedValue };

  submitScanBtn.disabled = true;
  submitScanBtn.textContent = "Scanning...";

  try {
    const data = await requestJson(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    setFeedback(data.message || "Scan completed");
    scanInput.value = "";
    await loadAllData();
  } catch (error) {
    setFeedback(error.message || "Unable to connect to backend", true);
  } finally {
    submitScanBtn.disabled = false;
    submitScanBtn.textContent = state.mode === "user" ? "Scan User" : "Scan Item";
    scanInput.focus();
  }
}

function renderLogs(records) {
  if (!records.length) {
    logs.innerHTML = '<div class="empty-state">No scans recorded yet. Start by scanning a user card, then an item tag.</div>';
    return;
  }

  logs.innerHTML = records
    .slice()
    .reverse()
    .map((record) => {
      const badgeClass = String(record.action || "").toLowerCase() === "returned" ? "returned" : "borrowed";
      return `
        <article class="log-entry">
          <div class="log-entry-header">
            <div class="log-title">${record.item}</div>
            <span class="log-badge ${badgeClass}">${record.action}</span>
          </div>
          <div class="log-meta">
            <strong>User:</strong> ${record.user}<br>
            <strong>Borrow:</strong> ${record.borrow_time}<br>
            <strong>Return:</strong> ${record.return_time || "Pending"}
          </div>
        </article>
      `;
    })
    .join("");
}

function renderUsers(users) {
  userCountPill.textContent = `${users.length} users`;

  if (!users.length) {
    usersTable.innerHTML = '<div class="empty-state">No users registered yet.</div>';
    return;
  }

  usersTable.innerHTML = users
    .map((user) => `
      <article class="data-row">
        <div class="data-row-header">
          <div class="data-main">${user.name}</div>
          <span class="status-pill">ID ${user.id}</span>
        </div>
        <div class="table-subtle"><strong>UID:</strong> ${user.rfid_uid}</div>
      </article>
    `)
    .join("");
}

function renderItems(items) {
  itemCountPill.textContent = `${items.length} items`;

  if (!items.length) {
    itemsTable.innerHTML = '<div class="empty-state">No items registered yet.</div>';
    return;
  }

  itemsTable.innerHTML = items
    .map((item) => `
      <article class="data-row">
        <div class="data-row-header">
          <div class="data-main">${item.name}</div>
          <span class="status-pill">${item.status}</span>
        </div>
        <div class="table-subtle"><strong>UID:</strong> ${item.rfid_uid}</div>
      </article>
    `)
    .join("");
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

  transactionsList.innerHTML = transactions
    .map((transaction) => {
      const badgeClass = transaction.status.toLowerCase() === "returned" ? "returned" : "borrowed";
      const actionLabel = transaction.status === "BORROWED" ? "Mark Returned" : "Reopen Borrow";
      const nextStatus = transaction.status === "BORROWED" ? "RETURNED" : "BORROWED";

      return `
        <article class="transaction-card">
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
            <div><strong>Current Item State:</strong> ${transaction.status === "BORROWED" ? "OUT" : "IN"}</div>
          </div>
          <div class="transaction-actions">
            <button class="action-btn ${transaction.status === "BORROWED" ? "success" : "secondary"}" type="button" data-transaction-action="toggle" data-transaction-id="${transaction.id}" data-next-status="${nextStatus}">${actionLabel}</button>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadLogs() {
  const data = await requestJson("/records");
  renderLogs(Array.isArray(data) ? data : []);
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
  renderTransactions(state.transactions);
}

async function loadAllData() {
  try {
    await Promise.all([loadLogs(), loadUsers(), loadItems(), loadTransactions()]);
  } catch (error) {
    setFeedback(error.message || "Unable to load dashboard data", true);
    setAdminFeedback(error.message || "Unable to load admin data", true);
  }
}

async function loadScannerMode() {
  try {
    const data = await requestJson("/scanner_mode");
    if (data.mode === "user" || data.mode === "item") {
      setMode(data.mode, { syncBackend: false });
    }
  } catch (error) {
    console.warn("Unable to load scanner mode", error);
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
  const button = event.target.closest("[data-transaction-action='toggle']");
  if (!button) {
    return;
  }

  const transactionId = Number(button.dataset.transactionId);
  const nextStatus = button.dataset.nextStatus;
  if (!transactionId || !nextStatus) {
    return;
  }

  button.disabled = true;
  try {
    const data = await requestJson(`/transactions/${transactionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus })
    });

    setAdminFeedback(data.message || "Transaction updated.");
    setFeedback(data.message || "Transaction updated.");
    await loadAllData();
  } catch (error) {
    setAdminFeedback(error.message || "Unable to update transaction", true);
  } finally {
    button.disabled = false;
  }
}

enterAppBtn.addEventListener("click", () => showScreen("dashboard"));
backBtn.addEventListener("click", () => showScreen("welcome"));

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

scannerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await sendScan(scanInput.value);
});

userAdminForm.addEventListener("submit", createUser);
itemAdminForm.addEventListener("submit", createItem);
transactionAdminForm.addEventListener("submit", createTransaction);
alertAdminForm.addEventListener("submit", sendOverdueAlert);
transactionsList.addEventListener("click", handleTransactionAction);
refreshBtn.addEventListener("click", loadAllData);

loadScannerMode();
loadAllData();
