const userCountPill = document.getElementById("userCountPill");
const itemCountPill = document.getElementById("itemCountPill");
const usersTable = document.getElementById("usersTable");
const itemsTable = document.getElementById("itemsTable");
const activeUserName = document.getElementById("activeUserName");
const activeUserUid = document.getElementById("activeUserUid");

function renderUsers(users) {
  userCountPill.textContent = `${users.length} users`;
  usersTable.innerHTML = users.length
    ? users.map((user) => `
        <article class="data-row">
          <div class="data-row-header">
            <div class="data-main">${user.name}</div>
            <button class="action-btn secondary" type="button" data-delete-user="${user.id}">Delete</button>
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
            <button class="action-btn secondary" type="button" data-delete-item="${item.id}">Delete</button>
          </div>
          <div class="table-subtle"><strong>UID:</strong> ${item.rfid_uid}</div>
          <div class="table-subtle"><strong>Status:</strong> ${item.status}</div>
        </article>
      `).join("")
    : '<div class="empty-state">No items registered yet.</div>';
}

function renderActiveUser(activeUser) {
  if (!activeUser) {
    activeUserName.textContent = "No user selected";
    activeUserUid.textContent = "No active scan session.";
    return;
  }

  activeUserName.textContent = activeUser.name;
  activeUserUid.textContent = `UID: ${activeUser.rfid_uid}`;
}

async function loadData() {
  const [users, items, active] = await Promise.all([
    SmartLabAdmin.requestJson("/users"),
    SmartLabAdmin.requestJson("/items"),
    SmartLabAdmin.requestJson("/active_user")
  ]);

  renderUsers(Array.isArray(users) ? users : []);
  renderItems(Array.isArray(items) ? items : []);
  renderActiveUser(active.active_user || null);
  SmartLabAdmin.setStatus("adminFeedback", "Viewing latest stored data.");
}

async function handleDelete(event) {
  const userButton = event.target.closest("[data-delete-user]");
  const itemButton = event.target.closest("[data-delete-item]");

  try {
    if (userButton) {
      await SmartLabAdmin.requestJson(`/users/${Number(userButton.dataset.deleteUser)}`, { method: "DELETE" });
      SmartLabAdmin.setStatus("adminFeedback", "User deleted.");
      await loadData();
    }

    if (itemButton) {
      await SmartLabAdmin.requestJson(`/items/${Number(itemButton.dataset.deleteItem)}`, { method: "DELETE" });
      SmartLabAdmin.setStatus("adminFeedback", "Item deleted.");
      await loadData();
    }
  } catch (error) {
    SmartLabAdmin.setStatus("adminFeedback", error.message || "Delete failed", true);
  }
}

usersTable.addEventListener("click", handleDelete);
itemsTable.addEventListener("click", handleDelete);

SmartLabAdmin.bootstrap(loadData);
