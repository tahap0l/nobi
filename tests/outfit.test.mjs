// What the season puts on a mascot (src/core/outfit.ts), day by day and all over
// the world. How the pieces are drawn is in clothes.test.mjs.

const { mock, test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { OUTFITS, OUTFIT_PREFS, Wardrobe, outfitOf, seasonal, untilTomorrow } = await import("../src/core/outfit.ts");

const DAY_MS = 86_400_000;

/** A year in one half of the world: every stretch with something on, "from – to", in days of that year. */
function year(zone, y) {
  const spans = [];
  for (let day = new Date(y, 0, 1, 12); day.getFullYear() === y; day = new Date(y, day.getMonth(), day.getDate() + 1, 12)) {
    const on = seasonal(day, zone);
    const name = `${day.getDate()}.${day.getMonth() + 1}.`;
    const last = spans.at(-1);
    if (last?.on === on) last.to = name;
    else spans.push({ on, from: name, to: name });
  }
  return spans.filter((s) => s.on).map((s) => `${s.on} ${s.from}–${s.to}`);
}

test("a year in the north, and nothing between its seasons", () => {
  for (const y of [2026, 2027, 2028]) {
    assert.deepEqual(year("Europe/Istanbul", y), [
      "party 1.1.–1.1.", "beanie 2.1.–6.1.", "flower 21.3.–20.4.", "shades 1.7.–31.8.", "beret 15.10.–15.11.", "beanie 1.12.–30.12.", "party 31.12.–31.12.",
    ]);
  }
});

test("a year in the south: the same things, half a year later", () => {
  const south = (february) => [
    "party 1.1.–1.1.", `shades 2.1.–${february}.2.`, "beret 15.4.–15.5.", "beanie 1.6.–31.7.", "flower 21.9.–20.10.", "party 31.12.–31.12.",
  ];
  assert.deepEqual(year("Australia/Sydney", 2027), south(28));
  assert.deepEqual(year("Australia/Sydney", 2028), south(29), "a leap year has one day of summer more");
});

test("near the equator there is no season to dress for, only the turn of the year", () => {
  assert.deepEqual(year("Africa/Nairobi", 2027), ["party 1.1.–1.1.", "party 31.12.–31.12."]);
});

test("a day begins at midnight and ends at midnight", () => {
  const at = (...when) => seasonal(new Date(...when), "Europe/Istanbul");
  assert.equal(at(2026, 10, 30, 23, 59, 59, 999), null);
  assert.equal(at(2026, 11, 1), "beanie");
  assert.equal(at(2026, 11, 30, 23, 59, 59, 999), "beanie");
  assert.equal(at(2026, 11, 31), "party");
  assert.equal(at(2027, 0, 1, 23, 59, 59, 999), "party");
  assert.equal(at(2027, 0, 2), "beanie");
  assert.equal(at(2027, 0, 6, 23, 59, 59, 999), "beanie");
  assert.equal(at(2027, 0, 7), null);
});

/** Where it is winter in December, where in June, and where in neither: read off what is worn on two days that tell. */
function half(zone) {
  const worn = [new Date(2027, 11, 10), new Date(2027, 5, 10)].map((day) => seasonal(day, zone));
  if (worn[0] === "beanie" && worn[1] === null) return "north";
  if (worn[0] === null && worn[1] === "beanie") return "south";
  return worn[0] === null && worn[1] === null ? "between" : worn.join();
}

test("the time zone's name says which half of the world it is, as old browsers and new ones write it", () => {
  const zones = {
    north: [
      "Europe/Istanbul", "Europe/London", "Asia/Istanbul", "America/New_York", "America/Los_Angeles", "America/Mexico_City", "America/Indiana/Knox",
      "America/Havana", "Asia/Tokyo", "Asia/Shanghai", "Asia/Hong_Kong", "Asia/Kolkata", "Asia/Calcutta", "Asia/Dubai",
      "Asia/Kathmandu", "Africa/Cairo", "Africa/Casablanca", "Africa/Tunis", "Atlantic/Reykjavik", "Atlantic/Canary", "Arctic/Longyearbyen",
    ],
    south: [
      "Australia/Sydney", "Australia/Perth", "Australia/Lord_Howe", "Pacific/Auckland", "Pacific/Chatham", "Pacific/Easter", "America/Sao_Paulo",
      "America/Argentina/Buenos_Aires", "America/Buenos_Aires", "America/Argentina/Ushuaia", "America/Cordoba", "America/Santiago", "America/Montevideo",
      "America/Asuncion", "America/La_Paz", "America/Lima", "Africa/Johannesburg", "Africa/Windhoek", "Africa/Harare", "Africa/Maputo",
      "Atlantic/Stanley", "Indian/Antananarivo", "Antarctica/McMurdo",
    ],
    between: [
      "Asia/Jakarta", "Asia/Singapore", "Asia/Kuala_Lumpur", "Asia/Manila", "Asia/Bangkok", "Asia/Ho_Chi_Minh", "Asia/Saigon", "Asia/Colombo",
      "Africa/Nairobi", "Africa/Lagos", "Africa/Accra", "Africa/Kinshasa", "Africa/Addis_Ababa", "America/Bogota", "America/Caracas", "America/Guayaquil",
      "America/Panama", "America/Costa_Rica", "America/Cayman", "America/Manaus", "America/Fortaleza", "America/Puerto_Rico", "Pacific/Honolulu", "Pacific/Fiji",
      "Pacific/Port_Moresby", "Indian/Maldives", "Indian/Mauritius", "Australia/Darwin",
    ],
  };
  for (const [where, names] of Object.entries(zones)) for (const zone of names) assert.equal(half(zone), where, zone);
});

test("a zone without a place, and one it has never heard of, are in the north, where most people live", () => {
  // The last two only begin like a southern one, or are a word every object knows.
  for (const zone of ["UTC", "Etc/UTC", "Etc/GMT+3", "", "Mars/Olympus_Mons", "America/Limassol", "constructor"]) {
    assert.equal(half(zone), "north", zone);
  }
});

test("every zone this computer knows is in one of the three", () => {
  const known = Intl.supportedValuesOf("timeZone");
  assert.ok(known.length > 300);
  const count = { north: 0, south: 0, between: 0 };
  for (const zone of known) {
    const where = half(zone);
    assert.ok(where in count, `${zone}: ${where}`);
    count[where]++;
  }
  assert.ok(count.south > 40 && count.between > 90 && count.north > 180, JSON.stringify(count));
});

test("what somebody chose is worn all year round, and nothing is nothing", () => {
  const winter = new Date(2027, 0, 5);
  assert.deepEqual(OUTFIT_PREFS, ["none", "season", ...OUTFITS]);
  assert.equal(new Set(OUTFITS).size, 8);
  for (const piece of OUTFITS) for (const day of [winter, new Date(2027, 11, 31)]) assert.equal(outfitOf(piece, day, "Europe/Istanbul"), piece);
  assert.equal(outfitOf("none", new Date(2027, 11, 31), "Europe/Istanbul"), null);
  assert.equal(outfitOf("season", winter, "Europe/Istanbul"), "beanie");
  assert.equal(outfitOf("season", winter, "Australia/Sydney"), "shades");
  assert.equal(outfitOf("season", winter, "Asia/Singapore"), null);
});

test("it looks again at midnight, on the days that have an hour more or less too", () => {
  const was = process.env.TZ;
  try {
    // New York puts its clocks forward on 14 March 2027 and back on 7 November; in Beirut the lost hour is the first of the day.
    for (const [zone, y, m, d, hours] of [["America/New_York", 2027, 2, 14, 23], ["America/New_York", 2027, 10, 7, 25], ["Europe/Istanbul", 2027, 5, 1, 24]]) {
      process.env.TZ = zone;
      assert.equal(untilTomorrow(new Date(y, m, d)), hours * 3_600_000, `${zone}, ${d}.${m + 1}.`);
    }
    process.env.TZ = "Asia/Beirut";
    for (let i = 0; i < 366; i++) {
      const now = new Date(2027, 0, 1 + i, 18, 30, 15, 250);
      const next = new Date(now.getTime() + untilTomorrow(now));
      assert.equal(next.getDate(), new Date(2027, 0, 2 + i, 12).getDate(), `after ${now}`);
      assert.equal(new Date(next.getTime() - 1).getDate(), now.getDate(), "and not a moment later");
    }
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
  const last = new Date(2026, 11, 31, 23, 59, 59, 999);
  assert.equal(untilTomorrow(last), 1);
  assert.ok(untilTomorrow(new Date()) > 0 && untilTomorrow(new Date()) <= DAY_MS + 3_600_000);
});

test("a mascot is dressed at once, once, and anew when the day asks for it", () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: new Date(2026, 11, 30, 22, 30).getTime() });
  try {
    const put = [];
    const wardrobe = new Wardrobe((outfit) => void put.push(outfit));
    const on = (y, m, d) => outfitOf("season", new Date(y, m, d, 12), zone);
    wardrobe.choose("season");
    wardrobe.choose("season");
    assert.deepEqual(put, [on(2026, 11, 30)], "a setting saved for another reason changes nothing");
    for (let i = 0; i < 2; i++) mock.timers.tick(60 * 60_000);
    assert.equal(put.at(-1), "party", "New Year's Eve began meanwhile");
    // Asleep over the holidays, and then two days late.
    mock.timers.setTime(new Date(2027, 0, 9, 8).getTime());
    mock.timers.tick(60 * 60_000);
    assert.equal(put.at(-1), on(2027, 0, 9));
    wardrobe.choose("crown");
    const so = put.length;
    mock.timers.tick(3 * DAY_MS);
    assert.deepEqual([put.at(-1), put.length], ["crown", so], "what somebody chose stays on");
    wardrobe.choose("none");
    assert.equal(put.at(-1), null);
  } finally {
    mock.timers.reset();
  }
});
