const API = "http://localhost:8765";

const PLATFORM_NAMES = {
  claude: "Claude",
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  doubao: "Doubao",
  deepseek: "DeepSeek",
};

// Initialize popup: detect platform, load preview data
document.addEventListener("DOMContentLoaded", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab.url || "";

  const platform = detectPlatform(url);
  if (!platform) {
    document.getElementById("unsupported").style.display = "block";
    return;
  }

  document.getElementById("main-body").style.display = "block";
  document.getElementById("info-platform").textContent = PLATFORM_NAMES[platform] || platform;

  // Show last saved time from local storage
  const storageKey = `last_saved_${platform}_${tab.id}`;
  chrome.storage.local.get([storageKey], (res) => {
    if (res[storageKey]) {
      document.getElementById("last-saved").textContent =
        "Last saved: " + formatRelativeTime(res[storageKey]);
    }
  });

  // Request preview data (title + message count) from content script
  try {
    const preview = await chrome.tabs.sendMessage(tab.id, {
      type: "CHATLOG_PREVIEW",
      platform,
    });
    if (preview && preview.title) {
      document.getElementById("info-title").textContent = truncate(preview.title, 22);
      document.getElementById("info-count").textContent = `${preview.messageCount} messages`;
    }
  } catch (e) {
    document.getElementById("info-title").textContent = "(Reload page and try again)";
  }

  // Save button handler
  document.getElementById("btn-save").addEventListener("click", async () => {
    const btn = document.getElementById("btn-save");
    const statusEl = document.getElementById("status-line");
    btn.disabled = true;
    btn.textContent = "Saving…";
    statusEl.className = "status-line";
    statusEl.textContent = "";

    try {
      // Ask content script to extract full conversation
      const data = await chrome.tabs.sendMessage(tab.id, {
        type: "CHATLOG_EXTRACT",
        platform,
      });

      if (!data || !data.messages || data.messages.length === 0) {
        throw new Error("No conversation content found. Make sure the page is fully loaded.");
      }

      // POST to local server
      const resp = await fetch(`${API}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          url: tab.url,
          title: data.title,
          messages: data.messages,
        }),
      });

      if (!resp.ok) throw new Error(`Server returned ${resp.status}`);
      const result = await resp.json();

      // Show result
      const actionMap = {
        created: "✅ Saved",
        updated: "✅ Updated",
        duplicate: "⏭️ No changes, skipped",
      };
      const action = actionMap[result.status] || "✅ Done";
      statusEl.textContent = result.status === "duplicate"
        ? action
        : `${action} · ${result.message_count} messages`;
      statusEl.className = "status-line success";

      // Refresh displayed title and count
      document.getElementById("info-title").textContent = truncate(data.title, 22);
      document.getElementById("info-count").textContent = `${result.message_count} messages`;

      // Record save time
      const nowISO = new Date().toISOString();
      chrome.storage.local.set({ [storageKey]: nowISO });
      document.getElementById("last-saved").textContent =
        "Last saved: " + formatRelativeTime(nowISO);

      btn.textContent = "Save / Update again";
    } catch (err) {
      statusEl.textContent = err.message.includes("fetch")
        ? "❌ Local server not running. Please start python server.py"
        : "❌ " + err.message;
      statusEl.className = "status-line error";
      btn.textContent = "Save / Update";
    } finally {
      btn.disabled = false;
    }
  });
});

// ── Utility functions ─────────────────────────────────────

function detectPlatform(url) {
  if (url.includes("claude.ai")) return "claude";
  if (url.includes("chatgpt.com")) return "chatgpt";
  if (url.includes("gemini.google.com")) return "gemini";
  if (url.includes("doubao.com")) return "doubao";
  if (url.includes("chat.deepseek.com")) return "deepseek";
  return null;
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max) + "…" : str;
}

function formatRelativeTime(isoStr) {
  const diff = Math.floor((Date.now() - new Date(isoStr)) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}
