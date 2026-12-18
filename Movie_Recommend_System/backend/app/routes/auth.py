from urllib.parse import urlsplit

from flask import Blueprint, g, jsonify, request

from app.auth_utils import create_token, hash_password, login_required, verify_password
from app.config.settings import settings
from app.database import db
from app.middleware.rate_limit import client_ip, rate_limit
from app.models import User
from app.security.audit import log_auth_failure
from app.security.password_policy import validate_password

auth_bp = Blueprint("auth", __name__)


def _auth_response(user: User, status: int = 200):
  token = create_token(user.id, user.email)
  origin = request.headers.get("Origin")
  frontend_origin = (settings.FRONTEND_URL or "").rstrip("/").lower()
  same_origin = bool(origin and (
    urlsplit(origin).netloc.lower() == request.host.lower()
    or origin.rstrip("/").lower() == frontend_origin
  ))
  response = jsonify({
    **({} if same_origin else {"token": token}),
    "user": _user_json(user),
  })
  if status != 200:
    response.status_code = status
  response.set_cookie(
    "cinemate_access",
    token,
    max_age=settings.JWT_EXPIRY_HOURS * 60 * 60,
    httponly=True,
    secure=settings.ENV == "production",
    samesite="Lax",
    path="/",
  )
  return response


@auth_bp.route("/api/auth/register", methods=["POST"])
@rate_limit(max_requests=10, window_sec=300)
def register():
  data = request.get_json() or {}
  email = (data.get("email") or "").strip().lower()
  password = data.get("password") or ""
  name = (data.get("display_name") or "").strip() or email.split("@")[0]

  if not email or "@" not in email:
    return jsonify({"error": "Valid email required"}), 400

  policy_error = validate_password(password)
  if policy_error:
    return jsonify({"error": policy_error}), 400

  if User.query.filter_by(email=email).first():
    return jsonify({"error": "Email already registered"}), 409

  user = User(email=email, password_hash=hash_password(password), display_name=name)
  db.session.add(user)
  db.session.commit()
  return _auth_response(user, 201)


@auth_bp.route("/api/auth/login", methods=["POST"])
@rate_limit(max_requests=15, window_sec=300)
def login():
  data = request.get_json() or {}
  email = (data.get("email") or "").strip().lower()
  password = data.get("password") or ""
  user = User.query.filter_by(email=email).first()
  if not user or not verify_password(user.password_hash, password):
    log_auth_failure("login_failed", email, client_ip())
    return jsonify({"error": "Invalid credentials"}), 401
  return _auth_response(user)


@auth_bp.route("/api/auth/logout", methods=["POST"])
def logout():
  response = jsonify({"ok": True})
  response.delete_cookie(
    "cinemate_access",
    path="/",
    secure=settings.ENV == "production",
    httponly=True,
    samesite="Lax",
  )
  return response


@auth_bp.route("/api/auth/me", methods=["GET"])
@login_required
def me():
  user = db.session.get(User, g.user_id)
  if not user:
    return jsonify({"error": "User not found"}), 404
  return jsonify(_user_json(user))


def _user_json(user: User) -> dict:
  return {
    "id": user.id,
    "email": user.email,
    "display_name": user.display_name,
    "created_at": user.created_at.isoformat() if user.created_at else None,
  }
