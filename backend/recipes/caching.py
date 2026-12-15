"""A small cache for the API's whole-archive answers.

The site stats and the popular-ingredients list are read on most page loads,
and each counts across every recipe (0.1-0.2 s). They only change when data
does, so they are cached until the next write:

- writes in the server (saves and deletes) clear the cache through signals;
- management commands that write data clear it when they finish
  (``@clears_api_cache``), and the default cache is file-based so the
  server sees that.

Browsers may also keep the answers for ``BROWSER_MAX_AGE`` seconds.
"""

import functools

from django.core.cache import cache
from django.utils.cache import patch_cache_control

KEY_PREFIX = "api:"
TIMEOUT = 24 * 60 * 60
BROWSER_MAX_AGE = 300
KEYS = ("stats", "popular")


def cached(name, build):
    """The cached value for ``name``, built and stored on a miss."""
    key = KEY_PREFIX + name
    value = cache.get(key)
    if value is None:
        value = build()
        cache.set(key, value, TIMEOUT)
    return value


def clear_api_cache(**kwargs):
    """Forget every cached answer; also a signal receiver."""
    cache.delete_many([KEY_PREFIX + name for name in KEYS])


def clears_api_cache(handle):
    """Decorate a management command's ``handle`` that writes data."""

    @functools.wraps(handle)
    def wrapper(*args, **kwargs):
        try:
            return handle(*args, **kwargs)
        finally:
            clear_api_cache()

    return wrapper


def browser_cacheable(response):
    patch_cache_control(response, public=True, max_age=BROWSER_MAX_AGE)
