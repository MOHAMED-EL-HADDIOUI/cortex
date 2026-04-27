document.addEventListener('DOMContentLoaded', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  document.getElementById('title').value = tab.title || '';
  document.getElementById('url').value = tab.url || '';

  // Execute script to grab selected text
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    function: () => window.getSelection().toString()
  }, (results) => {
    if (results && results[0] && results[0].result) {
      document.getElementById('content').value = results[0].result;
    }
  });

  document.getElementById('saveBtn').addEventListener('click', async () => {
    const title = document.getElementById('title').value;
    const url = document.getElementById('url').value;
    const content = document.getElementById('content').value;
    const tags = document.getElementById('tags').value;
    const statusEl = document.getElementById('status');

    statusEl.style.display = 'block';
    statusEl.textContent = 'Saving to Cortex...';
    statusEl.className = '';

    try {
      const response = await chrome.runtime.sendMessage({
        action: "save_clip",
        payload: { title, url, content, tags }
      });

      if (response.success) {
        statusEl.textContent = 'Saved successfully!';
        statusEl.className = 'success';
        setTimeout(() => window.close(), 1500);
      } else {
        throw new Error(response.error);
      }
    } catch (err) {
      statusEl.textContent = 'Failed: ' + err.message + ' (Is Cortex running?)';
      statusEl.className = 'error';
    }
  });
});
