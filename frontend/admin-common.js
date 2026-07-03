const SmartLabAdmin = (() => {
  const API = "http://127.0.0.1:5000";
  const ADMIN_KEY_STORAGE = "smart_lab_admin_key";

  function getAdminKey() {
    return sessionStorage.getItem(ADMIN_KEY_STORAGE) || "";
  }

  function setAdminKey(value) {
    sessionStorage.setItem(ADMIN_KEY_STORAGE, value);
  }

  function clearAdminKey() {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE);
  }

  function getHeaders(extra = {}) {
    return {
      ...extra,
      "X-Admin-Key": getAdminKey()
    };
  }

  async function requestJson(path, options = {}) {
    const headers = getHeaders(options.headers || {});
    const res = await fetch(API + path, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || data.message || "Request failed");
    }

    return data;
  }

  function setText(id, text, isError = false) {
    const element = document.getElementById(id);
    if (!element) {
      return;
    }
    element.textContent = text;
    if (isError) {
      element.style.color = "var(--danger)";
    } else {
      element.style.color = "var(--muted)";
    }
  }

  function showWorkspace() {
    document.getElementById("adminAuthPanel")?.classList.add("hidden");
    document.getElementById("adminWorkspace")?.classList.remove("hidden");
  }

  function showAuth() {
    document.getElementById("adminWorkspace")?.classList.add("hidden");
    document.getElementById("adminAuthPanel")?.classList.remove("hidden");
  }

  async function verifyAdmin() {
    await requestJson("/admin/verify");
  }

  async function bootstrap(onAuthorized) {
    const authForm = document.getElementById("adminAuthForm");
    const keyInput = document.getElementById("adminKeyInput");
    const logoutBtn = document.getElementById("logoutBtn");

    async function unlock(event) {
      event.preventDefault();
      const adminKey = keyInput.value.trim();
      if (!adminKey) {
        setText("adminAuthFeedback", "Admin key is required.", true);
        return;
      }

      setAdminKey(adminKey);
      try {
        await verifyAdmin();
        showWorkspace();
        setText("adminAuthFeedback", "Admin access granted.");
        keyInput.value = "";
        if (onAuthorized) {
          await onAuthorized();
        }
      } catch (error) {
        clearAdminKey();
        showAuth();
        setText("adminAuthFeedback", error.message || "Unable to verify admin key", true);
      }
    }

    function logout() {
      clearAdminKey();
      showAuth();
      setText("adminAuthFeedback", "You have been logged out.");
    }

    authForm?.addEventListener("submit", unlock);
    logoutBtn?.addEventListener("click", logout);

    if (getAdminKey()) {
      try {
        await verifyAdmin();
        showWorkspace();
        if (onAuthorized) {
          await onAuthorized();
        }
      } catch (error) {
        clearAdminKey();
        showAuth();
      }
    } else {
      showAuth();
    }
  }

  return {
    requestJson,
    bootstrap,
    setStatus: setText,
    clearAdminKey,
  };
})();

window.SmartLabAdmin = SmartLabAdmin;
