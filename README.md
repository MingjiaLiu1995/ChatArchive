# ChatArchive

A Chrome extension + local Python server that saves AI conversations to your machine with one click.

All data stays local — no cloud sync, no accounts.

## Supported Platforms

| Platform | URL |
|----------|-----|
| Claude | claude.ai |
| ChatGPT | chatgpt.com |
| Gemini | gemini.google.com |
| Doubao | www.doubao.com |
| DeepSeek | chat.deepseek.com |

## How It Works

```
Browser page
    │  click extension button
    ▼
Chrome Extension (content script extracts DOM)
    │  HTTP POST
    ▼
Local Python server (FastAPI on localhost:8765)
    │
    ▼
data/
├── claude/
│   └── {title}_{id}.json
├── chatgpt/
├── gemini/
├── doubao/
└── deepseek/
```

## Setup

### 1. Start the local server

```bash
pip install -r requirements.txt
python server.py
```

The server runs at `http://localhost:8765`. Keep this terminal open while using the extension.

### 2. Load the Chrome extension

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked** and select the `extension/` folder

## Usage

1. Open any supported AI chat page with an active conversation
2. Click the ChatArchive icon in your toolbar
3. The popup shows the detected platform, conversation title, and message count
4. Click **Save / Update** — the conversation is written to `data/{platform}/`

Saving the same conversation again is safe: if nothing has changed, it is skipped. If new messages were added, the file is updated in place.

## Data Format

Each conversation is saved as a JSON file named `{title}_{id}.json`:

```json
{
  "id": "claude_a1b2c3d4",
  "platform": "claude",
  "url": "https://claude.ai/chat/...",
  "title": "Discussion about RAG",
  "created_at": "2026-04-14T17:30:00+08:00",
  "updated_at": "2026-04-14T18:00:00+08:00",
  "message_count": 6,
  "messages": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

`data/conversations.json` is maintained as a lightweight index (metadata only, no message bodies).

## Adding a New Platform

See [PLATFORMS.md](PLATFORMS.md) for a step-by-step guide on how to add support for a new AI chat platform using only your browser's DevTools console.

## Project Structure

```
ChatArchive/
├── extension/
│   ├── manifest.json
│   ├── content.js       # DOM extraction per platform
│   ├── popup.html
│   └── popup.js         # Popup UI logic
├── server.py            # FastAPI local server
├── requirements.txt
├── data/                # Saved conversations (git-ignored)
│   ├── conversations.json
│   └── {platform}/
└── README.md
```

## Requirements

- Python 3.10+
- Chrome (or any Chromium-based browser)
