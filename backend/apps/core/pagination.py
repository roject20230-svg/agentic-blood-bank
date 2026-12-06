"""Pagination used by every dashboard table.

`?page=2&page_size=50` (max 100). Response: {count, next, previous, results}.
"""
from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """20 rows by default; the table may ask for up to 100."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
