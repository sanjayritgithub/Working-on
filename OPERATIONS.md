# SeatVerse 6.1 operations

## Install

From the existing Git root run python3 ~/Downloads/SeatVerse-6.1/install.py --check and then repeat without --check. Review git diff --cached before committing. The project subfolder is also a full copy. Stop the existing server first. Back up the database separately. No customer records are migrated automatically.

## PostgreSQL and Redis

On the deployment host with Docker Compose and a configured DNS name, run the following once for a new installation. Substitute a domain you control. Preserve existing secrets for existing volumes.

    python launch.py init --domain tickets.example.org

Edit .env.production privately. See LAUNCH.md for required delivery, payment and domain fields. Keep PAYMENTS=razorpay_test for staging. Set PG_POOL_MAX per web process within the database connection budget. Before switching from SQLite, rehearse migration on a copy following RELEASE.md. Run the following only on the target server when ready to deploy.

    python launch.py check
    python launch.py deploy
    SV_ENV_FILE="$PWD/.env.production" docker compose --env-file .env.production -f compose.production.yaml exec -T web python readiness.py services

Compose creates persistent PostgreSQL 16 and Redis 7 volumes. The service check reads the ticket schema and exercises a temporary Redis key. Take off-host database backups and verify restores before allowing live purchases. Do not run tests against production data.

## Official catalogue

Get an API Read Access Token from https://www.themoviedb.org/settings/api and set TMDB_TOKEN privately without a Bearer prefix. Set TMDB_IDS to a JSON mapping of exact event titles to numeric TMDB movie IDs. Use MOVIE_METADATA for language/year matching as in V6.md. Check titles, release years and poster identity manually before publishing. Run the following with the appropriate private file.

    python readiness.py movies --file .env.production

This checks India listings and explicitly mapped movie artwork and trailers. Provider availability varies. Listings do not create ticket inventory. Confirm attribution and commercial terms at https://developer.themoviedb.org/docs/faq before launch.

## Venue onboarding

Run python venue_data.py list for built-in venue names. Copy venues.example.json to secrets/venues.json. Replace examples with surveyed values and the exact city and venue, including auditorium suffix. Use metres, radians for rotation, and a positive model scale. Record the measurement reference in source. Use operator-approved, self-contained GLB 2.0 files under static/models. These assets are publicly served. Keep private survey documents out of this directory.

    python venue_data.py secrets/venues.json

Set VENUE_FILE=secrets/venues.json locally or VENUE_FILE=/run/seatverse/venues.json in .env.production. Restart or rebuild after changes. Only matched venue keys take effect. Stadium geometry adjusts the existing procedural seating bowl and adds a model. It does not import official seat inventory or gate assignments. Check multiple rows, accessible routes, obstructions, field alignment and sightlines against venue photos before advertising accurate views.

## Disposable benchmark

Docker Desktop can run this from the repository root. Only use the benchmark project name for disposable tests. Remove benchmark containers after each run.

    docker compose -f compose.benchmark.yaml up --build --abort-on-container-exit --exit-code-from bench
    docker compose -f compose.benchmark.yaml down -v

The 1,000-client single-seat race must produce one HTTP 200, 999 conflicts and one held ticket. Local results with PostgreSQL 16.2 and Redis 6.2.14 were 6.078 seconds overall, p50 4.224 s and p95 5.804 s. SQLite alone took 5.253 seconds overall, p95 4.938 s. These single runs measure contention on loopback. They do not establish production capacity. Investigate database serialization and queueing before launch. Repeat on staging with representative browsing, independent seat groups, WebSockets and delayed payment callbacks. Inspect resource usage, error rates and p95 against an agreed service target.

## Moderated usability study

Recruit consenting mobile and desktop participants, including assistive technology users. Use demo data, no actual payments. Assign anonymous codes. Ask each participant to find a show, compare two previews while scrolling, choose adjacent seats under a budget, explain the fees, recover from an expired selection, and complete demo checkout to find the QR ticket. Observe without coaching. Log each task separately with completed 0 or 1, elapsed seconds and ease from 1 to 5. Record errors without personal data. Do not record ticket codes or credentials.

    mkdir -p secrets
    cp -n observations-template.csv secrets/study.csv
    python usability.py secrets/study.csv

Fill the sheet before aggregation. Report sample sizes and review each failed task before retesting. No participant results are included.
