(function (root, factory) {
  const connections = factory();
  if (typeof module === "object" && module.exports) module.exports = connections;
  else root.GameConnections = connections;
})(globalThis, function () {
  "use strict";

  function bindRoomConnections(peer, options) {
    peer.on("connection", conn => {
      let player;
      const reject = reason => {
        conn.send({ weg: reason });
        setTimeout(() => conn.close(), 500);
      };

      conn.on("data", data => {
        if (!data || typeof data !== "object") return;
        if (data.hallo && !player) {
          const id = String(data.hallo.id).slice(0, 12);
          const naam = String(data.hallo.naam).slice(0, 10);
          const avatar = typeof data.hallo.avatar === "string" ? data.hallo.avatar.slice(0, 8) : "";
          if (options.banned.has(id)) return reject("kick");

          player = options.players.find(candidate => candidate.id === id);
          if (player) {
            player.conn = conn;
            player.gezien = options.now();
            player.verbindingWegSinds = null;
            return options.onJoin(player, true);
          }

          if (options.isLocked()) return reject("slot");
          if (!options.canJoin()) return reject("vol");
          player = options.createPlayer(conn, id, naam, options.now(), avatar);
          options.players.push(player);
          options.onJoin(player, false);
          return;
        }

        if (!player || player.conn !== conn || !options.players.includes(player)) return;
        player.gezien = options.now();
        player.verbindingWegSinds = null;
        options.onData(player, data);
      });

      conn.on("close", () => {
        if (player && player.conn === conn) {
          player.verbindingWegSinds = options.now();
          options.onDisconnect(player);
        }
      });
    });
  }

  return { bindRoomConnections };
});
