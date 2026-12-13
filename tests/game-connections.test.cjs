"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { bindRoomConnections } = require("../game-connections.js");

class FakePeer {
  handlers = new Map();

  on(event, handler) {
    this.handlers.set(event, handler);
  }

  connect(connection) {
    this.handlers.get("connection")(connection);
  }
}

class FakeConnection {
  handlers = new Map();
  sent = [];
  open = true;

  on(event, handler) {
    const handlers = this.handlers.get(event) || [];
    handlers.push(handler);
    this.handlers.set(event, handlers);
  }

  send(data) {
    this.sent.push(data);
  }

  receive(data) {
    for (const handler of this.handlers.get("data") || []) handler(data);
  }

  close() {
    this.open = false;
    for (const handler of this.handlers.get("close") || []) handler();
  }
}

function makeRoom() {
  const peer = new FakePeer();
  const players = [];
  const banned = new Set();
  const inputs = [];
  const disconnected = [];
  let time = 100;

  bindRoomConnections(peer, {
    players,
    banned,
    isLocked: () => false,
    canJoin: () => players.length < 15,
    createPlayer: (conn, id, naam, gezien) => ({
      conn, id, naam, punten: 0, gezien, verbindingWegSinds: null
    }),
    now: () => time,
    onJoin: () => {},
    onData: (player, data) => inputs.push({ player, data }),
    onDisconnect: player => disconnected.push(player)
  });

  return {
    peer,
    players,
    inputs,
    disconnected,
    setTime: value => { time = value; },
    join(id, naam) {
      const conn = new FakeConnection();
      peer.connect(conn);
      conn.receive({ hallo: { id, naam } });
      return conn;
    }
  };
}

test("host accepts multiple simulated players and routes their input", () => {
  const room = makeRoom();
  const first = room.join("player-1", "Ada");
  const second = room.join("player-2", "Bo");

  first.receive({ cmd: "ready" });
  second.receive({ cmd: "ready" });

  assert.deepEqual(room.players.map(player => player.naam), ["Ada", "Bo"]);
  assert.equal(room.inputs.length, 2);
  assert.equal(room.inputs[0].player, room.players[0]);
  assert.equal(room.inputs[1].player, room.players[1]);
});

test("a player can reconnect without duplication or losing active game state", () => {
  const room = makeRoom();
  const oldConnection = room.join("player-1", "Ada");
  const player = room.players[0];
  Object.assign(player, { punten: 3, ploeg: 1, leeft: false });

  room.setTime(150);
  oldConnection.close();
  assert.equal(player.verbindingWegSinds, 150);

  room.setTime(300);
  const newConnection = room.join("player-1", "Ada");

  assert.equal(room.players.length, 1);
  assert.equal(room.players[0], player);
  assert.equal(player.conn, newConnection);
  assert.equal(player.punten, 3);
  assert.equal(player.ploeg, 1);
  assert.equal(player.leeft, false);
  assert.equal(player.gezien, 300);
  assert.equal(player.verbindingWegSinds, null);

  oldConnection.receive({ cmd: "stale input" });
  oldConnection.close();
  assert.equal(room.inputs.length, 0);
  assert.equal(room.disconnected.length, 1);
  assert.equal(player.verbindingWegSinds, null);
});
