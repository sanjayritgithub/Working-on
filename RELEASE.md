# SeatVerse • release guide

Use this guide for the new release. Earlier documentation describes older local and sandbox builds. Keep the Git patch and ZIP as alternatives. Never apply both. This release targets the integrated snapshot, with no private files or database. It does not publish the site.

## Local Mac setup

From the extracted directory (or after applying the patch) run these commands with Python 3.12 or a compatible newer interpreter.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest -q
python app.py
```

Open http://127.0.0.1:8095 and leave Terminal running. Use another terminal for python organizer.py at http://127.0.0.1:8096. The WebSocket listener is on 8097. Run app.py directly to start all services. Old setup and update scripts can overwrite this code. Do not run them.

Without .env you get SQLite, terminal OTP and simulated payments. Keep that mode on loopback. To try PostgreSQL and Redis locally, run docker compose up -d --wait and uncomment both local URLs in a copy of .env.example named .env. Use a separate empty database for each payment mode. Never put secrets in .env.example or version control.

## Migration

Stop writers, finish pending payments and let all holds expire. Keep a verified backup of the old SQLite database, WAL, signing key and existing source. Use matching SeatVerse stable show IDs. Inspect legacy layouts before migrating. Earlier positional IDs are rejected when unmapped. The import assumes equivalent seat maps and ticket prices. Guest bookings remain tied to the original cookie, signing key and host. Do not promise guest access on a new domain. Reconcile these bookings separately.

For a fresh SQLite destination use the following commands with DATABASE_URL unset. To migrate into PostgreSQL set DATABASE_URL to an empty dedicated database and keep PAYMENTS identical to the source. Configure credentials for that mode before import.

```sh
export SEAT_DB="$PWD/new-seatverse.db"
python migrate.py /absolute/path/old.db
python migrate.py /absolute/path/old.db --commit
python app.py
```

The dry run initializes the destination schema and rolls back imported rows. Verify the displayed counts before committing. Restart to load imported programs. Check My tickets, order totals, QR ownership and gate scans before cutover. Keep the original intact for rollback. Accounts, shows, tickets, extras, closures, orders, refunds and transfer markers are supported. OTPs, throttles, queues and temporary contribution links are excluded. Never import simulated purchases into a live store.

## Hosted staging

Use a Linux host with Docker Compose v2. Point a dedicated domain at the host, open 80 and 443, and leave all database and application ports private. The application trusts one reverse proxy in production. Only Caddy should be internet-facing. Use a separate host or isolated stack per environment. The supplied Compose project name is seatverse. Change it with -p when isolating stacks and use different hosts for the public ports.

1. Copy .env.example to .env, chmod 600 .env and set DOMAIN to the bare DNS name. Set POSTGRES_PASSWORD, REDIS_PASSWORD and GATE_KEY to independently generated values from openssl rand -hex 32. Compose injects SV_ENV, PUBLIC_ORIGIN and database URLs. Leave the local database URLs commented out.
2. Set DELIVERY=provider, SMTP_HOST, SMTP_PORT (465 TLS or 587 STARTTLS), SMTP_USER, SMTP_PASSWORD, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM. Test with authorized recipients. The phone flow supports Indian mobile numbers. Check sender and template approval with the SMS provider.
3. Start with PAYMENTS=razorpay_test, RZP_ID, RZP_SECRET and a separate RZP_WEBHOOK secret. Set the matching Razorpay payment.captured webhook to https://YOUR-DOMAIN/payment-hook and configure automatic capture. Use only test accounts and keys in staging.
4. Run docker compose -f compose.production.yaml up -d --build --wait. Check https://YOUR-DOMAIN/health, open two browsers, hold a seat and confirm the other browser sees the hold. Check test capture, late capture, refund and duplicate webhook behavior. Verify the order in Razorpay before resolving any dispute. Check failed refunds manually. Do not accept real payments until the complete workflow and business policies have been reviewed.
5. For private programming on the host use docker compose -f compose.production.yaml run --rm --no-deps -e CONSOLE_BIND=0.0.0.0 -p 127.0.0.1:8096:8096 web python organizer.py. Connect over an SSH tunnel to the loopback port. Use /programs to publish approved cinema listings in IST. Stop the console after use. Restart web after catalog edits.
6. For a separately provisioned live environment only, set PAYMENTS=razorpay_live, ALLOW_LIVE=YES and matching live secrets. Use a new database. No sample events are sold in live mode. It requires authentication and published organizer shows, currently cinema only. Verify actual seating, price, time and venue rights. Sales close five minutes before start. For scanning, configure PUBLIC_ORIGIN and GATE_KEY privately on the gate device and run python gate.py.

Keep regular encrypted off-host PostgreSQL dumps and backups of the signing volume. Verify restores and monitor failed refunds, Redis availability, pool waits and checkout times. Retain a prior known-good revision. Rebuild it with the same project name and matching schema to roll back code. Never delete payment volumes for a rollback.

## CI and deployment

The release workflow verifies pushes to main and pull requests. Manual workflow_dispatch on main runs tests before deployment. Configure a protected production environment with required reviewers. Set DEPLOY_HOST to user@host, DEPLOY_SSH_KEY to the dedicated private key and DEPLOY_KNOWN_HOSTS to a verified host key line. Place the server-only configuration at ~/seatverse/.env on the target. The deploy user needs Docker access. A manual release extracts the Git revision into ~/seatverse/releases and starts Compose. Confirm public HTTPS and WebSocket connectivity after deployment. Never commit .env, private keys or databases.

## Verification scope

Python 3.12 ran 35 tests on SQLite and the same 35 on PostgreSQL 16.2 with Redis 6.2.14. A local Chromium homepage smoke test rendered eight cards. A separate WebSocket test observed a hold. A mock live configuration excluded samples and returned one published program. Provider calls were mocked. The Docker stack targets Redis 7 and requires independent staging validation.

Run python load_check.py on an isolated machine with an open-file limit of at least 4096. The test opens 1,000 concurrent local HTTP tasks for a single seat with an enlarged admission queue. The SQLite run took 5.18 seconds with p95 4.65 seconds. PostgreSQL with Redis took 5.19 seconds with p95 4.54 seconds. Both produced one success and 999 expected conflicts. This is a contention test, not a full traffic or payment benchmark. The global database transaction lock still limits throughput. For PostgreSQL tests only use SV_EMPTY_TEST_DB pointing to a disposable empty database ending in /seatverse_test and SV_TEST_REDIS pointing to a disposable Redis server. Tests clear tables.

The three new GLB models use procedural canopies, bracing, concourses and light structures. They remain illustrative. Use measured venue data and authorized imagery before claiming sightline accuracy. Optional rebuild uses trimesh and numpy. The shipped files require neither package.
