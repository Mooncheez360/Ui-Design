const tabApiInfo = {};

chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (details.url.includes("/alerts")) {
      let accessToken = null, clientId = null;

      for (const header of details.requestHeaders) {
        if (header.name.toLowerCase() === "access_token") accessToken = header.value;
        if (header.name.toLowerCase() === "client_id") clientId = header.value;
      }

      // Extract context from the URL
      const contextMatch = details.url.match(/contexts\/(\d+)/);
      const contextId = contextMatch ? contextMatch[1] : null;

      tabApiInfo[details.tabId] = {
        url: details.url,
        accessToken,
        clientId,
        contextId
      };

      chrome.storage.local.set({ tabApiInfo });
      console.log(`Captured for tab ${details.tabId}:`, tabApiInfo[details.tabId]);
    }
  },
  { urls: ["*://goldpointsystems.accelq.io/*"] },
  ["requestHeaders"]
);

// Listen for requests from the popup to create a centered window. Using the background
// service worker to create windows is more reliable in some browsers/contexts.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.action === "createWindow") {
    const { url, width, height, left, top } = message;
    try {
      chrome.windows.create({ url, type: "popup", width, height, left, top }, (win) => {
        if (chrome.runtime.lastError) {
          console.error("background: windows.create failed:", chrome.runtime.lastError);
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true });
        }
      });
      // Indicate we'll call sendResponse asynchronously
      return true;
    } catch (err) {
      console.error("background: createWindow handler error", err);
      sendResponse({ success: false, error: String(err) });
    }
  }
});

// If the user clicks the toolbar action (no default_popup), open the standalone window.
// no-op: toolbar click uses popup defined in manifest




// chrome.webRequest.onBeforeSendHeaders.addListener(
//   (details) => {
//     if (details.url.includes("/alerts")) {
//       let accessToken = null, clientId = null, path = null;

//       for (const header of details.requestHeaders) {
//         if (header.name.toLowerCase() === "access_token") accessToken = header.value;
//         if (header.name.toLowerCase() === "client_id") clientId = header.value;
//         if (header.name.toLowerCase() === ":path") path = header.value;
//       }

//       const contextMatch = path ? path.match(/contexts\/(\d+)/) : null;
//       const contextId = contextMatch ? contextMatch[1] : null;

//       chrome.storage.local.set({
//         apiInfo: { path, accessToken, clientId, context: contextId }
//       });

//       console.log("Captured API info:", { path, accessToken, clientId, contextId });
//     }
//   },
//   { urls: ["*://goldpointsystems.accelq.io/*"] },
//   ["requestHeaders"]
// );

