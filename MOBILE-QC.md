# SeatVerse V10 mobile checks

Run in a local test checkout with Python requirements installed. The checks create a disposable SQLite database and use demo checkout. Use a clean test environment without external provider credentials.

```sh
python -m pip install playwright
python -m playwright install chromium firefox webkit
for engine in chromium firefox webkit; do
  ENGINE="$engine" python check_mobile.py || exit 1
done
ENGINE=webkit QC_ANIMATED=1 python check_mobile.py
```

## Results on Linux

| Touch viewport | Chromium 158 | WebKit 26.5 | Firefox 153 |
|---|---|---|---|
| Concert E7, 390 × 844, ₹3,499 | 3D → list passed | 3D → list passed | List passed |
| Two standing passes, 740 × 360, ₹9,998 | List passed | List passed | List passed |
| Beyond Mars F5, 360 × 800, ₹600 | 3D passed | 3D passed | 2D passed |

Each check verifies selection protection, document width, expected checkout total, demo payment and a loaded QR image. The portrait concert case dispatches a simulated WebGL context loss event where a canvas is visible. The standing case disables WebGL. Firefox uses a touch-enabled viewport without mobile device mode. These are browser engine checks, not branded mobile browser certification. The QR image was not scanned.

## Before release

- Test Safari on iPhone, Chrome and Firefox on Android, Samsung Internet, Edge, Opera, Brave and embedded browsers on real devices. Try rotation, large fonts, keyboards, pinch gestures, back navigation, network loss and return after expiry.
- Verify two visitors competing for the same seat on the deployed WebSocket server and reconcile payments in a provider sandbox.
- Check sightlines against venue measurements. The theatre score samples 45 rays against modeled boxes. The concert crowd and stage are illustrative. V9 retains the sample-only concert arena restriction. Do not sell sample seats as real inventory.

An additional WebKit check at 812 × 375 with motion enabled passed seat selection, zoom interaction, demo checkout and QR loading. Animation frame rate was not benchmarked.
