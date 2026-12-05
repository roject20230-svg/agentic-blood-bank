"""WSGI entry point: gunicorn (Docker/local) and Vercel's Python runtime (`app`)."""
import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
application = get_wsgi_application()
app = application  # Vercel's Python runtime looks for a variable named `app`.
