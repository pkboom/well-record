(() => {
  const blank = value => !String(value ?? "").trim();
  const number = text => {
    const clean = String(text ?? "").replace(/[,\s]/g, "");
    return /^-?(\d+(\.\d+)?|\.\d+)$/.test(clean) ? Number(clean) : null;
  };

  // Each choice is [name in the Ministry's form, label].
  const METHODS = [["cableTool", "Cable tool"], ["rotaryConventional", "Rotary (conventional)"], ["rotaryReverse", "Rotary (reverse)"], ["RotaryAir", "Rotary (air)"], ["airPercussion", "Air percussion"], ["boring", "Boring"], ["Augering", "Augering"], ["digging", "Digging"], ["driving", "Driving"], ["jetting", "Jetting"], ["diamond", "Diamond"], ["DirectPush", "Direct push"]];
  const USES = [["domestic", "Domestic"], ["livestock", "Livestock"], ["irrigation", "Irrigation"], ["commercial", "Commercial"], ["industrial", "Industrial"], ["municipal", "Municipal"], ["public", "Public"], ["coolingAndAirConditioning", "Cooling and air conditioning"], ["monitoring", "Monitoring"], ["testHole", "Test hole"], ["dewatering", "Dewatering"], ["notUsed", "Not used"]];
  const STATUSES = [["waterSupply", "Water supply"], ["replacementWell", "Replacement well"], ["testHole", "Test hole"], ["rechargeWell", "Recharge well"], ["dewateringWell", "Dewatering well"], ["observation", "Observation or monitoring hole"], ["alteration", "Alteration (construction)"], ["abandonedInsuffiecient", "Abandoned, insufficient supply"], ["abandonedPoorWater", "Abandoned, poor water quality"]];
  const MINUTES = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 60];
  const ROWS = {
    layers: ["Layer", ["colour", "material", "other", "description", "to"]],
    seals: ["Sealant", ["from", "to", "material", "volume"]],
    casings: ["Casing", ["diameter", "material", "wall", "from", "to"]],
    screens: ["Screen", ["diameter", "material", "slot", "from", "to"]],
    holes: ["Hole", ["to", "diameter"]],
    waters: ["Water", ["depth", "kind", "detail"]],
  };
  const isEmptyRow = row => Object.values(row).every(blank);

  // What the Ministry's Validate button needs before it unlocks the signature.
  const REQUIRED = {
    tag: "Well tag number", ownerStreetNo: "Owner's street number", ownerStreet: "Owner's street name",
    wellStreetNo: "Well's street number", wellStreet: "Well's street name", zone: "UTM zone", easting: "UTM easting", northing: "UTM northing",
    depth: "Well depth", disinfected: "Disinfected, yes or no", completed: "Date work completed", map: "Map or sketch",
    business: "Business name", contractorLicence: "Contractor licence number", businessStreet: "Business street name", businessCity: "Business city", businessPostal: "Business postal code",
    techLast: "Technician's last name", techFirst: "Technician's first name", techLicence: "Technician licence number", techEmail: "Technician's email",
  };
  const RANGES = { zone: [15, 18], easting: [180000, 838000], northing: [4610000, 6398000] };
  const WHOLE = { contractorLicence: "Contractor licence number", techLicence: "Technician licence number" };
  const TEST = { static: "Static water level", intake: "Pump intake depth", rate: "Pumping rate", hours: "Hours of pumping", minutes: "Minutes of pumping", finalLevel: "Final water level", pumpDepth: "Recommended pump depth", pumpRate: "Recommended pump rate", production: "Well production" };
  const LEVELS = ["static", "intake", "finalLevel", "pumpDepth"];

  // Layers and holes start where the one above ended, as they do in the Ministry's form.
  const withStarts = rows => rows.map((row, index) => ({ ...row, from: index ? rows[index - 1].to : "0" }));

  function check(well) {
    const problems = [];
    const report = (field, message, missing = false, list = null, row = null) => problems.push({ field, message, missing, list, row });
    for (const field in REQUIRED) if (blank(well[field])) report(field, `${REQUIRED[field]} is missing.`, true);
    if (blank(well.organization) && (blank(well.ownerLast) || blank(well.ownerFirst))) report("ownerLast", "The owner needs a first and last name, or an organization.", true);
    for (const [field, name] of [["methods", "a method of construction"], ["uses", "a well use"], ["statuses", "a well status"]])
      if (!well[field].length && blank(well[`${field}Other`])) report(field, `Choose ${name}.`, true);

    if (!blank(well.tag) && !/^\d{1,6}$/.test(well.tag.trim())) report("tag", "The tag number is up to 6 digits, without the letter A.");
    for (const field in RANGES) {
      const [low, high] = RANGES[field];
      if (!blank(well[field]) && !(/^\d+$/.test(well[field].trim()) && well[field] >= low && well[field] <= high)) report(field, `${REQUIRED[field]} must be a whole number from ${low} to ${high}.`);
    }
    for (const field in WHOLE) if (!blank(well[field]) && !/^\d{1,10}$/.test(well[field].trim())) report(field, `${WHOLE[field]} must be digits only.`);

    const depth = number(well.depth);
    if (!blank(well.depth) && !(depth > 0)) report("depth", "Well depth must be a number above zero.");
    const tooDeep = value => depth > 0 && value > depth;
    const measure = (value, field, name, { list = null, row = null, level = false, negative = false } = {}) => {
      if (blank(value)) return;
      const size = number(value);
      if (size === null || (size < 0 && !negative)) report(field, `${name} must be a number${negative ? "" : ", zero or more"}.`, false, list, row);
      else if (level && tooDeep(size)) report(field, `${name} is deeper than the well.`, false, list, row);
    };
    for (const field in TEST) measure(well[field], field, TEST[field], { level: LEVELS.includes(field) });
    for (const set of ["down", "up"]) for (const minute of MINUTES) measure(well[set + minute], set + minute, `${set === "down" ? "Drawdown" : "Recovery"} at ${minute} min`, { level: true });
    if (number(well.static) !== null && number(well.finalLevel) !== null && number(well.static) > number(well.finalLevel)) report("finalLevel", "The final water level can't be above the static level.");
    if (well.discontinued && blank(well.reason)) report("reason", "Say why pumping stopped early.", true);

    const need = { layers: ["to"], holes: ["to"], seals: ["from", "to", "material", "volume"], casings: ["diameter", "from", "to"], screens: ["from", "to"], waters: ["depth"] };
    const words = { to: "bottom depth", from: "top depth", material: "material", volume: "volume", diameter: "diameter", wall: "wall thickness", depth: "depth", slot: "slot number" };
    for (const list in ROWS) {
      const [name] = ROWS[list];
      const chained = list === "layers" || list === "holes";
      const rows = chained ? withStarts(well[list]) : well[list];
      const optional = list === "screens" || list === "waters";
      rows.forEach((row, index) => {
        const label = `${name} ${index + 1}`;
        if (isEmptyRow(well[list][index]) && optional) return;
        // The Ministry's check reads the first casing's wall thickness, even for an open hole.
        const needed = list === "casings" && (index === 0 || row.material !== "Open Hole") ? [...need[list], "wall"] : need[list];
        for (const field of needed) if (blank(row[field])) report(field, `${label} has no ${words[field]}.`, true, list, index);
        for (const field of ["from", "to", "depth", "diameter", "wall", "slot"])
          if (!(chained && field === "from")) measure(row[field], field, `${label} ${words[field]}`, { list, row: index, level: ["from", "to", "depth"].includes(field), negative: list === "casings" && field === "from" });
        const top = number(row.from), bottom = number(row.to);
        if (top !== null && bottom !== null && bottom <= top) report("to", `${label} ends at ${bottom}, but it starts at ${top}.`, false, list, index);
      });
      if (!rows.length && !optional) report(list, `Add the first ${name.toLowerCase()}.`, true);
    }
    return problems;
  }

  const escape = value => String(value ?? "").trim().replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const el = (name, value) => `<${name}>${escape(value)}</${name}>`;
  const num = (name, value) => el(name, number(value) ?? "");
  const box = (name, ...inner) => `<${name}>${inner.join("")}</${name}>`;
  const ticks = (choices, chosen, other) => choices.map(([name]) => el(name, chosen.includes(name) ? 1 : 0)).join("") + box("os", el("other", blank(other) ? 0 : 1), el("specify", other));
  const WATER = { Fresh: 1, Untested: 2, Other: 3, Gas: 4 };

  // The data file that Adobe Reader loads into form 2193E. The declaration and signature stay for the technician.
  function toXml(well) {
    const filled = list => well[list].filter(row => !isEmptyRow(row));
    const levels = (set, first = "") => box("Row1", first, ...MINUTES.map((minute, index) => num(`Cell${index + 3}`, well[set + minute])));
    const body = [
      el("wellTagNumber", well.tag), box("type", el("Type", 1)), box("measurement", el("ProjectAward", well.unit === "imperial" ? 2 : 1)),
      box("personalInfo", box("last", el("lastName", well.ownerLast)), box("first", el("firstName", well.ownerFirst)), el("organization", well.organization), el("email", well.ownerEmail), el("unitNo", well.ownerUnit), el("streetNo", well.ownerStreetNo), el("streetName", well.ownerStreet), el("city", well.ownerCity), el("province", well.ownerProvince), el("postalCode", well.ownerPostal), el("telephoneNo", well.ownerPhone)),
      box("WellLocation", el("UnitNo", well.wellUnit), el("streetNo", well.wellStreetNo), el("streetName", well.wellStreet), el("Town", well.township), el("Lot", well.lot), el("Concession", well.concession), el("county", well.county), el("city", well.wellCity), el("busPostalCode", well.wellPostal), el("zone", well.zone), el("easting", well.easting), el("northing", well.northing), el("municipalPlanSublotNumber", well.plan)),
      box("overburden", box("FinalWellDepth", num("wellDepth", well.depth)), ...withStarts(well.layers).map(row => el("colour", row.colour) + el("mat1", row.material) + el("mat2", row.other) + el("mat3", row.description) + num("depthFrom", row.from) + num("depthTo", row.to))),
      box("annularSpace", box("Table2", ...filled("seals").map(row => box("Row1", num("depthFrom", row.from), num("depthTo", row.to), el("material", row.material), el("volume", row.volume))))),
      box("methodOfConstruction", box("options", ticks(METHODS, well.methods, well.methodsOther))),
      box("wellUse", ticks(USES, well.uses, well.usesOther)),
      box("statusOfWell", ticks(STATUSES, well.statuses, well.statusesOther)),
      box("constructionRecordCasing", box("Table4", ...filled("casings").map(row => box("Row1", num("insideDiameter", row.diameter), el("material", row.material), num("wallThickness", row.wall), num("depthFrom", row.from), num("depthTo", row.to))))),
      box("constructionRecordScreen", box("Table5", ...filled("screens").map(row => box("Row1", num("outsideDiameter", row.diameter), el("material", row.material), num("slotNumber", row.slot), num("depthFrom", row.from), num("depthTo", row.to))))),
      ...filled("waters").map(row => box("instructor", box("instructorInfo", box("instructorName", num("measure", row.depth), box("waterKind", box("specify", el("specify", row.kind === "Other" ? row.detail : "")), el("ProjectAward", WATER[row.kind] ?? 0)))))),
      box("info", box("holeDiameter", box("Table6", ...withStarts(well.holes).map(row => num("depthFrom", row.from) + num("depthTo", row.to) + num("diameter", row.diameter))))),
      box("partD", el("pumpingDiscontinued", well.discontinued ? 1 : 0), el("Explain", well.discontinued ? well.reason : ""),
        box("drawDown", box("Table7", levels("down", num("staticV", well.static)))), box("recovery", box("Table8", levels("up"))),
        box("afterTestOfWellYield", el("specify", well.clear === "other" ? well.clearOther : ""), el("waterStatus", { clear: 1, other: 2 }[well.clear] ?? "")),
        box("pumpIntake", num("measure", well.intake)), box("pumpingRate", num("measure", well.rate)), box("durationOfPumping", num("hour", well.hours), num("minute", well.minutes)), box("finalWaterLevel", num("measure", well.finalLevel)),
        box("disinfected", el("YesNo", { yes: 1, no: 2 }[well.disinfected] ?? "")), box("recommendedPumpDepth", num("measure", well.pumpDepth)), box("recommendedPumpRate", num("measure", well.pumpRate)), box("wellProduction", num("measure", well.production))),
      box("WellMap", box("photo", `<invPerPhoto xfa:contentType="image/jpeg">${String(well.map).replace(/^data:image\/jpeg;base64,/, "")}</invPerPhoto>`)),
      box("Information", box("wellOwnerInfoPackage", el("delivery", { yes: 1, no: 2 }[well.package] ?? "")), el("packageDeliveryDate", well.packageDate), box("WCD", el("workCompletedDate", well.completed)), el("comments", well.comments)),
      box("partE", box("sec15", el("businessName", well.business), el("wellContractorsLicenseNumber", well.contractorLicence)),
        box("businessAddress", el("unitNo", well.businessUnit), el("streetNo", well.businessStreetNo), el("streetName", well.businessStreet), el("city", well.businessCity), el("postalCode", well.businessPostal), el("telephoneNo", well.businessPhone), el("email", well.businessEmail)),
        box("section15", el("lastName", well.techLast), el("firstName", well.techFirst), el("TechNum", well.techLicence))),
      box("finalSign", el("lastName", well.techLast), el("firstName", well.techFirst), el("email", well.techEmail)),
    ];
    // Without initFld, the form hides the soil layers after an import.
    return `<?xml version="1.0" encoding="UTF-8"?>\n<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data>${box("form1", box("page1", box("header", el("initFld", 1)), box("body", ...body)))}</xfa:data></xfa:datasets>\n`;
  }

  // Latitude and longitude to UTM. GPS uses WGS 84, which is within about 2 m of the form's NAD 83.
  function toUtm(latitude, longitude) {
    const zone = Math.floor((longitude + 180) / 6) + 1;
    const a = 6378137, e2 = 0.00669438002290, k = 0.9996, rad = Math.PI / 180;
    const p = latitude * rad, l = (longitude - (zone * 6 - 183)) * rad;
    const ep = e2 / (1 - e2), n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), t = Math.tan(p) ** 2, c = ep * Math.cos(p) ** 2, A = Math.cos(p) * l;
    const m = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - 35 * e2 ** 3 / 3072 * Math.sin(6 * p));
    const easting = k * n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t ** 2 + 72 * c - 58 * ep) * A ** 5 / 120) + 500000;
    const northing = k * (m + n * Math.tan(p) * (A ** 2 / 2 + (5 - t + 9 * c + 4 * c ** 2) * A ** 4 / 24 + (61 - 58 * t + t ** 2 + 600 * c - 330 * ep) * A ** 6 / 720));
    return { zone, easting: Math.round(easting), northing: Math.round(northing) };
  }

  const addDays = (date, days) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toLocaleDateString("en-CA", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
  };

  const FREE_RECORDS = 3;
  const isOverLimit = (tag, made) => made.length >= FREE_RECORDS && !made.includes(tag.trim());

  globalThis.WellRecord = { METHODS, USES, STATUSES, MINUTES, ROWS, check, toXml, toUtm, addDays, isOverLimit, withStarts, number, blank };
})();
