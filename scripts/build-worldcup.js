const fs = require("fs");

// quote-aware CSV parser → array of row objects
function parseCSV(text) {
  const rows = []; let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i+1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
      else if (c === "\r") { /* skip */ }
      else field += c;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter(r => r.length === header.length).map(r => {
    const o = {}; header.forEach((h, i) => o[h] = r[i]); return o;
  });
}
const load = f => parseCSV(fs.readFileSync(f, "utf8"));

const players = load("players.csv");
const squads = load("squads.csv");
const goals = load("goals.csv");
const bookings = load("bookings.csv");
const awards = load("award_winners.csv");
const tournaments = load("tournaments.csv");

// tournament_id -> { year, winner }
const tour = {};
tournaments.forEach(t => { tour[t.tournament_id] = { year: +t.year, winner: t.winner }; });

// goals per player (exclude own goals)
const goalCount = {};
const goalsByYear = {};
goals.forEach(g => {
  if (g.own_goal === "1") return;
  goalCount[g.player_id] = (goalCount[g.player_id] || 0) + 1;
  const y = (g.tournament_id||"").replace("WC-","");
  (goalsByYear[g.player_id] = goalsByYear[g.player_id] || {})[y] = ((goalsByYear[g.player_id]||{})[y] || 0) + 1;
});

// cards per player
const yellow = {}, red = {};
bookings.forEach(b => {
  if (b.yellow_card === "1") yellow[b.player_id] = (yellow[b.player_id] || 0) + 1;
  if (b.sending_off === "1") red[b.player_id] = (red[b.player_id] || 0) + 1;
});

// golden boots per player (years)
const boots = {};
awards.forEach(a => {
  if (/Golden Boot/i.test(a.award_name)) (boots[a.player_id] = boots[a.player_id] || []).push(tour[a.tournament_id]?.year);
});

// squads → per player: country tallies, tournament-year set, position tallies
const sq = {};
squads.forEach(s => {
  const p = sq[s.player_id] = sq[s.player_id] || { country: {}, years: new Set(), pos: {} };
  p.country[s.team_name] = (p.country[s.team_name] || 0) + 1;
  const y = tour[s.tournament_id]?.year; if (y) p.years.add(y);
  if (s.position_code) p.pos[s.position_code] = (p.pos[s.position_code] || 0) + 1;
});
const top = m => Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0];

function flagPos(p) {
  if (p.goal_keeper === "1") return "GK";
  if (p.forward === "1") return "FWD";
  if (p.midfielder === "1") return "MID";
  if (p.defender === "1") return "DEF";
  return null;
}

const CONT = {
  Europe: new Set(["England","France","Germany","West Germany","Spain","Italy","Netherlands","Portugal","Belgium","Sweden","Denmark","Norway","Switzerland","Austria","Poland","Croatia","Serbia","Yugoslavia","Soviet Union","Russia","Ukraine","Czech Republic","Czechoslovakia","Slovakia","Republic of Ireland","Northern Ireland","Wales","Scotland","Greece","Turkey","Hungary","Romania","Bulgaria","Iceland","Slovenia","Bosnia and Herzegovina","East Germany"]),
  "South America": new Set(["Brazil","Argentina","Uruguay","Colombia","Chile","Peru","Ecuador","Paraguay","Bolivia","Venezuela"]),
  Africa: new Set(["Nigeria","Ghana","Senegal","Cameroon","Morocco","Egypt","Algeria","Tunisia","Ivory Coast","South Africa","Zaire","Togo","Angola","DR Congo"]),
  "North & Central America": new Set(["United States","Mexico","Canada","Costa Rica","Honduras","Jamaica","El Salvador","Trinidad and Tobago","Panama","Haiti","Cuba"]),
  Asia: new Set(["Japan","South Korea","Korea Republic","Saudi Arabia","Iran","Australia","Qatar","China","North Korea","Korea DPR","Iraq","United Arab Emirates","Kuwait"]),
};
function continentOf(c){ for (const [k,set] of Object.entries(CONT)) if (set.has(c)) return k; return "Other"; }
const out = [];
for (const p of players) {
  if (p.female === "1") continue;            // men's World Cup
  const s = sq[p.player_id];
  if (!s) continue;                          // must have a squad appearance
  const country = top(s.country) || "";
  const years = [...s.years].sort((a, b) => a - b);
  const POSMAP = { GK:"GK", DF:"DEF", MF:"MID", FW:"FWD", DEF:"DEF", MID:"MID", FWD:"FWD" };
  const position = POSMAP[(s.pos && top(s.pos))] || flagPos(p) || "MID";
  const titles = years.filter(y => {
    const t = Object.values(tour).find(t => t.year === y);
    return t && t.winner === country;
  });
  const clean = v => { const t = (v || "").trim(); return (!t || t.toLowerCase() === "not applicable") ? "" : t; };
  const name = `${clean(p.given_name)} ${clean(p.family_name)}`.trim();
  out.push({
    id: p.player_id,
    name,
    country,
    position,
    wcGoals: goalCount[p.player_id] || 0,
    wcYellowCards: yellow[p.player_id] || 0,
    wcRedCards: red[p.player_id] || 0,
    tournaments: years,
    wcTournamentCount: years.length,
    wcTitles: titles,
    isChampion: titles.length > 0,
    goldenBoots: (boots[p.player_id] || []).filter(Boolean),
    scoredAt: Object.keys(goalsByYear[p.player_id] || {}).map(Number).sort((a,b)=>a-b),
    continent: continentOf(country),
    birthYear: p.birth_date ? +p.birth_date.slice(0, 4) : null,
  });
}

const wrapper = {
  generated: new Date().toISOString().slice(0, 10),
  source: "jfjelstul/worldcup (MIT) — The World Cup Database",
  competition: "FIFA Men's World Cup",
  tournaments_covered: "1930-2022",
  total_players: out.length,
  players: out,
};
fs.writeFileSync("/home/user/killer-football/public/data/worldcup.json", JSON.stringify(wrapper));
fs.writeFileSync("/tmp/worldcup.json", JSON.stringify(wrapper));

// ---- report ----
console.log("players:", out.length);
const withGoals = out.filter(p => p.wcGoals > 0).length;
console.log("with >=1 WC goal:", withGoals, " champions:", out.filter(p => p.isChampion).length);
console.log("countries:", new Set(out.map(p => p.country)).size, " tournaments:", new Set(out.flatMap(p=>p.tournaments)).size);
const byPos = {}; out.forEach(p => byPos[p.position] = (byPos[p.position]||0)+1); console.log("positions:", byPos);
console.log("top scorers:", out.slice().sort((a,b)=>b.wcGoals-a.wcGoals).slice(0,5).map(p=>`${p.name} (${p.country}) ${p.wcGoals}`).join(" | "));
console.log("\nsample records:");
["Pelé","Lionel Messi","Miroslav Klose"].forEach(n => { const p = out.find(x=>x.name.includes(n.split(" ").pop())); if(p) console.log(JSON.stringify(p)); });
