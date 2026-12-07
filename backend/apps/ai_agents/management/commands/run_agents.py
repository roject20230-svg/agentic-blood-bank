"""`python manage.py run_agents` — run the daily AI agents on this machine (local development, seed).

Same agents as GitHub Actions (ai/agents/graph.py), but in-process: the context is built and the
result is stored directly instead of over HTTP. The LLM is used when GROQ_API_KEY / GEMINI_API_KEY /
OLLAMA_BASE_URL is set; otherwise the written templates are used.
"""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.ai_agents import llm
from apps.ai_agents.agents import AgentRunService, build_context
from apps.ai_agents.models import AgentRun
from apps.ai_agents.runner import load_graph


class Command(BaseCommand):
    help = "Run the daily AI agents locally (inventory watch, donor outreach, reports)."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--no-llm", action="store_true", help="Use the written templates only.")

    def handle(self, *args: Any, **options: Any) -> None:
        graph = load_graph()
        if graph is None:
            raise CommandError("The ai/ folder is not next to backend/, so the agents cannot be loaded.")
        context = build_context(timezone.localdate())
        payload = graph.run_cycle(context, None if options["no_llm"] else llm.complete_json)
        run = AgentRunService().record(payload, source=AgentRun.Source.LOCAL)
        summary = f"Agent run {run.pk}: {run.decisions.count()} decisions ({run.llm_provider})."
        self.stdout.write(self.style.SUCCESS(summary))
        self.stdout.write(run.report_en)
