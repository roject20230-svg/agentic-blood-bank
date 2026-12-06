"""Edge caching for PUBLIC, non-personal GET responses (home page data).

Why: the API runs as a serverless function in US East; visitors are in Egypt.
`Vercel-CDN-Cache-Control` lets Vercel's nearest edge (Frankfurt) keep a copy
for a short time, so the home page gets its data in milliseconds and the
function rarely cold-starts. Browsers are not affected (that header is read
and removed by Vercel only), and Docker/local runs simply ignore it.

Never use this on a view that depends on the user (auth, profile, dashboards).
"""
from __future__ import annotations

from rest_framework.response import Response


def edge_cached(response: Response, seconds: int, stale_seconds: int | None = None) -> Response:
    """Mark a public response as cacheable at the edge for `seconds`.

    `stale_seconds`: how long the edge may still serve the old copy while it
    fetches a fresh one in the background (defaults to 10 × `seconds`).
    """
    stale = stale_seconds if stale_seconds is not None else seconds * 10
    response["Vercel-CDN-Cache-Control"] = f"max-age={seconds}, stale-while-revalidate={stale}"
    return response
