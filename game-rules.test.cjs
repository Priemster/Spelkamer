"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const rules = require("../game-rules.js");

const games = {
  sumo: { min: 2 },
  spoor: { min: 2 },
  saboteur: { min: 3 },
  bal: { min: 2 }
};

test("multiplayer rooms allow up to 15 players", () => {
  assert.equal(rules.MAX_SPELERS, 15);
  assert.equal(rules.heeftPlek(14), true);
  assert.equal(rules.heeftPlek(15), false);
});

test("tournament selection respects player count and disabled games", () => {
  assert.deepEqual(
    rules.eligibleTournamentGames(games, ["spoor"], "solo", 1),
    ["sumo", "bal"]
  );
  assert.deepEqual(
    rules.eligibleTournamentGames(games, [], "multi", 3),
    ["sumo", "spoor", "saboteur", "bal"]
  );
});

test("games with a player limit are excluded outside that limit", () => {
  const limitedGames = { ...games, keukenchaos: { min: 3, max: 8 } };
  assert.ok(!rules.eligibleTournamentGames(limitedGames, [], "multi", 2).includes("keukenchaos"));
  assert.ok(rules.eligibleTournamentGames(limitedGames, [], "multi", 8).includes("keukenchaos"));
  assert.ok(!rules.eligibleTournamentGames(limitedGames, [], "multi", 9).includes("keukenchaos"));
  assert.ok(!rules.eligibleTournamentGames(limitedGames, [], "solo", 1).includes("keukenchaos"));
});

test("seasonal games stay hidden and out of tournaments until enabled", () => {
  const seasonalGames = { sumo: { min: 2 }, rendier: { min: 2 } };
  const hidden = rules.disabledGames([], ["rendier"], false);
  const enabled = rules.disabledGames([], ["rendier"], true);
  assert.deepEqual(rules.eligibleTournamentGames(seasonalGames, hidden, "multi", 2), ["sumo"]);
  assert.deepEqual(rules.eligibleTournamentGames(seasonalGames, enabled, "multi", 2), ["sumo", "rendier"]);
  assert.deepEqual(rules.disabledGames(["sumo"], ["rendier"], false), ["sumo", "rendier"]);
});

test("tournament rounds contain no repeated game and never exceed the requested length", () => {
  const rounds = rules.selectTournamentGames(games, [], "multi", 3, 3, () => 0);
  assert.equal(rounds.length, 3);
  assert.equal(new Set(rounds).size, rounds.length);
  assert.ok(rounds.every(game => Object.hasOwn(games, game)));
});

test("penalty rounds give each player the same number of shots and saves", () => {
  for (const playerCount of [2, 3, 4, 5]) {
    const players = Array.from({ length: playerCount }, (_, i) => i);
    const shots = new Map(players.map(player => [player, 0]));
    const saves = new Map(players.map(player => [player, 0]));
    const rounds = rules.penaltyRounds(playerCount);

    for (let round = 0; round < rounds; round++) {
      const [shooter, keeper] = rules.penaltyPair(players, round);
      shots.set(shooter, shots.get(shooter) + 1);
      saves.set(keeper, saves.get(keeper) + 1);
    }

    assert.equal(new Set(shots.values()).size, 1);
    assert.equal(new Set(saves.values()).size, 1);
  }
});

test("robot profiles scale skill separately for each game", () => {
  for (const game of ["sumo", "bom", "munt", "rendier"]) {
    const easy = rules.botProfile(game, "makkelijk");
    const normal = rules.botProfile(game, "normaal");
    const hard = rules.botProfile(game, "moeilijk");
    assert.ok(easy.sturing < normal.sturing && normal.sturing < hard.sturing);
    assert.ok(easy.cooldown > normal.cooldown && normal.cooldown > hard.cooldown);
  }

  assert.ok(rules.botProfile("spoor", "moeilijk").turboKans > rules.botProfile("spoor", "makkelijk").turboKans);
  assert.ok(rules.botProfile("zwaard", "moeilijk").aimRuis < rules.botProfile("zwaard", "makkelijk").aimRuis);
  assert.ok(rules.botProfile("freeze", "moeilijk").snelheid > rules.botProfile("freeze", "makkelijk").snelheid);
});

test("reindeer movement has a speed cap while ice keeps a controlled glide", () => {
  const normal = rules.rendierSnelheid(20, 0, 1, 0, false, false);
  const ice = rules.rendierSnelheid(8, 0, 0, 0, true, false);
  const sprint = rules.rendierSnelheid(20, 0, 1, 1, false, true);

  assert.ok(Math.hypot(normal.vx, normal.vy) <= 6.500001);
  assert.ok(Math.hypot(ice.vx, ice.vy) > 6.5 && Math.hypot(ice.vx, ice.vy) <= 8);
  assert.ok(Math.hypot(sprint.vx, sprint.vy) <= 11);
});

test("Keukenchaos assigns the three role variants privately and within its player limit", () => {
  const players = Array.from({ length: 6 }, (_, id) => ({ id }));
  assert.deepEqual(rules.keukenRollen(players, () => 0).saboteurs, []);
  assert.equal(rules.keukenRollen(players, () => 0.5).saboteurs.length, 1);
  const dubbel = rules.keukenRollen(players, () => 0.9);
  assert.equal(dubbel.variant, "dubbel");
  assert.equal(dubbel.saboteurs.length, 2);
  assert.notEqual(dubbel.saboteurs[0], dubbel.saboteurs[1]);
  assert.equal(rules.keukenRollen(players.slice(0, 5), () => 0.99).saboteurs.length, 1);
  assert.throws(() => rules.keukenRollen(players.slice(0, 2)), RangeError);
  assert.throws(() => rules.keukenRollen([...players, {}, {}, {}]), RangeError);
});

test("Keukenchaos gives each player a distinct personal ingredient-and-action task", () => {
  const players = Array.from({ length: 8 }, (_, id) => ({ id }));
  const ingredients = Array.from({ length: 4 }, (_, id) => ({ id }));
  for (let ronde = 0; ronde < 8; ronde++) {
    const taken = rules.keukenOpdrachten(players, ingredients, ronde);
    assert.equal(taken.length, players.length);
    assert.equal(new Set(taken.map(({ soort, ingrediënt }) => `${soort}:${ingrediënt.id}`)).size, players.length);
    assert.ok(taken.every((taak, index) => taak.player === players[index]));
  }
  assert.throws(() => rules.keukenOpdrachten(players, ingredients.slice(0, 3), 0), RangeError);
});

test("Keukenchaos awards dish, correct-vote, no-saboteur, and escape points", () => {
  const koks = Array.from({ length: 3 }, (_, id) => ({ id, rol: "kok" }));
  const geenSaboteur = new Map(koks.map(player => [player, null]));
  const stillePunten = rules.keukenPuntverdeling(koks, geenSaboteur, 2, 1);
  assert.ok(koks.every(player => stillePunten.get(player) === 6));

  const [kok1, kok2, kok3] = koks;
  const saboteur = { id: 3, rol: "saboteur" };
  const spelers = [...koks, saboteur];
  const stemmen = new Map([[kok1, saboteur], [kok2, kok1], [kok3, null], [saboteur, null]]);
  const punten = rules.keukenPuntverdeling(spelers, stemmen, 2, 1);
  assert.equal(punten.get(kok1), 5);
  assert.equal(punten.get(kok2), 3);
  assert.equal(punten.get(kok3), 3);
  assert.equal(punten.get(saboteur), 2);

  const gemisteStemmen = new Map([[kok1, kok2], [kok2, null], [kok3, kok2], [saboteur, null]]);
  assert.equal(rules.keukenPuntverdeling(spelers, gemisteStemmen, 4).get(saboteur), 7);
});

test("hard penalty robot adapts to a player's previous choice", () => {
  assert.equal(rules.botPenaltyChoice("moeilijk", "keeper", 2), 2);
  assert.notEqual(rules.botPenaltyChoice("moeilijk", "shooter", 2, () => 0), 2);
  assert.equal(rules.botPenaltyChoice("makkelijk", "shooter", 1), 4);
});

test("connection status distinguishes healthy, slow, and disconnected players", () => {
  assert.equal(rules.connectionStatus(3000, true), "verbonden");
  assert.equal(rules.connectionStatus(5999, true), "verbonden");
  assert.equal(rules.connectionStatus(6000, true), "traag");
  assert.equal(rules.connectionStatus(8999, true), "traag");
  assert.equal(rules.connectionStatus(9000, true), "weg");
  assert.equal(rules.connectionStatus(0, false), "weg");
});

test("heartbeat detects a silent connection after its timeout", () => {
  assert.equal(rules.heartbeatExpired(9999), false);
  assert.equal(rules.heartbeatExpired(10000), true);
});

test("touch aiming maps screen targets to the sword game's input coordinates", () => {
  assert.deepEqual(rules.zwaardDoel(0.5, 0.5, 0.3), [0, 0]);
  assert.deepEqual(rules.zwaardDoel(0.25, 0.75, 0.8), [-35, -30]);
});

test("movement support is detected from browser capabilities, not device type", () => {
  assert.equal(rules.sensorBeschikbaar(function DeviceOrientationEvent() {}), true);
  assert.equal(rules.sensorBeschikbaar(undefined), false);
  assert.equal(rules.sensorBeschikbaar(null), false);
});

test("players get longer to reconnect during an active round", () => {
  assert.equal(rules.reconnectGrace("lobby"), 15000);
  assert.equal(rules.reconnectGrace("spel"), 45000);
});

test("test-only games stay hidden until test mode is on, independently of seasonal games", () => {
  const testGames = ["zwaard", "spoor", "keuken"];
  const stacked = (christmas, test) => rules.disabledGames(rules.disabledGames([], ["rendier"], christmas), testGames, test);
  assert.deepEqual(stacked(false, false).sort(), ["keuken", "rendier", "spoor", "zwaard"]);
  assert.deepEqual(stacked(true, false).sort(), ["keuken", "spoor", "zwaard"]);
  assert.deepEqual(stacked(false, true), ["rendier"]);
  assert.deepEqual(stacked(true, true), []);
});
