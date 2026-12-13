(function (root, factory) {
  const rules = factory();
  if (typeof module === "object" && module.exports) module.exports = rules;
  else root.GameRules = rules;
})(globalThis, function () {
  "use strict";

  const BOT_BALANS = {
    sumo: {
      makkelijk: { sturing: 0.55, actieKans: 0.007, actieAfstand: 220, cooldown: 250 },
      normaal: { sturing: 0.75, actieKans: 0.014, actieAfstand: 250, cooldown: 175 },
      moeilijk: { sturing: 0.95, actieKans: 0.022, actieAfstand: 280, cooldown: 120 }
    },
    spoor: {
      makkelijk: { bocht: 0.035, turboOpen: 145, turboKans: 0.003, cooldown: 260 },
      normaal: { bocht: 0.05, turboOpen: 125, turboKans: 0.008, cooldown: 180 },
      moeilijk: { bocht: 0.07, turboOpen: 110, turboKans: 0.016, cooldown: 120 }
    },
    bom: {
      makkelijk: { sturing: 0.55, actieKans: 0.008, actieAfstand: 260, cooldown: 260 },
      normaal: { sturing: 0.75, actieKans: 0.015, actieAfstand: 300, cooldown: 180 },
      moeilijk: { sturing: 0.95, actieKans: 0.024, actieAfstand: 340, cooldown: 125 }
    },
    bal: {
      makkelijk: { sturing: 0.5, actieKans: 0.007, actieAfstand: 190, cooldown: 260 },
      normaal: { sturing: 0.72, actieKans: 0.012, actieAfstand: 220, cooldown: 180 },
      moeilijk: { sturing: 0.94, actieKans: 0.02, actieAfstand: 260, cooldown: 120 }
    },
    munt: {
      makkelijk: { sturing: 0.52, actieKans: 0.008, actieAfstand: 250, cooldown: 260 },
      normaal: { sturing: 0.74, actieKans: 0.014, actieAfstand: 300, cooldown: 180 },
      moeilijk: { sturing: 0.96, actieKans: 0.022, actieAfstand: 350, cooldown: 120 }
    },
    rendier: {
      makkelijk: { sturing: 0.55, actieKans: 0.003, actieAfstand: 170, cooldown: 260 },
      normaal: { sturing: 0.75, actieKans: 0.008, actieAfstand: 220, cooldown: 180 },
      moeilijk: { sturing: 0.94, actieKans: 0.014, actieAfstand: 280, cooldown: 120 }
    },
    zwaard: {
      makkelijk: { reactie: 0.035, aimSnelheid: 0.05, aimRuis: 190, bomAfstand: 120 },
      normaal: { reactie: 0.06, aimSnelheid: 0.08, aimRuis: 110, bomAfstand: 180 },
      moeilijk: { reactie: 0.09, aimSnelheid: 0.12, aimRuis: 45, bomAfstand: 240 }
    },
    freeze: {
      makkelijk: { snelheid: 0.0008 },
      normaal: { snelheid: 0.0012 },
      moeilijk: { snelheid: 0.0016 }
    },
    schreeuw: {
      makkelijk: { snelheid: 0.0007 },
      normaal: { snelheid: 0.00105 },
      moeilijk: { snelheid: 0.0014 }
    },
    penalty: {
      makkelijk: { voorspellen: false },
      normaal: { voorspellen: false },
      moeilijk: { voorspellen: true }
    }
  };
  const MAX_SPELERS = 15;
  const HEARTBEAT_TIMEOUT = 10000;

  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function eligibleTournamentGames(games, disabled, mode, playerCount) {
    const unavailable = new Set(disabled);
    const count = mode === "solo" ? 2 : playerCount;
    return Object.keys(games).filter(key => !unavailable.has(key) && games[key].min <= count
      && (games[key].max == null || games[key].max >= count));
  }

  function selectTournamentGames(games, disabled, mode, playerCount, length, random = Math.random) {
    return shuffle(eligibleTournamentGames(games, disabled, mode, playerCount), random)
      .slice(0, Math.max(0, Math.floor(length)));
  }

  function disabledGames(disabled, gatedGames, enabled) {
    const result = new Set(disabled);
    if (!enabled) gatedGames.forEach(game => result.add(game));
    return [...result];
  }

  function rendierSnelheid(vx, vy, jx, jy, opIJs, sprint) {
    const versnelling = sprint ? 1.1 : opIJs ? 0.28 : 0.6;
    const demping = opIJs && !sprint ? 0.985 : 0.92;
    const maxSnelheid = sprint ? 11 : opIJs ? 8 : 6.5;
    let nieuwX = (vx + jx * versnelling) * demping;
    let nieuwY = (vy + jy * versnelling) * demping;
    const snelheid = Math.hypot(nieuwX, nieuwY);
    if (snelheid > maxSnelheid) {
      nieuwX *= maxSnelheid / snelheid;
      nieuwY *= maxSnelheid / snelheid;
    }
    return { vx: nieuwX, vy: nieuwY };
  }

  function keukenRollen(players, random = Math.random) {
    if (!Array.isArray(players) || players.length < 3 || players.length > 8) {
      throw new RangeError("Keukenchaos vereist 3 tot 8 spelers");
    }
    const variant = random();
    if (variant < 0.35) return { variant: "stil", saboteurs: [] };
    const gekozen = shuffle(players, random);
    if (variant < 0.85 || players.length < 6) return { variant: "een", saboteurs: gekozen.slice(0, 1) };
    return { variant: "dubbel", saboteurs: gekozen.slice(0, 2) };
  }

  function keukenOpdrachten(players, ingredients, taakNummer, eersteSoort = "snijden") {
    if (!Array.isArray(players) || !players.length || !Array.isArray(ingredients) || !ingredients.length ||
      !Number.isInteger(taakNummer) || taakNummer < 0 || !["snijden", "roeren"].includes(eersteSoort) ||
      players.length > ingredients.length * 2) {
      throw new RangeError("Ongeldige Keukenchaos-opdrachten");
    }
    const soortenPerIngrediënt = ingredients.length;
    return players.map((player, index) => {
      const plek = (taakNummer + index) % (soortenPerIngrediënt * 2);
      return {
        player,
        ingrediënt: ingredients[plek % soortenPerIngrediënt],
        soort: plek < soortenPerIngrediënt
          ? eersteSoort
          : eersteSoort === "snijden" ? "roeren" : "snijden"
      };
    });
  }

  function keukenPuntverdeling(players, stemmen, gerechten, vipGerechten = 0) {
    const punten = new Map(players.map(player => [player, 0]));
    const saboteurs = players.filter(player => player.rol === "saboteur");
    const stemmenPerSpeler = new Map(players.map(player => [player, 0]));
    for (const doel of stemmen.values()) {
      if (stemmenPerSpeler.has(doel)) stemmenPerSpeler.set(doel, stemmenPerSpeler.get(doel) + 1);
    }
    const meesteStemmen = Math.max(0, ...stemmenPerSpeler.values());
    let koksDieMisten = 0;
    for (const player of players) {
      if (player.rol !== "kok") continue;
      let verdiend = gerechten + vipGerechten;
      const stem = stemmen.get(player);
      if (!saboteurs.length) {
        if (stemmen.has(player) && stem === null) verdiend += 3;
      } else if (saboteurs.includes(stem)) {
        verdiend += 2;
      } else {
        koksDieMisten++;
      }
      punten.set(player, verdiend);
    }
    for (const saboteur of saboteurs) {
      const ontsnapt = meesteStemmen === 0 || stemmenPerSpeler.get(saboteur) < meesteStemmen;
      punten.set(saboteur, koksDieMisten + (ontsnapt && gerechten < 5 ? 4 : 0));
    }
    return punten;
  }

  function penaltyRounds(playerCount) {
    return playerCount <= 2 ? 6 : playerCount <= 4 ? playerCount * 2 : playerCount;
  }

  function penaltyPair(players, round) {
    if (players.length < 2) throw new RangeError("Penaltyduel vereist minstens twee spelers");
    const index = round % players.length;
    return [players[index], players[(index + 1) % players.length]];
  }

  function botProfile(game, level) {
    const profile = BOT_BALANS[game] && BOT_BALANS[game][level];
    if (!profile) throw new RangeError("Onbekend robotniveau of spel: " + game + "/" + level);
    return profile;
  }

  function botPenaltyChoice(level, role, previousChoice, random = Math.random) {
    if (level === "makkelijk") return 4;
    if (level !== "moeilijk" || !Number.isInteger(previousChoice) || previousChoice < 0 || previousChoice > 5) {
      return Math.floor(random() * 6);
    }
    if (role === "keeper") return previousChoice;
    const alternatives = [0, 1, 2, 3, 4, 5].filter(choice => choice !== previousChoice);
    return alternatives[Math.floor(random() * alternatives.length)];
  }

  function connectionStatus(age, open) {
    if (!open || age >= 9000) return "weg";
    if (age >= 6000) return "traag";
    return "verbonden";
  }

  function heartbeatExpired(age) {
    return age >= HEARTBEAT_TIMEOUT;
  }

  function zwaardDoel(basis, x, y) {
    return [(basis - x) * 70, (0.3 - y) * 60];
  }

  function sensorBeschikbaar(api) {
    return typeof api === "function";
  }

  function reconnectGrace(screen) {
    return screen === "lobby" ? 15000 : 45000;
  }

  function heeftPlek(aantal) {
    return aantal < MAX_SPELERS;
  }

  return {
    MAX_SPELERS,
    heeftPlek,
    shuffle,
    eligibleTournamentGames,
    selectTournamentGames,
    disabledGames,
    rendierSnelheid,
    keukenRollen,
    keukenOpdrachten,
    keukenPuntverdeling,
    penaltyRounds,
    penaltyPair,
    botProfile,
    botPenaltyChoice,
    connectionStatus,
    heartbeatExpired,
    zwaardDoel,
    sensorBeschikbaar,
    reconnectGrace
  };
});
