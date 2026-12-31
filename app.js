const { METHODS, USES, STATUSES, MINUTES, ROWS, check, toXml, toUtm, addDays, isOverLimit, withStarts, number, blank } = globalThis.WellRecord;
const { COLOURS, MATERIALS, DESCRIPTIONS, CASINGS, SCREENS, WATERS, TOWNSHIPS } = globalThis.WellLists;
// Every page on pkboom.github.io shares one storage, so each key names this page.
const WELL = "well-record", MADE = "well-made", VISITED = "well-visited";
const LIVE_HOST = "pkboom.github.io";
const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const escape = text => String(text ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

// Each field is [name, label, options]. A list of options makes a menu.
const YES_NO = { menu: [["yes", "Yes"], ["no", "No"]] };
const FIELDS = {
  well: [["tag", "Well tag number (A)", { digits: true }], ["unit", "Measured in", { menu: [["metric", "Metric (m, cm)"], ["imperial", "Imperial (ft, in)"]], fixed: true }], ["depth", "Well depth", { size: "length" }], ["completed", "Date work completed", { type: "date" }]],
  owner: [["ownerFirst", "First name"], ["ownerLast", "Last name"], ["organization", "Or organization"], ["ownerEmail", "Email", { type: "email" }], ["ownerPhone", "Telephone", { type: "tel" }], ["ownerUnit", "Unit"], ["ownerStreetNo", "Street number"], ["ownerStreet", "Street name"], ["ownerCity", "City or town"], ["ownerProvince", "Province"], ["ownerPostal", "Postal code"]],
  location: [["wellUnit", "Unit"], ["wellStreetNo", "Street number"], ["wellStreet", "Street name"], ["wellCity", "City or town"], ["wellPostal", "Postal code"], ["county", "County or district"], ["township", "Township", { list: "townships" }], ["lot", "Lot"], ["concession", "Concession"], ["plan", "Municipal plan and sublot"], ["zone", "UTM zone", { digits: true }], ["easting", "UTM easting", { digits: true }], ["northing", "UTM northing", { digits: true }]],
  test: [["static", "Static water level", { size: "length" }], ["intake", "Pump intake set at", { size: "length" }], ["rate", "Pumping rate", { size: "rate" }], ["hours", "Pumped for, hours", { number: true }], ["minutes", "And minutes", { number: true }], ["finalLevel", "Final water level", { size: "length" }], ["clear", "Water after the test", { menu: [["clear", "Clear and sand free"], ["other", "Other"]] }], ["clearOther", "Other, describe"], ["pumpDepth", "Recommended pump depth", { size: "length" }], ["pumpRate", "Recommended pump rate", { size: "rate" }], ["production", "Well production", { size: "rate" }], ["disinfected", "Disinfected?", YES_NO]],
  finish: [["package", "Owner's information package delivered?", YES_NO], ["packageDate", "Date delivered", { type: "date" }], ["comments", "Comments", { area: true }]],
  company: [["business", "Business name"], ["contractorLicence", "Contractor licence number", { digits: true }], ["businessUnit", "Unit"], ["businessStreetNo", "Street number"], ["businessStreet", "Street name"], ["businessCity", "City or town"], ["businessPostal", "Postal code"], ["businessPhone", "Telephone", { type: "tel" }], ["businessEmail", "Business email", { type: "email" }], ["techFirst", "Technician's first name"], ["techLast", "Technician's last name"], ["techLicence", "Technician licence number", { digits: true }], ["techEmail", "Technician's email", { type: "email" }]],
};
const words = list => list.map(word => [word, word]);
const ROW_FIELDS = {
  colour: ["Colour", { menu: words(COLOURS) }], other: ["Other material", { menu: words(DESCRIPTIONS) }], description: ["Description", { menu: words(DESCRIPTIONS) }],
  from: ["From", { size: "length" }], to: ["Down to", { size: "length" }], depth: ["Depth", { size: "length" }], diameter: ["Diameter", { size: "width" }], wall: ["Wall thickness", { size: "width" }],
  slot: ["Slot number", { number: true }], volume: ["Volume placed"], kind: ["Kind", { menu: words(["Fresh", "Untested", "Gas", "Other"]) }], detail: ["If other", { menu: words(WATERS) }],
};
const MATERIAL = { layers: ["Main material", { menu: words(MATERIALS) }], casings: ["Material", { menu: words(CASINGS) }], screens: ["Material", { menu: words(SCREENS) }], seals: ["Sealant used"] };
const rowField = (list, name) => {
  if (name === "material") return MATERIAL[list];
  if (name === "diameter") return [{ casings: "Inside diameter", screens: "Outside diameter" }[list] ?? "Diameter", ROW_FIELDS.diameter[1]];
  return ROW_FIELDS[name];
};
const CHOICES = { methods: METHODS, uses: USES, statuses: STATUSES };
const SOIL = { White: "#e9e6dc", Grey: "#9aa1a6", Blue: "#7492ab", Green: "#8a9c78", Yellow: "#d3b45f", Brown: "#98704a", Red: "#a8604a", Black: "#454545", "Blue-Grey": "#7d8d99" };

const today = () => new Date().toLocaleDateString("en-CA");
const blankRow = list => Object.fromEntries(ROWS[list][1].map(name => [name, ""]));
function emptyWell() {
  const well = { map: "", discontinued: false, reason: "", methods: [], uses: [], statuses: [], methodsOther: "", usesOther: "", statusesOther: "" };
  for (const field of Object.values(FIELDS).flat()) well[field[0]] = "";
  for (const minute of MINUTES) well[`down${minute}`] = well[`up${minute}`] = "";
  for (const list in ROWS) well[list] = list === "screens" ? [] : [blankRow(list)];
  return { ...well, unit: "metric", ownerProvince: "Ontario", completed: today() };
}

// A browser can refuse storage, for example in private mode. The page still works without it.
function stored(action) {
  try { return action(localStorage); } catch { return null; }
}
const read = key => stored(storage => JSON.parse(storage.getItem(key)));
const write = (key, value) => stored(storage => { storage.setItem(key, JSON.stringify(value)); return true; });

let well = { ...emptyWell(), ...read(WELL) };
let tried = false;

function unitOf(size) {
  if (!size) return "";
  const metric = well.unit === "metric";
  return ` (${{ length: metric ? "m" : "ft", width: metric ? "cm" : "in", rate: metric ? "L/min" : "GPM" }[size]})`;
}
function control(name, label, options = {}, value = "") {
  const id = options.area ? `<textarea name="${name}">${escape(value)}</textarea>`
    : options.menu ? `<select name="${name}">${options.fixed ? "" : "<option></option>"}${options.menu.map(([key, text]) => `<option value="${escape(key)}"${key === value ? " selected" : ""}>${escape(text)}</option>`).join("")}</select>`
    : `<input name="${name}" value="${escape(value)}" type="${options.type ?? "text"}"${options.digits ? ' inputmode="numeric"' : ""}${options.list ? ` list="${options.list}"` : ""}>`;
  return `<label${options.area ? ' class="wide"' : ""}><span>${label}${unitOf(options.size)}</span>${id}</label>`;
}

function drawRows(list) {
  const [name, fields] = ROWS[list];
  const holder = document.querySelector(`[data-rows=${list}]`);
  holder.innerHTML = well[list].map((row, index) => `<li data-index="${index}"><div class="head"><strong>${name} ${index + 1}</strong><button type="button" class="remove" aria-label="Remove ${name.toLowerCase()} ${index + 1}">Remove</button></div>
    <div class="fields">${fields.map(field => control(field, ...rowField(list, field).concat(rowField(list, field).length < 2 ? [{}] : []), row[field])).join("")}</div></li>`).join("");
}
function drawForm() {
  for (const holder of all("[data-fields]")) holder.innerHTML = FIELDS[holder.dataset.fields].map(([name, label, options]) => control(name, label, options, well[name])).join("");
  for (const holder of all("[data-levels]")) holder.innerHTML = MINUTES.map(minute => control(holder.dataset.levels + minute, `${minute} min`, {}, well[holder.dataset.levels + minute])).join("");
  for (const holder of all("[data-choices]")) holder.innerHTML = CHOICES[holder.dataset.choices].map(([key, label]) => `<label><input type="checkbox" name="${holder.dataset.choices}" value="${key}"${well[holder.dataset.choices].includes(key) ? " checked" : ""}>${label}</label>`).join("");
  for (const list in ROWS) drawRows(list);
  for (const name of ["methodsOther", "usesOther", "statusesOther", "reason"]) document.querySelector(`[name=${name}]`).value = well[name];
  document.querySelector("[name=discontinued]").checked = well.discontinued;
  $("map").value = "";
  update();
}

// The well to scale: layers on the left, and the casing, screen, and water levels in the hole.
function drawLog() {
  const layers = withStarts(well.layers).map(row => ({ ...row, top: number(row.from), bottom: number(row.to) })).filter(row => row.top !== null && row.bottom > row.top);
  const depth = Math.max(number(well.depth) ?? 0, ...layers.map(row => row.bottom));
  const unit = well.unit === "metric" ? "m" : "ft";
  if (!(depth > 0)) {
    $("log").innerHTML = `<path d="M0 40H320" stroke="#1c2a38" stroke-width="2"/><text x="0" y="66">Add the well depth and the first layer</text><text x="0" y="84">to draw the well.</text>`;
    return;
  }
  const y = value => 30 + Math.min(value, depth) / depth * 295;
  let last = -20;
  const parts = layers.map(row => {
    const middle = (y(row.top) + y(row.bottom)) / 2 + 4, show = middle - last > 13;
    if (show) last = middle;
    return `<rect x="40" y="${y(row.top)}" width="130" height="${y(row.bottom) - y(row.top)}" fill="${SOIL[row.colour] ?? "#cdd3d8"}" stroke="#fff"/>${show ? `<text x="180" y="${middle}">${escape([row.colour, row.material].filter(Boolean).join(" ") || "Layer")}</text>` : ""}`;
  });
  parts.push(`<rect x="92" y="30" width="26" height="295" fill="#fff" stroke="#1c2a38" stroke-dasharray="3 3"/>`);
  const water = number(well.static);
  if (water !== null && water >= 0 && water <= depth) parts.push(`<rect x="93" y="${y(water)}" width="24" height="${325 - y(water)}" fill="#1f5f8b" opacity=".35"/>`);
  for (const row of well.casings) {
    const top = number(row.from), bottom = number(row.to);
    if (top === null || bottom === null || bottom <= top || row.material === "Open Hole") continue;
    const start = top < 0 ? 18 : y(top);
    parts.push(`<path d="M92 ${start}V${y(bottom)}M118 ${start}V${y(bottom)}" stroke="#1c2a38" stroke-width="4"/>`);
  }
  for (const row of well.screens) {
    const top = number(row.from), bottom = number(row.to);
    if (top !== null && top >= 0 && bottom > top) parts.push(`<rect x="90" y="${y(top)}" width="30" height="${y(bottom) - y(top)}" fill="none" stroke="#1f5f8b" stroke-width="4" stroke-dasharray="2 3"/>`);
  }
  parts.push(`<path d="M0 30H92M118 30H320" stroke="#1c2a38" stroke-width="2"/><text x="0" y="24">0 ${unit}</text><text x="0" y="336">${depth} ${unit}</text>`);
  $("log").innerHTML = parts.join("");
}

function update() {
  const saved = write(WELL, well);
  const problems = check(well);
  const shown = problems.filter(problem => tried || !problem.missing);
  for (const label of all("#entry label")) {
    const input = label.querySelector("input, select, textarea");
    const row = label.closest("[data-index]");
    const list = row?.parentElement.dataset.rows ?? null, index = row ? Number(row.dataset.index) : null;
    const wrong = shown.some(problem => problem.field === input.name && problem.list === list && problem.row === index);
    label.classList.toggle("incomplete", wrong);
    input.setAttribute("aria-invalid", wrong);
  }
  for (const item of all("[data-rows=layers] li")) item.style.setProperty("--swatch", SOIL[well.layers[item.dataset.index].colour] ?? "#cdd3d8");
  const first = shown.slice(0, 3).map(problem => problem.message).join(" ");
  $("status").textContent = shown.length ? `${first}${shown.length > 3 ? ` And ${shown.length - 3} more.` : ""}`
    : problems.length ? `Still to fill in: ${problems.length}.` : "Everything the Ministry's form requires is here.";
  if (!saved && well.map) $("status").textContent += " This browser couldn't save the well, so don't close the page.";
  $("status").classList.toggle("complete", !shown.length);
  $("reason").hidden = !well.discontinued;
  $("mapView").hidden = !well.map;
  if (well.map) $("mapView").src = well.map;
  $("due").textContent = /^\d{4}-\d\d-\d\d$/.test(well.completed) ? `If the well's structure was finished that day, the owner's copy is due by ${addDays(well.completed, 14)}, and the Ministry's by ${addDays(well.completed, 30)}.` : "";
  const over = isOverLimit(well.tag, read(MADE) ?? []);
  $("limit").hidden = !over;
  $("make").hidden = over;
  drawLog();
}

$("entry").addEventListener("input", ({ target }) => {
  if (!target.name || target.name === "map") return;
  const row = target.closest("[data-index]");
  if (row) well[row.parentElement.dataset.rows][row.dataset.index][target.name] = target.value;
  else if (CHOICES[target.name]) well[target.name] = all(`[name=${target.name}]:checked`).map(input => input.value);
  else well[target.name] = target.type === "checkbox" ? target.checked : target.value;
  if (target.name === "unit") { drawForm(); document.querySelector("[name=unit]").focus(); } else update();
});
$("entry").addEventListener("click", ({ target }) => {
  if (target.dataset.add) {
    const list = target.dataset.add;
    well[list].push(blankRow(list));
    drawRows(list);
    document.querySelector(`[data-rows=${list}]`).lastElementChild.querySelector("input, select").focus();
  } else if (target.classList.contains("remove")) {
    const row = target.closest("[data-index]"), list = row.parentElement.dataset.rows;
    well[list].splice(row.dataset.index, 1);
    drawRows(list);
    document.querySelector(`[data-add=${list}]`).focus();
  } else return;
  update();
});
$("entry").addEventListener("submit", event => event.preventDefault());

$("map").addEventListener("change", async ({ target }) => {
  const [file] = target.files;
  if (!file) return;
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(picture.width, picture.height));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
    const paint = canvas.getContext("2d");
    paint.fillStyle = "#fff";
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
    well.map = canvas.toDataURL("image/jpeg", .8);
    update();
  } catch {
    target.value = "";
    alert("This browser can't open that picture. Try a JPG or PNG.");
  }
});
$("locate").addEventListener("click", () => {
  if (!navigator.geolocation) return void ($("located").textContent = "This browser can't find your location.");
  $("located").textContent = "Finding your location...";
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    for (const [name, value] of Object.entries(toUtm(coords.latitude, coords.longitude))) document.querySelector(`[name=${name}]`).value = well[name] = String(value);
    $("located").textContent = `Filled in, accurate to about ${Math.round(coords.accuracy)} m. Check it with "Test UTM in Map" in the Ministry's form.`;
    update();
  }, () => { $("located").textContent = "Couldn't find your location. Allow location for this page, or type the numbers."; }, { enableHighAccuracy: true, timeout: 20000 });
});

// Adds one to a public total. It sends no entries, and does nothing on a copy of the page.
function addToTotal(name) {
  if (location.hostname !== LIVE_HOST) return;
  fetch(`https://abacus.jasoncameron.dev/hit/${LIVE_HOST}-well-record/${name}`, { referrerPolicy: "no-referrer", credentials: "omit", keepalive: true }).catch(() => {});
}
// Returns the data file, or nothing while the record has problems.
function dataFile() {
  tried = true;
  update();
  if (check(well).length) return void document.querySelector(".incomplete :is(input, select, textarea)")?.focus();
  return new File([toXml(well)], `well-record-A${well.tag.trim()}.xml`, { type: "text/xml" });
}
function countRecord() {
  const made = read(MADE) ?? [], tag = well.tag.trim();
  if (!made.includes(tag)) {
    write(MADE, [...made, tag]);
    addToTotal("records");
  }
  update();
}
$("save").addEventListener("click", () => {
  const file = dataFile();
  if (!file) return;
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  countRecord();
});
$("share").addEventListener("click", async () => {
  const file = dataFile();
  if (!file) return;
  try { await navigator.share({ files: [file] }); } catch { return; }
  countRecord();
});
$("share").hidden = !navigator.canShare?.({ files: [new File(["<a/>"], "well.xml", { type: "text/xml" })] });

$("next").addEventListener("click", () => {
  if (!confirm("Clear this well and start a new one? Your company stays.")) return;
  const kept = Object.fromEntries(["unit", ...FIELDS.company.map(([name]) => name)].map(name => [name, well[name]]));
  well = { ...emptyWell(), ...kept };
  tried = false;
  drawForm();
  scrollTo(0, 0);
});
$("clear").addEventListener("click", () => {
  if (!confirm("Remove everything you typed from this device?")) return;
  well = emptyWell();
  tried = false;
  drawForm();
});

$("townships").innerHTML = TOWNSHIPS.map(name => `<option value="${escape(name)}">`).join("");
for (const holder of all("[data-rows]")) holder.insertAdjacentHTML("afterend", `<button type="button" class="plain" data-add="${holder.dataset.rows}">Add ${ROWS[holder.dataset.rows][0].toLowerCase()}</button>`);
drawForm();
if (!read(VISITED)) {
  write(VISITED, true);
  addToTotal("visitors");
}
