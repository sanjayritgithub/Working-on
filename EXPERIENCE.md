# SeatVerse Experience

Run python3 -m pip install -r requirements.txt and python3 app.py. Open http://127.0.0.1:8095 and hard refresh. For a local demo keep PAYMENTS=demo. Never commit .env, live tickets or signing files.

## Movie catalogue

Keep the existing .env. Add only the settings you need from .env.example. Restart after changes.
TMDB_TOKEN is the TMDB API read access bearer token. TMDB_IDS is a JSON object keyed by the exact catalogue title, with numeric movie IDs. For example, if your catalogue includes Interstellar, set TMDB_IDS='{"Interstellar":157336}'. Confirm each film identity before mapping. Demo titles have no automatic match. Credits, vote averages, review excerpts and poster art depend on availability. Only videos marked official YouTube trailers are linked as official. Unmapped titles keep the demo assets or trailer lookup. Verify display rights and complete TMDB branding and attribution before public distribution. See https://developer.themoviedb.org/ .

Your rating and notes are private to this browser profile, visible to anyone sharing it. Remove them from the movie dialog. Movie recommendations use sample genre tags, recently opened titles, favourites and ratings. Empty recommendations are hidden.

## Live movie and sports listings

Configure LISTINGS_URL with your trusted partner HTTPS adapter URL. LISTINGS_TOKEN is an optional server-side bearer token. The adapter must return JSON following this example. The example is fictional. Use a current expiry in Unix seconds.

    {"items":[{"kind":"Sport","city":"Bengaluru","venue":"Example Arena","title":"City v Rovers","when":"7 PM IST","ends":1893456000,"status":"Scheduled","url":"https://example.org/match","poster":"https://example.org/match.jpg"}]}

Use Movie or Sport as kind. City must match the selected city exactly. The poster and trailer fields are optional HTTPS URLs. Return at most 500 records within 2 MB. A visible browser checks every minute. The server caches responses in one-minute windows. Partner links open externally. They cannot allocate SeatVerse inventory. For local seat sales use the organizer tools. Local film and sports fixtures are illustrative. For accurate directions use real venue names and city data. Maps opens a destination search.

## Seat selection and food

Select a numbered seat in 3D mode. The sticky thumbnail is a 3D snapshot, refreshed on seat changes. Tap to return to the camera. Close hides the current thumbnail. Snack box and juice charges attach to one ticket per order. Verify pickup operations with your venue before selling. No kitchen dispatch integration is included.

## Wallets

Google requires GOOGLE_SIGNER pointing to a service account JSON file, GOOGLE_CLASS_ID for a generic pass class and WALLET_ORIGIN. Apple requires APPLE_TEAM_ID, APPLE_PASS_ID and paths for APPLE_CERT, APPLE_KEY, APPLE_WWDR, APPLE_ICON and APPLE_ICON2. Use matching Pass Type credentials, PNG icons and an OpenSSL executable. Store keys outside static and Git. Configure keys in .env or the deployment secrets manager. The paid ticket screen shows links for configured platforms. Always validate QR state at entry. Passes already saved to a device do not receive automatic cancellation updates. Test on devices with authorized issuer accounts before launch.

## Languages

Use the header menu before starting a booking. English, Kannada and Hindi cover core navigation, seat selection and checkout actions. Some detailed status messages, event descriptions, provider text and organizer pages remain in English.
