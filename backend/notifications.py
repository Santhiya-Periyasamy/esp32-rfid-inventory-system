import os
from datetime import datetime

import requests


BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "").strip()


def telegram_is_configured() -> bool:
    return bool(BOT_TOKEN and CHAT_ID)


def build_overdue_message(transactions: list[dict], threshold_hours: int) -> str:
    lines = [
        "Smart Lab overdue item alert",
        f"Threshold: {threshold_hours} hour(s)",
        "",
    ]

    for transaction in transactions:
        borrow_time = transaction["borrow_time"]
        if isinstance(borrow_time, datetime):
            borrow_text = borrow_time.strftime("%Y-%m-%d %H:%M:%S")
        else:
            borrow_text = str(borrow_time)

        lines.append(
            f"- {transaction['item_name']} is still OUT with {transaction['user_name']} since {borrow_text}"
        )

    return "\n".join(lines)


def build_transaction_alert_message(transaction: dict) -> str:
    borrow_time = transaction["borrow_time"]
    if isinstance(borrow_time, datetime):
        borrow_text = borrow_time.strftime("%Y-%m-%d %H:%M:%S")
    else:
        borrow_text = str(borrow_time)

    return "\n".join(
        [
            "Smart Lab manual transaction alert",
            "",
            f"Item: {transaction['item_name']}",
            f"Borrower: {transaction['user_name']}",
            f"Borrowed at: {borrow_text}",
            f"Status: {transaction['status']}",
        ]
    )


def send_telegram_alert(message: str) -> tuple[bool, str]:
    if not telegram_is_configured():
        return False, "Telegram bot settings are missing"

    url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
    payload = {"chat_id": CHAT_ID, "text": message}

    try:
        response = requests.post(url, data=payload, timeout=15)
    except requests.RequestException as exc:
        return False, f"Telegram request failed: {exc}"

    if response.status_code == 200:
        return True, "Alert sent successfully"

    return False, f"Telegram request failed: {response.text}"
