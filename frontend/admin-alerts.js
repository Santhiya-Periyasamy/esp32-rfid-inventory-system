const alertAdminForm = document.getElementById("alertAdminForm");
const alertThresholdInput = document.getElementById("alertThresholdInput");
const transactionsList = document.getElementById("transactionsList");
const transactionCountPill = document.getElementById("transactionCountPill");

let selectedTransactionId = null;
let transactionsState = [];

function renderTransactions(transactions) {
  transactionCountPill.textContent = `${transactions.length} records`;
  transactionsList.innerHTML = transactions.length
    ? transactions.map((transaction) => {
        const badgeClass = transaction.status.toLowerCase() === "returned" ? "returned" : "borrowed";
        const selectedClass = selectedTransactionId === transaction.id ? "selected-card" : "";

        return `
          <article class="transaction-card ${selectedClass}">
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
              <button class="action-btn secondary" type="button" data-action="select" data-id="${transaction.id}">Select</button>
              <button class="action-btn success" type="button" data-action="alert" data-id="${transaction.id}">Send Alert Now</button>
            </div>
          </article>
        `;
      }).join("")
    : '<div class="empty-state">No transactions available for alerting.</div>';
}

async function loadTransactions() {
  const transactions = await SmartLabAdmin.requestJson("/transactions");
  transactionsState = Array.isArray(transactions) ? transactions : [];
  if (!transactionsState.some((transaction) => transaction.id === selectedTransactionId)) {
    selectedTransactionId = transactionsState[0]?.id || null;
  }
  renderTransactions(transactionsState);
  SmartLabAdmin.setStatus("adminFeedback", "Choose a transaction below to alert immediately, even if it is not overdue yet.");
}

async function sendOverdueAlert(event) {
  event.preventDefault();
  const thresholdHours = Number(alertThresholdInput.value || 24);

  try {
    const data = await SmartLabAdmin.requestJson("/alerts/overdue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threshold_hours: thresholdHours })
    });
    SmartLabAdmin.setStatus("adminFeedback", data.message || "Alert processed.");
  } catch (error) {
    SmartLabAdmin.setStatus("adminFeedback", error.message || "Unable to send overdue alert", true);
  }
}

async function handleAlertAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) {
    return;
  }

  const transactionId = Number(button.dataset.id);
  if (!transactionId) {
    return;
  }

  try {
    if (button.dataset.action === "select") {
      selectedTransactionId = transactionId;
      renderTransactions(transactionsState);
      SmartLabAdmin.setStatus("adminFeedback", `Transaction ${transactionId} selected.`);
      return;
    }

    if (button.dataset.action === "alert") {
      const data = await SmartLabAdmin.requestJson(`/transactions/${transactionId}/alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      selectedTransactionId = transactionId;
      renderTransactions(transactionsState);
      SmartLabAdmin.setStatus("adminFeedback", data.message || "Transaction alert sent.");
    }
  } catch (error) {
    SmartLabAdmin.setStatus("adminFeedback", error.message || "Unable to send alert", true);
  }
}

alertAdminForm.addEventListener("submit", sendOverdueAlert);
transactionsList.addEventListener("click", handleAlertAction);

SmartLabAdmin.bootstrap(loadTransactions);
