/* Vijf extra spellen: Ritme, Stopwatch, Touwtrekken, Vissen en Katapult. */
(function () {
  "use strict";
  const SPELLEN = {
    ritme:     { naam: "Ritme", duur: 0, min: 2, kleur: "#7b2cbf", uitleg: "Tik de juiste kleur als de noot op de lijn valt." },
    stopwatch: { naam: "Stopwatch", duur: 0, min: 2, kleur: "#006d77", uitleg: "Druk op STOP op precies de gevraagde tijd." },
    touw:      { naam: "Duimoorlog", duur: 0, min: 2, kleur: "#bc4749", uitleg: "Twee ploegen: tik zo snel je kunt en trek het touw." },
    vis:       { naam: "Vissen", duur: 0, min: 2, kleur: "#1d6fa5", uitleg: "Veeg om uit te gooien, trek op bij beet en draai binnen." },
    katapult:  { naam: "Katapult", duur: 0, min: 2, kleur: "#6a4c32", uitleg: "Trek achteruit op je gsm en laat los. Sloop de toren!" },
    geheugen:  { naam: "Geheugen", duur: 0, min: 2, kleur: "#3a5a40", uitleg: "Onthoud de kleuren en tik ze na. Eén fout = eruit!" },
    saboteur:  { naam: "Saboteur", duur: 0, min: 3, kleur: "#555b6e", uitleg: "Bouw om de beurt de raket. Eén mist expres: stem die eruit!" }
  };
  const NIVEAU = { makkelijk: 0, normaal: 1, moeilijk: 2 };
  const kans = a => a[Math.random() * a.length | 0];
  const baan = (c, p) => c.W * (c.deel.indexOf(p) + 1) / (c.deel.length + 1);
  const besten = (c, f) => { const top = Math.max(...c.deel.map(f)); return c.deel.filter(p => f(p) === top); };
  const KLEUR3 = ["#e63946", "#ffd93d", "#2ec4ff"];

  const KLEUR4 = ["#e63946", "#ffd93d", "#2ec4ff", "#3cd65c"];
  const TOON = [262, 330, 392, 523];

  const levend = (S, c) => c.deel.filter(p => !S.eruit.has(p));
  const spel = {
    saboteur: {
      init(S, c) {
        S.sabo = kans(c.deel); S.eruit = new Set(); S.log = new Map(c.deel.map(p => [p, []]));
        S.delen = 0; S.nodig = Math.ceil(c.deel.length * 2.2); S.ronde = 0; S.fase = "begin";
      },
      view(S, p) {
        if (S.fase === "begin" || S.fase === "rol") return { type: "geheim", sabo: S.sabo === p };
        if (S.eruit.has(p)) return { type: "kijk", tekst: "Je bent eruit gestemd. Niets verklappen!" };
        if (S.fase === "bouw") return S.wie === p && !S.gedaan ? { type: "mikken", beurt: S.beurt, ronde: S.ronde, sabo: S.sabo === p } : { type: "kijk", tekst: "Let goed op wie er mist..." };
        if (S.fase === "stem") return S.stemmen.has(p) ? { type: "kijk", tekst: "Gestemd! Wachten..." } :
          { type: "stemronde", ronde: S.ronde, wie: S.kiesbaar.filter(q => q !== p).map(q => ({ id: q.id, naam: q.naam })) };
        return { type: "kijk" };
      },
      resultaat(S, gelukt, t, c) {
        S.gedaan = true; S.tot = t + 1600; S.laatste = gelukt; S.log.get(S.wie).push(gelukt);
        if (gelukt) { S.delen++; c.piep(800, 0.25, "triangle", 0.15); } else c.piep(140, 0.4, "sawtooth", 0.15);
        c.meld();
      },
      invoer(S, p, d, c) {
        if (S.fase === "bouw" && p === S.wie && !S.gedaan && Number.isFinite(d.mik)) this.resultaat(S, Math.abs(d.mik - 0.5) <= 0.13, performance.now(), c);
        if (S.fase === "stem" && d.stem != null && !S.eruit.has(p) && !S.stemmen.has(p)) {
          const doel = d.stem === "" ? null : S.kiesbaar.find(q => q.id === d.stem && q !== p);
          if (doel !== undefined) { S.stemmen.set(p, doel); c.piep(500, 0.1); c.meld(); }
        }
      },
      volgendeBeurt(S, t, c) {
        do S.beurt++; while (S.volgorde[S.beurt] && !c.deel.includes(S.volgorde[S.beurt]));
        S.wie = S.volgorde[S.beurt]; S.gedaan = false;
        if (!S.wie) {
          S.fase = "stem"; S.tot = t + 40000; S.stemmen = new Map(); S.kiesbaar = levend(S, c);
          S.botStem = t + 4000; return c.meld();
        }
        S.tot = t + (S.wie.bot ? 2200 : 10000); c.meld();
      },
      nieuweRonde(S, t, c) {
        S.ronde++; S.fase = "bouw"; S.beurt = -1;
        S.volgorde = levend(S, c).sort(() => Math.random() - 0.5); this.volgendeBeurt(S, t, c);
      },
      update(S, t, c) {
        if (S.fase === "begin") { S.fase = "rol"; S.tot = t + 7000; return c.meld(); }
        if (S.fase === "rol") { if (t > S.tot) this.nieuweRonde(S, t, c); return; }
        const n = NIVEAU[c.niveau];
        if (S.fase === "bouw") {
          if (!c.deel.includes(S.wie)) return this.volgendeBeurt(S, t, c);
          if (!S.gedaan) { if (t > S.tot) this.resultaat(S, S.wie.bot && Math.random() < (S.wie === S.sabo ? 0.35 : [0.7, 0.8, 0.9][n]), t, c); return; }
          if (t <= S.tot) return;
          if (S.delen >= S.nodig) return c.klaar(c.deel.filter(p => p !== S.sabo), "RAKET GELANCEERD! De bouwers winnen!");
          return this.volgendeBeurt(S, t, c);
        }
        if (S.fase === "stem") {
          const nog = levend(S, c);
          if (t > S.botStem) {
            const missers = q => S.log.get(q).filter(x => !x).length;
            for (const p of nog) if (p.bot && !S.stemmen.has(p)) {
              const anderen = nog.filter(q => q !== p && (p !== S.sabo || q !== S.sabo)).sort((a, b) => missers(b) - missers(a));
              S.stemmen.set(p, missers(anderen[0]) && Math.random() < 0.75 ? anderen[0] : null);
            }
          }
          if (t < S.tot && !nog.every(p => S.stemmen.has(p))) return;
          const tel = q => [...S.stemmen.values()].filter(x => x === q).length;
          const top = Math.max(0, ...nog.map(tel)), verdacht = nog.filter(q => tel(q) === top);
          // alleen eruit bij een duidelijke meerderheid boven 'overslaan'
          S.weg = top > tel(null) && verdacht.length === 1 ? verdacht[0] : null;
          if (S.weg) S.eruit.add(S.weg);
          S.fase = "onthul"; S.tot = t + 5000; c.piep(S.weg === S.sabo ? 800 : 120, 0.8, "sawtooth", 0.2); return c.meld();
        }
        if (t <= S.tot) return;
        if (S.eruit.has(S.sabo)) return c.klaar(c.deel.filter(p => p !== S.sabo), "SABOTEUR GEPAKT! De bouwers winnen!");
        if (levend(S, c).length <= 2 || S.ronde >= 5) return c.klaar([S.sabo], "😈 " + S.sabo.naam + " was de saboteur en wint!");
        this.nieuweRonde(S, t, c);
      },
      draw(S, t, c) {
        if (S.fase === "begin" || S.fase === "rol") {
          c.tekst("🤫 Bekijk stiekem je rol op je gsm", c.W / 2, 420, 70, "#ffd93d");
          return;
        }
        const vol = Math.min(1, S.delen / S.nodig);
        c.tekst("🚀", c.W / 2, 520 - vol * 270, 190);
        c.balk(c.W / 2 - 300, 650, 600, vol, "#2a9d4b");
        c.tekst("Raket: " + S.delen + " / " + S.nodig + " delen", c.W / 2, 710, 40);
        c.tekst("Ronde " + S.ronde + "/5", c.W - 140, 45, 40);
        const rest = Math.max(0, Math.ceil((S.tot - t) / 1000));
        if (S.fase === "bouw" && S.wie) c.tekst(S.gedaan ? (S.laatste ? "✅ Raak!" : "❌ " + S.wie.naam + " miste!") : S.wie.naam + " bouwt... " + rest, c.W / 2, 120, 64, S.wie.kleur);
        if (S.fase === "stem") { c.tekst("Wie saboteert? Praat en stem! " + rest, c.W / 2, 100, 60, "#ffd93d"); c.tekst("Iemand missen kan ook gewoon pech zijn...", c.W / 2, 180, 30); }
        if (S.fase === "onthul") {
          c.tekst(S.weg ? S.weg.naam + " vliegt eruit!" : "Niemand vliegt eruit", c.W / 2, 100, 64, S.weg ? S.weg.kleur : "#fff");
          if (S.weg) c.tekst(S.weg === S.sabo ? "Het WAS de saboteur! 🎉" : "Dat was NIET de saboteur 😬", c.W / 2, 185, 44);
        }
        // strafblad: wie raakte en wie miste, per ronde
        c.deel.forEach((p, i) => {
          const rechts = i >= 8, x = rechts ? 1190 : 40, y = 260 + (i % 8) * 62;
          c.tekst((S.eruit.has(p) ? "🚫 " : "") + p.naam, x, y, 30, p.kleur, true, 180);
          c.tekst(S.log.get(p).map(ok => ok ? "✅" : "❌").join(" ") || "–", x + 190, y, 26, "#fff", true, 190);
          if (S.fase === "stem" && S.stemmen.has(p)) c.tekst("🗳️", x - 20, y, 22);
        });
      }
    },
    geheugen: {
      init(S, c) { S.rij = [0, 0].map(() => Math.random() * 4 | 0); S.fase = "nieuw"; c.deel.forEach(p => { p.af = false; p.stap = 0; }); },
      view: (S, p) => p.af ? { type: "kijk", tekst: "Fout! Je ligt eruit." } : { type: "geheugen", fase: S.fase, stap: p.stap, lengte: S.rij.length },
      invoer(S, p, d, c) {
        if (S.fase !== "tik" || p.af || p.stap >= S.rij.length || ![0, 1, 2, 3].includes(d.vak)) return;
        if (d.vak === S.rij[p.stap]) { p.stap++; p.buit++; }
        else { p.af = true; c.piep(120, 0.4, "sawtooth", 0.15); c.roep(p.naam + " fout!", c.W / 2, 800, p.kleur, 50); }
        c.meld();
      },
      update(S, t, c) {
        if (S.fase === "nieuw") {
          S.rij.push(Math.random() * 4 | 0); S.fase = "kijk"; S.van = t; S.gespeeld = -1; S.aan = null;
          c.deel.forEach(p => p.stap = 0); return c.meld();
        }
        if (S.fase === "kijk") {
          // elke ronde een beetje sneller
          const duur = Math.max(380, 800 - S.rij.length * 35), v = t - S.van - 700, i = Math.floor(v / duur);
          S.aan = v >= 0 && i < S.rij.length && v % duur < duur * 0.7 ? S.rij[i] : null;
          if (S.aan != null && i !== S.gespeeld) { S.gespeeld = i; c.piep(TOON[S.aan], 0.35, "triangle", 0.18); }
          if (i >= S.rij.length) { S.fase = "tik"; S.tot = t + 4000 + S.rij.length * 1300; S.botTik = t; c.meld(); }
          return;
        }
        if (t > S.botTik) {
          S.botTik = t + 600;
          for (const p of c.deel) if (p.bot && !p.af && p.stap < S.rij.length) {
            if (Math.random() < [0.08, 0.04, 0.015][NIVEAU[c.niveau]]) p.af = true; else { p.stap++; p.buit++; }
          }
        }
        const klaarMetTikken = c.deel.every(p => p.af || p.stap >= S.rij.length);
        if (!klaarMetTikken && t < S.tot) return;
        c.deel.forEach(p => { if (p.stap < S.rij.length) p.af = true; });
        const over = c.deel.filter(p => !p.af);
        if (over.length === 0) return c.klaar(besten(c, p => p.buit));
        if (over.length === 1 || S.rij.length >= 15) return c.klaar(over);
        S.fase = "nieuw";
      },
      draw(S, t, c) {
        KLEUR4.forEach((k, i) => {
          const x = c.W / 2 + (i % 2 ? 20 : -320), y = 180 + (i > 1 ? 280 : 0);
          c.g.globalAlpha = S.aan === i ? 1 : 0.3; c.kaart(x, y, 300, 250, k); c.g.globalAlpha = 1;
          if (S.aan === i) { c.g.strokeStyle = "#fff"; c.g.lineWidth = 14; c.g.strokeRect(x - 12, y - 12, 324, 274); }
        });
        c.tekst(S.fase === "tik" ? "Tik ze na! " + Math.max(0, Math.ceil((S.tot - t) / 1000)) : "Kijk goed...", c.W / 2, 90, 70, "#ffd93d");
        c.tekst(S.rij.length + " kleuren", c.W / 2, 750, 36);
        c.deel.forEach((p, i) => c.tekst((p.af ? "❌ " : S.fase === "tik" && p.stap >= S.rij.length ? "✅ " : "") + p.naam, i % 2 ? 1400 : 200, 180 + Math.floor(i / 2) * 75, 34, p.kleur, false, 320));
      }
    },
    ritme: {
      init(S, c) {
        S.noten = []; let t = 2;
        while (t < 34) { S.noten.push({ t, l: Math.random() * 3 | 0, tik: false }); t += kans(t < 14 ? [0.9, 1.2] : [0.6, 0.6, 0.9]); }
        S.einde = t + 1.5;
        c.deel.forEach(p => { p.gehad = new Set(); p.oordeel = ""; });
      },
      view: () => ({ type: "ritme" }),
      raak(S, p, l, c) {
        let beste = -1, verschil = 0.35;
        S.noten.forEach((n, i) => { const v = Math.abs(n.t - (S.nu - 0.08)); if (n.l === l && !p.gehad.has(i) && v < verschil) { beste = i; verschil = v; } });
        if (beste < 0) { p.oordeel = "mis"; p.buit = Math.max(0, p.buit - 1); return; }
        p.gehad.add(beste); p.buit += verschil < 0.17 ? 3 : 1; p.oordeel = verschil < 0.17 ? "PERFECT" : "goed";
        c.stof(400 + l * 400, 720, p.kleur, 10, 8);
      },
      invoer(S, p, d, c) { if ([0, 1, 2].includes(d.noot)) this.raak(S, p, d.noot, c); },
      update(S, t, c) {
        if (S.start == null) S.start = t;
        S.nu = (t - S.start) / 1000;
        S.noten.forEach((n, i) => {
          if (!n.tik && S.nu >= n.t) { n.tik = true; c.piep([330, 440, 550][n.l], 0.15, "triangle", 0.12); }
          for (const p of c.deel) if (p.bot && !p.gehad.has(i) && S.nu >= n.t + 0.08 && S.nu < n.t + 0.12) {
            if (Math.random() < [0.45, 0.65, 0.85][NIVEAU[c.niveau]]) this.raak(S, p, n.l, c); else p.gehad.add(i);
          }
        });
        if (S.nu > S.einde) c.klaar(besten(c, p => p.buit));
      },
      draw(S, t, c) {
        const now = S.nu || 0;
        KLEUR3.forEach((k, l) => {
          const x = 400 + l * 400;
          c.g.fillStyle = "#0003"; c.g.fillRect(x - 130, 80, 260, 700);
          c.kaart(x - 130, 690, 260, 60, k);
        });
        for (const n of S.noten) { const y = 720 - (n.t - now) * 320; if (y > 60 && y < 800) c.bol(400 + n.l * 400, y, 45, KLEUR3[n.l]); }
        c.deel.forEach(p => c.tekst(p.naam + " " + p.buit + " " + p.oordeel, baan(c, p), 850, c.deel.length > 5 ? 22 : 34, p.kleur, false, c.W / (c.deel.length + 1)));
      }
    },

    stopwatch: {
      init(S) { S.ronde = 0; S.fase = "nieuw"; },
      view: (S, p) => ({ type: "stop", gedrukt: p.tijd != null, ronde: S.ronde, fase: S.fase }),
      invoer(S, p, d, c) {
        if (d.stop && S.fase === "loop" && p.tijd == null) { p.tijd = S.nu; c.piep(700, 0.15); c.meld(); }
      },
      update(S, t, c) {
        if (S.fase === "nieuw") {
          if (S.ronde >= 3) return c.klaar(besten(c, p => p.buit));
          S.ronde++; S.fase = "loop"; S.van = t; S.nu = 0; S.doel = 5 + (Math.random() * 6 | 0);
          c.deel.forEach(p => { p.tijd = null; p.botTijd = S.doel + (Math.random() - 0.5) * [3, 1.8, 0.9][NIVEAU[c.niveau]]; });
          return c.meld();
        }
        if (S.fase === "loop") {
          S.nu = (t - S.van) / 1000;
          for (const p of c.deel) if (p.bot && p.tijd == null && S.nu >= p.botTijd) p.tijd = p.botTijd;
          if (S.nu < S.doel + 5 && !c.deel.every(p => p.tijd != null)) return;
          const gedrukt = c.deel.filter(p => p.tijd != null), fout = p => Math.abs(p.tijd - S.doel);
          const min = Math.min(...gedrukt.map(fout));
          S.winnaars = gedrukt.filter(p => fout(p) === min); S.winnaars.forEach(p => p.buit++);
          S.fase = "toon"; S.tot = t + 4500; c.piep(900, 0.5, "triangle", 0.15); return c.meld();
        }
        if (t > S.tot) S.fase = "nieuw";
      },
      draw(S, t, c) {
        if (!S.ronde) return;
        c.tekst("Ronde " + S.ronde + "/3: stop op " + S.doel.toFixed(2) + " s", c.W / 2, 130, 70, "#ffd93d");
        const toon = S.fase !== "loop";
        c.tekst(toon ? "⏱" : S.nu < 3 ? S.nu.toFixed(2) : "?.??", c.W / 2, 310, 180);
        const lijst = toon ? [...c.deel].sort((a, b) => Math.abs((a.tijd ?? 99) - S.doel) - Math.abs((b.tijd ?? 99) - S.doel)) : c.deel;
        lijst.forEach((p, i) => {
          const tekst = toon ? (p.tijd == null ? "te laat" : p.tijd.toFixed(2) + " s") + (S.winnaars.includes(p) ? "  👑" : "") : p.tijd != null ? "✅" : "...";
          c.tekst(p.naam + ": " + tekst + "  (" + p.buit + ")", i < 8 ? (c.deel.length > 8 ? 450 : c.W / 2) : 1150, 470 + (i % 8) * 52, 38, p.kleur);
        });
      }
    },

    touw: {
      init(S, c) { S.stand = 0; S.van = null; c.deel.forEach((p, i) => { p.ploeg = i % 2; p.botTik = 0; }); },
      view: (S, p) => ({ type: "touw", ploeg: p.ploeg }),
      trek(S, p, c) {
        const n = Math.max(1, c.deel.filter(q => q.ploeg === p.ploeg).length);
        S.stand += (p.ploeg ? 1 : -1) * 0.022 / n; p.buit++;
      },
      invoer(S, p, d, c) {
        const t = performance.now();
        if (d.trekTouw && t - (p.tikTijd || 0) > 60) { p.tikTijd = t; this.trek(S, p, c); }
      },
      update(S, t, c) {
        if (S.van == null) S.van = t;
        S.rest = 25 - (t - S.van) / 1000;
        for (const p of c.deel) if (p.bot && t > p.botTik) { p.botTik = t + [230, 170, 125][NIVEAU[c.niveau]] * (0.8 + Math.random() * 0.4); this.trek(S, p, c); }
        const n = Math.abs(S.stand) >= 1 || S.rest <= 0 ? (S.stand > 0 ? 1 : 0) : null;
        if (n == null) return;
        if (S.stand === 0) return c.klaar([]);
        c.klaar(c.deel.filter(p => p.ploeg === n), n ? "ROZE PLOEG WINT!" : "BLAUWE PLOEG WINT!");
      },
      draw(S, t, c) {
        const x = c.W / 2 + Math.max(-1, Math.min(1, S.stand)) * 420;
        c.g.fillStyle = "#00e5ff33"; c.g.fillRect(0, 150, c.W / 2 - 420, 600);
        c.g.fillStyle = "#ff2bd633"; c.g.fillRect(c.W / 2 + 420, 150, c.W / 2 - 420, 600);
        c.lijn(x - 600, 450, x + 600, 450, 26, "#c9a227"); c.tekst("🎀", x, 450, 90);
        for (const ploeg of [0, 1]) c.deel.filter(p => p.ploeg === ploeg).forEach((p, i) => {
          const px = x + (ploeg ? 1 : -1) * (180 + i * 90), y = 450 + (i % 2 ? 50 : -50);
          c.bol(px, y, 36, p.kleur); c.tekst(p.naam, px, y + (i % 2 ? 62 : -62), 26, p.kleur);
        });
        c.tekst("⏱ " + Math.max(0, Math.ceil(S.rest ?? 25)), c.W / 2, 110, 70, "#ffd93d");
      }
    },

    vis: {
      init(S, c) { S.van = null; c.deel.forEach(p => { p.vis = "gooi"; p.tot = 0; p.haal = 0; p.vangst = ""; }); },
      view: (S, p) => ({ type: "vis", stap: p.vis, haal: p.haal, vangst: p.vangst }),
      zet(p, stap, tot, c) { p.vis = stap; p.tot = tot; c.meld(); },
      actie(S, p, a, t, c) {
        if (a === "gooi" && p.vis === "gooi") { p.vangst = ""; this.zet(p, "wacht", t + 2000 + Math.random() * 4000, c); c.piep(400, 0.3, "sine"); }
        else if (a === "trek" && p.vis === "beet") { p.haal = 0; this.zet(p, "haal", t + 5000, c); c.piep(800, 0.15); }
        else if (a === "trek" && p.vis === "wacht") { p.vangst = "Te vroeg!"; this.zet(p, "gooi", 0, c); }
        else if (a === "haal" && p.vis === "haal" && ++p.haal >= 8) {
          const [naam, kg] = kans([["🐟 Voorn", 1], ["🐟 Voorn", 1], ["🐠 Baars", 2], ["🐡 Snoek", 4], ["🦈 HAAI", 8], ["🥾 Oude laars", 0]]);
          p.buit += kg; p.vangst = naam + " (" + kg + " kg)"; c.roep(p.naam + ": " + naam, c.W / 2, 250, p.kleur, 70); c.piep(1000, 0.4, "triangle", 0.15);
          this.zet(p, "gooi", 0, c);
        }
      },
      invoer(S, p, d, c) { if (["gooi", "trek", "haal"].includes(d.vis)) this.actie(S, p, d.vis, performance.now(), c); },
      update(S, t, c) {
        if (S.van == null) S.van = t;
        S.rest = 60 - (t - S.van) / 1000;
        if (S.rest <= 0) return c.klaar(besten(c, p => p.buit));
        for (const p of c.deel) {
          if (p.vis === "wacht" && t > p.tot) { this.zet(p, "beet", t + 1800, c); c.piep(1200, 0.2); }
          else if ((p.vis === "beet" || p.vis === "haal") && t > p.tot) { p.vangst = "Ontsnapt!"; this.zet(p, "gooi", 0, c); }
          if (p.bot && t > (p.botTijd || 0)) {
            p.botTijd = t + [700, 450, 280][NIVEAU[c.niveau]] * (0.7 + Math.random() * 0.6);
            if (p.vis !== "wacht") this.actie(S, p, p.vis === "gooi" ? "gooi" : p.vis === "beet" ? "trek" : "haal", t, c);
          }
        }
      },
      draw(S, t, c) {
        c.g.fillStyle = "#87ceeb"; c.g.fillRect(0, 80, c.W, 420); c.g.fillStyle = "#14619e"; c.g.fillRect(0, 500, c.W, 400);
        c.g.fillStyle = "#8b5a2b"; c.g.fillRect(0, 440, c.W, 40);
        c.deel.forEach(p => {
          const x = baan(c, p), uit = p.vis !== "gooi", bij = p.vis === "beet" || p.vis === "haal";
          c.bol(x, 405, 34, p.kleur);
          if (uit) {
            const y = 620 + (bij ? Math.sin(t / 50) * 20 : Math.sin(t / 400) * 6);
            c.lijn(x, 390, x + 40, y, 3, "#fff"); c.bol(x + 40, y, 14, "#ff3b30");
          }
          if (p.vis === "beet") c.tekst("❗", x, 320, 80);
          if (p.vis === "haal") c.balk(x - 60, 300, 120, p.haal / 8, "#2a9d4b");
          c.tekst(p.naam + " " + p.buit + " kg", x, 760 + (c.deel.indexOf(p) % 2) * 55, c.deel.length > 8 ? 22 : 32, p.kleur);
        });
        c.tekst("⏱ " + Math.max(0, Math.ceil(S.rest ?? 60)), c.W - 120, 45, 48);
      }
    },

    katapult: {
      toren() {
        const blokken = [];
        for (let k = 0; k < 6; k++) { const hoog = 3 + (Math.random() * 5 | 0); for (let r = 0; r < hoog; r++) blokken.push({ k, y: 800 - (r + 1) * 70, doel: r === hoog - 1 && k % 2 === 0 }); }
        return blokken;
      },
      init(S, c) { S.blokken = this.toren(); S.beurt = -1; S.schoten = c.deel.length * (c.deel.length > 5 ? 2 : 3); S.bal = null; S.wie = null; },
      view(S, p) { return S.wie === p && !S.bal ? { type: "kata", beurt: S.beurt } : { type: "kijk", tekst: S.wie === p ? "Daar gaat hij!" : "Wacht op je beurt..." }; },
      schiet(S, c) { const [x, y] = S.trek; S.bal = { x: 230, y: 640, vx: x * 32, vy: y * 32 }; c.piep(250, 0.3, "sawtooth", 0.12); c.meld(); },
      invoer(S, p, d, c) {
        if (p !== S.wie || S.bal) return;
        if (Array.isArray(d.trek)) S.trek = [0, 1].map(i => Math.max(-1, Math.min(1, Number(d.trek[i]) || 0)));
        if (d.los && Math.hypot(...S.trek) > 0.15) this.schiet(S, c);
      },
      volgende(S, t, c) {
        S.beurt++;
        if (S.beurt >= S.schoten) return c.klaar(besten(c, p => p.buit));
        if (S.blokken.length < 8) S.blokken = this.toren();
        S.wie = c.deel[S.beurt % c.deel.length]; S.bal = null; S.trek = [0, 0]; S.tot = t + (S.wie.bot ? 1800 : 15000); S.pauze = 0; c.meld();
      },
      update(S, t, c) {
        if (S.beurt < 0 || !c.deel.includes(S.wie)) return this.volgende(S, t, c);
        if (S.pauze) { if (t > S.pauze) this.volgende(S, t, c); return; }
        if (!S.bal) {
          if (t < S.tot) return;
          if (!S.wie.bot) return this.volgende(S, t, c);
          // robot: bereken de snelheid om een blok te raken, met wat onnauwkeurigheid
          const b = kans(S.blokken), dx = 960 + b.k * 90 - 230, hoog = 640 - (b.y + 35), hoek = 0.75;
          const v = Math.sqrt(0.35 * dx * dx / (2 * Math.cos(hoek) ** 2 * Math.max(40, dx * Math.tan(hoek) - hoog))) * (1 + (Math.random() - 0.5) * [0.25, 0.14, 0.06][NIVEAU[c.niveau]]);
          S.trek = [Math.cos(hoek) * v / 32, -Math.sin(hoek) * v / 32];
          return this.schiet(S, c);
        }
        const bal = S.bal;
        bal.x += bal.vx; bal.y += bal.vy; bal.vy += 0.35;
        const raak = S.blokken.find(b => Math.abs(bal.x - (960 + b.k * 90)) < 62 && Math.abs(bal.y - (b.y + 35)) < 52);
        if (raak) {
          const weg = S.blokken.filter(b => Math.hypot((b.k - raak.k) * 90, b.y - raak.y) <= 105);
          const punten = weg.reduce((s, b) => s + (b.doel ? 3 : 1), 0);
          S.wie.buit += punten; S.blokken = S.blokken.filter(b => !weg.includes(b));
          weg.forEach(b => c.stof(960 + b.k * 90, b.y + 35, "#c68642", 16, 11));
          // wat erboven stond valt naar beneden
          for (let k = 0; k < 6; k++) S.blokken.filter(b => b.k === k).sort((a, b) => b.y - a.y).forEach((b, r) => b.doelY = 800 - (r + 1) * 70);
          c.roep("+" + punten, bal.x, bal.y - 60, S.wie.kleur, 90); c.piep(100, 0.5, "sawtooth", 0.18);
        }
        if (raak || bal.y > 800 || bal.x > c.W + 50 || bal.x < -50) { S.bal = null; S.pauze = t + 2200; c.meld(); }
      },
      draw(S, t, c) {
        c.g.fillStyle = "#3f7d3f"; c.g.fillRect(0, 800, c.W, 100);
        for (const b of S.blokken) {
          if (b.doelY > b.y) b.y = Math.min(b.doelY, b.y + 9);
          c.kaart(960 + b.k * 90 - 40, b.y, 80, 62, "#c68642"); if (b.doel) c.tekst("👑", 960 + b.k * 90, b.y + 32, 44);
        }
        c.lijn(230, 800, 230, 670, 24, "#5a3418"); c.lijn(230, 680, 195, 620, 16, "#5a3418"); c.lijn(230, 680, 265, 620, 16, "#5a3418");
        if (!S.wie) return;
        const [tx, ty] = S.trek || [0, 0];
        if (S.bal) c.bol(S.bal.x, S.bal.y, 26, S.wie.kleur);
        else if (!S.pauze) {
          c.lijn(195, 620, 230 - tx * 110, 640 - ty * 110, 6, "#222"); c.lijn(265, 620, 230 - tx * 110, 640 - ty * 110, 6, "#222");
          c.bol(230 - tx * 110, 640 - ty * 110, 26, S.wie.kleur);
          // richtlijn: alleen het begin van de baan
          let x = 230, y = 640, vx = tx * 32, vy = ty * 32;
          for (let i = 1; i <= 18; i++) { x += vx; y += vy; vy += 0.35; if (i % 3 === 0 && Math.hypot(tx, ty) > 0.15) c.bol(x, y, 6, "#ffffff"); }
          c.tekst("⏱ " + Math.max(0, Math.ceil((S.tot - t) / 1000)), 230, 520, 40);
        }
        c.tekst(S.wie.naam + " is aan de beurt", c.W / 2, 100, 50, S.wie.kleur);
        c.deel.forEach((p, i) => c.tekst(p.naam + " " + p.buit, 30, 160 + i * 40, 28, p.kleur, true));
      }
    }
  };

  /* ---------- gsm ---------- */
  function bouw(v, w, h) {
    const { zeg, knop, stuur } = h;
    // groot aanraakvlak; reageert meteen bij het neerzetten van je vinger
    const tik = (label, doe, kleur, ouder = v) => {
      const b = knop(ouder, label, null, "breed reus"); b.style.minHeight = "28vh"; b.style.touchAction = "none";
      if (kleur) b.style.background = kleur;
      b.onpointerdown = e => { e.preventDefault(); doe(); };
      return b;
    };
    const veeg = (label, omhoog, doe) => {
      const b = knop(v, label, null, "breed reus"); b.style.minHeight = "46vh"; b.style.touchAction = "none";
      let y0 = null;
      b.onpointerdown = e => { y0 = e.clientY; b.setPointerCapture(e.pointerId); };
      b.onpointerup = e => { if (y0 != null && (omhoog ? y0 - e.clientY : e.clientY - y0) > 50) doe(); y0 = null; };
    };
    if (w.type === "ritme") {
      zeg("Kijk naar het grote scherm!");
      const rij = document.createElement("div"); rij.style.cssText = "display:flex;gap:6px;padding:0 6px"; v.append(rij);
      KLEUR3.forEach((k, l) => { const b = tik(["🔴", "🟡", "🔵"][l], () => stuur({ noot: l }), k, rij); b.style.minHeight = "45vh"; b.style.flex = "1"; });
    } else if (w.type === "stop") {
      if (w.fase !== "loop") return zeg("Kijk naar het grote scherm!", 26), true;
      if (w.gedrukt) zeg("Gestopt! ✅", 34); else tik("⏹ STOP", () => stuur({ stop: 1 }), "#ff6b6b");
    } else if (w.type === "touw") {
      zeg(w.ploeg ? "Ploeg ROZE: trek naar RECHTS" : "Ploeg BLAUW: trek naar LINKS", 24);
      const b = tik("💪 TREK!", () => stuur({ trekTouw: 1 }), w.ploeg ? "#ff2bd6" : "#00e5ff"); b.style.minHeight = "52vh";
    } else if (w.type === "vis") {
      if (w.vangst) zeg(w.vangst, 24);
      if (w.stap === "gooi") veeg("🎣 Veeg OMHOOG om uit te gooien", true, () => stuur({ vis: "gooi" }));
      if (w.stap === "wacht") { zeg("Wacht op beet...", 28); veeg("🤫 (veeg nog niet)", false, () => stuur({ vis: "trek" })); }
      if (w.stap === "beet") veeg("❗ BEET! Veeg OMLAAG", false, () => stuur({ vis: "trek" }));
      if (w.stap === "haal") tik("🌀 Tik snel! " + w.haal + "/8", function () { stuur({ vis: "haal" }); });
    } else if (w.type === "kata") {
      zeg("Jouw beurt! Sleep naar achter en laat los.", 20);
      const pad = document.createElement("div"); pad.textContent = "🪨"; v.append(pad);
      pad.style.cssText = "margin:0 auto;width:92%;height:50vh;border:4px dashed #fff;border-radius:18px;touch-action:none;display:flex;align-items:center;justify-content:center;font-size:50px";
      let van = null, laatst = 0;
      const vector = e => { const R = Math.max(90, pad.clientHeight * 0.55); let x = (van[0] - e.clientX) / R, y = (van[1] - e.clientY) / R; const l = Math.max(1, Math.hypot(x, y)); return [x / l, y / l]; };
      pad.onpointerdown = e => { van = [e.clientX, e.clientY]; pad.setPointerCapture(e.pointerId); };
      pad.onpointermove = e => { if (van && Date.now() - laatst > 50) { laatst = Date.now(); stuur({ trek: vector(e) }); } };
      pad.onpointerup = e => { if (!van) return; stuur({ trek: vector(e) }); stuur({ los: 1 }); van = null; };
      pad.onpointercancel = () => van = null;
    } else if (w.type === "geheugen") {
      zeg(w.fase === "tik" ? (w.stap >= w.lengte ? "Goed! ✅ Wachten..." : "Tik na: " + w.stap + " / " + w.lengte) : "Kijk naar het grote scherm...", 26);
      const rij = document.createElement("div"); rij.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:0 6px"; v.append(rij);
      KLEUR4.forEach((k, i) => {
        const b = tik("", () => stuur({ vak: i }), k, rij); b.style.minHeight = "22vh"; b.style.margin = "0";
        b.setAttribute("aria-label", ["rood", "geel", "blauw", "groen"][i]);
        if (w.fase !== "tik" || w.stap >= w.lengte) { b.disabled = true; b.style.opacity = .35; }
      });
    } else if (w.type === "geheim") {
      zeg("Houd de knop vast om je rol te zien. Laat niemand meekijken!", 20);
      const b = knop(v, "👀 Mijn rol", null, "breed reus"); b.style.minHeight = "34vh"; b.style.touchAction = "none";
      b.onpointerdown = e => { e.preventDefault(); b.textContent = w.sabo ? "😈 Jij SABOTEERT. Mis expres, maar niet te opvallend!" : "🙂 Jij bouwt. Tik in het groen!"; };
      b.onpointerup = b.onpointercancel = b.onpointerleave = () => b.textContent = "👀 Mijn rol";
    } else if (w.type === "mikken") {
      zeg("Jouw beurt! Tik als de streep in het groen staat.", 22);
      const balk = document.createElement("div"), streep = document.createElement("div");
      balk.style.cssText = "position:relative;height:60px;margin:10px 16px;border:4px solid #111;border-radius:14px;background:linear-gradient(90deg,#fff 37%,#3cd65c 37%,#3cd65c 63%,#fff 63%)";
      streep.style.cssText = "position:absolute;top:-6px;bottom:-6px;width:10px;margin-left:-5px;background:#e63946;border-radius:5px";
      balk.append(streep); v.append(balk);
      // de gsm meet zelf, zodat vertraging op het netwerk niet meetelt
      const van = performance.now(); let x = 0;
      (function loop() { if (!streep.isConnected) return; const f = ((performance.now() - van) / 800) % 2; x = f < 1 ? f : 2 - f; streep.style.left = x * 100 + "%"; requestAnimationFrame(loop); })();
      const b = tik("🔨 BOUW!", () => { b.disabled = true; stuur({ mik: x }); }, "#ffd93d");
    } else if (w.type === "stemronde") {
      zeg("Wie is de saboteur?", 24);
      const g = document.createElement("div"); g.className = "raster"; v.append(g);
      for (const p of w.wie) knop(g, p.naam, () => stuur({ stem: p.id }));
      knop(v, "Overslaan (niet zeker)", () => stuur({ stem: "" }), "breed");
    } else return false;
    return true;
  }

  window.GameExtra = {
    SPELLEN, bouw,
    init: (k, S, c) => spel[k].init(S, c),
    view: (k, S, p) => spel[k].view(S, p),
    invoer: (k, S, p, d, c) => spel[k].invoer(S, p, d, c),
    update: (k, S, t, c) => spel[k].update(S, t, c),
    draw: (k, S, t, c) => spel[k].draw(S, t, c)
  };
})();
