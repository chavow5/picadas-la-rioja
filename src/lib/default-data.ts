import type { AppState, Category, Discipline, Pilot } from "@/types/racing";
import {
  generateBracket,
  recordMatchResult,
  updateMatchDetails,
} from "@/lib/bracket-engine";

export const DEFAULT_CATEGORIES: Category[] = [
  // Categorías Motos (exactas de la imagen, con tope de segundos editable)
  { id: "motos-clase-4", name: "Clase 4", discipline: "motos", order: 1, active: true, minTime: 12.0 },
  { id: "motos-clase-5", name: "Clase 5", discipline: "motos", order: 2, active: true, minTime: 11.0 },
  { id: "motos-clase-6", name: "Clase 6", discipline: "motos", order: 3, active: true, minTime: 10.0 },
  { id: "motos-clase-7", name: "Clase 7", discipline: "motos", order: 4, active: true, minTime: 9.0 },
  { id: "motos-110-libre", name: "110 Libre", discipline: "motos", order: 5, active: true, minTime: null },
  { id: "motos-libre-2t", name: "Libre de 2T", discipline: "motos", order: 6, active: true, minTime: null },
  { id: "motos-libre-4t", name: "Libre de 4T", discipline: "motos", order: 7, active: true, minTime: null },

  // Categorías Autos (exactas de la imagen, con tope de segundos editable)
  { id: "autos-clase-3", name: "Clase 3", discipline: "autos", order: 1, active: true, minTime: 12.0 },
  { id: "autos-clase-4", name: "Clase 4", discipline: "autos", order: 2, active: true, minTime: 11.0 },
  { id: "autos-clase-5", name: "Clase 5", discipline: "autos", order: 3, active: true, minTime: 10.0 },
  { id: "autos-clase-6", name: "Clase 6", discipline: "autos", order: 4, active: true, minTime: 9.0 },
  { id: "autos-clase-7", name: "Clase 7", discipline: "autos", order: 5, active: true, minTime: 8.5 },
  { id: "autos-clase-8", name: "Clase 8", discipline: "autos", order: 6, active: true, minTime: 8.0 },
  { id: "autos-libre", name: "Libre", discipline: "autos", order: 7, active: true, minTime: null },
];

export function createCleanState(): AppState {
  const now = new Date().toISOString();
  return {
    event: {
      name: "Fecha #1 — Picadas La Rioja",
      date: new Date().toISOString().slice(0, 10),
      location: "Picódromo La Rioja",
      status: "inscripciones",
      announcement: "",
      adminPin: "",
      liveCategoryId: null,
    },
    categories: structuredClone(DEFAULT_CATEGORIES),
    pilots: [],
    brackets: {},
    updatedAt: now,
  };
}

type RawPilotTuple = [
  number: string,
  name: string,
  vehicle: string,
  city: string,
  checkedIn?: boolean,
];

function buildPilots(
  categoryId: string,
  discipline: Discipline,
  entries: RawPilotTuple[],
  now: string
): Pilot[] {
  return entries.map(([number, name, vehicle, city, checkedIn = true], idx) => ({
    id: `p-${categoryId}-${idx + 1}`,
    number,
    name,
    vehicle,
    city,
    categoryId,
    discipline,
    checkedIn,
    createdAt: now,
  }));
}

export function createDemoState(): AppState {
  const now = new Date().toISOString();

  const demoPilots: Pilot[] = [
    // ==================== MOTOS ====================
    // Motos Clase 4 (8 pilotos -> llave exacta de 8)
    ...buildPilots(
      "motos-clase-4",
      "motos",
      [
        ["04", "Tomás Ávila", "Honda CG Titan 150", "La Rioja Capital"],
        ["11", "Gastón Herrera", "Yamaha YBR 125", "Catamarca"],
        ["19", "Santiago Romero", "Honda XR 150L", "Chilecito"],
        ["26", "Nicolás Ortiz", "Bajaj Rouser NS160", "La Rioja Capital"],
        ["38", "Luciano Casas", "Honda CG New Titan 150", "Aimogasta"],
        ["44", "Agustín Molina", "Yamaha FZ 16", "La Rioja Capital"],
        ["52", "Emanuel Zárate", "Motomel S2 150 Prep.", "Chamical", false],
        ["77", "Ignacio Corzo", "Honda GLH 150", "La Rioja Capital"],
      ],
      now
    ),

    // Motos Clase 5 (7 pilotos -> llave de 8 con 1 pase libre)
    ...buildPilots(
      "motos-clase-5",
      "motos",
      [
        ["05", "Joaquín Rearte", "Honda Twister 250", "La Rioja Capital"],
        ["16", "Facundo Chumbita", "Bajaj Rouser NS200", "Chilecito"],
        ["29", "Braian Oliva", "Honda Tornado 250", "La Rioja Capital"],
        ["41", "Damián Fuentes", "Yamaha XTZ 250", "San Juan"],
        ["58", "Ramiro Gallardo", "Honda CBX 250 Prep.", "Catamarca"],
        ["63", "Alexis Peralta", "CG Titan 190cc Kit", "La Rioja Capital"],
        ["84", "Mauro Villafañe", "Benelli TNT 25", "Chepes"],
      ],
      now
    ),

    // Motos Clase 6 (6 pilotos -> llave de 8 con 2 pases libres)
    ...buildPilots(
      "motos-clase-6",
      "motos",
      [
        ["08", "Hernán Brizuela", "Honda Tornado 293cc", "La Rioja Capital"],
        ["21", "César Agüero", "Yamaha MT-03", "Catamarca"],
        ["34", "Esteban Narváez", "KTM Duke 390", "La Rioja Capital"],
        ["47", "Lautaro Gaitán", "Honda Twister 300 Prep.", "Chilecito"],
        ["66", "Bruno Ocampo", "Kawasaki Ninja 300", "San Juan"],
        ["91", "Marcos Luján", "Bajaj Dominar 400", "La Rioja Capital"],
      ],
      now
    ),

    // Motos Clase 7 (4 pilotos -> llave rápida de 4)
    ...buildPilots(
      "motos-clase-7",
      "motos",
      [
        ["12", "Rodrigo Salzwedel", "Kawasaki Z400", "La Rioja Capital"],
        ["28", "Patricio Bustos", "Yamaha R3 Racing", "Córdoba"],
        ["50", "Iván Alcaraz", "KTM RC 390", "La Rioja Capital"],
        ["73", "Claudio Robledo", "Honda CB 500F", "Catamarca"],
      ],
      now
    ),

    // Motos 110 Libre (14 pilotos -> llave de 16 con 2 pases libres, categoría estrella)
    ...buildPilots(
      "motos-110-libre",
      "motos",
      [
        ["07", "Lucas Ferreyra", "Honda Wave 110 Metanol", "La Rioja Capital"],
        ["14", "Matías Bazán", "Honda Biz 110 Libre", "Chilecito"],
        ["23", "Franco Quintero", "Gilera Smash 110 Drag", "La Rioja Capital"],
        ["31", "Enzo Nieto", "Honda Wave 110 Racing", "Aimogasta"],
        ["39", "Nahuel Páez", "Yamaha Crypton 110 Prep.", "Chamical"],
        ["45", "Kevin Morales", "Honda Wave S 110", "La Rioja Capital"],
        ["55", "Thiago Reynoso", "Honda Biz 125/110 Libre", "Catamarca"],
        ["60", "Alan Sarmiento", "Corven Energy 110 Drag", "La Rioja Capital"],
        ["68", "Joel Barrionuevo", "Honda Wave NF 110", "Chilecito"],
        ["74", "Bautista Córdoba", "Yamaha Crypton T110", "La Rioja Capital"],
        ["82", "Elías Romero", "Gilera Smash 110 Metanol", "San Juan"],
        ["89", "Axel Santander", "Honda Wave 110 Leva", "La Rioja Capital"],
        ["93", "Gael Mercado", "Motomel Blitz 110 Libre", "Villa Unión", false],
        ["97", "Valentín Tello", "Honda Biz 110 Full", "La Rioja Capital", false],
      ],
      now
    ),

    // Motos Libre de 2T (6 pilotos -> llave de 8 activa con 1 cruce EN PISTA)
    ...buildPilots(
      "motos-libre-2t",
      "motos",
      [
        ["02", "Adrián Carpio", "Yamaha Banshee 350 2T", "La Rioja Capital"],
        ["15", "Fabián Montivero", "Suzuki AX100 Metanol 2T", "Chilecito"],
        ["24", "Darío Leiva", "Yamaha RX 115 2T Prep.", "Catamarca"],
        ["37", "Sergio Tapia", "Kawasaki KDX 200 2T", "La Rioja Capital"],
        ["61", "Oscar Pizarro", "Honda CR 125 2T Drag", "San Juan"],
        ["88", "Walter Juárez", "Yamaha RD 135 2T", "La Rioja Capital"],
      ],
      now
    ),

    // Motos Libre de 4T (5 pilotos -> llave de 8 con 3 pases libres)
    ...buildPilots(
      "motos-libre-4t",
      "motos",
      [
        ["09", "Emiliano Barros", "Honda Tornado 350 Metanol", "La Rioja Capital"],
        ["22", "Gabriel Ruarte", "Yamaha YZF 450 Drag", "Córdoba"],
        ["46", "Juan Cruz Vega", "Kawasaki KX 450F", "La Rioja Capital"],
        ["71", "Leonardo Castro", "Honda CRF 450R", "San Juan"],
        ["95", "Diego Escudero", "Suzuki RM-Z 450", "Catamarca"],
      ],
      now
    ),

    // ==================== AUTOS ====================
    // Autos Clase 3 (8 pilotos -> llave de 8 lista para sortear)
    ...buildPilots(
      "autos-clase-3",
      "autos",
      [
        ["06", "Ariel Guzmán", "Fiat 147 1.4 Estándar", "La Rioja Capital"],
        ["13", "Rubén Páez", "VW Gol G2 1.6", "Chilecito"],
        ["20", "Mauricio Luna", "Chevrolet Corsa 1.4", "La Rioja Capital"],
        ["32", "Héctor Molina", "Renault Clio 1.6", "Catamarca"],
        ["43", "Jonathan Silva", "Fiat Uno Fire 1.3", "La Rioja Capital"],
        ["54", "Camilo Pereyra", "Ford Ka 1.6 Zetec", "Aimogasta"],
        ["69", "Gustavo Díaz", "Peugeot 206 1.4", "La Rioja Capital"],
        ["78", "Néstor Toledo", "Fiat Palio 1.4", "Chamical"],
      ],
      now
    ),

    // Autos Clase 4 (12 pilotos -> llave de 16 en curso con 1 cruce EN PISTA)
    ...buildPilots(
      "autos-clase-4",
      "autos",
      [
        ["03", "Maximiliano Díaz", "Fiat 147 1.6 Aspirado", "La Rioja Capital"],
        ["18", "Federico Carrizo", "VW Gol G1 1.8", "La Rioja Capital"],
        ["27", "Cristian Vera", "Fiat Uno SCR 1.6", "Chilecito"],
        ["35", "Gonzalo Luna", "Chevrolet Corsa 1.6 Leva", "San Juan"],
        ["48", "Pablo Mercado", "Fiat 128 IAVA 1.6", "La Rioja Capital"],
        ["64", "Diego Soria", "VW Gol Power 1.6", "Catamarca"],
        ["81", "Ezequiel Torres", "Peugeot 206 1.6 16v", "La Rioja Capital"],
        ["99", "Leandro Arias", "Fiat Duna 1.6 Prep.", "Chamical"],
        ["104", "Marcos Villalba", "Renault 11 1.6", "La Rioja Capital"],
        ["108", "Luciano Fuentes", "VW Senda 1.8", "Chilecito"],
        ["115", "Nicolás Ceballos", "Fiat Uno 1.6 Tipo", "Catamarca"],
        ["122", "Germán Quiroga", "Chevrolet Celta 1.4 Prep.", "La Rioja Capital"],
      ],
      now
    ),

    // Autos Clase 5 (7 pilotos -> llave de 8 con 1 BYE)
    ...buildPilots(
      "autos-clase-5",
      "autos",
      [
        ["10", "Fernando Álamo", "Fiat 147 1.6 Leva + Carbu", "La Rioja Capital"],
        ["25", "Horacio Ibáñez", "VW Gol G3 1.8 Aspirado", "San Juan"],
        ["40", "Mariano Peñaloza", "Fiat 128 Europa 1.6", "La Rioja Capital"],
        ["51", "Sergio Alaniz", "Chevrolet Corsa 1.6 8v Full", "Catamarca"],
        ["67", "Lucas Moyano", "Peugeot 205 GTI 1.9", "Chilecito"],
        ["79", "Javier Orellana", "Fiat Uno 1.6 Programable", "La Rioja Capital"],
        ["90", "Carlos Romero", "Ford Escort XR3 1.8", "Córdoba", false],
      ],
      now
    ),

    // Autos Clase 6 (6 pilotos -> llave de 8 con 2 BYEs)
    ...buildPilots(
      "autos-clase-6",
      "autos",
      [
        ["17", "Alejandro Moreno", "Fiat 128 1.6 Cuerpos", "La Rioja Capital"],
        ["33", "Ricardo Oliva", "VW Gol G1 2.0 Aspirado", "Córdoba"],
        ["49", "Daniel Zárate", "Fiat 147 1.6 Metanol", "La Rioja Capital"],
        ["62", "Esteban Morales", "Chevrolet Corsa 1.8 Full", "San Juan"],
        ["75", "Raúl Giménez", "Fiat Uno 1.6 Inyección", "Catamarca"],
        ["86", "Jorge Santillán", "Peugeot 106 1.6 16v", "La Rioja Capital"],
      ],
      now
    ),

    // Autos Clase 7 (4 pilotos -> llave de 4 directa)
    ...buildPilots(
      "autos-clase-7",
      "autos",
      [
        ["21", "Emanuel Roldán", "VW Gol G1 1.8 Turbo Calle", "La Rioja Capital"],
        ["42", "Víctor Heredia", "Fiat 147 1.6 Turbo", "San Juan"],
        ["59", "Andrés Salgado", "Fiat Uno Turbo IE", "Córdoba"],
        ["83", "Miguel Ángel Paz", "Chevrolet Corsa 1.6 Turbo", "La Rioja Capital"],
      ],
      now
    ),

    // Autos Clase 8 (3 pilotos -> llave de 4 con 1 pase libre)
    ...buildPilots(
      "autos-clase-8",
      "autos",
      [
        ["30", "Roberto Nievas", "Ford Falcon 221 Aspirado", "La Rioja Capital"],
        ["57", "Pedro Bazán", "Chevy 250 Leva + 3 Weber", "Catamarca"],
        ["72", "Omar Lucero", "VW Gol 2.0 16v Turbo", "San Juan"],
      ],
      now
    ),

    // Autos Libre (8 pilotos -> llave COMPLETA con Campeón y Subcampeón definidos)
    ...buildPilots(
      "autos-libre",
      "autos",
      [
        ["101", "Martín Vega", "Fiat 147 Turbo Metanol", "La Rioja Capital"],
        ["112", "Sebastián Gordillo", "VW Gol G3 Turbo Forjado", "Córdoba"],
        ["120", "Julián Paredes", "Chevy 250 Nitro Full", "San Juan"],
        ["133", "Rodrigo Flores", "Fiat Uno Turbo 16v", "La Rioja Capital"],
        ["145", "David Navarro", "Fiat 128 Drag 1.8T", "Catamarca"],
        ["158", "Franco Albornoz", "VW Gol G1 2.0T Metanol", "Córdoba"],
        ["164", "Matías Echeverría", "Ford Falcon 221 Turbo", "San Juan"],
        ["177", "Ignacio Cabrera", "Fiat 600 Motor Audi 1.8T", "La Rioja Capital"],
      ],
      now
    ),
  ];

  // 1) Autos Clase 4 (tope 11.00s -> 12 pilotos, llave de 16 con ejemplo de "SE PASÓ" y 1 cruce EN PISTA)
  const autosClase4Pilots = demoPilots.filter(
    (p) => p.categoryId === "autos-clase-4" && p.checkedIn
  );
  let autosC4Bracket = generateBracket("autos-clase-4", autosClase4Pilots, "seeded");
  const c4Round0 = autosC4Bracket.rounds[0].matches;
  const playableC4 = c4Round0.filter((m) => !m.isBye && m.pilot1Id && m.pilot2Id);
  if (playableC4[0]) {
    // Carrera limpia: 11.12s vence a 11.45s
    autosC4Bracket = recordMatchResult(autosC4Bracket, playableC4[0].id, {
      time1: "11.12",
      time2: "11.45",
      minTime: 11.0,
    });
  }
  if (playableC4[1]) {
    // Ejemplo real de SE PASÓ: Carril 1 hizo 10.82s (< 11.00s -> SE PASÓ), gana Carril 2 con 11.24s
    autosC4Bracket = recordMatchResult(autosC4Bracket, playableC4[1].id, {
      time1: "10.82",
      time2: "11.24",
      minTime: 11.0,
    });
  }
  if (playableC4[2]) {
    autosC4Bracket = updateMatchDetails(autosC4Bracket, playableC4[2].id, {
      status: "live",
    });
  }

  // 2) Autos Libre (sin tope -> 8 pilotos, llave COMPLETA con Campeón y Subcampeón)
  const autosLibrePilots = demoPilots.filter(
    (p) => p.categoryId === "autos-libre" && p.checkedIn
  );
  let autosLibreBracket = generateBracket("autos-libre", autosLibrePilots, "seeded");
  const qfTimes = [
    ["7.42", "7.88"],
    ["7.65", "7.51"],
    ["7.39", "7.72"],
    ["7.81", "7.48"],
  ] as const;
  autosLibreBracket.rounds[0].matches.forEach((m, idx) => {
    const [t1, t2] = qfTimes[idx];
    autosLibreBracket = recordMatchResult(autosLibreBracket, m.id, {
      time1: t1,
      time2: t2,
      minTime: null,
    });
  });
  const sf0 = autosLibreBracket.rounds[1].matches[0];
  const sf1 = autosLibreBracket.rounds[1].matches[1];
  if (sf0) {
    autosLibreBracket = recordMatchResult(autosLibreBracket, sf0.id, {
      time1: "7.31",
      time2: "7.49",
      minTime: null,
    });
  }
  if (sf1) {
    autosLibreBracket = recordMatchResult(autosLibreBracket, sf1.id, {
      time1: "7.36",
      time2: "7.44",
      minTime: null,
    });
  }
  const finalMatch = autosLibreBracket.rounds[2].matches[0];
  if (finalMatch) {
    autosLibreBracket = recordMatchResult(autosLibreBracket, finalMatch.id, {
      time1: "7.18",
      time2: "7.29",
      minTime: null,
    });
  }

  // 3) Motos 110 Libre (sin tope -> 12 presentes de 14 inscriptos, llave de 16 recién sorteada)
  const motos110Pilots = demoPilots.filter(
    (p) => p.categoryId === "motos-110-libre" && p.checkedIn
  );
  const motos110Bracket = generateBracket(
    "motos-110-libre",
    motos110Pilots,
    "seeded"
  );

  // 4) Motos Libre de 2T (sin tope -> 6 pilotos, llave de 8 con 1 pique finalizado)
  const motos2tPilots = demoPilots.filter(
    (p) => p.categoryId === "motos-libre-2t" && p.checkedIn
  );
  let motos2tBracket = generateBracket("motos-libre-2t", motos2tPilots, "seeded");
  const playable2t = motos2tBracket.rounds[0].matches.filter(
    (m) => !m.isBye && m.pilot1Id && m.pilot2Id
  );
  if (playable2t[0]) {
    motos2tBracket = recordMatchResult(motos2tBracket, playable2t[0].id, {
      time1: "8.15",
      time2: "8.48",
      minTime: null,
    });
  }

  // Assign staggered realistic timestamps to finished demo runs so "Resultados Recientes" shows chronological order
  const baseMs = Date.now();
  const stampMatch = (
    bracket: typeof autosC4Bracket,
    matchId: string | undefined,
    minutesAgo: number
  ) => {
    if (!matchId) return;
    for (const r of bracket.rounds) {
      for (const m of r.matches) {
        if (m.id === matchId && m.winnerId && !m.isBye) {
          m.finishedAt = new Date(baseMs - minutesAgo * 60_000).toISOString();
        }
      }
    }
  };

  stampMatch(autosC4Bracket, playableC4[1]?.id, 1); // Most recent: SE PASÓ in Autos Clase 4
  stampMatch(motos2tBracket, playable2t[0]?.id, 3); // 3 min ago: Motos Libre 2T
  stampMatch(autosC4Bracket, playableC4[0]?.id, 5); // 5 min ago: Autos Clase 4
  stampMatch(autosLibreBracket, finalMatch?.id, 9); // 9 min ago: Final Autos Libre
  stampMatch(autosLibreBracket, sf1?.id, 14);
  stampMatch(autosLibreBracket, sf0?.id, 17);
  autosLibreBracket.rounds[0].matches.forEach((m, i) => {
    stampMatch(autosLibreBracket, m.id, 22 + i * 3);
  });

  return {
    event: {
      name: "Fecha #1 — Campeonato Picadas La Rioja",
      date: new Date().toISOString().slice(0, 10),
      location: "Picódromo La Rioja — Recta Principal",
      status: "en_vivo",
      announcement: "Autos Clase 4",
      adminPin: "",
      liveCategoryId: "autos-clase-4",
    },
    categories: structuredClone(DEFAULT_CATEGORIES),
    pilots: demoPilots,
    brackets: {
      "autos-clase-4": autosC4Bracket,
      "autos-libre": autosLibreBracket,
      "motos-110-libre": motos110Bracket,
      "motos-libre-2t": motos2tBracket,
    },
    updatedAt: now,
  };
}
