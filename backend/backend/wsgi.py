"""
WSGI config for backend project.

It exposes the WSGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/6.1/howto/deployment/wsgi/
"""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')

application = get_wsgi_application()

# Searches rank against a catalogue of every ingredient and recipe line;
# build it now rather than on the first search. Only servers import this
# module, so management commands don't pay for it.
from recipes.finder import warm_catalogue  # noqa: E402

warm_catalogue()
