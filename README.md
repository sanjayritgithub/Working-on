# SeatVerse Complete • Local booking studio
See PRO.md for the latest controls, wallet setup, optional dependencies and limitations.
Extract the ZIP into Downloads. Open Terminal on macOS and run

    cd ~/Downloads/SeatVerse-Complete
    bash start.command

Use Python 3.10–3.13 and internet for dependency installation. Open http://127.0.0.1:8095 and keep Terminal open. Stop with Ctrl+C. This build uses port 8095. Edit static/style.css for theme changes. Keep static/base.css intact. The app creates a separate seatverse-final.db and signing key. Previous accounts and tickets are not migrated. No Node installation needed.

## Try the customer journey
1. Click the city name for the searchable landmark grid. Select the category, event and time. Each city has the same illustrative programme with independent inventory. Switching shows discards unheld picks.
2. Choose the upper-right 2D map or 3D view. For movies and stand-up, select seats in 2D or select by clicking a 3D chair in Overview. The permanent row selector and seat strip in 3D let you try any available position. A pink outline shows the preview. Mint marks seats in your basket. Add, remove or replace the last selection explicitly. Next seat cycles through the basket. Previewing alone never holds inventory.
3. Comedy has raised curved tiers. Concerts have standing blocks only. Select Fan pit, Gold left, Gold right, Silver or General and set a quantity. Click Overview in 3D to see the whole floor. Each preview is from a representative point. Exact standing positions are unassigned. One block per checkout. Six tickets maximum per show per account or guest session.
4. Hold & review reserves the selection for five minutes. Try a simulated payment or release the hold. My tickets shows each pass and allows simulated cancellations. Availability updates every four seconds outside dialogs. There is no admission scanner.

5. For sports select a fixture and date, then a tier, section, row and seat. Exterior opens the stadium exterior view. Open roof returns to the seating plan. Toggle daylight or use the 2D map. Select a number to see its view. Drag to rotate on the horizontal axis. Compare + remembers the three latest views until you leave the page. Click a chair in the 3D section to add it automatically, or switch Tap to add to Preview only to compare seats without changing the basket. Choose 0.5×, 1× or 2× for your camera. Use Hold & review to reach the shared wallet. Use your browser back button or the SeatVerse link to return to the catalogue.
6. Parking (₹150, 25 per performance) and snack box (₹220) apply once per order and attach to the first ticket. Cancel that ticket to release its parking allocation and simulate a refund including extras. Use Reschedule this ticket for eligible paid tickets with the same seat, price, venue, and layout at a different time. Standing tickets and tickets carrying extras do not support rescheduling. The old QR expires after a successful change.
7. Saved events and preferred city are device-local. Find trailer opens YouTube search, with no embedded licensed trailers.

## Organizer and queue
Customer accounts never have administrative controls. In another terminal from the same folder run:

    .venv/bin/python organizer.py

Open http://127.0.0.1:8096 with username organizer and the temporary password printed in that terminal. Search by city, title or venue, check gross paid sales and hold counts, and pause or resume new reservations. Pausing does not cancel existing holds. The local operator can see all demo venues. Never publish either server as configured.

To test the per-show waiting room stop the customer server and run:

    SALE_SLOTS=1 bash start.command

Open a second private browser window and choose the same performance. A position is assigned on show entry. It refreshes until a slot is free. A hold releases the slot. Idle entries time out in 35 seconds. This is a local queue demonstration, not a distributed queue. Default 100 concurrent shopping slots per performance.

## Accounts and delivery
Choose Sign in / Sign up. Mobile OTP accepts an Indian mobile number. Email OTP accepts an email address. The first valid code creates an account and subsequent codes sign in. No password required. Mobile and email are separate identifiers. Use Forgot password to set an optional password with a verification code. Guest tickets return after sign-out in the same browser.

Local mode tests the workflow only. Anyone with terminal access can see verification codes. For live delivery, export the following environment variables in the same terminal before starting. No .env file is loaded.

    export DELIVERY=provider
    export SMTP_HOST='your SMTP SSL host'
    export SMTP_USER='verified sender email'
    export SMTP_PASSWORD='provider app password'
    export TWILIO_ACCOUNT_SID='your SID'
    export TWILIO_AUTH_TOKEN='your token'
    export TWILIO_FROM='your approved sender'

SMTP uses SSL port 465. The SMS route requires provider support and sender approval for India. Configure the channel you intend to test. Missing credentials cause delivery failure. These integrations have not been tested with live providers. Do not commit secrets or share your database and key.

## Editing guide
- catalog.py defines CITIES, PROGRAMS, HALLS and SPECS. SPECS contains row count, section sizes and starting price. Use a fresh database when changing shows or room geometry when retiring existing entries. For example run SEAT_DB=another.db bash start.command.
- static/cities.js contains original simplified landmark icons in city order.
- static/discover.js groups the event cards, venue selector and showtimes.
- static/floor.js handles standing areas, quantities and 3D seat comparison.
- static/map.js builds the lettered rows, price bands and group selection.
- static/world.js places chairs and frames the screen from the simulated eye position. Changes to room dimensions may require adjusting the 3D scenery.
- static/app.js handles view modes, ticket wallet and checkout. static/style.css contains theme and layout overrides.
- accounts.py and delivery.py handle authentication. app.py uses Flask, SQLite and Waitress. Run .venv/bin/python -m unittest -v to run backend tests.

## Scope
The artist names and film titles illustrate how listings appear. No live inventory, endorsements or confirmed performances. Venues and schedules are fictitious. Title references include [Devi Mahathme](https://in.bookmyshow.com/movies/bengaluru/devi-mahathme/et00518679), [Pyaade](https://in.bookmyshow.com/movies/bengaluru/pyaade/ET00526492), [Bell Button](https://in.bookmyshow.com/movies/bengaluru/bell-button/et00500072) and [Guruthwakarshane](https://in.bookmyshow.com/movies/Bengaluru/guruthwakarshane/ET00502610). Beyond Mars is a fictional title.
Payments and refunds are simulations. Do not expose this demo server publicly. Three.js license is included.


## Build notes
Read ARCHITECTURE.md for component boundaries, limitations and a launch checklist. The previews directory contains screenshots from local Chromium test sessions. The project does not require npm, an external map service, or a GPU for the 2D flow. WebGL is required for interactive 3D. Only use test contact details for local development.

## Keep your previous bookings
Stop both servers before the first launch. To reuse the same database, run the following from SeatVerse-Complete every time. This shares changes between versions. Use the same browser and address for guest tickets.

    SEAT_DB="$HOME/Downloads/SeatVerse-Final/seatverse-final.db" bash start.command

Use this only if the previous database and matching .key exist there. For a separate copy, copy both files into the new folder before first launch and run bash start.command normally.

## Edit the viewer
Change the sports catalogue in catalog.py, field geometry in static/surfaces.js, stadium camera and click handling in static/stadium.js, entertainment cameras in static/world.js and entertainment booking interactions in static/app.js.
