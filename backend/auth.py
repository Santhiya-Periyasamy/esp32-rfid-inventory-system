import os

from flask import request


DEFAULT_ADMIN_KEY = "lab-admin"


def get_admin_key() -> str:
    return os.getenv("ADMIN_ACCESS_KEY", DEFAULT_ADMIN_KEY).strip() or DEFAULT_ADMIN_KEY


def is_admin_request() -> bool:
    provided_key = request.headers.get("X-Admin-Key", "").strip()
    return provided_key == get_admin_key()
