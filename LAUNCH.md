# SeatVerse deployment and verification

Use this guide for the Experience upgrade. The patch and ZIP are alternatives. Keep real keys off GitHub. A push runs the existing CI workflow. Public hosting is a separate step.

## Verify locally on your Mac

From the project root with your virtual environment enabled, run the following.

    python3 -m pip install -r requirements.txt
    python3 -m unittest -q
    ulimit -n 4096
    python3 load_check.py
    python3 -m pip install playwright
    python3 -m playwright install chromium
    python3 check_journey.py

Use a clean test environment without real keys or production database URLs. The load test uses a temporary SQLite file by default. SV_EMPTY_TEST_DB and SV_TEST_REDIS are only for isolated disposable test services. The browser check uses simulated payments. To use the normal local demo run python3 app.py and open http://127.0.0.1:8095.

## Host setup

Use a Linux server with Docker Engine, Compose v2, Python 3.12 and the project dependencies in a virtual environment. Point your public hostname at the server and allow inbound TCP 80 and 443. Run from the project root on the server. Replace the sample domain before running.

    python3 launch.py init --domain book.example.org

This creates .env.production once with random database, Redis and gate secrets. For an existing installation preserve its current credentials and persistent volumes. Never initialize new credentials against an existing database. Do not merge real secrets into the tracked production.env.sample. Keep .env.production private. Use single quotes around credentials containing dollar signs or hash marks. Edit .env.production on the server.

* Email and SMS require SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM. Use a verified sender and a provider account enabled for the destination. Test receipt, expiry and retry using your own addresses and numbers.
* Set RZP_ID, RZP_SECRET and RZP_WEBHOOK for test mode first. Use a separate webhook signing secret. Configure payment.captured at https://YOUR_HOST/payment-hook. Confirm the order, payment, signed callback, QR and refund in sandbox.
* Set TMDB_TOKEN to your TMDB read token. This adds an India now-playing feed. Set TMDB_IDS to a JSON object matching exact local titles to verified numeric film IDs for posters, trailers and credits. Example for a matching local film only: TMDB_IDS='{"Interstellar":157336}'. Check attribution, licensing and branding before publishing. See https://developer.themoviedb.org/ .
* Set FOOTBALL_DATA_TOKEN from https://www.football-data.org/ for the daily matches feed. Coverage and delays depend on the provider. Other sports including cricket use LISTINGS_URL and optional LISTINGS_TOKEN per EXPERIENCE.md. Feeds supply discovery links only. Live seat inventory comes from organizer-published shows. The browser refreshes every minute. Movie results are cached hourly.
* For Apple and Google use the commented wallet fields in production.env.sample. Set each complete group. Put keys, PNGs and certificates under secrets/ outside static. The container reads them at /run/seatverse. Ensure only the deployment owner and container user can read them. Use a registered Google generic class and Apple Pass Type certificate. Test saving a paid sandbox ticket on both devices.
* For GitHub Actions deployment, the existing manual workflow expects ~/seatverse/.env on the server, not the local .env.production name. Use a protected copy of the same settings there, set SV_SECRETS_DIR to an absolute private directory and configure DEPLOY_HOST, DEPLOY_KNOWN_HOSTS and DEPLOY_SSH_KEY as GitHub environment secrets. Use one deployment method per installation.

## Deploy and verify

    python3 launch.py check
    python3 launch.py deploy
    python3 launch.py probe

Check validates presence and format locally, not provider acceptance. Deploy builds the containers and then probes HTTPS, health and a WSS ping. Re-run probe if certificate issuance is still in progress. PostgreSQL and Redis use internal Docker networking. Back up the database and signing volume before upgrades. Existing SQLite bookings are not imported automatically. See RELEASE.md for migration and test the restore before switching.

Keep PAYMENTS=razorpay_test and ALLOW_LIVE=NO until you have published actual inventory, tested OTP, confirmed signed payment callbacks, verified web and wallet tickets at entry, and tested refund handling. Real payments remove sample listings. For a controlled cutover set PAYMENTS=razorpay_live and ALLOW_LIVE=YES with matching live Razorpay keys and webhook secret. Recheck and redeploy. Do not run a real charge as a smoke test.

## Test record

43 tests passed on SQLite and on an isolated PostgreSQL and Redis pair. At 1,000 simultaneous attempts for the same seat, one succeeded and 999 reported conflicts on each backend. Local p95 was 3.715 s for SQLite and 4.445 s for the last PostgreSQL run. These are collision tests, not a capacity guarantee. A local WebSocket received the event after a seat hold. Automated Chromium checks at 1280 and 390 px covered search, F5 preview, juice, simulated checkout and a ticket QR. Provider data was mocked. Docker, public TLS, external provider delivery and real devices were not verified here.

Before launch, ask first-time users to find a show, compare seats, return from preview, explain the total, change language and retrieve their QR. Record task completion, mistakes and confusion without collecting OTPs, QR images or payment details. Repeat with keyboard navigation and a physical phone.
