from pathlib import Path
import re
import subprocess
import tempfile


# ==========================================
# SEATVERSE 3D SEATING CORRECTION
# ==========================================

ROOT = Path(__file__).resolve().parent

FILE = ROOT / "static" / "world.js"

if not FILE.exists():
    raise SystemExit(
        "Could not find static/world.js"
    )

source = FILE.read_text(
    encoding="utf-8"
)

if "function cinemaRows(" in source:
    raise SystemExit(
        "The seating correction is already installed."
    )

if re.search(
    r"^(<<<<<<< |=======$|>>>>>>> )",
    source,
    re.MULTILINE
):
    raise SystemExit(
        "Resolve Git merge conflicts first."
    )


# ==========================================
# INSERT CODE SAFELY
# ==========================================

def insert(pattern, code):
    global source

    match = re.search(
        pattern,
        source
    )

    if not match:
        raise SystemExit(
            "Different world.js version detected. "
            "Original file remains unchanged."
        )

    source = (
        source[:match.end()]
        + code
        + source[match.end():]
    )


# ==========================================
# CORRECT THE 3D FULL MAP CAMERA
# ==========================================

insert(
    r"export function overview\(\)\s*\{",
    """
  if (
    e?.model === 1 &&
    ids.length &&
    document.body.classList.contains("viewing")
  ) {
    current = null;

    mode = "map";

    setInterior(false);

    cam.zoom = 0.5;

    cam.fov = 28.6;

    cam.updateProjectionMatrix();

    // Calculate the complete seating bounds

    const bounds = new T.Box3()
      .setFromPoints(
        ids.map(
          id => pos(e.seats[id])
        )
      );

    const size = bounds.getSize(v());

    // Centre the seating matrix

    target = bounds
      .getCenter(v())
      .add(
        v(0, 0.7, -0.85)
      );

    // Calculate responsive camera distance

    const tan =
      Math.tan(
        T.MathUtils.degToRad(
          cam.fov / 2
        )
      ) / cam.zoom;

    const distance = Math.max(
      (
        size.x / 2 + 1.7
      ) / (
        tan * cam.aspect
      ) + 3,

      (
        size.z + 4.6
      ) / (
        2 * tan
      ) + 1
    );

    // Camera facing the screen
    // Row A appears at the top
    // Row J appears at the bottom

    goal = target
      .clone()
      .addScaledVector(
        v(0, 1, 0.34).normalize(),
        distance
      );

    color(busySeats, selected);

    return;
  }

"""
)


# ==========================================
# CONNECT ROW LABELS TO EXISTING RENDERER
# ==========================================

insert(
    r"function drawTags\(\)\s*\{\s*tags\.replaceChildren\(\);",
    """
  if (
    mode === "map" &&
    e?.model === 1 &&
    document.body.classList.contains("viewing")
  ) {
    cinemaRows();

    return;
  }

"""
)


# ==========================================
# COMPLETE 3D ROW AND SEAT LABEL SYSTEM
# ==========================================

source += """
/* ==========================================
   CINEMA ROW LABELS
   SCREEN → A → B → C → J
========================================== */

function cinemaRows() {
  const width = host.clientWidth;

  const height = host.clientHeight;

  const rows = new Map();


  // Group seats by their original row

  for (const id of ids) {
    const seat = e.seats[id];

    const point = pos(seat)
      .add(v(0, 0.62, 0))
      .project(cam);

    if (Math.abs(point.z) > 1) {
      continue;
    }

    if (!rows.has(seat.r)) {
      rows.set(seat.r, []);
    }

    rows.get(seat.r).push({
      id,

      seat,

      x: (1 + point.x) * width / 2,

      y: (1 - point.y) * height / 2
    });
  }


  // ========================================
  // Create projected labels
  // ========================================

  function tag(text, x, y, css) {
    if (
      x < 5 ||
      x > width - 5 ||
      y < 5 ||
      y > height - 5
    ) {
      return;
    }

    const element =
      document.createElement("span");

    element.textContent = text;

    element.style.cssText =
      "position:absolute;" +
      "transform:translate(-50%,-50%);" +
      "pointer-events:none;" +
      "left:" + x + "px;" +
      "top:" + y + "px;" +
      css;

    tags.append(element);
  }


  // ========================================
  // Render rows in ascending order
  // ========================================

  for (const [rowIndex, row] of rows) {
    row.sort(
      (a, b) =>
        a.seat.c - b.seat.c
    );

    const first = row[0];

    const last = row.at(-1);

    const name =
      first.seat.row ||
      String.fromCharCode(
        65 + rowIndex
      );

    const rowStyle =
      "font:bold 12px system-ui;" +
      "color:white;" +
      "background:#10111a;" +
      "padding:0 4px;";


    // Left side row letter

    tag(
      name,
      first.x - 22,
      first.y,
      rowStyle
    );


    // Right side row letter

    tag(
      name,
      last.x + 22,
      last.y,
      rowStyle
    );


    // ======================================
    // Screen indicator above Row A
    // ======================================

    if (rowIndex === 0) {
      const screenWidth = Math.min(
        width * 0.7,
        Math.abs(
          last.x - first.x
        ) + 20
      );

      tag(
        "SCREEN",

        (first.x + last.x) / 2,

        first.y - 30,

        "width:" + screenWidth + "px;" +
        "border-top:2px solid #83d9ff;" +
        "border-radius:50%;" +
        "text-align:center;" +
        "letter-spacing:3px;" +
        "color:#98dafc;" +
        "font:600 11px system-ui;" +
        "padding-top:4px;"
      );
    }


    // ======================================
    // Individual seat numbers
    // ======================================

    const gap =
      row.length > 1
        ? Math.abs(
            row[1].x - first.x
          )
        : 30;

    for (
      const { id, seat, x, y } of row
    ) {
      // Prevent overlapping labels
      // on smaller displays

      if (gap < 13) {
        continue;
      }

      const text =
        gap >= 44
          ? id +
            "\\\\n" +
            (
              busySeats.has(id)
                ? "Taken"
                : "₹" + seat.price
            )
          : String(seat.c + 1);

      tag(
        text,

        x,

        y,

        "font:600 10px/12px system-ui;" +
        "padding:0 1px;" +
        "background:#10111abf;" +
        "color:white;" +
        "white-space:pre;"
      );
    }
  }
}
"""


# ==========================================
# VALIDATE JAVASCRIPT BEFORE SAVING
# ==========================================

print("Checking JavaScript syntax...")

result = subprocess.run(
    [
        "node",
        "--input-type=module",
        "--check"
    ],
    input=source,
    text=True,
    capture_output=True
)

if result.returncode != 0:
    print(result.stderr)

    raise SystemExit(
        "JavaScript validation failed. "
        "Original file remains unchanged."
    )

print("JavaScript validation passed.")


# ==========================================
# BACKUP EXISTING WORLD.JS
# ==========================================

backup_folder = Path(
    tempfile.mkdtemp(
        prefix="SeatVerse-rows-",
        dir=Path.home()
    )
)

backup_file = backup_folder / "world.js"

backup_file.write_bytes(
    FILE.read_bytes()
)

print("Backup created:")
print(backup_file)


# ==========================================
# SAVE UPDATED FILE
# ==========================================

FILE.write_text(
    source,
    encoding="utf-8"
)

print("")
print("======================================")
print("SEATVERSE ROW CORRECTION COMPLETED")
print("======================================")
print("")
print("Row A nearest to the screen")
print("Row J at the back")
print("Seat numbers enabled")
print("Row letters enabled")
print("Screen indicator enabled")
print("Original seat colours preserved")
print("Original camera features preserved")
print("")
print("Run python3 app.py")