from pathlib import Path
import subprocess
import zipfile
import hashlib
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parent

ZIP_FILE = Path.home() / "Downloads" / "SeatVerse-Studio.zip"

DESTINATION = ROOT.parent / "SeatVerse-Studio-Upgrade"

BRANCH = "feature/seatverse-studio"

EXPECTED_HASH = (
    "1a860e9883661ebe13b012c86d3fb5e21"
    "f13f104c754e1b02363dbc5dbdb1a49"
)


def run(*args, cwd=ROOT):
    subprocess.run(
        args,
        cwd=cwd,
        check=True
    )


def output(*args, cwd=ROOT):
    return subprocess.check_output(
        args,
        cwd=cwd,
        text=True
    ).strip()


def validate_project():
    print("\nChecking Git repository...")

    git_root = Path(
        output("git", "rev-parse", "--show-toplevel")
    ).resolve()

    if git_root != ROOT:
        sys.exit(
            "Place update_seatverse.py in "
            "the main project directory."
        )

    remote = output(
        "git",
        "remote",
        "get-url",
        "origin"
    )

    print("Remote:", remote)

    if not ZIP_FILE.is_file():
        sys.exit(
            f"Missing ZIP file: {ZIP_FILE}"
        )

    if DESTINATION.exists():
        sys.exit(
            f"Destination already exists: {DESTINATION}"
        )

    digest = hashlib.sha256(
        ZIP_FILE.read_bytes()
    ).hexdigest()

    if digest != EXPECTED_HASH:
        sys.exit(
            "The ZIP differs from the supplied Studio version. "
            "Download the original ZIP again."
        )

    if not shutil.which("node"):
        sys.exit(
            "Node.js is required for JavaScript validation."
        )

    print("Project validation successful.")


def create_upgrade_branch():
    print("\nFetching latest GitHub changes...")

    run("git", "fetch", "origin", "main")

    print("\nCreating isolated upgrade branch...")

    run(
        "git",
        "worktree",
        "add",
        "-b",
        BRANCH,
        str(DESTINATION),
        "origin/main"
    )


def install_files():
    allowed_root_files = {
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
        "compose.yaml",
        "test_booking.py",
        "test_commerce.py",
        "test_split.py",
        "start.command",
        "STUDIO.md",
        ".env.example"
    }

    print("\nInstalling application files...")

    with tempfile.TemporaryDirectory() as tmp:
        temporary = Path(tmp)

        with zipfile.ZipFile(ZIP_FILE) as archive:
            for member in archive.infolist():
                target = (
                    temporary / member.filename
                ).resolve()

                if not target.is_relative_to(
                    temporary.resolve()
                ):
                    raise ValueError("Unsafe archive path.")

            archive.extractall(temporary)

        source = temporary / "SeatVerse-Studio"

        if not source.is_dir():
            raise FileNotFoundError(
                "SeatVerse-Studio folder missing."
            )

        count = 0

        for file in source.rglob("*"):
            if not file.is_file():
                continue

            relative = file.relative_to(source)

            allowed = (
                relative.as_posix() in allowed_root_files
                or relative.parts[0] in {
                    "static",
                    "previews"
                }
            )

            if not allowed:
                continue

            destination = DESTINATION / relative

            if not destination.resolve().is_relative_to(
                DESTINATION.resolve()
            ):
                raise ValueError(
                    f"Unsafe destination: {relative}"
                )

            if destination.is_symlink():
                raise ValueError(
                    f"Unexpected symbolic link: {relative}"
                )

            destination.parent.mkdir(
                parents=True,
                exist_ok=True
            )

            shutil.copy2(file, destination)

            print("Updated:", relative)

            count += 1

        print(f"\n{count} application files installed.")


def update_gitignore():
    ignore_path = DESTINATION / ".gitignore"

    existing = (
        ignore_path.read_text()
        if ignore_path.exists()
        else ""
    )

    rules = [
        ".venv/",
        "__pycache__/",
        "*.pyc",
        "*.db",
        "*.db-shm",
        "*.db-wal",
        "*.db.key",
        "*.key",
        "*.sqlite*",
        ".env",
        ".env.*",
        "!.env.example",
        "*.pem",
        "*.p12",
        "*.log",
        "secrets/",
        "Working-on/",
        ".DS_Store"
    ]

    missing = [
        rule for rule in rules
        if rule not in existing.splitlines()
    ]

    if missing:
        with ignore_path.open("a") as file:
            file.write("\n# SeatVerse local files\n")
            file.write("\n".join(missing) + "\n")

    print("Git ignore rules updated.")


def validate_javascript():
    print("\nValidating JavaScript...")

    for file in sorted(
        (DESTINATION / "static").glob("*.js")
    ):
        subprocess.run(
            [
                "node",
                "--input-type=module",
                "--check"
            ],
            input=file.read_bytes(),
            check=True
        )

        print("PASS:", file.name)


def validate_python():
    print("\nValidating Python...")

    for file in sorted(DESTINATION.glob("*.py")):
        compile(
            file.read_text(encoding="utf-8"),
            str(file),
            "exec"
        )

        print("PASS:", file.name)


def check_sensitive_files():
    tracked = output(
        "git",
        "ls-files",
        cwd=DESTINATION
    ).splitlines()

    sensitive = [
        name for name in tracked
        if name.endswith((
            ".db",
            ".db-shm",
            ".db-wal",
            ".key",
            ".pem",
            ".p12"
        ))
        or Path(name).name == ".env"
    ]

    if sensitive:
        print("\nWARNING: Already tracked private files")

        for name in sensitive:
            print(" -", name)

        print(
            "Review and untrack these before publishing. "
            "Existing Git history is unchanged."
        )


def main():
    validate_project()
    create_upgrade_branch()
    install_files()
    update_gitignore()
    validate_javascript()
    validate_python()
    check_sensitive_files()

    print("\n" + "=" * 50)
    print("SEATVERSE STUDIO UPGRADE PREPARED")
    print("=" * 50)

    print("\nProject directory:")
    print(DESTINATION)

    print("\nGit branch:")
    print(BRANCH)

    print("\nYour original project remains unchanged.")
    print("No commits or pushes have been made.")

    run(
        "git",
        "status",
        "--short",
        cwd=DESTINATION
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("\nUpgrade stopped:", error)
        sys.exit(1)