# Adding a New Platform

To add support for a new AI chat platform, all you need is your browser's DevTools and the results of a few console commands.

---

## Step 1: Open DevTools on a live conversation

1. Open the target platform with a conversation that has at least one user message and one reply
2. Press `F12`, or right-click the page → **Inspect**
3. Click the **Console** tab
4. If prompted, type `allow pasting` and press Enter

---

## Step 2: Run these discovery commands

Paste and run each command separately. Copy the output and send it over.

### Command 1 — Find custom HTML tags
```javascript
[...new Set([...document.querySelectorAll('*')].map(e => e.tagName.toLowerCase()).filter(t => t.includes('-')))].join('\n')
```
> Look for tags like `user-query` or `model-response`. Gemini uses custom elements — this is how we found them.

---

### Command 2 — Find conversation-related class names
```javascript
[...new Set([...document.querySelectorAll('[class]')].flatMap(e => [...e.classList]).filter(c => /message|chat|turn|query|response|human|assistant/i.test(c)))].join('\n')
```
> Lists all class names on the page that look conversation-related. Helps narrow down the message containers.

---

### Command 3 — Inspect a user message element
> Based on results from commands 1 or 2, pick a selector that looks like a user message container. If unsure, try this generic version first:
```javascript
console.log(document.querySelector('[data-message-author-role="user"], .human-turn, user-query')?.innerHTML.slice(0, 800));
```

---

### Command 4 — Inspect an assistant message element
```javascript
console.log(document.querySelector('[data-message-author-role="assistant"], .ai-turn, model-response')?.innerHTML.slice(0, 800));
```

---

### Command 5 — Verify the text content is complete
> Based on the structure you found above, target the inner text element directly:
```javascript
// Replace 'message-content' with the actual selector you found
console.log(document.querySelector('message-content')?.innerText);
```
> Check that the output matches exactly what is displayed on screen — no extra prefix text, no truncation.

---

## Step 3: Send the results

Share the output of all 5 commands along with the platform name and URL. That's enough to write the extractor.

---

## Reference: Supported Platforms

| Platform | URL | User message selector | Assistant content |
|----------|-----|-----------------------|-------------------|
| Claude | claude.ai | `[data-testid="human-turn"]` | `[data-testid="ai-turn"]` → `.font-claude-message` |
| ChatGPT | chatgpt.com | `[data-message-author-role="user"]` → `.whitespace-pre-wrap` | `[data-message-author-role="assistant"]` → `.markdown` |
| Gemini | gemini.google.com | `user-query` → `.query-content` | `model-response` → `message-content` |
| Doubao | www.doubao.com | `[data-target-id="message-box-target-id"]` (no `[data-copy-telemetry]`) → `.whitespace-pre-wrap` | `[data-target-id="message-box-target-id"]` (has `[data-copy-telemetry]`) → `[class*="flow-markdown-body"]` |
| DeepSeek | chat.deepseek.com | `.ds-message` (classList.length > 2) → `div` | `.ds-message` (classList.length == 2) → `.ds-markdown` |
