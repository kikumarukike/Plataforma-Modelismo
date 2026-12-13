// Seed one-off: evento de prueba para QA móvil (mesa de registro, registro de
// modelos, jueceo). Clona disciplinas/categorías del evento aniversario,
// crea entradas con check-in parcial y jueces con asignaciones reales.
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Event } from './src/models/Event.js';
import { Entry } from './src/models/Entry.js';
import { Modelist } from './src/models/Modelist.js';
import { createPublicCode, sequentialCode, sequentialModelistCode } from './src/utils/tokens.js';
import { assignJudgesForEvent } from './src/services/judgeAssignment.js';

const SRC_EVENT_ID = '6af5ed4f6c08a525f9abb38d'; // Model Toys 7° Aniversario
const SUPER_ADMIN_ID = '6a8f3ffd0e60f5312cfb3219';
const OWNER_ID = '6a8f417d4103a34c086ca06e'; // dongundam7 (Enrique Constantino)

const JUDGE_EMAILS = ['enrique@example.com', 'carlos@example.com', 'daniel@example.com', 'max@example.com', 'hernaldo@example.com', 'juan@example.com', 'sergio@example.com'];
const JUDGE_PIN = '123456';

// [categoryNumber, title, scale, manufacturer, modelistName]
const ENTRIES = [
  [1, 'Bf 109G-6 "Gustav"', '1:48', 'Eduard', 'Ricardo Fuentes'],
  [1, 'P-51D Mustang', '1:48', 'Tamiya', 'Miguel Ángel Torres'],
  [2, 'F-16C Fighting Falcon', '1:48', 'Tamiya', 'Fernando Ruiz'],
  [3, 'Spitfire Mk.Vb', '1:72', 'Airfix', 'Alejandro Vega'],
  [4, 'MiG-29 Fulcrum', '1:72', 'Zvezda', 'Roberto Morales'],
  [5, 'AH-64 Apache', '1:72', 'Revell', 'Andrés Castillo'],
  [6, 'Tiger I Late', '1:35', 'Tamiya', 'Jorge Luna'],
  [6, 'T-34/85', '1:35', 'Zvezda', 'Pablo Domínguez'],
  [7, 'Nissan GT-R R34', '1:24', 'Tamiya', 'Raúl Mendoza'],
  [7, 'Ford Mustang GT4', '1:24', 'Revell', 'Óscar Salazar'],
  [8, 'AT-ST Walker', '1:48', 'Bandai', 'Eduardo Bravo'],
  [9, 'Soldado Infantería WWII', '1:35', 'Master Box', 'Hugo Navarro'],
  [10, 'MG RX-78-2 Ver.Ka', '1:100', 'Bandai', 'Iván Paredes'],
  [11, 'HGUC Zaku II', '1:144', 'Bandai', 'César Aguilar'],
  [11, 'RG Strike Freedom', '1:144', 'Bandai', 'Marco Polo Reyes'],
  [13, 'Space Marine Intercessor', '28mm', 'Games Workshop', 'Adrián Cordero'],
  [14, 'Rhino APC', '28mm', 'Games Workshop', 'Felipe Sandoval'],
  [15, 'Greater Daemon', '28mm', 'Games Workshop', 'Gerardo Peña'],
];
const NOT_CHECKED_IN = new Set([2, 5, 8, 12]); // índices 0-based que quedan pendientes

await mongoose.connect('mongodb://127.0.0.1:27017/hobby_events');

const src = await Event.findById(SRC_EVENT_ID).lean();
if (!src) throw new Error('Evento origen no encontrado');

// Clonar disciplinas con ids nuevos y mapear viejo→nuevo
const discIdMap = new Map();
const disciplines = src.disciplines.map((d) => {
  const id = new mongoose.Types.ObjectId();
  discIdMap.set(String(d._id), id);
  return { _id: id, name: d.name };
});

// Clonar categorías #1-15 (se omite la de prueba "TEst"), remapeando disciplina
const catIdMap = new Map();
const categories = src.categories
  .filter((c) => c.name !== 'TEst')
  .map((c) => {
    const id = new mongoose.Types.ObjectId();
    catIdMap.set(String(c._id), id);
    return {
      _id: id,
      name: c.name,
      number: c.number,
      discipline: discIdMap.get(String(c.discipline)),
      description: c.description,
      allowedScales: c.allowedScales,
      scoringWeights: c.scoringWeights,
      split: c.split,
    };
  });

// Jueces con PIN de prueba
const pinHash = await bcrypt.hash(JUDGE_PIN, 10);
const judgeModelists = await Modelist.find({ email: { $in: JUDGE_EMAILS } }).select('_id email name').lean();
const allDiscIds = disciplines.map((d) => d._id);
const judges = judgeModelists.map((m) => ({
  modelist: m._id,
  pin: JUDGE_PIN,
  pinHash,
  eligibleDisciplines: allDiscIds,
}));

const event = await Event.create({
  name: 'Prueba Móvil — Model Toys',
  date: new Date(),
  location: src.location,
  registrationOpen: true,
  judgingOpen: true,
  isActive: true,
  judgesCount: 2,
  preselectCount: 5,
  codePrefix: 'MDL',
  disciplines,
  categories,
  judges,
  eventAdmins: [{ modelist: SUPER_ADMIN_ID }, { modelist: OWNER_ID }],
  specialAwards: (src.specialAwards || []).filter((a) => a.name !== 'test').map((a) => ({ name: a.name, description: a.description })),
  categorySeq: categories.length + 1,
});

// Entradas
const modelistsByName = new Map(
  (await Modelist.find({ name: { $in: ENTRIES.map((e) => e[4]) } }).select('_id name').lean()).map((m) => [m.name, m._id])
);
const catByNumber = new Map(categories.map((c) => [c.number, c]));
const mcByModelist = new Map();
let entrySeq = 0;
let modelistSeq = 0;
const missing = [];

for (const [i, [catNum, title, scale, maker, mName]] of ENTRIES.entries()) {
  const modelistId = modelistsByName.get(mName);
  const cat = catByNumber.get(catNum);
  if (!modelistId || !cat) { missing.push(mName); continue; }
  entrySeq += 1;
  if (!mcByModelist.has(String(modelistId))) {
    modelistSeq += 1;
    mcByModelist.set(String(modelistId), {
      modelistNumber: modelistSeq,
      modelistCode: sequentialModelistCode('MDL', modelistSeq),
    });
  }
  const checkedIn = !NOT_CHECKED_IN.has(i);
  await Entry.create({
    event: event._id,
    category: cat._id,
    modelist: modelistId,
    title,
    scale,
    kitManufacturer: maker,
    checkInCode: createPublicCode('MDL'),
    entryNumber: entrySeq,
    displayCode: sequentialCode('MDL', entrySeq),
    ...mcByModelist.get(String(modelistId)),
    checkedIn,
    checkedInAt: checkedIn ? new Date() : undefined,
  });
}
await Event.updateOne({ _id: event._id }, { $set: { entrySeq, modelistSeq } });

// Asignaciones reales de jueces
const assignments = await assignJudgesForEvent(event._id);

console.log(JSON.stringify({
  eventId: event._id,
  name: event.name,
  categories: categories.length,
  disciplines: disciplines.length,
  entries: entrySeq,
  checkedIn: entrySeq - NOT_CHECKED_IN.size,
  pendingCheckIn: NOT_CHECKED_IN.size,
  judges: judges.length,
  assignments: assignments.length,
  missingModelists: missing,
  judgeLogins: judgeModelists.map((m) => `${m.email} / PIN ${JUDGE_PIN}`),
}, null, 2));

await mongoose.disconnect();
