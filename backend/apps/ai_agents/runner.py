"""Load the agents from the repository's ai/ folder (it is not part of the deployed API).

The API on Vercel never imports this: there the agents run in GitHub Actions and talk to the
API over HTTP. Locally (seed, `manage.py run_agents`, tests) the folder sits next to backend/.
"""

from __future__ import annotations

import sys
from types import ModuleType

from django.conf import settings

REPO_ROOT = settings.BASE_DIR.parent


def load_graph() -> ModuleType | None:
    """ai.agents.graph, or None when the ai/ folder is not present."""
    if not (REPO_ROOT / "ai" / "agents" / "graph.py").exists():
        return None
    if str(REPO_ROOT) not in sys.path:
        sys.path.insert(0, str(REPO_ROOT))
    from ai.agents import graph  # noqa: PLC0415 - optional, loaded on demand

    return graph
