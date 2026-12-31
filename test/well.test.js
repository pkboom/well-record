const test = require("node:test");
const assert = require("node:assert/strict");
require("../well.js");
const { check, toXml, toUtm, addDays, isOverLimit } = globalThis.WellRecord;

const well = more => ({
  tag: "123456", unit: "metric", ownerLast: "Sample", ownerFirst: "Owner", ownerStreetNo: "100", ownerStreet: "Example Road", wellStreetNo: "100", wellStreet: "Example Road",
  zone: "17", easting: "592000", northing: "4789000", depth: "60", methods: ["RotaryAir"], uses: ["domestic"], statuses: ["waterSupply"], disinfected: "yes", completed: "2027-01-05", map: "data:image/jpeg;base64,AAAA",
  layers: [{ colour: "Brown", material: "Clay", to: "10" }, { colour: "Grey", material: "Limestone", to: "60" }], seals: [{ from: "0", to: "6", material: "Bentonite", volume: "1" }],
  casings: [{ diameter: "15.9", material: "Steel", wall: "0.48", from: "-0.4", to: "10" }, { diameter: "15", material: "Open Hole", from: "10", to: "60" }], screens: [], holes: [{ to: "60", diameter: "20" }], waters: [],
  business: "Sample Drilling", contractorLicence: "1234", businessStreet: "Main", businessCity: "Hamilton", businessPostal: "L8P 1A1", techLast: "Tech", techFirst: "Sample", techLicence: "5678", techEmail: "tech@example.com", ...more,
});
const messages = more => check(well(more)).map(problem => problem.message);

test("a complete well has no problems", () => assert.deepEqual(messages(), []));

test("a missing required field is named", () => {
  assert.deepEqual(messages({ map: "", techEmail: " " }), ["Map or sketch is missing.", "Technician's email is missing."]);
  assert.deepEqual(messages({ uses: [] }), ["Choose a well use."]);
  assert.deepEqual(messages({ uses: [], usesOther: "Research" }), []);
});

test("an organization can stand in for the owner's name", () => {
  assert.equal(messages({ ownerLast: "", ownerFirst: "" }).length, 1);
  assert.deepEqual(messages({ ownerLast: "", ownerFirst: "", organization: "Farm Ltd." }), []);
});

test("a layer that ends above its start or below the well is caught", () => {
  assert.deepEqual(messages({ layers: [{ to: "30" }, { to: "20" }] }), ["Layer 2 ends at 20, but it starts at 30."]);
  assert.deepEqual(messages({ layers: [{ to: "70" }] }), ["Layer 1 bottom depth is deeper than the well."]);
});

test("only a casing can start above the ground", () => {
  assert.deepEqual(messages({ seals: [{ from: "-1", to: "6", material: "Bentonite", volume: "1" }] }), ["Sealant 1 top depth must be a number, zero or more."]);
});

test("an open hole needs a wall thickness only in the first row", () => {
  assert.deepEqual(messages({ casings: [{ diameter: "15", material: "Open Hole", from: "0", to: "60" }] }), ["Casing 1 has no wall thickness."]);
});

test("the tag is digits, and the coordinates are in Ontario", () => {
  assert.equal(messages({ tag: "A123456" }).length, 1);
  assert.equal(messages({ zone: "12", easting: "1", northing: "5" }).length, 3);
});

test("water levels can't pass the well depth or rise while pumping", () => {
  assert.equal(messages({ down60: "61" }).length, 1);
  assert.deepEqual(messages({ static: "12", finalLevel: "8" }), ["The final water level can't be above the static level."]);
});

test("the data file starts each layer where the last one ended", () => {
  assert.match(toXml(well()), /<mat1>Limestone<\/mat1><mat2><\/mat2><mat3><\/mat3><depthFrom>10<\/depthFrom><depthTo>60<\/depthTo>/);
});

test("the data file escapes text and leaves the declaration to the technician", () => {
  const xml = toXml(well({ comments: "A & B <c>\u0007" }));
  assert.match(xml, /<comments>A &#38; B &#60;c&#62;<\/comments>/);
  assert.doesNotMatch(xml, /<confirm>/);
  assert.match(xml, /<initFld>1<\/initFld>/);
});

test("GPS positions become UTM coordinates", () => {
  // Expected values come from PROJ: EPSG:4326 to EPSG:32617 and EPSG:32618.
  for (const [latitude, longitude, zone, easting, northing] of require("./utm.json")) {
    const utm = toUtm(latitude, longitude);
    assert.equal(utm.zone, zone);
    assert.ok(Math.abs(utm.easting - easting) <= 1 && Math.abs(utm.northing - northing) <= 1);
  }
});

test("deadlines cross months, and the fourth well is over the limit", () => {
  assert.equal(addDays("2027-01-20", 14), "February 3, 2027");
  assert.equal(isOverLimit("4", ["1", "2", "3"]), true);
  assert.equal(isOverLimit(" 3", ["1", "2", "3"]), false);
});
