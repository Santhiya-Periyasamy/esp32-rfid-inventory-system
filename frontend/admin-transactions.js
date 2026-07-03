const transactionAdminForm = document.getElementById("transactionAdminForm");
const transactionUserSelect = document.getElementById("transactionUserSelect");
const transactionItemSelect = document.getElementById("transactionItemSelect");
const transactionStatusSelect = document.getElementById("transactionStatusSelect");
const transactionsList = document.getElementById("transactionsList");
const transactionCountPill = document.getElementById("transactionCountPill");

let usersState = [];
let itemsState = [];
let transactionsState = [];

function renderTransactionOptions() {
  transactionUserSelect.innerHTML = usersState.length
    ? usersState.map((user) => `<option value="${user.id}">${user.name} · ${user.rfid_uid}</option>`).join("")
    : '<option value="">No users available</option>';

  transactionItemSelect.innerHTML = itemsState.length
    ? itemsState.map((item) => `<option value="${item.id}">${item.name} · ${item.status}</option>`).join("")
    : '<option value="">No items available</option>';
}

function renderTransactions(transactions) {
  transactionCountPill.textContent = `${transactions.length} records`;
  transactionsList.innerHTML = transactions.length
    ? transactions.map((transaction) => {
        const badgeClass = transaction.status.toLowerCase() === "returned" ? "returned" : "borrowed";
        const nextStatus = transaction.status === "BORROWED" ? "RETURNED" : "BORROWED";
        const toggleLabel = transaction.status === "BORROWED" ? "Mark Returned" : "Reopen Borrow";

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
              <div><strong>Item State:</strong> ${transaction.status === "BORROWED" ? "OUT" : "IN"}</div>
            </div>
            <div class="transaction-actions">
              <button class="action-btn ${transaction.status === "BORROWED" ? "success" : "secondary"}" type="button" data-action="toggle" data-id="${transaction.id}" data-next="${nextStatus}">${toggleLabel}</button>
              <button class="action-btn secondary" type="button" data-action="delete" data-id="${transaction.id}">Delete</button>
            </div>
          </article>
        `;
      }).join("")
    : '<div class="empty-state">No transactions yet.</div>';
}

async function loadAll() {
  const [users, items, transactions] = await Promise.all([
    SmartLabAdmin.requestJson("/users"),
    SmartLabAdmin.requestJson("/items"),
    SmartLabAdmin.requestJson("/transactions")
  ]);
  usersState = Array.isArray(users) ? users : [];
  itemsState = Array.isArray(items) ? items : [];
  transactionsState = Array.isArray(transactions) ? transactions : [];
  renderTransactionOptions();
  renderTransactions(transactionsState);
  SmartLabAdmin.setStatus("adminFeedback", "Create, update, or delete transactions here.");
}

async function createTransaction(event) {
  event.preventDefault();
  const formData = new FormData(transactionAdminForm);

  try {
    const data = await SmartLabAdmin.requestJson("/transactions", {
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
    SmartLabAdmin.setStatus("adminFeedback", data.message || "Transaction created.");
    await loadAll();
  } catch (error) {
    SmartLabAdmin.setStatus("adminFeedback", error.message || "Unable to create transaction", true);
  }
}

async function handleTransactionAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) {
    return;
  }

  const transactionId = Number(button.dataset.id);
  if (!transactionId) {
    return;
  }

  try {
    if (button.dataset.action === "toggle") {
      const data = await SmartLabAdmin.requestJson(`/transactions/${transactionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: button.dataset.next })
      });
      SmartLabAdmin.setStatus("adminFeedback", data.message || "Transaction updated.");
    }

    if (button.dataset.action === "delete") {
      const data = await SmartLabAdmin.requestJson(`/transactions/${transactionId}`, {
        method: "DELETE"
      });
      SmartLabAdmin.setStatus("adminFeedback", data.message || "Transaction deleted.");
    }

    await loadAll();
  } catch (error) {
    SmartLabAdmin.setStatus("adminFeedback", error.message || "Transaction action failed", true);
  }
}

transactionAdminForm.addEventListener("submit", createTransaction);
transactionsList.addEventListener("click", handleTransactionAction);

SmartLabAdmin.bootstrap(loadAll);
