// Toast helper (reuse from popup.js pattern)
function showToast(message, type = "success", timeout = 3000) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = message;
  t.className = "toast " + (type === "error" ? "error" : (type === "cleared" ? "cleared" : "success"));
  t.hidden = false;
  if (window._toastTimer) clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    t.hidden = true;
  }, timeout);
}

// Load settings from chrome.storage.local and populate UI
function loadSettings() {
  chrome.storage.local.get("extensionSettings", (data) => {
    const settings = data.extensionSettings || {};
    
    // Load default line number
    const lineInput = document.getElementById("defaultLineNumber");
    if (lineInput && settings.defaultLineNumber) {
      lineInput.value = settings.defaultLineNumber;
    }
    
    // Load statement mode
    const statementMode = settings.statementMode || "all";
    const modeRadios = document.querySelectorAll('input[name="statementMode"]');
    modeRadios.forEach(r => {
      if (r.value === statementMode) r.checked = true;
    });
    
    // Load auto-clear setting
    const clearCheckbox = document.getElementById("clearAfterPaste");
    if (clearCheckbox) {
      clearCheckbox.checked = settings.clearAfterPaste === true;
    }
  });
}

// Save settings to chrome.storage.local
function saveSettings() {
  const defaultLineNumber = document.getElementById("defaultLineNumber").value.trim() || "";
  const statementMode = document.querySelector('input[name="statementMode"]:checked')?.value || "all";
  const clearAfterPaste = document.getElementById("clearAfterPaste").checked;
  
  const settings = {
    defaultLineNumber,
    statementMode,
    clearAfterPaste
  };
  
  chrome.storage.local.set({ extensionSettings: settings }, () => {
    showToast("Settings saved", "success", 2500);
  });
}

// Reset to defaults
function resetSettings() {
  const defaultSettings = {
    defaultLineNumber: "",
    statementMode: "all",
    clearAfterPaste: false
  };
  
  chrome.storage.local.set({ extensionSettings: defaultSettings }, () => {
    // Update UI
    document.getElementById("defaultLineNumber").value = "";
    document.querySelectorAll('input[name="statementMode"]').forEach(r => {
      r.checked = r.value === "all";
    });
    document.getElementById("clearAfterPaste").checked = false;
    showToast("Settings reset to defaults", "success", 2500);
  });
}

// Wire up event listeners
document.getElementById("saveSettings").addEventListener("click", saveSettings);
document.getElementById("resetSettings").addEventListener("click", resetSettings);

// Load settings when page opens
loadSettings();
