"""Daily agent run in GitHub Actions (after the Prophet forecast).

    API_URL=https://…/api JOBS_TOKEN=… GROQ_API_KEY=… python -m ai.agents.run

1. GET  {API_URL}/jobs/agent-context/  aggregate numbers per blood group;
2. run the coordinator graph (ai/agents/graph.py);
3. POST {API_URL}/jobs/agent-run/      decisions + daily briefing; the API logs them and
   creates outreach DRAFTS only (a human approves before any message is sent).
"""

from __future__ import annotations

import importlib.util
import json
import os
import sys
import urllib.request
from pathlib import Path

from .graph import run_cycle

LLM_FILE = Path(__file__).resolve().parents[2] / "backend" / "apps" / "ai_agents" / "llm.py"


def load_llm():
    """The backend's llm.py (one LLM client for the whole project), loaded without Django."""
    spec = importlib.util.spec_from_file_location("bloodbank_llm", LLM_FILE)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # dataclasses look the module up while the file runs
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    return module


def _call(method: str, path: str, body: object | None = None) -> object:
    request = urllib.request.Request(  # noqa: S310 - fixed https API URL from a repository variable
        f"{os.environ['API_URL'].rstrip('/')}{path}",
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"X-Jobs-Token": os.environ["JOBS_TOKEN"], "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:  # noqa: S310
        return json.loads(response.read() or b"null")


def main() -> None:
    context = _call("GET", "/jobs/agent-context/")
    payload = run_cycle(context, load_llm().complete_json)  # type: ignore[arg-type]
    result = _call("POST", "/jobs/agent-run/", payload)
    print(json.dumps({"briefing": payload["report"]["en"], "llm": payload["llm"], "result": result}, indent=2))


if __name__ == "__main__":
    main()
