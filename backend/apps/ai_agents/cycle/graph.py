"""Coordinator agent: the daily agent cycle as a LangGraph state graph.

    context ──► inventory_watch ──► donor_outreach ──► reports ──► payload
     (API)       (days of cover,      (who needs donors,   (daily briefing,
                  expiry waste)        why; drafts only)    LLM or template)

`run_cycle(context, llm_json)` is a pure function: the same code runs in GitHub Actions
(over HTTP, ai/agents/run.py) and on a laptop (`python manage.py run_agents`).
LangGraph is used when installed (GitHub Actions installs it); otherwise the same three
nodes run in the same order, so local development needs nothing extra.
"""

from __future__ import annotations

from typing import Any, TypedDict

from . import outreach, report, watch
from .report import LlmJson


class AgentState(TypedDict, total=False):
    context: dict[str, Any]
    assessments: list[dict[str, Any]]
    decisions: list[dict[str, Any]]
    facts: dict[str, Any]
    report: dict[str, str]
    llm: dict[str, str]


def inventory_watch(state: AgentState) -> AgentState:
    assessments = watch.watch(state["context"])
    return {"assessments": assessments, "decisions": outreach.expiry_notices(assessments)}


def donor_outreach(state: AgentState) -> AgentState:
    return {"decisions": [*state.get("decisions", []), *outreach.plan(state["assessments"], state["context"])]}


def make_reports(llm_json: LlmJson | None):
    def reports(state: AgentState) -> AgentState:
        f = report.facts(state["assessments"], state["decisions"], state["context"])
        briefing, llm = report.write(f, llm_json)
        return {"facts": f, "report": briefing, "llm": llm}

    return reports


def build_graph(llm_json: LlmJson | None):
    """The compiled LangGraph, or None when LangGraph is not installed."""
    try:
        from langgraph.graph import END, START, StateGraph
    except ImportError:
        return None
    graph = StateGraph(AgentState)
    graph.add_node("inventory_watch", inventory_watch)
    graph.add_node("donor_outreach", donor_outreach)
    graph.add_node("reports", make_reports(llm_json))
    graph.add_edge(START, "inventory_watch")
    graph.add_edge("inventory_watch", "donor_outreach")
    graph.add_edge("donor_outreach", "reports")
    graph.add_edge("reports", END)
    return graph.compile()


def run_cycle(context: dict[str, Any], llm_json: LlmJson | None = None) -> dict[str, Any]:
    """Run the three agents on the context; return what POST /api/jobs/agent-run/ expects."""
    compiled = build_graph(llm_json)
    if compiled is not None:
        state: AgentState = compiled.invoke({"context": context})
        engine = "langgraph"
    else:
        state = {"context": context}
        for node in (inventory_watch, donor_outreach, make_reports(llm_json)):
            state.update(node(state))
        engine = "sequential"
    facts = {**state["facts"], "engine": engine}
    return {"llm": state["llm"], "report": state["report"], "facts": facts, "decisions": state["decisions"]}
