import os
from pathlib import Path

from dotenv import load_dotenv

# Load backend/.env for local development. Values already present in the
# environment win, so deployments can continue to inject real env vars.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def env_bool(name, default=False):
    return os.getenv(name, str(default)).strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def env_list(name):
    return [
        value.strip()
        for value in os.getenv(name, "").split(",")
        if value.strip()
    ]


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("DJANGO_SECRET_KEY must be set")

DEBUG = env_bool("DJANGO_DEBUG")
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
USDA_API_KEY = os.getenv("USDA_API_KEY")
# Serve nutrition as calculated/estimated ranges. Off until the review queue
# and the accuracy check pass `manage.py nutrition_launch_check`.
NUTRITION_RANGES_LIVE = env_bool("NUTRITION_RANGES_LIVE")
