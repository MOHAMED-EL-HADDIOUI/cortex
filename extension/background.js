chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "save_clip") {
    // Forward the clip data to the local Cortex Tauri API server
    fetch("http://localhost:1421/api/clip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(request.payload)
    })
    .then(res => {
      if (!res.ok) throw new Error("Cortex API rejected the request.");
      return res.json();
    })
    .then(data => sendResponse({ success: true, data }))
    .catch(error => sendResponse({ success: false, error: error.message }));

    return true; // Keep the message channel open for async response
  }
});
