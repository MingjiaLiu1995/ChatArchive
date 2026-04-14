/**
 * ChatArchive Content Script
 * Responds to two message types from popup.js:
 *   CHATLOG_PREVIEW  → returns { title, messageCount }
 *   CHATLOG_EXTRACT  → returns { title, messages }
 */

// ── Per-platform extractors (each implemented independently for easier debugging) ──

const EXTRACTORS = {

  // ── Claude ──────────────────────────────────────────────
  claude() {
    const messages = [];

    // Strategy A: data-testid (newer versions)
    let turns = document.querySelectorAll('[data-testid="human-turn"], [data-testid="ai-turn"]');

    // Strategy B: class-based fallback
    if (turns.length === 0) {
      turns = document.querySelectorAll('.human-turn, .ai-turn');
    }

    if (turns.length > 0) {
      turns.forEach((el) => {
        const isUser = el.dataset.testid === "human-turn" || el.classList.contains("human-turn");
        const role = isUser ? "user" : "assistant";

        const contentEl =
          el.querySelector('.font-claude-message') ||
          el.querySelector('[class*="prose"]') ||
          el.querySelector('[class*="message"]') ||
          el;

        const content = contentEl.innerText?.trim();
        if (!content) return;

        // Deduplicate adjacent identical messages
        const last = messages[messages.length - 1];
        if (last && last.role === role && last.content === content) return;
        messages.push({ role, content });
      });
    } else {
      // Strategy C: generic fallback
      document.querySelectorAll('[data-testid]').forEach((el) => {
        const tid = el.dataset.testid || "";
        if (!tid.includes("turn")) return;
        const role = tid.includes("human") ? "user" : "assistant";
        const content = el.innerText?.trim();
        if (!content) return;
        messages.push({ role, content });
      });
    }

    return messages;
  },

  // ── ChatGPT ──────────────────────────────────────────────
  chatgpt() {
    const messages = [];

    let turns = document.querySelectorAll('[data-message-author-role]');

    if (turns.length > 0) {
      turns.forEach((el) => {
        const role = el.dataset.messageAuthorRole === "user" ? "user" : "assistant";

        const contentEl =
          role === "user"
            ? (el.querySelector('.whitespace-pre-wrap') || el)
            : (el.querySelector('.markdown') || el.querySelector('[class*="prose"]') || el);

        const content = contentEl.innerText?.trim();
        if (!content) return;

        // Deduplicate adjacent identical messages
        const last = messages[messages.length - 1];
        if (last && last.role === role && last.content === content) return;
        messages.push({ role, content });
      });
    } else {
      // Strategy B: article tag fallback (older ChatGPT)
      document.querySelectorAll('article[data-scroll-anchor]').forEach((el) => {
        const roleEl = el.querySelector('[class*="author"]') || el.querySelector('img[alt]');
        const role = roleEl?.alt?.toLowerCase().includes("you") ? "user" : "assistant";
        const content = el.innerText?.trim();
        if (!content) return;
        messages.push({ role, content });
      });
    }

    return messages;
  },

  // ── Doubao ───────────────────────────────────────────────
  doubao() {
    const messages = [];

    document.querySelectorAll('[data-target-id="message-box-target-id"]').forEach((el) => {
      // Elements with [data-copy-telemetry] are assistant replies; others are user messages
      const isAssistant = !!el.querySelector('[data-copy-telemetry]');
      const role = isAssistant ? "assistant" : "user";

      const contentEl = isAssistant
        ? el.querySelector('[class*="flow-markdown-body"]')
        : el.querySelector('.whitespace-pre-wrap');

      const content = contentEl?.innerText?.trim();
      if (!content) return;

      messages.push({ role, content });
    });

    return messages;
  },

  // ── DeepSeek ─────────────────────────────────────────────
  deepseek() {
    const messages = [];

    document.querySelectorAll('.ds-message').forEach((el) => {
      // User messages have an extra hashed class (classList.length > 2); assistant has exactly 2
      const isUser = el.classList.length > 2;
      const role = isUser ? "user" : "assistant";

      const content = isUser
        ? el.querySelector('div')?.innerText?.trim()
        : el.querySelector('.ds-markdown')?.innerText?.trim(); // skips the thinking block automatically

      if (!content) return;
      messages.push({ role, content });
    });

    return messages;
  },

  // ── Gemini ───────────────────────────────────────────────
  gemini() {
    const messages = [];

    document.querySelectorAll('user-query, model-response').forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const role = tag === "user-query" ? "user" : "assistant";

      const contentEl = role === "user"
        ? el.querySelector('.query-content')
        : el.querySelector('message-content');

      const content = contentEl?.innerText?.trim();
      if (!content) return;

      messages.push({ role, content });
    });

    return messages;
  },
};

// ── Main extraction function ──────────────────────────────
function extractConversation(platform) {
  const extractor = EXTRACTORS[platform];
  if (!extractor) return null;

  const messages = extractor();

  console.log(`[ChatArchive] platform=${platform}, messages=${messages.length}`, messages);

  // Extract title: clean page title, or fall back to first user message
  let title = document.title?.replace(/ [-|].*$/, "").trim();
  if (!title || title.length < 3) {
    const firstUser = messages.find((m) => m.role === "user");
    title = firstUser ? firstUser.content.slice(0, 50) : "Untitled";
  }

  return { title, messages };
}

// ── Message listener ─────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "CHATLOG_PREVIEW") {
    const data = extractConversation(msg.platform);
    sendResponse(
      data
        ? { title: data.title, messageCount: data.messages.length }
        : { title: "(Could not detect conversation)", messageCount: 0 }
    );
    return true;
  }

  if (msg.type === "CHATLOG_EXTRACT") {
    const data = extractConversation(msg.platform);
    sendResponse(data || { title: "Untitled", messages: [] });
    return true;
  }
});
