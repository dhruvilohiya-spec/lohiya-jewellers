"""Vercel serverless function: POST /api/chat

Receives {"messages": [{"role": "user"|"assistant", "content": "..."}]}
and returns {"reply": "..."} from the Pinecone Assistant.

Environment variables (set in Vercel, never in the code):
  PINECONE_API_KEY         required
  PINECONE_ASSISTANT_NAME  optional, defaults to "gems"
"""
import json
import os
import re
import sys
from http.server import BaseHTTPRequestHandler

MAX_CHARS = 500      # longest single message we accept
MAX_MESSAGES = 8     # how much recent conversation we send along
MAX_BODY = 20000     # bytes

CITATION = re.compile(r"\s*\[\d+(?:\s*,\s*pp?\.\s*[\d\s,\-–]+)?\]")


def clean_reply(text):
    text = CITATION.sub("", text or "").strip()
    # drop quote marks wrapped around a whole reply, and a stray full stop after them
    if len(text) > 2 and text[0] == '"' and text.rstrip('.').endswith('"'):
        text = text.rstrip('.')[1:-1].strip()
        if text and text[-1] not in ".!?":
            text += "."
    # the chat window shows plain text, so remove markdown bold marks
    return text.replace("**", "")


class handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            length = int(self.headers.get("content-length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            return self._send(400, {"error": "bad_request"})

        try:
            data = json.loads(self.rfile.read(length))
            raw = data["messages"]
            if not isinstance(raw, list):
                raise ValueError
        except Exception:
            return self._send(400, {"error": "bad_request"})

        messages = []
        for m in raw[-MAX_MESSAGES:]:
            if not isinstance(m, dict):
                continue
            role = m.get("role")
            content = m.get("content")
            if role in ("user", "assistant") and isinstance(content, str) and content.strip():
                messages.append({"role": role, "content": content.strip()[:MAX_CHARS]})
        while messages and messages[0]["role"] != "user":
            messages.pop(0)
        if not messages or messages[-1]["role"] != "user":
            return self._send(400, {"error": "bad_request"})

        api_key = os.environ.get("PINECONE_API_KEY")
        if not api_key:
            return self._send(503, {"error": "not_configured"})

        try:
            from pinecone import Pinecone

            pc = Pinecone(api_key=api_key)
            name = os.environ.get("PINECONE_ASSISTANT_NAME", "gems")
            if hasattr(pc.assistant, "Assistant"):
                # older SDK: assistant object, then .chat()
                assistant = pc.assistant.Assistant(assistant_name=name)
                try:
                    from pinecone_plugins.assistant.models.chat import Message
                    chat_messages = [Message(role=m["role"], content=m["content"]) for m in messages]
                except ImportError:
                    chat_messages = messages
                resp = assistant.chat(messages=chat_messages)
            else:
                # newer SDK: chat directly on pc.assistant
                resp = pc.assistant.chat(assistant_name=name, messages=messages)
            try:
                text = resp["message"]["content"]
            except Exception:
                text = resp.message.content
            return self._send(200, {"reply": clean_reply(text)})
        except Exception as exc:  # never show internals to visitors
            print("chat error:", repr(exc), file=sys.stderr)
            return self._send(502, {"error": "upstream"})

    def do_GET(self):
        return self._send(405, {"error": "use_post"})
