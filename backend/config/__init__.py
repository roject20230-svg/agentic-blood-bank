try:  # Celery is optional at import time (e.g. tooling without Celery installed)
    from .celery import app as celery_app

    __all__ = ("celery_app",)
except ImportError:  # pragma: no cover
    pass
