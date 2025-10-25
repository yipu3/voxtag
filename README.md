# VoxTag (Phase 0)

Self-hosted QR-linked audio labels — ultra-minimal MVP.

## What it does
- Upload an audio file from your phone browser
- Get a URL returned; a QR code is generated in-browser
- Scan the QR to open and play the audio directly

## Quick start (LAN)
1. Choose a host directory to store audio files, e.g. `/data/voxtag`.
2. Edit `docker-compose.yml` and map your host path:
   ```yaml
   volumes:
     - /data/voxtag:/data/audio
   ```
3. Build and run:
   ```bash
   docker compose up -d --build
   ```
4. Open `http://<LAN-IP>:8080/` on your phone.
5. Select/record an audio file, upload, then print or save the QR.

## Notes
- Files are stored as `/data/audio/{id}.{ext}` with a random UUID id.
- The upload page generates QR codes client-side (no server QR endpoint yet).
- iOS Safari may produce different audio formats; the server serves with best-effort MIME.

## Environment (optional, for later phases)
- `BASE_URL` — when you reverse proxy with a domain/HTTPS, QR can use absolute URLs.
- `UPLOAD_PIN` — enable simple upload protection later; client would send `x-upload-pin`.

## Next
- Play page (`/p/:id`), server-side QR endpoint, metadata/SQLite, upload PIN, PWA install, HTTPS.

License: MIT

