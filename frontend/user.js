const API = "http://127.0.0.1:5000";

const state = {
  mode: null,
  activeUser: null
};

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
const activeUserName = document.getElementById("activeUserName");
const activeUserUid = document.getElementById("activeUserUid");
const clearActiveUserBtn = document.getElementById("clearActiveUserBtn");
let lastLogSignature = "";
let lastActiveUserId = null;

function setFeedback(message, isError = false) {
  feedbackMessage.textContent = message;
  feedbackMessage.style.color = isError ? "var(--danger)" : "var(--text)";
  scannerState.textContent = isError ? "Attention Needed" : scannerState.textContent;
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

function renderActiveUser() {
  if (!state.activeUser) {
    activeUserName.textContent = "No user selected";
    activeUserUid.textContent = "Scan a user card to begin.";
    clearActiveUserBtn.disabled = true;
    return;
  }

  activeUserName.textContent = state.activeUser.name;
  activeUserUid.textContent = `UID: ${state.activeUser.rfid_uid}`;
  clearActiveUserBtn.disabled = false;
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
    ? "User page and ESP32 scanner are armed for user check-in. Press Enter after RFID input or manual entry."
    : "User scanned successfully. Now scan the item tag or manually type the item UID.";
  scannerState.textContent = isUserMode ? "Scanning User" : "Scanning Item";
  activeModeTitle.textContent = isUserMode ? "User Identification" : "Asset Identification";
  scanInput.disabled = false;
  submitScanBtn.disabled = false;
  submitScanBtn.textContent = isUserMode ? "Scan User" : "Scan Item";
  scanInput.value = "";
  scanInput.focus();
}

function renderLogs(records) {
  lastLogSignature = JSON.stringify(
    (records || []).slice(0, 3).map((record) => ({
      id: record.id,
      status: record.status,
      return_time: record.return_time,
      borrow_time: record.borrow_time
    }))
  );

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

async function loadLogs() {
  try {
    const data = await requestJson("/records");
    renderLogs(Array.isArray(data) ? data : []);
  } catch (error) {
    logs.innerHTML = '<div class="empty-state">Unable to load logs. Check that the backend is running on port 5000.</div>';
  }
}

async function loadActiveUser() {
  try {
    const data = await requestJson("/active_user");
    state.activeUser = data.active_user || null;
    lastActiveUserId = state.activeUser ? state.activeUser.id : null;
    renderActiveUser();
  } catch (error) {
    state.activeUser = null;
    lastActiveUserId = null;
    renderActiveUser();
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
  const payload = state.mode === "user" ? { user_id: trimmedValue } : { item_id: trimmedValue };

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

    if (state.mode === "user") {
      await loadActiveUser();
      setMode("item");
      setFeedback(`${data.message || "User selected"}. Now scan the item.`);
    }

    if (state.mode === "item") {
      await loadLogs();
    }
  } catch (error) {
    setFeedback(error.message || "Unable to connect to backend", true);
  } finally {
    submitScanBtn.disabled = false;
    submitScanBtn.textContent = state.mode === "user" ? "Scan User" : "Scan Item";
    scanInput.focus();
  }
}

async function clearActiveUser() {
  try {
    const data = await requestJson("/active_user", { method: "DELETE" });
    state.activeUser = null;
    renderActiveUser();
    setMode("user");
    setFeedback(data.message || "Active user cleared");
  } catch (error) {
    setFeedback(error.message || "Unable to clear active user", true);
  }
}

async function pollHardwareUpdates() {
  try {
    const [activeUserData, logsData, modeData] = await Promise.all([
      requestJson("/active_user"),
      requestJson("/records"),
      requestJson("/scanner_mode")
    ]);

    const nextActiveUser = activeUserData.active_user || null;
    const nextActiveUserId = nextActiveUser ? nextActiveUser.id : null;
    const nextLogSignature = JSON.stringify(
      (Array.isArray(logsData) ? logsData : []).slice(0, 3).map((record) => ({
        id: record.id,
        status: record.status,
        return_time: record.return_time,
        borrow_time: record.borrow_time
      }))
    );

    const activeUserChanged = nextActiveUserId !== lastActiveUserId;
    const logsChanged = nextLogSignature !== lastLogSignature;

    state.activeUser = nextActiveUser;
    lastActiveUserId = nextActiveUserId;
    renderActiveUser();

    if (Array.isArray(logsData)) {
      renderLogs(logsData);
    }

    if (modeData.mode === "user" || modeData.mode === "item") {
      setMode(modeData.mode, { syncBackend: false });
    }

    if (activeUserChanged && nextActiveUser) {
      setFeedback(`User ${nextActiveUser.name} selected. Now scan the item.`);
    } else if (activeUserChanged && !nextActiveUser) {
      setFeedback("Active user cleared.");
    } else if (logsChanged && Array.isArray(logsData) && logsData.length) {
      setFeedback(`${logsData[0].item} ${logsData[0].action}`);
    }
  } catch (error) {
    console.warn("Polling hardware updates failed", error);
  }
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

scannerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await sendScan(scanInput.value);
});

clearActiveUserBtn.addEventListener("click", clearActiveUser);
refreshBtn.addEventListener("click", async () => {
  await loadLogs();
  await loadActiveUser();
});

loadScannerMode();
loadActiveUser();
loadLogs();
setInterval(pollHardwareUpdates, 3000);
