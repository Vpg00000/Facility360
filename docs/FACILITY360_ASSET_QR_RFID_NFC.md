# FACILITY360 — Asset QR, RFID and NFC

- **QR Codes**: Non-predictable `qrToken` resolved via `GET /api/v1/assets/qr/:qrToken` (tenant + property scoped; QR is an identifier, never an auth bypass).
- **Printable Labels**: `GET /api/v1/assets/:id/label` returns label metadata excluding financial values.
- **Mobile Camera Scanning**: `WorkforceScreen.tsx` supports `scannerMode: "ASSET"` using `expo-camera` `CameraView`.
- **RFID / NFC**: `POST /api/v1/assets/:id/identifiers` registers tags and returns `hardwareStatus: "CONFIGURATION_REQUIRED"` until live reader integration is verified.
