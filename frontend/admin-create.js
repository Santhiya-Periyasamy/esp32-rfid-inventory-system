const adminFeedbackId = "adminFeedback";
const userAdminForm = document.getElementById("userAdminForm");
const itemAdminForm = document.getElementById("itemAdminForm");
const itemStatusInput = document.getElementById("itemStatusInput");

async function createUser(event) {
  event.preventDefault();
  const formData = new FormData(userAdminForm);

  try {
    const data = await SmartLabAdmin.requestJson("/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: String(formData.get("name") || "").trim(),
        uid: String(formData.get("uid") || "").trim()
      })
    });
    userAdminForm.reset();
    SmartLabAdmin.setStatus(adminFeedbackId, data.message || "User created.");
  } catch (error) {
    SmartLabAdmin.setStatus(adminFeedbackId, error.message || "Unable to create user", true);
  }
}

async function createItem(event) {
  event.preventDefault();
  const formData = new FormData(itemAdminForm);

  try {
    const data = await SmartLabAdmin.requestJson("/items", {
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
    SmartLabAdmin.setStatus(adminFeedbackId, data.message || "Item created.");
  } catch (error) {
    SmartLabAdmin.setStatus(adminFeedbackId, error.message || "Unable to create item", true);
  }
}

userAdminForm.addEventListener("submit", createUser);
itemAdminForm.addEventListener("submit", createItem);

SmartLabAdmin.bootstrap(async () => {
  SmartLabAdmin.setStatus(adminFeedbackId, "Creation tools ready.");
});
