Movie artwork and reviews

Movie-only shelves display portrait art. Midnight Metro, One More Station and White Summit include original illustrative 1024 × 1536 WebP posters. Existing tiles remain fallbacks for other titles. The homepage keeps a still image instead of enlarging a low-resolution video. Teasers are available inside movie details. TMDB_TOKEN and TMDB_IDS enable mapped artwork. Original backdrops load in featured slots when available. Responsive poster requests use 500, 780 and original variants. Actual quality depends on the source.

Open a movie, then expand Movie reviews on Google. A Google search link works without keys. To show Google Play Movies reviews, enable a SerpApi account with Google Play Product access. Use your own authorized catalog mappings. Confirm rights and API charges before publishing. Put the following only in your private .env and restart the server.

    SERPAPI_KEY=your_private_key
    PLAY_REGION=in
    GOOGLE_PLAY_MOVIES='{"Exact film title":"actual_product_id"}'

Use the id query parameter of the Google Play movie page. Verify film, language and year before enabling each mapping. A mismatched title is suppressed. Availability depends on region. Google Play ratings are separate from Google Search audience scores and TMDB. Up to three excerpts are requested on opening the review panel and responses are cached for an hour per process. Never map fictional demo titles to unrelated films. The review integration was tested with simulated responses only.
