"""
ChatArchive local server
Start: python server.py
Default port: localhost:8765
"""

import json
import hashlib
import re
from pathlib import Path
from datetime import datetime, timezone, timedelta

TZ_CST = timezone(timedelta(hours=8))

def now_cst() -> str:
    return datetime.now(TZ_CST).strftime("%Y-%m-%dT%H:%M:%S+08:00")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ── Paths ─────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)
INDEX_FILE = DATA_DIR / "conversations.json"

# ── FastAPI setup ─────────────────────────────────────────
app = FastAPI(title="ChatArchive", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# ── Data models ───────────────────────────────────────────
class Message(BaseModel):
    role: str       # "user" | "assistant"
    content: str

class ConversationIn(BaseModel):
    platform: str   # "claude" | "chatgpt" | "gemini" | "doubao" | "deepseek"
    url: str
    title: str
    messages: list[Message]

# ── Helpers ───────────────────────────────────────────────
def url_to_id(platform: str, url: str) -> str:
    """Generate a stable short ID from platform + URL."""
    digest = hashlib.md5(url.encode()).hexdigest()[:8]
    return f"{platform}_{digest}"

def load_index() -> list[dict]:
    if INDEX_FILE.exists():
        return json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    return []

def save_index(index: list[dict]):
    INDEX_FILE.write_text(
        json.dumps(index, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

def title_to_slug(title: str) -> str:
    """Convert title to a safe filename segment (max 20 chars)."""
    slug = re.sub(r'[\\/:*?"<>|\s]+', '_', title.strip())
    return slug[:20].strip('_') or "untitled"

def get_conv_path(platform: str, conv_id: str, title: str) -> Path:
    folder = DATA_DIR / platform
    folder.mkdir(exist_ok=True)
    slug = title_to_slug(title)
    return folder / f"{slug}_{conv_id}.json"

def find_existing_path(platform: str, conv_id: str) -> Path | None:
    """Find an existing file by conv_id (title may have changed)."""
    folder = DATA_DIR / platform
    if not folder.exists():
        return None
    matches = list(folder.glob(f"*_{conv_id}.json"))
    return matches[0] if matches else None

def is_duplicate(existing: dict, new_messages: list[dict]) -> bool:
    """
    Skip write if content is identical to the saved version:
    same message count AND same last message content.
    """
    old_msgs = existing.get("messages", [])
    if len(old_msgs) != len(new_messages):
        return False
    if not old_msgs:
        return True
    return old_msgs[-1].get("content") == new_messages[-1].get("content")

# ── Endpoints ─────────────────────────────────────────────
@app.post("/save")
def save_conversation(data: ConversationIn):
    conv_id = url_to_id(data.platform, data.url)
    conv_path = get_conv_path(data.platform, conv_id, data.title)
    now = now_cst()

    # Strip to role + content only; order matches DOM (guaranteed by extension)
    messages = [{"role": m.role, "content": m.content} for m in data.messages]

    existing_path = find_existing_path(data.platform, conv_id)
    if existing_path and existing_path.exists():
        existing = json.loads(existing_path.read_text(encoding="utf-8"))
        created_at = existing.get("created_at", now)

        # Skip if nothing changed
        if is_duplicate(existing, messages):
            return {
                "status": "duplicate",
                "conversation_id": conv_id,
                "message_count": len(messages),
            }
        # Rename file if title changed
        if existing_path != conv_path:
            existing_path.unlink()
        status = "updated"
    else:
        created_at = now
        status = "created"

    # Write conversation file
    conversation = {
        "id": conv_id,
        "platform": data.platform,
        "url": data.url,
        "title": data.title,
        "created_at": created_at,
        "updated_at": now,
        "message_count": len(messages),
        "messages": messages,
    }
    conv_path.write_text(
        json.dumps(conversation, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

    # Update index
    index = load_index()
    entry = {
        "id": conv_id,
        "platform": data.platform,
        "title": data.title,
        "message_count": len(messages),
        "created_at": created_at,
        "updated_at": now,
    }
    index = [e for e in index if e["id"] != conv_id]
    index.insert(0, entry)
    save_index(index)

    return {
        "status": status,
        "conversation_id": conv_id,
        "message_count": len(messages),
    }


@app.get("/status")
def get_status():
    index = load_index()
    return {
        "running": True,
        "total_conversations": len(index),
        "platforms": list({e["platform"] for e in index}),
    }


# ── Entry point ───────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8765)
