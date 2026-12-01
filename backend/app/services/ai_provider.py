import json
import httpx
from typing import Optional, Dict, Any
from app.core.config import settings

class LLMProvider:
    """
    Model-agnostic LLM abstraction (PRD Section 8.1 & 8.3).
    Never exposes API keys to frontend. Falls back gracefully if no external key is set.
    """
    def is_configured(self) -> bool:
        if settings.LLM_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
            return True
        if settings.LLM_PROVIDER == "openai" and settings.OPENAI_API_KEY:
            return True
        return False

    def generate_json_or_text(self, system_prompt: str, user_prompt: str, expect_json: bool = False) -> Optional[Any]:
        if not self.is_configured():
            return None

        try:
            if settings.LLM_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={settings.GEMINI_API_KEY}"
                payload = {
                    "contents": [{"role": "user", "parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}],
                    "generationConfig": {"temperature": 0.1}
                }
                if expect_json:
                    payload["generationConfig"]["responseMimeType"] = "application/json"
                with httpx.Client(timeout=15.0) as client:
                    resp = client.post(url, json=payload)
                    resp.raise_for_status()
                    data = resp.json()
                    text = data["candidates"][0]["content"]["parts"][0]["text"]
                    return json.loads(text) if expect_json else text

            elif settings.LLM_PROVIDER == "openai" and settings.OPENAI_API_KEY:
                url = "https://api.openai.com/v1/chat/completions"
                headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
                payload: Dict[str, Any] = {
                    "model": "gpt-4o-mini",
                    "temperature": 0.1,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ]
                }
                if expect_json:
                    payload["response_format"] = {"type": "json_object"}
                with httpx.Client(timeout=15.0) as client:
                    resp = client.post(url, headers=headers, json=payload)
                    resp.raise_for_status()
                    text = resp.json()["choices"][0]["message"]["content"]
                    return json.loads(text) if expect_json else text
        except Exception:
            return None
        return None

llm_provider = LLMProvider()
