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
  for (const game of ["sumo", "bom", "bal", "munt"]) {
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

test("hard penalty robot adapts to a player's previous choice", () => {
  assert.equal(rules.botPenaltyChoice("moeilijk", "keeper", 2), 2);
  assert.notEqual(rules.botPenaltyChoice("moeilijk", "shooter", 2, () => 0), 2);
  assert.equal(rules.botPenaltyChoice("makkelijk", "shooter", 1), 4);
});

test("connection status distinguishes healthy, slow, and disconnected players", () => {
  assert.equal(rules.connectionStatus(3000, true), "verbonden");
  assert.equal(rules.connectionStatus(6000, true), "traag");
  assert.equal(rules.connectionStatus(9000, true), "weg");
  assert.equal(rules.connectionStatus(0, false), "weg");
});

test("players get longer to reconnect during an active round", () => {
  assert.ok(rules.reconnectGrace("spel") > rules.reconnectGrace("lobby"));
});
