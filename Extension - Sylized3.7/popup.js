
async function getComponentIdFromTab(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const el = document.querySelector('.aq-tab-main.js-tab.aq-active [aq-comp-logic]');
      if (!el) return null;
      let id = el.id || el.getAttribute('id') || '';
      //const match = el.textContent.match(/\/ A-(\d+)/);
      console.log(id);
      return id || null;
    }
  });
  return results[0].result;
}

function saveValues() {
  const values = {
    statements: document.getElementById("statements").value,
    lineNumber: document.getElementById("lineNumber").value,
    fromCompPid: document.getElementById("fromCompPid").value,
    toCompPid: document.getElementById("toCompPid").value,
    accessToken: document.getElementById("accessToken").value,
    clientId: document.getElementById("clientId").value,
    contextId: document.getElementById("contextId").value
  };
  chrome.storage.local.set({ userValues: values });
}

function loadValues() {
  chrome.storage.local.get("userValues", (data) => {
    if (data.userValues) {
      for (const key in data.userValues) {
        const el = document.getElementById(key);
        if (el) el.value = data.userValues[key];
      }
    }
    // Update statements count after loading values
    try { updateStatementsCount(); } catch (e) { /* ignore if not yet defined */ }
  });
}

document.getElementById("getStatements").addEventListener("click", async () => {
  // Read the toggle: checked means selected, unchecked means all
  const toggle = document.getElementById("stmtOptionSwitch");
  const option = toggle && toggle.checked ? "selected" : "all";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    showToast("No active tab found", "error");
    return;
  }

  try {
    const execResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (option) => {
        try {
          const selector = option === "selected" ? ".aq-tab-main.js-tab.aq-active .js-ce-stmt-selected[data-stmt-pid]" : ".aq-tab-main.js-tab.aq-active [data-stmt-pid]";
          return Array.from(document.querySelectorAll(selector))
            .map(el => Number(el.getAttribute("data-stmt-pid")) || null)
            .filter(Boolean);
        } catch (err) {
          return { __error: String(err) };
        }
      },
      args: [option]
    });

    const result = execResults && execResults[0] && execResults[0].result;
    if (!result) {
      showToast("No statements found on the page", "error");
      document.getElementById("statements").value = "";
    } else if (result && result.__error) {
      console.error("content script error:", result.__error);
      showToast("Error reading statements: " + result.__error, "error");
    } else if (Array.isArray(result)) {
      document.getElementById("statements").value = result.join(",");
      saveValues();
      // update the count display
      try { updateStatementsCount(); } catch (e) { }
      showToast("Statements loaded", "success");
    } else {
      // unexpected shape
      console.warn("Unexpected result from executeScript:", result);
      showToast("No statements found", "error");
      document.getElementById("statements").value = "";
    }
  } catch (err) {
    console.error("executeScript failed:", err);
    showToast("Failed to get statements: " + String(err), "error");
  }
});

// Update and show the count of statements in the textarea
function updateStatementsCount() {
  const el = document.getElementById('statements');
  const countEl = document.getElementById('statementsCount');
  if (!el || !countEl) return;
  const raw = el.value || "";
  // split by comma, trim and filter out empties, ignore duplicates (show unique count)
  const items = raw.split(',')
    .map(s => (s||"").toString().trim())
    .filter(s => s.length > 0);
  // filter numeric-looking tokens and dedupe by string value
  const filtered = items.map(s => s.replace(/^\s+|\s+$/g, '') ).filter(s => s.length > 0);
  const unique = Array.from(new Set(filtered));
  countEl.textContent = unique.length;
}

// wire up live updates
const statementsEl = document.getElementById('statements');
if (statementsEl) {
  statementsEl.addEventListener('input', () => {
    updateStatementsCount();
    // save values after small debounce
    if (window._saveTimer) clearTimeout(window._saveTimer);
    window._saveTimer = setTimeout(() => saveValues(), 450);
  });
}

document.getElementById("getInfo").addEventListener("click", async () => {
  chrome.storage.local.get("tabApiInfo", async (data) => {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const activeTabIndex = tabs.findIndex(t => t.active);
    const fromTab = tabs[activeTabIndex];
    const toTab = tabs[activeTabIndex + 1]; // next tab over

    const fromCompPid = await getComponentIdFromTab(fromTab.id);
    const toCompPid = await getComponentIdFromTab(toTab.id);

    console.log(fromCompPid);
    console.log(toCompPid);

    if (fromCompPid) document.getElementById("fromCompPid").value = fromCompPid;
    if (toCompPid) document.getElementById("toCompPid").value = toCompPid;

    console.log(fromCompPid);
    console.log(toCompPid);

    // Get tokens from any tab (session-wide)
    const apiInfoFromAnyTab = Object.values(data.tabApiInfo)[0];
    if (apiInfoFromAnyTab) {
      document.getElementById("accessToken").value = apiInfoFromAnyTab.accessToken || "";
      document.getElementById("clientId").value = apiInfoFromAnyTab.clientId || "";
    }

    // Get url and context from toTab
    const toTabInfo = data.tabApiInfo[toTab.id];
    if (toTabInfo && toTabInfo.contextId) {
      document.getElementById("contextId").value = toTabInfo.contextId;
      console.log(toTabInfo.url);
      const url = toTabInfo.url || "";
      
      // Extract everything up to "components/"
      const baseUrl = url.split('/components/')[0] + '/components/';
      document.getElementById("url").value = baseUrl;

    }

    saveValues();
    // Show confirmation that info was loaded
    try { showToast("Info loaded", "success"); } catch (e) { /* ignore if toast missing */ }
  });
});

// document.getElementById("saveValues").addEventListener("click", saveValues);


document.getElementById("confirmPaste").addEventListener("click", async () => {
  saveValues();
  // Build a deduplicated numeric statement list (ignore empties and non-numeric tokens)
  const rawStatements = (document.getElementById("statements").value || "").split(',')
    .map(s => (s||"").toString().trim())
    .filter(s => s.length > 0);
  const uniqueStrings = Array.from(new Set(rawStatements));
  // only accept positive integer statement IDs
  const stmtPidList = uniqueStrings
    .map(s => Number(s))
    .filter(n => Number.isInteger(n) && n > 0);
  // Update textarea to the deduplicated canonical list
  try { document.getElementById("statements").value = stmtPidList.join(","); updateStatementsCount(); } catch (e) {}

  // Basic validation before attempting the network call
  if (!stmtPidList.length) {
    showToast("No valid statements found to paste", "error");
    return;
  }
  const lineNumber = Number(document.getElementById("lineNumber").value);
  const fromCompPid = Number(document.getElementById("fromCompPid").value);
  const toCompPid = Number(document.getElementById("toCompPid").value);
  const accessToken = document.getElementById("accessToken").value;
  const clientId = document.getElementById("clientId").value;
  const contextId = document.getElementById("contextId").value;
  const baseUrl = document.getElementById("url").value;

  const url = `${baseUrl}${toCompPid}/code/statements/paste/${fromCompPid}`;
  const payload = { stmtPidList, copy: true, lineNumber, toCompPid, fromCompPid };

  // Validate from/to component ids
  if (!Number.isInteger(fromCompPid) || fromCompPid <= 0 || !Number.isInteger(toCompPid) || toCompPid <= 0) {
    showToast("From/To component IDs must be positive integers", "error");
    if (!Number.isInteger(fromCompPid) || fromCompPid <= 0) document.getElementById('fromCompPid').focus();
    else document.getElementById('toCompPid').focus();
    return;
  }

  const tabs = await chrome.tabs.query({ currentWindow: true });
  const activeTabIndex = tabs.findIndex(t => t.active);
  const fromTab = tabs[activeTabIndex];
  const toTab = tabs[activeTabIndex + 1]; // next tab over

  // Perform paste in current tab and capture the result so we can show confirmation
  let pasteResult;
  try {
    const execResults = await chrome.scripting.executeScript({
      target: { tabId: fromTab.id },
      func: async (url, payload, accessToken, clientId) => {
        try {
          const res = await fetch(url, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              "access_token": accessToken,
              "client_id": clientId
            },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          return { ok: !!res.ok, data, message: data?.message || null };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
      args: [url, payload, accessToken, clientId]
    });
    pasteResult = execResults && execResults[0] && execResults[0].result;
  } catch (err) {
    pasteResult = { ok: false, error: String(err) };
  }

  if (pasteResult && pasteResult.ok) {
    showToast("Paste successful", "success");
    
    // Auto-clear values if setting is enabled
    chrome.storage.local.get("extensionSettings", (data) => {
      const settings = data.extensionSettings || {};
      if (settings.clearAfterPaste === true) {
        // Clear all input fields
        document.getElementById("statements").value = "";
        document.getElementById("lineNumber").value = "";
        document.getElementById("fromCompPid").value = "";
        document.getElementById("toCompPid").value = "";
        document.getElementById("accessToken").value = "";
        document.getElementById("clientId").value = "";
        document.getElementById("contextId").value = "";
        try { updateStatementsCount(); } catch (e) {}
        showToast("Values cleared after successful paste", "cleared", 2000);
      }
    });
  } else {
    const errMsg = pasteResult?.error || pasteResult?.message || "Unknown error";
    // If the server indicates an out-of-bounds paste location, focus the line input and mark it
    const lower = (errMsg || '').toLowerCase();
    const ln = document.getElementById('lineNumber');
    // If there's no line number provided, prompt the user and keep the field highlighted until fixed
  const hasLineNumber = ln && String(ln.value || '').trim().length > 0 && /^\d+$/.test(String(ln.value).trim()) && Number(String(ln.value).trim()) > 0;
    if (!hasLineNumber) {
      if (ln) {
        ln.focus();
        ln.classList.add('persistent-error');
      }
      showToast("Paste failed: make sure to add a line number", "error");
      // attach a one-time listener to clear the persistent error once a valid number is entered
      if (ln) {
        const onInput = (e) => {
          const v = String(ln.value || '').trim();
          if (v.length > 0 && /^\d+$/.test(v) && Number(v) > 0) {
            ln.classList.remove('persistent-error');
            ln.removeEventListener('input', onInput);
          }
        };
        // ensure we don't add multiple listeners
        ln.removeEventListener('input', onInput);
        ln.addEventListener('input', onInput);
      }
    } else if (lower.includes('out of bounds') || lower.includes('out-of-bounds') || lower.includes('out of range')) {
      // user supplied a line number but server says it's out of range — keep it highlighted so they can adjust
      if (ln) {
        ln.focus();
        ln.classList.add('persistent-error');
        const onInput2 = (e) => {
          const v = String(ln.value || '').trim();
          if (v.length > 0 && /^\d+$/.test(v) && Number(v) > 0) {
            ln.classList.remove('persistent-error');
            ln.removeEventListener('input', onInput2);
          }
        };
        ln.removeEventListener('input', onInput2);
        ln.addEventListener('input', onInput2);
      }
      showToast("Paste failed: " + errMsg + " — try a smaller line number", "error");
    } else {
      showToast("Paste failed: " + errMsg, "error");
    }
  }

  // Attempt to click refresh on the destination tab (best-effort)
  try {
    chrome.scripting.executeScript({
      target: { tabId: toTab.id },
      func: () => {
        const btn = document.querySelector('button[qa-tooltip-title="Refresh"]');
        if (btn) btn.click();
      }
    });
  } catch (e) {
    // silent fail
  }
});


document.getElementById("clearValues").addEventListener("click", () => {
  // Clear all input fields
  document.getElementById("statements").value = "";
  document.getElementById("lineNumber").value = "";
  document.getElementById("fromCompPid").value = "";
  document.getElementById("toCompPid").value = "";
  document.getElementById("accessToken").value = "";
  document.getElementById("clientId").value = "";
  document.getElementById("contextId").value = "";

  // Clear saved values in storage
  chrome.storage.local.remove("userValues", () => {
    console.log("Cleared all saved values");
    try { showToast("Cleared all values", "cleared"); } catch (e) { }
  });
});


// Load and apply settings on popup init
function applySettings() {
  chrome.storage.local.get("extensionSettings", (data) => {
    const settings = data.extensionSettings || {};
    
    // Apply default line number if not already filled
    const lineInput = document.getElementById("lineNumber");
    if (lineInput && !lineInput.value && settings.defaultLineNumber) {
      lineInput.value = settings.defaultLineNumber;
    }
    
    // Apply saved statement mode to toggle
    const stmtToggle = document.getElementById("stmtOptionSwitch");
    if (stmtToggle) {
      stmtToggle.checked = settings.statementMode === "selected";
      updateLabel();
    }
  });
}

loadValues();
applySettings();

// Lightweight toast for success/failure feedback
function showToast(message, type = "success", timeout = 3000) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = message;
  // support a dedicated 'cleared' type so it uses the deeper green style
  t.className = "toast " + (type === "error" ? "error" : (type === "cleared" ? "cleared" : "success"));
  t.hidden = false;
  if (window._toastTimer) clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    t.hidden = true;
  }, timeout);
}

// Toggle for selected/all statements
const stmtToggle = document.getElementById("stmtOptionSwitch");
const toggleState = document.getElementById("toggleState");
const toggleRow = document.querySelector('.toggle-row');
if (stmtToggle && toggleState) {
  const updateLabel = () => {
    toggleState.textContent = stmtToggle.checked ? "Selected Statements" : "All Statements";
    // Reflect visual state by toggling a class on the row
    if (toggleRow) toggleRow.classList.toggle('selected', stmtToggle.checked);
  };
  stmtToggle.addEventListener("change", updateLabel);
  updateLabel();
}

// Open settings window
const popBtn = document.getElementById("openWindow");
if (popBtn) {
  popBtn.addEventListener("click", () => {
    const url = chrome.runtime.getURL("settings.html");
    const width = 520;
    const height = 580;
    const left = Math.round((screen.width - width) / 2);
    const top = Math.round((screen.height - height) / 2);
    // Ask background to create the window (more reliable)
    try {
      chrome.runtime.sendMessage({ action: "createWindow", url, width, height, left, top }, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.success) {
          // fallback
          window.open(url, "_blank", `width=${width},height=${height},left=${left},top=${top}`);
        }
      });
    } catch (err) {
      window.open(url, "_blank", `width=${width},height=${height},left=${left},top=${top}`);
    }
  });
}

// document.getElementById("confirmPaste").addEventListener("click", async () => {
//   saveValues();
//   const stmtPidList = document.getElementById("statements").value.split(",").map(Number);
//   const lineNumber = Number(document.getElementById("lineNumber").value);
//   const fromCompPid = Number(document.getElementById("fromCompPid").value);
//   const toCompPid = Number(document.getElementById("toCompPid").value);
//   const accessToken = document.getElementById("accessToken").value;
//   const clientId = document.getElementById("clientId").value;
//   const contextId = document.getElementById("contextId").value;

//   const url = `https://goldpointsystems.accelq.io/awb/api/goldpointsystems/GoldPointSystems_Project/v1/ctx/contexts/${contextId}/components/${toCompPid}/code/statements/paste/${fromCompPid}`;
//   const payload = { stmtPidList, copy: true, lineNumber, toCompPid, fromCompPid };

// const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
// chrome.scripting.executeScript({
//   target: { tabId: tab.id },
//   func: async (url, payload, accessToken, clientId) => {
//     try {
//       const res = await fetch(url, {
//         method: "PUT",
//         headers: {
//           "Content-Type": "application/json",
//           "access_token": accessToken,
//           "client_id": clientId
//         },
//         body: JSON.stringify(payload)
//       });

//       const data = await res.json();

//       if (!res.ok || data.message?.toLowerCase().includes("failed")) {
//         alert("Error: " + (data.message || JSON.stringify(data)));
//       } else {
//         console.log("Paste successful:", data);

//         // Fallback: reload the page to refresh view
//         location.reload();
//       }
//     } catch (err) {
//       alert("Error: " + err);
//     }
//   },
//   args: [url, payload, accessToken, clientId]
// });


// });