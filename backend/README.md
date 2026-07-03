# Smart Lab Asset Tracking Backend

## Setup

1. Open a terminal in `D:\iot\backend`
2. Create and activate a virtual environment:
   - `python -m venv .venv`
   - `.venv\Scripts\activate`
3. Install dependencies:
   - `pip install -r requirements.txt`

## Run the server

1. Start Flask:
   - `python app.py`
2. The API runs at `http://127.0.0.1:5000`

The SQLite database file is created automatically as `smart_lab.db` the first time the app starts.

## Pages

- `D:\iot\frontend\index.html` - landing page
- `D:\iot\frontend\user.html` - user scanner page
- `D:\iot\frontend\admin.html` - admin home
- `D:\iot\frontend\admin-create.html` - create users and items
- `D:\iot\frontend\admin-view.html` - view users, items, and active user
- `D:\iot\frontend\admin-transactions.html` - create, update, and delete transactions
- `D:\iot\frontend\admin-alerts.html` - overdue alerts and direct transaction alerts

## Admin access

Admin-only endpoints require the `X-Admin-Key` header.

Set this before starting Flask:

- `ADMIN_ACCESS_KEY`

Example in PowerShell:

- `$env:ADMIN_ACCESS_KEY="change-this-admin-key"`

If you do not set it, the backend uses the default admin key `lab-admin`.

## API overview

- `POST /scan_user`
  - Body: `{ "uid": "USER_RFID" }`
  - Compatibility body: `{ "user_id": "USER_RFID" }`
- `POST /scan_item`
  - Body: `{ "uid": "ITEM_RFID" }`
  - Compatibility body: `{ "item_id": "ITEM_RFID" }`
- `POST /manual_entry`
  - Body: `{ "type": "user", "uid": "USER_RFID" }`
  - Body: `{ "type": "item", "uid": "ITEM_RFID" }`
- `GET /logs`
- `GET /records`
- `GET /active_user`
- `DELETE /active_user`
- `GET /users` admin only
- `POST /users` admin only
- `DELETE /users/<id>` admin only
  - Body: `{ "name": "Alice", "uid": "U001" }`
- `GET /items` admin only
- `POST /items` admin only
- `DELETE /items/<id>` admin only
  - Body: `{ "name": "Oscilloscope", "uid": "I001", "status": "IN" }`
- `GET /transactions` admin only
- `POST /transactions` admin only
- `PATCH /transactions/<id>` admin only
- `DELETE /transactions/<id>` admin only
- `POST /transactions/<id>/alert` admin only

## Suggested initialization flow

1. Start the server.
2. Open `admin.html` and sign in with the admin key.
3. Use the admin navigation bar:
   - `Creation` to add users and items
   - `View Data` to inspect records and delete unused users/items
   - `Transactions` to fix wrong scans by editing or deleting transaction records
   - `Alerts` to send overdue or direct transaction alerts
4. Open `user.html` for the desk-side scanning workflow.
5. Scan or manually enter a user UID.
6. The user page automatically switches to item mode after a valid user scan.
7. If the wrong user was scanned, use `Clear User` on the user page before scanning an item.
8. If the wrong transaction was created, delete it from `admin-transactions.html`.

## ESP32 RFID setup

Use the firmware in `D:\iot\sketch_apr6a\sketch_apr6a.ino` with an ESP32 and RC522 reader.

Default wiring used by the sketch:

- RC522 `SDA/SS` -> ESP32 `GPIO 5`
- RC522 `SCK` -> ESP32 `GPIO 18`
- RC522 `MOSI` -> ESP32 `GPIO 23`
- RC522 `MISO` -> ESP32 `GPIO 19`
- RC522 `RST` -> ESP32 `GPIO 22`
- RC522 `3.3V` -> ESP32 `3.3V`
- RC522 `GND` -> ESP32 `GND`

Before uploading:

1. Set `WIFI_SSID` and `WIFI_PASSWORD` in the sketch.
2. Set `BACKEND_BASE_URL` to your laptop IP on the same Wi-Fi, for example `http://192.168.1.25:5000`.
3. In Arduino IDE, install board package `esp32 by Espressif Systems`.
4. Select your ESP32 board and COM port.
5. Upload the sketch.

User scan flow:

1. Start the Flask backend with `python app.py`.
2. Open `user.html` and click `User ID`.
3. Scan a registered user card on the RC522.
4. The ESP32 sends the UID to `/rfid_scan`.
5. The backend validates the user and stores that user as the active borrower.
6. The user page automatically switches to `Item ID`.
7. Scan the item tag to complete the borrow/return action.

## Telegram admin alerts

This project can send overdue item alerts to the admin through a Telegram bot.

Set these environment variables before starting Flask:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`

Example in PowerShell:

- `$env:TELEGRAM_BOT_TOKEN=\"123456:ABCDEF\"`
- `$env:TELEGRAM_CHAT_ID=\"123456789\"`

API:

- `POST /alerts/overdue`
  - Body: `{ \"threshold_hours\": 24 }`
- `POST /transactions/<id>/alert`
  - Sends an immediate Telegram alert for the selected transaction, even if it is not overdue yet.

This sends a Telegram message listing all items that are still borrowed beyond the given threshold.
