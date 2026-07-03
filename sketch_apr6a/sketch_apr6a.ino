#include <SPI.h>
#include <MFRC522.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>

// Default ESP32 <-> RC522 wiring:
// SDA/SS -> GPIO 5
// SCK    -> GPIO 18
// MOSI   -> GPIO 23
// MISO   -> GPIO 19
// RST    -> GPIO 22
// 3.3V   -> 3.3V
// GND    -> GND
#define SS_PIN 5
#define RST_PIN 22

MFRC522 rfid(SS_PIN, RST_PIN);

const char* WIFI_SSID = "...";
const char* WIFI_PASSWORD = "sandhu03";

const char* BACKEND_BASE_URL = "http://10.135.12.123:5000";

String lastUid = "";
unsigned long lastScanAt = 0;
const unsigned long SCAN_COOLDOWN_MS = 1500;

void connectToWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("WiFi connected. ESP IP: ");
  Serial.println(WiFi.localIP());
}

String uidToString(MFRC522::Uid *uid) {
  String value = "";

  for (byte i = 0; i < uid->size; i++) {
    if (uid->uidByte[i] < 0x10) {
      value += "0";
    }
    value += String(uid->uidByte[i], HEX);
  }

  value.toUpperCase();
  return value;
}

String fetchScannerMode() {
  if (WiFi.status() != WL_CONNECTED) {
    return "user";
  }

  WiFiClient client;
  HTTPClient http;
  String endpoint = String(BACKEND_BASE_URL) + "/scanner_mode";

  if (!http.begin(client, endpoint)) {
    return "user";
  }

  http.addHeader("Accept", "application/json");
  int httpCode = http.GET();
  String mode = "user";

  if (httpCode > 0) {
    String response = http.getString();
    if (response.indexOf("\"item\"") >= 0) {
      mode = "item";
    }
  }

  http.end();
  return mode;
}

void postUidToBackend(const String& uid) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi disconnected. Cannot send scan.");
    return;
  }

  String mode = fetchScannerMode();
  WiFiClient client;
  HTTPClient http;
  String endpoint = String(BACKEND_BASE_URL) + "/rfid_scan";

  if (!http.begin(client, endpoint)) {
    Serial.println("Unable to connect to backend.");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  String payload = "{\"uid\":\"" + uid + "\",\"type\":\"" + mode + "\"}";
  int httpCode = http.POST(payload);
  String response = http.getString();

  Serial.print("Mode: ");
  Serial.println(mode);
  Serial.print("HTTP code: ");
  Serial.println(httpCode);
  Serial.print("Backend response: ");
  Serial.println(response);

  http.end();
}

bool shouldSkipDuplicate(const String& uid) {
  unsigned long now = millis();
  if (uid == lastUid && (now - lastScanAt) < SCAN_COOLDOWN_MS) {
    return true;
  }

  lastUid = uid;
  lastScanAt = now;
  return false;
}

void setup() {
  Serial.begin(115200);
  SPI.begin(18, 19, 23, SS_PIN);
  rfid.PCD_Init();

  Serial.println();
  Serial.println("Smart Lab RFID Scanner starting...");

  connectToWiFi();

  Serial.println("RFID reader ready.");
  Serial.println("Open user.html, choose User ID or Item ID, then scan a tag.");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectToWiFi();
  }

  if (!rfid.PICC_IsNewCardPresent()) {
    delay(50);
    return;
  }

  if (!rfid.PICC_ReadCardSerial()) {
    delay(50);
    return;
  }

  String uid = uidToString(&rfid.uid);

  Serial.print("Scanned UID: ");
  Serial.println(uid);

  if (shouldSkipDuplicate(uid)) {
    Serial.println("Duplicate scan ignored.");
  } else {
    postUidToBackend(uid);
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  delay(250);
}
