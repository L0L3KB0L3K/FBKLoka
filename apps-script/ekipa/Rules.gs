// Pure rules for plato and prevoz (SPEC.md §19.4). No Sheet, no Google services: tests/ekipa-rules.test.ts
// loads this very file in Node, so the rules on the server and the tests cannot drift apart.
//
// Club decisions (28. 9. 2026, prevoz changed 23. 12. 2026):
// - plato: every match of the senior team (IFL and 1. SFL), home and away, one person per match,
// - prevoz: away matches abroad only (in Slovenia the drive is too short to count), several drivers per match,
//   the same person once,
// - a match that counts for two competitions has two FloorballFlash ids, but it is one match: one plato, one count,
// - only active players can sign up (also as drivers),
// - a plato can be cancelled until `odjavaRokUr` hours before the match (24 in the Sheet); drivers any time before.
// Rows are never deleted: a cancellation marks the sign-up `preklicano` and logs the cancellation itself.

/** "Miha  Triler " -> "Miha Triler": the same person however the name was typed. */
function cleanName(name) {
  return String(name === null || name === undefined ? "" : name)
    .split(" ")
    .filter(function (part) {
      return part !== "";
    })
    .join(" ");
}

function reject(razlog) {
  return { status: "zavrnjeno", razlog: razlog };
}

/** The same for both entries of a match that counts for two competitions: start, opponent, home or away. */
function matchKey(match) {
  return [Date.parse(match.zacetek), cleanName(match.nasprotnik), Boolean(match.doma)].join("|");
}

/** Drivers are needed only abroad. A hall without a country yet (drzava "") stays on the list, so no trip is missed. */
function needsDrivers(match) {
  return !match.doma && match.drzava !== "SI";
}

/** Sign-ups that currently count: action "prijava", status "OK", for this match (either of its ids) and role. */
function activeSignups(rows, matches, match, vloga) {
  var ids = matches
    .filter(function (other) {
      return matchKey(other) === matchKey(match);
    })
    .map(function (other) {
      return Number(other.id);
    });
  return rows.filter(function (row) {
    return row.akcija === "prijava" && row.status === "OK" && ids.indexOf(Number(row.tekmaId)) !== -1 && row.vloga === vloga;
  });
}

/**
 * Decides one action. Checks run in this order (SPEC.md §19.4):
 *   unknown action -> unknown name -> unknown match -> match started -> prevoz for a home match or in Slovenia ->
 *   sign-up: already signed up -> plato taken -> OK
 *   cancellation: nothing to cancel -> plato after the deadline -> OK (cancelRow = the sign-up to mark "preklicano")
 * "podvojeno" is checked before "zasedeno", so a player who holds the plato and clicks again is told the right thing.
 *
 * @param action {type: "prijava"|"odjava", vloga: "plato"|"prevoz", ime, tekmaId}
 * @param ctx {players: string[] (active, clean), matches: {id, zacetek, nasprotnik, doma, drzava}[], rows: sign-up rows, now: ms,
 *             settings: {odjavaRokUr: number}}
 * @returns {status: "OK"|"zavrnjeno", razlog: string, cancelRow?: number}
 */
function decide(action, ctx) {
  var type = action && action.type;
  var vloga = action && action.vloga;
  if ((type !== "prijava" && type !== "odjava") || (vloga !== "plato" && vloga !== "prevoz")) {
    return reject("neznano dejanje");
  }

  var ime = cleanName(action.ime);
  if (ctx.players.indexOf(ime) === -1) return reject("neznano ime");

  var match = null;
  for (var i = 0; i < ctx.matches.length; i++) {
    if (Number(ctx.matches[i].id) === Number(action.tekmaId)) match = ctx.matches[i];
  }
  if (!match) return reject("neznana tekma");

  var start = Date.parse(match.zacetek);
  if (!(start > ctx.now)) return reject("tekma mimo");
  if (vloga === "prevoz" && match.doma) return reject("domaca tekma");
  if (vloga === "prevoz" && !needsDrivers(match)) return reject("v sloveniji");

  var active = activeSignups(ctx.rows, ctx.matches, match, vloga);
  var mine = active.filter(function (row) {
    return cleanName(row.ime) === ime;
  });

  if (type === "prijava") {
    if (mine.length > 0) return reject("podvojeno");
    if (vloga === "plato" && active.length > 0) return reject("zasedeno");
    return { status: "OK", razlog: "" };
  }

  if (mine.length === 0) return reject("ni prijave");
  var hours = Number(ctx.settings && ctx.settings.odjavaRokUr) || 0;
  if (vloga === "plato" && hours > 0 && start - ctx.now < hours * 3600 * 1000) return reject("po roku");
  return { status: "OK", razlog: "", cancelRow: mine[mine.length - 1].row };
}

function byName(a, b) {
  return a.localeCompare(b, "sl");
}

/**
 * The data the site shows (SPEC.md §19.4 "Oblika odgovora").
 * - igralci: active players, by name (the list to pick "my name" from),
 * - tekme: matches that have not started, by time, a match in two competitions once ("IFL in 1. SFL");
 *   plato = name or null; prevoz = names, or null when no drivers are needed (at home, in Slovenia),
 * - stevci: plato and prevoz per active player, 0 included, most first. Only matches that have started count:
 *   the counters say who has brought or driven, not who has signed up for later. A match in two competitions counts
 *   once, a drive in Slovenia does not count,
 * - pravila: what the page needs to show the deadline.
 */
function buildData(ctx) {
  var players = ctx.players.slice().sort(byName);
  var upcoming = ctx.matches
    .filter(function (match) {
      return Date.parse(match.zacetek) > ctx.now;
    })
    .filter(function (match, i, all) {
      // Of a match in two competitions only the first entry is shown; sign-ups to either id count for it.
      return all.findIndex(function (other) { return matchKey(other) === matchKey(match); }) === i;
    })
    .sort(function (a, b) {
      return Date.parse(a.zacetek) - Date.parse(b.zacetek);
    })
    .map(function (match) {
      var plato = activeSignups(ctx.rows, ctx.matches, match, "plato");
      var prevoz = activeSignups(ctx.rows, ctx.matches, match, "prevoz");
      return {
        id: Number(match.id),
        zacetek: match.zacetek,
        tekmovanje: ctx.matches
          .filter(function (other) { return matchKey(other) === matchKey(match); })
          .map(function (other) { return other.tekmovanje; })
          .join(" in "),
        nasprotnik: match.nasprotnik,
        doma: Boolean(match.doma),
        prizorisce: match.prizorisce,
        plato: plato.length > 0 ? cleanName(plato[0].ime) : null,
        prevoz: needsDrivers(match)
          ? prevoz.map(function (row) {
              return cleanName(row.ime);
            })
          : null,
      };
    });

  var started = {};
  ctx.matches.forEach(function (match) {
    if (Date.parse(match.zacetek) <= ctx.now) started[Number(match.id)] = match;
  });
  function counter(vloga) {
    var n = {};
    players.forEach(function (name) {
      n[name] = 0;
    });
    var counted = {}; // name + match, so the second id of the same match adds nothing
    ctx.rows.forEach(function (row) {
      var name = cleanName(row.ime);
      var match = started[Number(row.tekmaId)];
      if (row.akcija !== "prijava" || row.status !== "OK" || row.vloga !== vloga || !match || !(name in n)) return;
      if (vloga === "prevoz" && !needsDrivers(match)) return;
      var key = name + "|" + matchKey(match);
      if (counted[key]) return;
      counted[key] = true;
      n[name] += 1;
    });
    return players
      .map(function (name) {
        return { ime: name, n: n[name] };
      })
      .sort(function (a, b) {
        return b.n - a.n || byName(a.ime, b.ime);
      });
  }

  return {
    generatedAt: new Date(ctx.now).toISOString(),
    igralci: players,
    tekme: upcoming,
    stevci: { plato: counter("plato"), prevoz: counter("prevoz") },
    pravila: { odjavaRokUr: Number(ctx.settings && ctx.settings.odjavaRokUr) || 0 },
  };
}

/**
 * The context after an action is written, without reading the Sheet again (SPEC.md §20.1 A5). The new log row is
 * added exactly as readContext() would read it back (rejected attempts too), and a cancelled sign-up becomes
 * "preklicano". buildData() of the result equals buildData() of a fresh read.
 * @param rowNumber sheet row of the new log line (sheet.getLastRow() after appendRow)
 */
function withAction(ctx, action, decision, rowNumber) {
  var rows = ctx.rows.map(function (row) {
    if (!decision.cancelRow || row.row !== decision.cancelRow) return row;
    return { row: row.row, ime: row.ime, tekmaId: row.tekmaId, vloga: row.vloga, akcija: row.akcija, status: "preklicano" };
  });
  rows.push({
    row: rowNumber,
    ime: cleanName(action.ime),
    tekmaId: Number(action.tekmaId) || 0,
    vloga: String(action.vloga || "").trim(),
    akcija: String(action.type || "").trim(),
    status: decision.status,
  });
  return { players: ctx.players, matches: ctx.matches, rows: rows, now: ctx.now, settings: ctx.settings };
}
