// Original simplified skyline marks, ordered like catalog.CITIES
const marks = [
  [
    "Vidhana Soudha",
    "M5 49V27h16v-5h5a10 10 0 0 1 20 0h5v5h16v22M36 12V5M18 46h36M13 31v11m46-11v11M24 29v13m8-13v13m8-13v13m8-13v13M21 26h30",
  ],
  [
    "Gateway of India",
    "M10 49V12h8v8h36v-8h8v37M23 49V34Q36 13 49 34v15M6 12l8-8 8 8m28 0 8-8 8 8M6 23h60",
  ],
  [
    "India Gate",
    "M15 49V21h-4v-5h10V8h30v8h10v5h-4v28M26 49V35a10 10 0 1 1 20 0v14M21 16h30M33 12h6",
  ],
  [
    "Charminar",
    "M8 49V14h7v35m42 0V14h7v35M15 24h42M15 30h42M24 49q12-33 24 0M6 14l6-9 5 9m38 0 5-9 6 9M22 24V9l4-5 4 5v15m12 0V9l4-5 4 5v15",
  ],
  [
    "Central Station",
    "M5 49V29h23V13l8-10 8 10v16h23v20M28 49V29h16v20M36 17a4 4 0 1 0 .1 0M10 35h12m28 0h12M33 49v-9h6v9",
  ],
  [
    "Shaniwar Wada",
    "M4 49V22h14v6h8V17h20v11h8v-6h14v27M28 49V35q8-13 16 0v14M21 17l15-9 15 9M4 33h16m32 0h16M36 8V2h8",
  ],
  [
    "Howrah Bridge",
    "M3 41h66M8 49V14h7v35m42 0V14h7v35M3 35l12-21 21 13 21-13 12 21H3m12 0 9-14 12 14 12-14 9 14",
  ],
  [
    "Sabarmati Ashram",
    "M4 30L16 19h40l12 11H4m7 0v19m50-19v19M24 30v19m24-19v19M32 49V36h8v13M38 19V9h8",
  ],
  [
    "Chinese fishing nets",
    "M8 49L49 8 28 49m-8-17 39-3L49 8M9 26l50 3 10 12q-25 10-45-10M4 43h12",
  ],
  [
    "Mysore Palace",
    "M5 49V27l6-10 6 10v5h9V17Q36-2 46 17v15h9v-5l6-10 6 10v22M28 49V37q8-13 16 0v12M4 28h14m36 0h14M25 20h22M36 9V3M11 49V37m50 0v12",
  ],
  [
    "Chandramouleshwara Temple",
    "M9 49V30h54v19M5 30h62M14 25h44l-7-6H21zM25 15h22L36 5zM20 34v12m32-12v12M31 49V36h10v13",
  ],
  [
    "Basilica of Bom Jesus",
    "M16 49V22h9V12h22v10h9v27M13 30h46M16 22h40M36 12V2m-5 5h10M30 49V38q6-8 12 0v11M22 38v6m28-6v6",
  ],
  [
    "St Aloysius Chapel",
    "M12 49V23l10-9v11L36 9l14 16V14l10 9v26M36 9V1m-5 5h10M31 49V37q5-9 10 0v12M36 21a4 4 0 1 0 .1 0M18 30v12m36-12v12",
  ],
  [
    "Belagavi Fort",
    "M6 49V19h6v6h6v-6h6v9h24v-9h6v6h6v-6h6v30M6 32h60M28 49v-8q8-10 16 0v8M36 28V9h12l-3 4 3 4H36",
  ],
  [
    "Hawa Mahal",
    "M6 49V30h10V20h11V12l9-8 9 8v8h11v10h10v19M6 39h60M17 30h38M27 20h18M12 44h2m8 0h2m8 0h2m8 0h2m8 0h2m6 0h1M24 34h2m8 0h2m8 0h2M33 25h6M34 15h4",
  ],
  [
    "Karnatak University",
    "M4 49V28h24V15l8-9 8 9v13h24v21M4 34h64M33 49V38h6v11M13 38v6m9-6v6m28-6v6m9-6v6M36 17a3 3 0 1 0 .1 0",
  ],
  [
    "Cyber City",
    "M7 49V23l17-7v33m5 0V6l17 8v35m5 0V24l14-5v30M12 28h7m-7 7h7m-7 7h7M34 19h7m-7 8h7m-7 8h7M56 31h4m-4 8h4",
  ],
  [
    "Supernova",
    "M16 49L22 8h13v41m5 0V18h12l7 31M22 16h13m-14 8h14m-15 8h15m-16 8h16M41 27h12m-12 8h13m-13 8h15",
  ],
  [
    "Open Hand",
    "M36 49V34Q18 33 9 18l16 5L18 8l13 10V4l9 14 7-13 1 15 14-8Q56 33 36 34M25 49h22",
  ],
  [
    "Marudhamalai Temple",
    "M13 49l4-9h38l4 9M17 36h38l-5-6H22zM22 26h28l-4-6H26zM26 16h20l-5-6H31zM32 49v-6h8v6M36 10V4",
  ],
];
function cities() {
  modal(
    '<h2>Choose your city</h2><input id="findCity" type="search" placeholder="Search 20 cities" aria-label="Find city"><div id="locations"></div>',
  );
  const list = [...new Set(events.map((x) => x.city))];
  function show() {
    el("locations").innerHTML =
      list
        .map((c, i) => {
          if (
            !c.toLowerCase().includes(el("findCity").value.toLowerCase().trim())
          )
            return "";
          let [name, d] = marks[i] || ["City", "M15 49V15H57V49"];
          return `<button onclick="dlg.close();setCity('${c}')" aria-pressed="${c === city}" title="${name}"><svg viewBox="0 0 72 56" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${d} M3 49H69"/></svg>${c}</button>`;
        })
        .join("") || "No city found";
  }
  el("findCity").oninput = show;
  show();
  el("findCity").focus();
}
