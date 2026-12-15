# ==========================================================
# SEATVERSE APPLICATION BACKEND
# ==========================================================

import io
import os
import secrets
import sqlite3
import time

from pathlib import Path
from contextlib import contextmanager

from flask import (
    Flask,
    request,
    session,
    abort,
    Response
)

import qrcode

from qrcode.image.svg import SvgPathImage

from catalog import events, layouts, by_id
from accounts import register
from split import register_split
from passes import register_passes


# ==========================================================
# APPLICATION CONFIGURATION
# ==========================================================

app = Flask(__name__)

root = Path(__file__).resolve().parent

db = os.getenv(
    "SEAT_DB",
    str(root / "seatverse-final.db")
)

key = Path(db + ".key")

MAX_TICKETS = 6

HOLD_DURATION = 300

PARKING_CAPACITY = 25

PARKING_PRICE = 150

SNACK_PRICE = 220

DRINK_PRICE = 80

PAYMENT_GATEWAY = False


# ==========================================================
# SECRET KEY CONFIGURATION
# ==========================================================

if not key.exists():

    key.write_bytes(
        secrets.token_bytes(32)
    )

    key.chmod(0o600)

app.secret_key = key.read_bytes()

app.config.update(

    SESSION_COOKIE_NAME="seatverse_final",

    SESSION_COOKIE_SAMESITE="Strict",

    SESSION_COOKIE_HTTPONLY=True,

    MAX_CONTENT_LENGTH=8192

)


# ==========================================================
# DATABASE TRANSACTION
# ==========================================================

@contextmanager
def transaction():

    con = sqlite3.connect(

        db,

        timeout=10,

        isolation_level=None

    )

    con.row_factory = sqlite3.Row

    try:

        con.execute("BEGIN IMMEDIATE")

        # Automatically release expired reservations.

        con.execute(

            """
            UPDATE tickets
            SET state = 'expired'
            WHERE state = 'held'
            AND until <= ?
            """,

            (time.time(),)

        )

        yield con

        con.commit()

    except Exception:

        con.rollback()

        raise

    finally:

        con.close()


# ==========================================================
# DATABASE INITIALISATION
# ==========================================================

with sqlite3.connect(db) as con:

    con.executescript(

        """
        PRAGMA journal_mode=WAL;

        CREATE TABLE IF NOT EXISTS line(

            id INTEGER PRIMARY KEY,

            show INTEGER,

            owner TEXT,

            expires REAL,

            UNIQUE(show, owner)

        );

        CREATE TABLE IF NOT EXISTS extras(

            token TEXT PRIMARY KEY,

            description TEXT,

            amount INTEGER,

            parking INTEGER

        );

        CREATE TABLE IF NOT EXISTS closed(

            show INTEGER PRIMARY KEY

        );

        CREATE TABLE IF NOT EXISTS tickets(

            token TEXT PRIMARY KEY,

            batch TEXT,

            owner TEXT,

            show INTEGER,

            seat TEXT,

            price INTEGER,

            state TEXT,

            until REAL

        );

        CREATE INDEX IF NOT EXISTS by_show
        ON tickets(show, state);

        CREATE UNIQUE INDEX IF NOT EXISTS allocation
        ON tickets(show, seat)
        WHERE state IN (
            'held',
            'paid',
            'used'
        );

        CREATE UNIQUE INDEX IF NOT EXISTS allocation_v2
        ON tickets(show, seat)
        WHERE state IN (
            'held',
            'paid',
            'used',
            'refunding'
        );

        CREATE INDEX IF NOT EXISTS owners
        ON tickets(owner);

        CREATE INDEX IF NOT EXISTS ticket_batch
        ON tickets(batch);

        CREATE INDEX IF NOT EXISTS ticket_expiry
        ON tickets(state, until);

        CREATE INDEX IF NOT EXISTS queue_expiry
        ON line(expires);

        """

    )


# ==========================================================
# SESSION IDENTIFICATION
# ==========================================================

@app.before_request
def identify():

    if "uid" not in session:

        session["uid"] = secrets.token_hex(16)

        session.permanent = True

    if (

        request.method == "POST"

        and not request.is_json

    ):

        abort(415)


# ==========================================================
# REGISTER EXISTING MODULES
# ==========================================================

register(
    app,
    transaction
)

register_split(
    app,
    transaction
)

register_passes(
    app,
    transaction,
    by_id
)


# ==========================================================
# RESPONSE HEADERS
# ==========================================================

@app.after_request
def headers(response):

    response.headers["Cache-Control"] = (
        "no-store"
    )

    response.headers["X-Frame-Options"] = (
        "DENY"
    )

    response.headers[
        "X-Content-Type-Options"
    ] = "nosniff"

    return response


# ==========================================================
# HOME PAGE
# ==========================================================

@app.get("/")
def home():

    return app.send_static_file(
        "index.html"
    )


# ==========================================================
# HEALTH CHECK
# ==========================================================

@app.get("/health")
def health():

    with sqlite3.connect(
        db,
        timeout=5
    ) as connection:

        connection.execute(
            "SELECT 1"
        ).fetchone()

    return dict(

        status="ok",

        application="SeatVerse",

        database="SQLite",

        payment_gateway=PAYMENT_GATEWAY

    )


# ==========================================================
# SPORTS EVENT DETAILS
# ==========================================================

@app.get("/fixture/<int:uid>")
def fixture(uid):

    if (

        uid not in by_id

        or by_id[uid]["model"] < 3

    ):

        abort(404)

    return {

        k: v

        for k, v in by_id[uid].items()

        if k != "seats"

    }


# ==========================================================
# EVENT CATALOGUE
# ==========================================================

@app.get("/events")
def catalog():

    return dict(

        events=[

            {

                k: v

                for k, v in event.items()

                if k != "seats"

            }

            for event in events

        ],

        layouts=layouts

    )


# ==========================================================
# QR CODE GENERATION
# ==========================================================

@app.get("/qr/<token>")
def qr(token):

    with transaction() as connection:

        ticket = connection.execute(

            """
            SELECT 1
            FROM tickets
            WHERE token = ?
            AND owner = ?
            AND state = 'paid'
            """,

            (

                token,

                session["uid"]

            )

        ).fetchone()

        if not ticket:

            abort(404)

    output = io.BytesIO()

    qrcode.make(

        token,

        image_factory=SvgPathImage

    ).save(output)

    return Response(

        output.getvalue(),

        mimetype="image/svg+xml"

    )


# ==========================================================
# MAIN BOOKING API
# ==========================================================

@app.post("/api/<action>")
def api(action):

    data = request.get_json(
        silent=True
    )

    if not isinstance(data, dict):

        return dict(
            error="Invalid request data."
        ), 400

    me = session["uid"]

    show_id = data.get("show")

    if (

        type(show_id) is not int

        or show_id not in by_id

    ):

        return dict(
            error="Invalid show."
        ), 400

    with transaction() as connection:

        run = connection.execute

        event = by_id[show_id]

        layout = event["seats"]

        standing = event["model"] == 0


        # ==================================================
        # BOOKING QUEUE
        # ==================================================

        def entry():

            limit = max(

                1,

                int(

                    os.getenv(
                        "SALE_SLOTS",
                        "100"
                    )

                )

            )

            now = time.time()

            run(

                """
                DELETE FROM line
                WHERE expires <= ?
                """,

                (now,)

            )

            run(

                """
                INSERT INTO line(
                    show,
                    owner,
                    expires
                )

                VALUES (?, ?, ?)

                ON CONFLICT(show, owner)

                DO UPDATE SET
                    expires = excluded.expires
                """,

                (

                    show_id,

                    me,

                    now + 35

                )

            )

            rank = run(

                """
                SELECT COUNT(*)
                FROM line
                WHERE show = ?

                AND id < (

                    SELECT id
                    FROM line
                    WHERE show = ?
                    AND owner = ?

                )
                """,

                (

                    show_id,

                    show_id,

                    me

                )

            ).fetchone()[0]

            return max(
                0,
                rank - limit + 1
            )


        # ==================================================
        # QUEUE STATUS
        # ==================================================

        if action == "queue":

            return dict(

                position=entry()

            )


        # ==================================================
        # RESCHEDULE TICKET
        # ==================================================

        if action == "move":

            ticket = run(

                """
                SELECT *
                FROM tickets
                WHERE token = ?
                AND owner = ?
                AND state = 'paid'
                """,

                (

                    data.get("token"),

                    me

                )

            ).fetchone()

            if (

                not ticket

                or ticket["show"] not in by_id

            ):

                return dict(
                    error="Invalid ticket."
                ), 400

            old_event = by_id[
                ticket["show"]
            ]

            if (

                show_id == old_event["id"]

                or standing

                or any(

                    old_event[k] != event[k]

                    for k in [

                        "city",

                        "title",

                        "venue",

                        "layout"

                    ]

                )

            ):

                return dict(

                    error="Invalid target show."

                ), 400

            extra = run(

                """
                SELECT 1
                FROM extras
                WHERE token = ?
                """,

                (ticket["token"],)

            ).fetchone()

            if extra:

                return dict(

                    error=(
                        "Cancel and rebook "
                        "tickets with extras."
                    )

                ), 409

            closed = run(

                """
                SELECT 1
                FROM closed
                WHERE show = ?
                """,

                (show_id,)

            ).fetchone()

            if closed or entry():

                return dict(

                    error="Target show unavailable."

                ), 409

            ticket_count = run(

                """
                SELECT COUNT(*)
                FROM tickets
                WHERE owner = ?
                AND show = ?
                AND state IN (
                    'held',
                    'paid',
                    'used',
                    'refunding'
                )
                """,

                (

                    me,

                    show_id

                )

            ).fetchone()[0]

            if ticket_count >= MAX_TICKETS:

                return dict(

                    error="Ticket limit reached."

                ), 409

            seat_id = ticket["seat"]

            if (

                seat_id not in layout

                or layout[seat_id]["price"]
                != ticket["price"]

            ):

                return dict(

                    error="Seat or price mismatch."

                ), 400

            try:

                run(

                    """
                    UPDATE tickets

                    SET show = ?,
                        token = ?,
                        batch = ?

                    WHERE token = ?
                    """,

                    (

                        show_id,

                        secrets.token_hex(16),

                        secrets.token_hex(12),

                        ticket["token"]

                    )

                )

            except sqlite3.IntegrityError:

                return dict(

                    error="Seat taken at that time."

                ), 409

            return dict(ok=True)


        # ==================================================
        # CURRENT SEAT STATUS
        # ==================================================

        active_records = run(

            """
            SELECT seat, state

            FROM tickets

            WHERE show = ?

            AND state IN (
                'held',
                'paid',
                'used',
                'refunding'
            )
            """,

            (show_id,)

        ).fetchall()


        # Every seat currently unavailable.

        active = {

            record["seat"]

            for record in active_records

        }


        # Confirmed bookings.

        booked = {

            record["seat"]

            for record in active_records

            if record["state"] in (

                "paid",

                "used"

            )

        }


        # Temporary reservations.

        held = {

            record["seat"]

            for record in active_records

            if record["state"] == "held"

        }


        # Refund processing.

        unavailable = {

            record["seat"]

            for record in active_records

            if record["state"] == "refunding"

        }


        # ==================================================
        # CONCERT BLOCK AVAILABILITY
        # ==================================================

        def available(zone):

            capacity = layout[zone][
                "capacity"
            ]

            return [

                f"{zone}#{number}"

                for number in range(capacity)

                if f"{zone}#{number}"
                not in active

            ]


        # ==================================================
        # LIVE BOOKING STATE
        # ==================================================

        if action == "state":

            mine = [

                dict(record)

                for record in run(

                    """
                    SELECT *
                    FROM tickets

                    WHERE owner = ?

                    AND state != 'expired'

                    ORDER BY rowid DESC
                    """,

                    (me,)

                )

            ]


            # Add parking, food and drink prices.

            for ticket in mine:

                ticket["seat"] = (

                    ticket["seat"]
                    .split("#")[0]

                )

                extra = run(

                    """
                    SELECT *
                    FROM extras
                    WHERE token = ?
                    """,

                    (ticket["token"],)

                ).fetchone()

                if extra:

                    ticket["price"] += (
                        extra["amount"]
                    )

                    ticket["seat"] += (

                        " + " +

                        extra["description"]

                    )


            # Concert capacity information.

            remaining = {}

            if standing:

                remaining = {

                    zone: len(
                        available(zone)
                    )

                    for zone in layout

                }


            # Return availability without exposing
            # other customers' personal information.

            return dict(

                gateway=PAYMENT_GATEWAY,

                now=time.time(),

                busy=(
                    []
                    if standing
                    else sorted(active)
                ),

                booked=(
                    []
                    if standing
                    else sorted(booked)
                ),

                held=(
                    []
                    if standing
                    else sorted(held)
                ),

                unavailable=(
                    []
                    if standing
                    else sorted(unavailable)
                ),

                mine=mine,

                remaining=remaining

            )


        # ==================================================
        # HOLD AND RESERVE TICKETS
        # ==================================================

        if action == "hold":

            # Check whether sales are open.

            closed = run(

                """
                SELECT 1
                FROM closed
                WHERE show = ?
                """,

                (show_id,)

            ).fetchone()

            if closed:

                return dict(

                    error="Sales paused."

                ), 409


            # Check booking queue.

            if entry():

                return dict(

                    error=(
                        "Please wait in "
                        "the booking queue."
                    )

                ), 409


            # ==============================================
            # FOOD AND PARKING
            # ==============================================

            parking = (
                data.get("parking") is True
            )

            snack = (
                data.get("snack") is True
            )

            drinks = data.get(
                "drinks",
                0
            )

            if (

                type(drinks) is not int

                or not 0 <= drinks <= 6

            ):

                return dict(

                    error="Invalid drink quantity."

                ), 400


            # Check available parking spaces.

            if parking:

                parking_count = run(

                    """
                    SELECT COUNT(*)

                    FROM tickets

                    JOIN extras USING(token)

                    WHERE show = ?

                    AND state IN (
                        'paid',
                        'held',
                        'used',
                        'refunding'
                    )

                    AND parking = 1
                    """,

                    (show_id,)

                ).fetchone()[0]

                if parking_count >= PARKING_CAPACITY:

                    return dict(

                        error="Parking sold out."

                    ), 409


            # ==============================================
            # CONCERT STANDING ZONES
            # ==============================================

            if standing:

                zone = data.get("zone")

                quantity = data.get(
                    "quantity"
                )

                if (

                    type(zone) is not str

                    or zone not in layout

                    or type(quantity) is not int

                    or not 1 <= quantity <= MAX_TICKETS

                ):

                    return dict(

                        error="Invalid concert block."

                    ), 400

                seats = available(zone)[
                    :quantity
                ]

                if len(seats) < quantity:

                    return dict(

                        error=(
                            "Not enough passes "
                            "left in this block."
                        )

                    ), 409


            # ==============================================
            # NUMBERED SEAT BOOKING
            # ==============================================

            else:

                seats = data.get(
                    "seats",
                    []
                )

                if (

                    not isinstance(
                        seats,
                        list
                    )

                    or not 1 <= len(seats) <= MAX_TICKETS

                    or any(

                        type(seat) is not str

                        or seat not in layout

                        for seat in seats

                    )

                    or len(set(seats)) != len(seats)

                ):

                    return dict(

                        error="Invalid seat selection."

                    ), 400


                # Check confirmed bookings.

                for seat in seats:

                    if seat in booked:

                        return dict(

                            error=(
                                f"Seat {seat} "
                                "is already booked."
                            )

                        ), 409


                    # Check temporary holds.

                    if seat in held:

                        return dict(

                            error=(
                                f"Seat {seat} "
                                "is temporarily held."
                            )

                        ), 409


                    # Check other unavailable seats.

                    if seat in unavailable:

                        return dict(

                            error=(
                                f"Seat {seat} "
                                "is unavailable."
                            )

                        ), 409


            # ==============================================
            # MAXIMUM TICKET LIMIT
            # ==============================================

            existing_count = run(

                """
                SELECT COUNT(*)

                FROM tickets

                WHERE owner = ?

                AND show = ?

                AND state IN (
                    'held',
                    'paid',
                    'used',
                    'refunding'
                )
                """,

                (

                    me,

                    show_id

                )

            ).fetchone()[0]

            if (

                existing_count + len(seats)

                > MAX_TICKETS

            ):

                return dict(

                    error=(
                        "Six tickets per guest "
                        "or account per show. "
                        "Check My tickets."
                    )

                ), 409


            # ==============================================
            # CREATE RESERVATION
            # ==============================================

            batch = secrets.token_hex(12)

            until = (
                time.time() + HOLD_DURATION
            )

            try:

                for seat in seats:

                    token = secrets.token_hex(16)

                    seat_name = seat.split("#")[0]

                    # Always calculate price on server.

                    price = layout[seat_name][
                        "price"
                    ]

                    run(

                        """
                        INSERT INTO tickets(

                            token,

                            batch,

                            owner,

                            show,

                            seat,

                            price,

                            state,

                            until

                        )

                        VALUES (
                            ?, ?, ?, ?, ?, ?, ?, ?
                        )
                        """,

                        (

                            token,

                            batch,

                            me,

                            show_id,

                            seat,

                            price,

                            "held",

                            until

                        )

                    )


                # ==========================================
                # ADD-ON RESERVATIONS
                # ==========================================

                if parking or snack or drinks:

                    first_ticket = run(

                        """
                        SELECT token
                        FROM tickets

                        WHERE batch = ?

                        ORDER BY rowid

                        LIMIT 1
                        """,

                        (batch,)

                    ).fetchone()

                    first_token = first_ticket[
                        "token"
                    ]

                    description = " + ".join(

                        name

                        for name, enabled in [

                            (
                                "Parking",
                                parking
                            ),

                            (
                                "Snack box",
                                snack
                            ),

                            (
                                f"Juice x{drinks}",
                                drinks
                            )

                        ]

                        if enabled

                    )

                    extra_amount = (

                        PARKING_PRICE * int(parking)

                        + SNACK_PRICE * int(snack)

                        + DRINK_PRICE * drinks

                    )

                    run(

                        """
                        INSERT INTO extras(

                            token,

                            description,

                            amount,

                            parking

                        )

                        VALUES (?, ?, ?, ?)
                        """,

                        (

                            first_token,

                            description,

                            extra_amount,

                            int(parking)

                        )

                    )


                # Remove customer from booking queue.

                run(

                    """
                    DELETE FROM line

                    WHERE show = ?

                    AND owner = ?
                    """,

                    (

                        show_id,

                        me

                    )

                )

            except sqlite3.IntegrityError:

                connection.rollback()

                return dict(

                    error=(
                        "Seat taken. "
                        "Please select again."
                    )

                ), 409


            # Reservation successful.

            return dict(

                ok=True,

                batch=batch,

                until=until,

                quantity=len(seats)

            )


        # ==================================================
        # DEMO PAYMENTS AND RESERVATION RELEASE
        # ==================================================

        if action in (

            "pay",

            "release",

            "fail"

        ):

            batch = data.get("batch")

            if not isinstance(batch, str):

                return dict(

                    error="Invalid booking reference."

                ), 400


            # Verify booking ownership.

            records = run(

                """
                SELECT state

                FROM tickets

                WHERE owner = ?

                AND batch = ?
                """,

                (

                    me,

                    batch

                )

            ).fetchall()

            if not records:

                return dict(

                    error="Hold no longer active."

                ), 409


            # Repeated payment request.

            if (

                action == "pay"

                and all(

                    record["state"] in (

                        "paid",

                        "used"

                    )

                    for record in records

                )

            ):

                return dict(ok=True)


            # Check reservation expiry.

            if any(

                record["state"] != "held"

                for record in records

            ):

                return dict(

                    error="Hold no longer active."

                ), 409


            # Split payment validation.

            if action == "pay":

                shares = run(

                    """
                    SELECT 1

                    FROM shares

                    WHERE batch = ?
                    """,

                    (batch,)

                ).fetchone()

                if shares:

                    return dict(

                        error=(
                            "Complete all test "
                            "shares instead."
                        )

                    ), 409


            # Demo payment only.
            # No actual money is collected.

            new_state = (

                "paid"

                if action == "pay"

                else "expired"

            )

            run(

                """
                UPDATE tickets

                SET state = ?

                WHERE owner = ?

                AND batch = ?

                AND state = 'held'
                """,

                (

                    new_state,

                    me,

                    batch

                )

            )

            return dict(

                ok=True,

                state=new_state

            )


        # ==================================================
        # DEMO TICKET CANCELLATION
        # ==================================================

        if action == "cancel":

            token = data.get("token")

            if not isinstance(token, str):

                return dict(

                    error="Invalid ticket token."

                ), 400

            result = run(

                """
                UPDATE tickets

                SET state = 'refunded'

                WHERE owner = ?

                AND token = ?

                AND state = 'paid'
                """,

                (

                    me,

                    token

                )

            )

            if not result.rowcount:

                return dict(

                    error="Cannot cancel this ticket."

                ), 409

            return dict(

                ok=True,

                state="refunded"

            )


        # ==================================================
        # UNKNOWN ACTION
        # ==================================================

        return dict(

            error="Unknown booking action."

        ), 404


# ==========================================================
# APPLICATION STARTUP
# ==========================================================

if __name__ == "__main__":

    from waitress import serve

    from live import start

    # Start live seat availability service.

    start(db)

    print(
        "\n"
        "========================================\n"
        "         SEATVERSE STARTED\n"
        "========================================\n"
        "\n"
        "Website: http://127.0.0.1:8095\n"
        "Health:  http://127.0.0.1:8095/health\n"
        "\n"
        "Database: SQLite\n"
        "Payment: Demo mode\n"
        "Seat hold: 5 minutes\n"
        "Maximum tickets: 6\n"
        "\n"
        "Press Control + C to stop.\n"
        "========================================\n",
        flush=True
    )

    serve(

        app,

        host="127.0.0.1",

        port=8095,

        threads=8

    )