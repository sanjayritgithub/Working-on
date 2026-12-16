> Current setup and deployment instructions are in [RELEASE.md](RELEASE.md). Earlier sandbox notes below describe the previous build.

# SeatVerse integration for the uploaded 4617125 snapshot
Use a fresh directory or Git worktree. Run Python 3.12 with a new virtual environment, install requirements.txt and run python -m unittest -q. Then run python app.py. Open http://127.0.0.1:8095. Start python organizer.py separately. The demo database and signing key are created locally. Do not copy or publish your previous private files.

The server defaults to SQLite and simulated payments. The optional local Postgres and Redis services can be started with docker compose up -d --wait. Copy .env.example to .env and uncomment DATABASE_URL and REDIS_URL to opt in. There is no migration of prior bookings. Stop the old server before testing. Keep GATE_KEY private.

For Razorpay test mode set PAYMENTS=razorpay_test, RZP_ID, RZP_SECRET and RZP_WEBHOOK and use a fresh isolated database. The payment.captured webhook goes to /payment-hook. The provider needs a reachable HTTPS endpoint. Use DELIVERY=provider only after supplying SMTP and Twilio settings. No live payment mode is provided.

The uploaded world.js, map layout, sports controls and interactive seat dock are retained. The new checkout.html handles holds, payment.html remains as a legacy demo. The observer uses /api/state after WebSocket events. Verify that Held changes to Booked using a separate browser profile. Open My tickets to download a paid ticket. Demo seats and models are illustrative.

The Git patch excludes local tools, credentials, DB files, virtual environments and nested repos. It does not remove any files from Git history. Check local differences before applying. Never set SV_EMPTY_TEST_DB to a database you need.
