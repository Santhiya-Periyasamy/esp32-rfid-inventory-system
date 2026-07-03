from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request
from sqlalchemy import desc
from sqlalchemy.exc import IntegrityError

from db import SessionLocal
from models import Item, Transaction, User
from auth import is_admin_request
from notifications import (
    build_overdue_message,
    build_transaction_alert_message,
    send_telegram_alert,
    telegram_is_configured,
)


api = Blueprint("api", __name__)

# Current scanned user is kept in process memory for the single-station workflow.
active_session = {"user_id": None}
scanner_state = {"mode": "user"}


def _json_error(message: str, status_code: int):
    return jsonify({"error": message}), status_code


def _get_payload():
    payload = request.get_json(silent=True)
    if isinstance(payload, dict):
        return payload
    return {}


def _extract_uid(payload: dict, *keys: str) -> str | None:
    for key in keys:
        value = payload.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _format_transaction(transaction: Transaction) -> dict:
    action = transaction.status
    display_time = transaction.return_time or transaction.borrow_time
    return {
        "id": transaction.id,
        "user_id": transaction.user.id,
        "user_name": transaction.user.name,
        "user_uid": transaction.user.rfid_uid,
        "item_id": transaction.item.id,
        "item_name": transaction.item.name,
        "item_uid": transaction.item.rfid_uid,
        "borrow_time": transaction.borrow_time.isoformat(
            sep=" ", timespec="seconds"
        ),
        "return_time": (
            transaction.return_time.isoformat(sep=" ", timespec="seconds")
            if transaction.return_time
            else None
        ),
        "status": transaction.status,
        "action": action,
        "user": transaction.user.name,
        "item": transaction.item.name,
        "time": display_time.isoformat(sep=" ", timespec="seconds"),
    }


def _parse_datetime(value: str | None):
    if value is None:
        return None


def _require_admin():
    if not is_admin_request():
        return _json_error("Admin access required", 403)
    return None


@api.route("/admin/verify", methods=["GET"])
def verify_admin():
    admin_error = _require_admin()
    if admin_error:
        return admin_error
    return jsonify({"message": "Admin verified"})
    if not isinstance(value, str) or not value.strip():
        return None

    normalized = value.strip().replace("T", " ")
    try:
        return datetime.fromisoformat(normalized)
    except ValueError:
        return None


def _current_mode() -> str:
    return scanner_state["mode"]


def _set_mode(mode: str) -> None:
    scanner_state["mode"] = mode


def _get_active_user_record():
    if not active_session["user_id"]:
        return None

    db_session = SessionLocal()
    try:
        return db_session.query(User).filter_by(id=active_session["user_id"]).first()
    finally:
        db_session.close()


def _sync_item_status(db_session, item_id: int) -> None:
    item = db_session.query(Item).filter_by(id=item_id).first()
    if not item:
        return

    has_open_borrow = (
        db_session.query(Transaction)
        .filter_by(item_id=item_id, status="BORROWED")
        .first()
        is not None
    )
    item.status = "OUT" if has_open_borrow else "IN"


def _handle_user_scan(uid: str):
    db_session = SessionLocal()
    try:
        user = db_session.query(User).filter_by(rfid_uid=uid).first()
        if not user:
            return _json_error("Unknown user UID", 404)

        active_session["user_id"] = user.id
        return (
            jsonify(
                {
                    "message": f"User {user.name} selected",
                    "user": user.to_dict(),
                    "active_user_id": user.id,
                }
            ),
            200,
        )
    finally:
        db_session.close()


def _handle_item_scan(uid: str):
    if not active_session["user_id"]:
        return _json_error("Scan user first", 400)

    db_session = SessionLocal()
    try:
        item = db_session.query(Item).filter_by(rfid_uid=uid).first()
        if not item:
            return _json_error("Unknown item UID", 404)

        user = db_session.query(User).filter_by(id=active_session["user_id"]).first()
        if not user:
            active_session["user_id"] = None
            return _json_error("Active user is no longer available. Scan user again.", 400)

        current_time = datetime.now()

        if item.status == "IN":
            item.status = "OUT"
            transaction = Transaction(
                user_id=user.id,
                item_id=item.id,
                borrow_time=current_time,
                status="BORROWED",
            )
            db_session.add(transaction)
            action = "BORROWED"
        else:
            transaction = (
                db_session.query(Transaction)
                .filter_by(item_id=item.id, status="BORROWED")
                .order_by(desc(Transaction.borrow_time))
                .first()
            )
            if not transaction:
                return _json_error(
                    "Item is marked OUT but has no active borrow transaction",
                    409,
                )

            item.status = "IN"
            transaction.return_time = current_time
            transaction.status = "RETURNED"
            action = "RETURNED"

        db_session.commit()
        db_session.refresh(item)
        db_session.refresh(user)
        db_session.refresh(transaction)

        return (
            jsonify(
                {
                    "message": f"{item.name} {action}",
                    "action": action,
                    "user": user.to_dict(),
                    "item": item.to_dict(),
                    "transaction": _format_transaction(transaction),
                }
            ),
            200,
        )
    finally:
        db_session.close()


@api.route("/scan_user", methods=["POST"])
def scan_user():
    payload = _get_payload()
    uid = _extract_uid(payload, "uid", "user_id")
    if not uid:
        return _json_error("User UID is required", 400)
    _set_mode("user")
    return _handle_user_scan(uid)


@api.route("/scan_item", methods=["POST"])
def scan_item():
    payload = _get_payload()
    uid = _extract_uid(payload, "uid", "item_id")
    if not uid:
        return _json_error("Item UID is required", 400)
    _set_mode("item")
    return _handle_item_scan(uid)


@api.route("/manual_entry", methods=["POST"])
def manual_entry():
    payload = _get_payload()
    entry_type = payload.get("type")
    uid = _extract_uid(payload, "uid")

    if entry_type not in {"user", "item"}:
        return _json_error('Manual entry type must be "user" or "item"', 400)
    if not uid:
        return _json_error("UID is required", 400)

    if entry_type == "user":
        _set_mode("user")
        return _handle_user_scan(uid)
    _set_mode("item")
    return _handle_item_scan(uid)


@api.route("/rfid_scan", methods=["POST"])
def rfid_scan():
    payload = _get_payload()
    uid = _extract_uid(payload, "uid")
    mode = payload.get("type") or payload.get("mode") or _current_mode()

    if not uid:
        return _json_error("UID is required", 400)
    if mode not in {"user", "item"}:
        return _json_error('Scan type must be "user" or "item"', 400)

    _set_mode(mode)
    if mode == "user":
        return _handle_user_scan(uid)
    return _handle_item_scan(uid)


@api.route("/scanner_mode", methods=["GET"])
def get_scanner_mode():
    return jsonify({"mode": _current_mode()})


@api.route("/scanner_mode", methods=["POST"])
def set_scanner_mode():
    payload = _get_payload()
    mode = payload.get("mode")

    if mode not in {"user", "item"}:
        return _json_error('Mode must be "user" or "item"', 400)

    _set_mode(mode)
    return jsonify({"message": f"Scanner mode set to {mode}", "mode": mode})


@api.route("/active_user", methods=["GET"])
def get_active_user():
    user = _get_active_user_record()
    return jsonify(
        {
            "active_user": user.to_dict() if user else None,
        }
    )


@api.route("/active_user", methods=["DELETE"])
def clear_active_user():
    active_session["user_id"] = None
    _set_mode("user")
    return jsonify({"message": "Active user cleared"})


@api.route("/logs", methods=["GET"])
@api.route("/records", methods=["GET"])
def get_logs():
    db_session = SessionLocal()
    try:
        transactions = (
            db_session.query(Transaction)
            .order_by(desc(Transaction.borrow_time))
            .all()
        )
        return jsonify([_format_transaction(transaction) for transaction in transactions])
    finally:
        db_session.close()


@api.route("/transactions", methods=["GET"])
def list_transactions():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    db_session = SessionLocal()
    try:
        transactions = (
            db_session.query(Transaction)
            .order_by(desc(Transaction.borrow_time))
            .all()
        )
        return jsonify([_format_transaction(transaction) for transaction in transactions])
    finally:
        db_session.close()


@api.route("/transactions", methods=["POST"])
def create_transaction():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    payload = _get_payload()
    user_id = payload.get("user_id")
    item_id = payload.get("item_id")
    status = payload.get("status", "BORROWED")
    borrow_time = _parse_datetime(payload.get("borrow_time")) or datetime.now()
    return_time = _parse_datetime(payload.get("return_time"))

    if not isinstance(user_id, int) or not isinstance(item_id, int):
        return _json_error("user_id and item_id are required integers", 400)
    if status not in {"BORROWED", "RETURNED"}:
        return _json_error('Transaction status must be "BORROWED" or "RETURNED"', 400)
    if status == "RETURNED" and not return_time:
        return_time = datetime.now()

    db_session = SessionLocal()
    try:
        user = db_session.query(User).filter_by(id=user_id).first()
        item = db_session.query(Item).filter_by(id=item_id).first()

        if not user:
            return _json_error("User not found", 404)
        if not item:
            return _json_error("Item not found", 404)

        open_transaction = (
            db_session.query(Transaction)
            .filter_by(item_id=item.id, status="BORROWED")
            .order_by(desc(Transaction.borrow_time))
            .first()
        )
        if open_transaction and status == "BORROWED":
            return _json_error("Item already has an active borrowed transaction", 409)

        transaction = Transaction(
            user_id=user.id,
            item_id=item.id,
            borrow_time=borrow_time,
            return_time=return_time,
            status=status,
        )
        item.status = "OUT" if status == "BORROWED" else "IN"

        db_session.add(transaction)
        db_session.commit()
        db_session.refresh(transaction)
        db_session.refresh(item)

        return (
            jsonify(
                {
                    "message": "Transaction created",
                    "transaction": _format_transaction(transaction),
                    "item": item.to_dict(),
                }
            ),
            201,
        )
    finally:
        db_session.close()


@api.route("/transactions/<int:transaction_id>", methods=["PATCH"])
def update_transaction(transaction_id: int):
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    payload = _get_payload()
    status = payload.get("status")

    if status not in {"BORROWED", "RETURNED"}:
        return _json_error('Transaction status must be "BORROWED" or "RETURNED"', 400)

    db_session = SessionLocal()
    try:
        transaction = db_session.query(Transaction).filter_by(id=transaction_id).first()
        if not transaction:
            return _json_error("Transaction not found", 404)

        item = db_session.query(Item).filter_by(id=transaction.item_id).first()
        if not item:
            return _json_error("Linked item not found", 404)

        if status == "RETURNED":
            transaction.status = "RETURNED"
            transaction.return_time = _parse_datetime(payload.get("return_time")) or datetime.now()
            item.status = "IN"
        else:
            other_open_transaction = (
                db_session.query(Transaction)
                .filter(
                    Transaction.item_id == transaction.item_id,
                    Transaction.status == "BORROWED",
                    Transaction.id != transaction.id,
                )
                .order_by(desc(Transaction.borrow_time))
                .first()
            )
            if other_open_transaction:
                return _json_error("Item already has another active borrowed transaction", 409)

            transaction.status = "BORROWED"
            transaction.return_time = None
            item.status = "OUT"

        db_session.commit()
        db_session.refresh(transaction)
        db_session.refresh(item)

        return jsonify(
            {
                "message": "Transaction updated",
                "transaction": _format_transaction(transaction),
                "item": item.to_dict(),
            }
        )
    finally:
        db_session.close()


@api.route("/transactions/<int:transaction_id>", methods=["DELETE"])
def delete_transaction(transaction_id: int):
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    db_session = SessionLocal()
    try:
        transaction = db_session.query(Transaction).filter_by(id=transaction_id).first()
        if not transaction:
            return _json_error("Transaction not found", 404)

        item_id = transaction.item_id
        db_session.delete(transaction)
        db_session.flush()
        _sync_item_status(db_session, item_id)
        db_session.commit()

        return jsonify({"message": "Transaction deleted"})
    finally:
        db_session.close()


@api.route("/alerts/overdue", methods=["POST"])
def send_overdue_alert():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    payload = _get_payload()
    threshold_hours = payload.get("threshold_hours", 24)

    if not isinstance(threshold_hours, int) or threshold_hours <= 0:
        return _json_error("threshold_hours must be a positive integer", 400)
    if not telegram_is_configured():
        return _json_error(
            "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.",
            500,
        )

    cutoff_time = datetime.now() - timedelta(hours=threshold_hours)
    db_session = SessionLocal()
    try:
        overdue_transactions = (
            db_session.query(Transaction)
            .filter(
                Transaction.status == "BORROWED",
                Transaction.return_time.is_(None),
                Transaction.borrow_time <= cutoff_time,
            )
            .order_by(Transaction.borrow_time.asc())
            .all()
        )

        if not overdue_transactions:
            return jsonify(
                {
                    "message": "No overdue borrowed items found",
                    "overdue_count": 0,
                }
            )

        message = build_overdue_message(
            [
                {
                    "item_name": transaction.item.name,
                    "user_name": transaction.user.name,
                    "borrow_time": transaction.borrow_time,
                }
                for transaction in overdue_transactions
            ],
            threshold_hours,
        )

        ok, detail = send_telegram_alert(message)
        if not ok:
            return _json_error(detail, 502)

        return jsonify(
            {
                "message": "Overdue alert sent to admin",
                "overdue_count": len(overdue_transactions),
                "details": detail,
            }
        )
    finally:
        db_session.close()


@api.route("/transactions/<int:transaction_id>/alert", methods=["POST"])
def send_transaction_alert(transaction_id: int):
    admin_error = _require_admin()
    if admin_error:
        return admin_error
    if not telegram_is_configured():
        return _json_error(
            "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.",
            500,
        )

    db_session = SessionLocal()
    try:
        transaction = db_session.query(Transaction).filter_by(id=transaction_id).first()
        if not transaction:
            return _json_error("Transaction not found", 404)

        message = build_transaction_alert_message(
            {
                "item_name": transaction.item.name,
                "user_name": transaction.user.name,
                "borrow_time": transaction.borrow_time,
                "status": transaction.status,
            }
        )
        ok, detail = send_telegram_alert(message)
        if not ok:
            return _json_error(detail, 502)

        return jsonify(
            {
                "message": "Transaction alert sent to admin",
                "transaction_id": transaction.id,
                "details": detail,
            }
        )
    finally:
        db_session.close()


@api.route("/users", methods=["GET"])
def list_users():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    db_session = SessionLocal()
    try:
        users = db_session.query(User).order_by(User.name.asc()).all()
        return jsonify([user.to_dict() for user in users])
    finally:
        db_session.close()


@api.route("/users", methods=["POST"])
def create_user():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    payload = _get_payload()
    name = payload.get("name")
    uid = _extract_uid(payload, "uid", "rfid_uid")

    if not isinstance(name, str) or not name.strip():
        return _json_error("User name is required", 400)
    if not uid:
        return _json_error("User UID is required", 400)

    db_session = SessionLocal()
    try:
        user = User(name=name.strip(), rfid_uid=uid)
        db_session.add(user)
        db_session.commit()
        db_session.refresh(user)
        return jsonify({"message": "User created", "user": user.to_dict()}), 201
    except IntegrityError:
        db_session.rollback()
        return _json_error("User UID already exists", 409)
    finally:
        db_session.close()


@api.route("/users/<int:user_id>", methods=["DELETE"])
def delete_user(user_id: int):
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    db_session = SessionLocal()
    try:
        user = db_session.query(User).filter_by(id=user_id).first()
        if not user:
            return _json_error("User not found", 404)

        has_transactions = (
            db_session.query(Transaction).filter_by(user_id=user.id).first() is not None
        )
        if has_transactions:
            return _json_error(
                "Cannot delete user with existing transactions", 409
            )

        if active_session["user_id"] == user.id:
            active_session["user_id"] = None

        db_session.delete(user)
        db_session.commit()
        return jsonify({"message": "User deleted"})
    finally:
        db_session.close()


@api.route("/items", methods=["GET"])
def list_items():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    db_session = SessionLocal()
    try:
        items = db_session.query(Item).order_by(Item.name.asc()).all()
        return jsonify([item.to_dict() for item in items])
    finally:
        db_session.close()


@api.route("/items", methods=["POST"])
def create_item():
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    payload = _get_payload()
    name = payload.get("name")
    uid = _extract_uid(payload, "uid", "rfid_uid")
    status = payload.get("status", "IN")

    if not isinstance(name, str) or not name.strip():
        return _json_error("Item name is required", 400)
    if not uid:
        return _json_error("Item UID is required", 400)
    if status not in {"IN", "OUT"}:
        return _json_error('Item status must be "IN" or "OUT"', 400)

    db_session = SessionLocal()
    try:
        item = Item(name=name.strip(), rfid_uid=uid, status=status)
        db_session.add(item)
        db_session.commit()
        db_session.refresh(item)
        return jsonify({"message": "Item created", "item": item.to_dict()}), 201
    except IntegrityError:
        db_session.rollback()
        return _json_error("Item UID already exists", 409)
    finally:
        db_session.close()


@api.route("/items/<int:item_id>", methods=["DELETE"])
def delete_item(item_id: int):
    admin_error = _require_admin()
    if admin_error:
        return admin_error

    db_session = SessionLocal()
    try:
        item = db_session.query(Item).filter_by(id=item_id).first()
        if not item:
            return _json_error("Item not found", 404)

        has_transactions = (
            db_session.query(Transaction).filter_by(item_id=item.id).first() is not None
        )
        if has_transactions:
            return _json_error(
                "Cannot delete item with existing transactions", 409
            )

        db_session.delete(item)
        db_session.commit()
        return jsonify({"message": "Item deleted"})
    finally:
        db_session.close()
