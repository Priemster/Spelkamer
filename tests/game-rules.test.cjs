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
  for (const game of ["sumo", "bom", "bal", "munt", "rendier"]) {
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
