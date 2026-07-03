# Smart Lab Asset Tracking

An RFID-based lab inventory system for tracking who borrows and returns equipment. The project combines a browser dashboard, a Flask REST API with SQLite storage, and an ESP32/RC522 RFID scanner.

## Features

- Register users and lab items with unique RFID UIDs
- Borrow or return an item by scanning a user card followed by an item tag
- View the active user, item availability, and transaction history
- Admin pages for creating and deleting users/items and correcting transactions
- Optional Telegram alerts for overdue or selected transactions
- Manual UID entry when RFID hardware is unavailable

## Project structure


iot/
|-- backend/             Flask API, SQLAlchemy models, and SQLite database
|-- frontend/            Static HTML, CSS, and JavaScript pages
|-- sketch_apr6a/        ESP32 + RC522 Arduino firmware
`-- README.md

## Requirements

- Python 3.10 or newer
- A modern web browser
- Optional hardware: ESP32 development board and MFRC522/RC522 RFID reader
- Optional software: Arduino IDE with the ESP32 board package and `MFRC522` library

## Quick start

### 1. Start the backend


cd D:\iot\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:ADMIN_ACCESS_KEY="choose-a-strong-key"
python app.py


The API starts at `http://127.0.0.1:5000`. The database tables are created automatically in `backend/smart_lab.db`.

### 2. Serve the frontend

Open another PowerShell window:


cd D:\iot\frontend
python -m http.server 8000

Visit `http://127.0.0.1:8000`. Choose **User Scanner** for normal borrowing/returning or **Admin Console** for management. The frontend expects the backend at `http://127.0.0.1:5000`.

### 3. Add users and items

1. Open the Admin Console and enter the value of `ADMIN_ACCESS_KEY`.
2. Open **Creation** and add at least one user and one item using their RFID UIDs.
3. Open **User Scanner**, select user mode, and scan or type the user's UID.
4. Scan or type an item UID. An available item is marked borrowed; scanning an item that is out records its return.

## Admin pages

| Page | Purpose |
|---|---|
| `admin.html` | Admin sign-in and navigation |
| `admin-create.html` | Create users and items |
| `admin-view.html` | View users, items, and the active user |
| `admin-transactions.html` | Create, update, or delete transactions |
| `admin-alerts.html` | Send overdue and transaction alerts |

Admin endpoints require an `X-Admin-Key` request header. If `ADMIN_ACCESS_KEY` is not set, the development fallback is `lab-admin`; set a strong value for any shared environment.

## ESP32 and RC522 setup

The firmware is in `sketch_apr6a/sketch_apr6a.ino` and uses this wiring:

| RC522 pin | ESP32 pin |
|---|---|
| SDA / SS | GPIO 5 |
| SCK | GPIO 18 |
| MOSI | GPIO 23 |
| MISO | GPIO 19 |
| RST | GPIO 22 |
| 3.3V | 3.3V |
| GND | GND |

Before uploading the sketch:

1. Replace `WIFI_SSID` and `WIFI_PASSWORD` with your network details.
2. Set `BACKEND_BASE_URL` to the computer's LAN address, such as `http://192.168.1.25:5000`.
3. Ensure the ESP32 and backend computer are on the same network.
4. Install the `esp32 by Espressif Systems` board package and the `MFRC522` library in Arduino IDE.
5. Select the correct ESP32 board and port, then upload.

The scanner reads the current mode from `GET /scanner_mode` and submits a UID to `POST /rfid_scan`.

> Security note: do not commit real Wi-Fi passwords or production keys. Replace any credentials already present in the sketch and rotate them if they have been shared.

## Telegram alerts

Create a Telegram bot, obtain its bot token and destination chat ID, then set:


$env:TELEGRAM_BOT_TOKEN="your-bot-token"
$env:TELEGRAM_CHAT_ID="your-chat-id"
python app.py


From the Admin Alerts page, you can send an alert for all items borrowed longer than a chosen threshold or send an alert for one transaction.

## API overview

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/` | Public | Health check |
| `POST` | `/scan_user` | Public | Select the active user |
| `POST` | `/scan_item` | Public | Borrow or return an item |
| `POST` | `/manual_entry` | Public | Submit a user or item UID manually |
| `POST` | `/rfid_scan` | Public | Receive a scan from the ESP32 |
| `GET`, `POST` | `/scanner_mode` | Public | Read or change scanner mode |
| `GET`, `DELETE` | `/active_user` | Public | Read or clear the active user |
| `GET` | `/logs` or `/records` | Public | List transaction history |
| `GET`, `POST` | `/users` | Admin | List or create users |
| `DELETE` | `/users/<id>` | Admin | Delete a user |
| `GET`, `POST` | `/items` | Admin | List or create items |
| `DELETE` | `/items/<id>` | Admin | Delete an item |
| `GET`, `POST` | `/transactions` | Admin | List or create transactions |
| `PATCH`, `DELETE` | `/transactions/<id>` | Admin | Correct or delete a transaction |
| `POST` | `/alerts/overdue` | Admin | Send an overdue Telegram alert |
| `POST` | `/transactions/<id>/alert` | Admin | Alert on one transaction |

Example user scan:

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:5000/scan_user `
  -ContentType "application/json" `
  -Body '{"uid":"USER_RFID_UID"}'
```

Example admin request:

```powershell
Invoke-RestMethod `
  -Uri http://127.0.0.1:5000/users `
  -Headers @{ "X-Admin-Key" = "choose-a-strong-key" }
```

## Notes

- Scanner mode and the active user are stored in backend process memory, so they reset when Flask restarts.
- The workflow is designed for one scanner station. Multiple simultaneous stations would need separate server-side sessions or station identifiers.
- Flask runs in debug mode in the current entry point; use a production WSGI server and tighter CORS settings before deploying publicly.
