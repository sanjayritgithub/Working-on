import os
import sys
import shutil
import zipfile
import subprocess
import threading
import webbrowser
import secrets
import time
import urllib.request
from pathlib import Path


# ==========================================
# SEATVERSE CONFIGURATION
# ==========================================

DOWNLOADS = Path.home() / "Downloads"

PROJECT = DOWNLOADS / "SeatVerse-Next"

ZIP_FILE = DOWNLOADS / "SeatVerse-Next.zip"

VENV = PROJECT / ".venv"

PYTHON = VENV / "bin" / "python"

SERVER_URL = "http://127.0.0.1:8095"


# ==========================================
# TERMINAL OUTPUT
# ==========================================

def heading(message):
    print("\n" + "=" * 55)
    print(message)
    print("=" * 55)


def success(message):
    print(f"✅ {message}")


def error(message):
    print(f"❌ {message}")
    sys.exit(1)


def run_command(command):
    subprocess.run(
        command,
        cwd=PROJECT,
        check=True
    )


# ==========================================
# CHECK PYTHON
# ==========================================

def check_python():

    heading("Checking Python")

    if sys.version_info < (3, 10):
        error("Python 3.10 or higher is required.")

    print("Python version:", sys.version)

    success("Python detected")


# ==========================================
# EXTRACT PROJECT
# ==========================================

def extract_project():

    heading("Preparing SeatVerse")

    if (PROJECT / "app.py").exists():

        success("Existing SeatVerse-Next project found")
        return

    if PROJECT.exists():
        error(
            "SeatVerse-Next already exists but is incomplete. "
            "Rename that folder before continuing."
        )

    if not ZIP_FILE.exists():

        error(
            "Download SeatVerse-Next.zip into Downloads."
        )

    with zipfile.ZipFile(ZIP_FILE, "r") as archive:

        damaged = archive.testzip()

        if damaged:
            error(f"Damaged ZIP entry: {damaged}")

        for member in archive.infolist():

            destination = (
                DOWNLOADS / member.filename
            ).resolve()

            if not destination.is_relative_to(
                PROJECT.resolve()
            ):
                error("Unexpected ZIP directory")

        archive.extractall(DOWNLOADS)

    success("Project extracted")


# ==========================================
# VERIFY REQUIRED FILES
# ==========================================

def verify_files():

    heading("Checking project files")

    required_files = [

        "app.py",
        "accounts.py",
        "catalog.py",
        "commerce.py",
        "delivery.py",
        "gate.py",
        "live.py",
        "organizer.py",
        "passes.py",
        "split.py",
        "store.py",

        "requirements.txt",

        "static/index.html",
        "static/app.js",
        "static/world.js",
        "static/viewer.js",
        "static/stadium.js",
        "static/venue-art.js",
        "static/next.js",
        "static/photo.js",
        "static/style.css",
        "static/three.module.min.js",
        "static/three.core.min.js"

    ]

    missing = []

    for filename in required_files:

        path = PROJECT / filename

        if path.exists():
            success(filename)

        else:
            missing.append(filename)

    if missing:

        for filename in missing:
            print("Missing:", filename)

        error("Some project files are missing.")

    success("All required files are available")


# ==========================================
# CHECK GIT CONFLICTS
# ==========================================

def check_conflicts():

    heading("Checking merge conflict markers")

    markers = (
        "<<<<<<< ",
        ">>>>>>> "
    )

    extensions = {
        ".py",
        ".js",
        ".html",
        ".css"
    }

    conflicts = []

    for path in PROJECT.rglob("*"):

        if not path.is_file():
            continue

        if any(
            folder in path.parts
            for folder in (
                ".venv",
                ".git",
                "node_modules",
                "__pycache__"
            )
        ):
            continue

        if path.suffix not in extensions:
            continue

        content = path.read_text(
            encoding="utf-8",
            errors="ignore"
        )

        for number, line in enumerate(
            content.splitlines(),
            start=1
        ):

            if (
                line.startswith(markers)
                or line.strip() == "======="
            ):

                conflicts.append(
                    f"{path.name} line {number}"
                )

    if conflicts:

        for conflict in conflicts:
            print(conflict)

        error("Resolve the remaining Git conflicts.")

    success("No merge conflict markers found")


# ==========================================
# CREATE VIRTUAL ENVIRONMENT
# ==========================================

def create_environment():

    heading("Creating virtual environment")

    if not PYTHON.exists():

        subprocess.run(
            [
                sys.executable,
                "-m",
                "venv",
                str(VENV)
            ],
            check=True
        )

    success("Virtual environment ready")


# ==========================================
# INSTALL DEPENDENCIES
# ==========================================

def install_dependencies():

    heading("Installing Python dependencies")

    run_command([
        str(PYTHON),
        "-m",
        "pip",
        "install",
        "--upgrade",
        "pip"
    ])

    run_command([
        str(PYTHON),
        "-m",
        "pip",
        "install",
        "-r",
        "requirements.txt"
    ])

    success("Dependencies installed")


# ==========================================
# ENVIRONMENT CONFIGURATION
# ==========================================

def setup_environment():

    heading("Configuring environment")

    env_file = PROJECT / ".env"

    if env_file.exists():

        success("Existing .env preserved")
        return

    gate_key = secrets.token_hex(32)

    configuration = f"""
PAYMENTS=demo

RZP_ID=
RZP_SECRET=
RZP_WEBHOOK=

DELIVERY=terminal

SMTP_HOST=
SMTP_USER=
SMTP_PASSWORD=

TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM=

GATE_KEY={gate_key}

DYNAMIC_PRICING=1

# Optional Docker services
# DATABASE_URL=postgresql://seatverse:localdemo@127.0.0.1:55432/seatverse
# REDIS_URL=redis://127.0.0.1:56379/0
"""

    env_file.write_text(
        configuration.strip() + "\n",
        encoding="utf-8"
    )

    env_file.chmod(0o600)

    success(".env created")
    success("QR verification key generated")


# ==========================================
# CHECK JAVASCRIPT
# ==========================================

def check_javascript():

    heading("Checking JavaScript files")

    node = shutil.which("node")

    if not node:

        print("Node.js unavailable.")
        print("Skipping optional JavaScript syntax check.")
        return

    static = PROJECT / "static"

    for file in sorted(static.glob("*.js")):

        with file.open("rb") as source:

            result = subprocess.run(
                [
                    node,
                    "--input-type=module",
                    "--check"
                ],
                stdin=source,
                capture_output=True
            )

        if result.returncode != 0:

            print(
                result.stderr.decode(
                    errors="replace"
                )
            )

            error(f"JavaScript error in {file.name}")

        success(file.name)

    success("JavaScript checks completed")


# ==========================================
# CHECK PYTHON
# ==========================================

def check_python_files():

    heading("Checking Python source files")

    for file in PROJECT.glob("*.py"):

        run_command([
            str(PYTHON),
            "-m",
            "py_compile",
            str(file)
        ])

        success(file.name)


# ==========================================
# AUTOMATED TESTS
# ==========================================

def run_tests():

    heading("Running SeatVerse automated tests")

    environment = os.environ.copy()

    environment.pop("SV_EMPTY_TEST_DB", None)
    environment.pop("SV_TEST_REDIS", None)

    subprocess.run(
        [
            str(PYTHON),
            "-m",
            "unittest",
            "discover",
            "-v"
        ],
        cwd=PROJECT,
        env=environment,
        check=True
    )

    success("Automated tests passed")


# ==========================================
# OPEN WEBSITE
# ==========================================

def open_browser():

    for _ in range(40):

        try:

            with urllib.request.urlopen(
                SERVER_URL,
                timeout=2
            ) as response:

                if response.status == 200:

                    webbrowser.open(SERVER_URL)

                    return

        except Exception:

            time.sleep(0.5)

    print("Server is taking longer than expected.")


# ==========================================
# START SERVER
# ==========================================

def start_server():

    heading("Starting SeatVerse Next")

    print("Website: http://127.0.0.1:8095")
    print("WebSocket: ws://127.0.0.1:8097")
    print("Press Control + C to stop.")

    browser = threading.Thread(
        target=open_browser,
        daemon=True
    )

    browser.start()

    run_command([
        str(PYTHON),
        "app.py"
    ])


# ==========================================
# MAIN EXECUTION
# ==========================================

def main():

    heading("SEATVERSE NEXT")

    try:

        check_python()

        extract_project()

        verify_files()

        check_conflicts()

        create_environment()

        install_dependencies()

        setup_environment()

        check_javascript()

        check_python_files()

        run_tests()

        start_server()

    except KeyboardInterrupt:

        print("\nSeatVerse stopped.")

    except subprocess.CalledProcessError as exc:

        error(
            f"Command failed with exit code "
            f"{exc.returncode}. Check the output above."
        )

    except Exception as exc:

        error(str(exc))


if __name__ == "__main__":

    main()