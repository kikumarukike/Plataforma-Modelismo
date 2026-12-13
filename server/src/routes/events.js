import bcrypt from 'bcryptjs';
import express from 'express';
import { Event } from '../models/Event.js';
import { Entry } from '../models/Entry.js';
import { Score } from '../models/Score.js';
import { PreSelection } from '../models/PreSelection.js';
import { JudgeAssignment } from '../models/JudgeAssignment.js';
import { Modelist } from '../models/Modelist.js';
import { requireAuth, requireEventAdmin, requireRole, requireSystemRole } from '../middleware/auth.js';
import { assignJudgesForEvent } from '../services/judgeAssignment.js';
import { parseDateOnly } from '../utils/dates.js';
import { getCategoryResults, computePlacements, weightedScore } from '../services/results.js';
import { buildPapeletasPDF } from '../services/papeleta.js';
import { buildResultsPDF } from '../services/resultsPdf.js';
import { emailEnabled } from '../utils/email.js';
import { createPublicCode, sequentialCode, sequentialModelistCode } from '../utils/tokens.js';

export const eventsRouter = express.Router();

// Las fechas de evento son días calendario, no instantes. Interpretamos 'YYYY-MM-DD'
// en la zona horaria local del servidor para que el día guardado coincida con el
// día que el usuario eligió (evita el corrimiento de un día que produce la
// interpretación UTC de new Date('YYYY-MM-DD')).
function parseEventDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(value);
}

// Convención del reglamento: las escalas se escriben con dos puntos (1:48, no 1/48).
function normalizeScale(scale) {
  return typeof scale === 'string' ? scale.trim().replace(/(\d)\s*\/\s*(\d)/g, '$1:$2') : scale;
}

function sanitizeAllowedScales(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((s) => normalizeScale(String(s))).filter(Boolean))];
}

// Valida que la categoría pertenezca al evento y resuelve la escala de la entrada
// según las escalas permitidas de la categoría (0 = libre, 1 = fija, N = una de la lista).
function resolveEntryCategoryScale(event, categoryId, scale) {
  const category = event.categories?.find((c) => String(c._id) === String(categoryId));
  if (!category) return { error: 'La categoría no pertenece a este evento.' };

  const allowed = category.allowedScales || [];
  if (allowed.length === 0) return { category, scale: normalizeScale(scale) };
  if (allowed.length === 1) return { category, scale: allowed[0] };
  if (!allowed.includes(normalizeScale(scale))) {
    return { error: `La escala debe ser una de: ${allowed.join(', ')}.` };
  }
  return { category, scale: normalizeScale(scale) };
}

eventsRouter.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.includeInactive !== 'true') filter.isActive = { $ne: false };
    let sort = '-date';
    if (req.query.from || req.query.to) {
      // Un evento multi-día está vigente durante todo su rango [date, endDate]:
      // empieza a más tardar en `to` y no ha terminado a más tardar en `from`.
      const conds = [];
      if (req.query.to) {
        const to = new Date(req.query.to);
        if (!isNaN(to)) conds.push({ date: { $lte: to } });
      }
      if (req.query.from) {
        const from = new Date(req.query.from);
        if (!isNaN(from)) conds.push({ $or: [{ endDate: { $gte: from } }, { date: { $gte: from } }] });
      }
      if (conds.length) { filter.$and = conds; sort = 'date'; }
    }
    const events = await Event.find(filter).select('-judges -eventAdmins').sort(sort).lean();
    res.json(events.map(stripUnpublishedWinners));
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/', requireAuth, requireRole('modelist'), requireSystemRole('event_admin'), async (req, res, next) => {
  try {
    const data = Object.fromEntries(
      EVENT_CREATE_FIELDS.filter((f) => req.body[f] !== undefined).map((f) => [f, req.body[f]])
    );
    const startDate = parseEventDate(req.body.date);
    const endDate = req.body.endDate ? parseEventDate(req.body.endDate) : undefined;
    if (req.body.endDate && isNaN(endDate)) {
      return res.status(400).json({ message: 'La fecha de fin del evento no es válida.' });
    }
    if (endDate && endDate < startDate) {
      return res.status(400).json({ message: 'La fecha de fin no puede ser anterior a la de inicio.' });
    }
    const event = await Event.create({
      ...data,
      date: startDate,
      endDate,
      eventAdmins: [{ modelist: req.user.modelist }],
    });
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId', async (req, res, next) => {
  try {
    // Vista publica: sin judges (contienen PINs en claro) ni eventAdmins.
    const event = await Event.findById(req.params.eventId).select('-judges -eventAdmins').lean();
    res.json(stripUnpublishedWinners(event));
  } catch (error) {
    next(error);
  }
});

// Vista completa para staff: incluye jueces (con PIN) y admins del evento.
eventsRouter.get('/:eventId/full', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).populate('judges.modelist', 'name email phone').populate('eventAdmins.modelist', 'name email');
    res.json(event);
  } catch (error) {
    next(error);
  }
});

const EVENT_PATCHABLE_FIELDS = ['name', 'date', 'endDate', 'location', 'registrationOpen', 'judgingOpen', 'judgesCount', 'preselectCount', 'isActive'];
const EVENT_CREATE_FIELDS = ['name', 'date', 'location', 'judgesCount', 'preselectCount', 'codePrefix', 'registrationOpen', 'judgingOpen'];

// Hasta que se generan los resultados oficiales, los ganadores de premios especiales son privados.
function stripUnpublishedWinners(event) {
  if (!event || event.resultsGenerated) return event;
  event.specialAwards = (event.specialAwards || []).map((a) => ({ ...a, winner: undefined, winnerSnapshot: undefined, decidedAt: undefined }));
  return event;
}

eventsRouter.patch('/:eventId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    if (req.body.date !== undefined) {
      const newDate = parseEventDate(req.body.date);
      if (isNaN(newDate)) return res.status(400).json({ message: 'Fecha de evento inválida.' });

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const sameDay = newDate.toDateString() === new Date(event.date).toDateString();
      if (newDate < today && !sameDay) {
        return res.status(400).json({ message: 'La fecha del evento no puede ser anterior a la fecha actual.' });
      }
      req.body.date = newDate;
    }

    if (req.body.endDate !== undefined) {
      const endDate = req.body.endDate ? parseEventDate(req.body.endDate) : null;
      if (req.body.endDate && isNaN(endDate)) {
        return res.status(400).json({ message: 'La fecha de fin del evento no es válida.' });
      }
      const effectiveStart = req.body.date !== undefined ? req.body.date : event.date;
      if (endDate && endDate < new Date(effectiveStart)) {
        return res.status(400).json({ message: 'La fecha de fin no puede ser anterior a la de inicio.' });
      }
      req.body.endDate = endDate;
    }

    for (const field of EVENT_PATCHABLE_FIELDS) {
      if (req.body[field] !== undefined) event[field] = req.body[field];
    }

    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.patch('/:eventId/registration', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event || event.isActive === false) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;
    if (typeof req.body.registrationOpen !== 'boolean') {
      return res.status(400).json({ message: 'Se requiere registrationOpen (boolean).' });
    }

    event.registrationOpen = req.body.registrationOpen;
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId', requireAuth, requireRole('modelist'), requireSystemRole('super_admin'), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (event.isActive === false) return res.status(409).json({ message: 'El evento ya está archivado.' });

    event.isActive = false;
    event.registrationOpen = false;
    event.judgingOpen = false;
    await event.save();

    res.json({ ok: true, message: `Evento "${event.name}" archivado.` });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/disciplines', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    const duplicate = event.disciplines.some(
      (d) => d.name.trim().toLowerCase() === req.body.name?.trim().toLowerCase()
    );
    if (duplicate) return res.status(409).json({ message: `Ya existe una disciplina llamada "${req.body.name}" en este evento.` });

    event.disciplines.push(req.body);
    await event.save();
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId/disciplines/:disciplineId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    const affectedCategoryIds = event.categories
      .filter((c) => String(c.discipline) === String(req.params.disciplineId))
      .map((c) => c._id);

    await Promise.all([
      JudgeAssignment.deleteMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }),
      PreSelection.deleteMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }),
      Score.deleteMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }),
      Entry.updateMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }, { $set: { isFinalist: false, finalistByTie: false, preselectVotes: 0, placement: null } }),
    ]);

    event.categories = event.categories.filter((c) => String(c.discipline) !== String(req.params.disciplineId));
    event.disciplines = event.disciplines.filter((d) => String(d._id) !== String(req.params.disciplineId));
    await event.save();

    res.json({ ok: true, removedCategories: affectedCategoryIds.length });
  } catch (error) {
    next(error);
  }
});

eventsRouter.patch('/:eventId/disciplines/:disciplineId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    const discipline = event.disciplines.id(req.params.disciplineId);
    if (!discipline) return res.status(404).json({ message: 'Disciplina no encontrada.' });

    if (req.body.name && req.body.name.trim().toLowerCase() !== discipline.name.trim().toLowerCase()) {
      const duplicate = event.disciplines.some(
        (d) => String(d._id) !== String(req.params.disciplineId) && d.name.trim().toLowerCase() === req.body.name.trim().toLowerCase()
      );
      if (duplicate) return res.status(409).json({ message: `Ya existe una disciplina llamada "${req.body.name}" en este evento.` });
    }

    if (req.body.name !== undefined) discipline.name = req.body.name.trim();
    if (req.body.description !== undefined) discipline.description = req.body.description;
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (resultsLocked(event, res)) return;
    const disciplineExists = event?.disciplines.some((discipline) => String(discipline._id) === String(req.body.discipline));

    if (!disciplineExists) {
      return res.status(400).json({ message: 'La disciplina de la categoría debe pertenecer a este evento.' });
    }

    const duplicate = event.categories.some(
      (c) => String(c.discipline) === String(req.body.discipline) && c.name.trim().toLowerCase() === req.body.name?.trim().toLowerCase()
    );
    if (duplicate) return res.status(409).json({ message: `Ya existe una categoría llamada "${req.body.name}" en esa disciplina.` });

    event.categorySeq = (event.categorySeq || event.categories.length) + 1;
    event.categories.push({ ...req.body, number: event.categorySeq, allowedScales: sanitizeAllowedScales(req.body.allowedScales) });
    await event.save();
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.patch('/:eventId/categories/:categoryId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    const category = event.categories.id(req.params.categoryId);
    if (!category) return res.status(404).json({ message: 'Categoría no encontrada.' });

    const targetDiscipline = req.body.discipline !== undefined ? req.body.discipline : String(category.discipline);

    if (req.body.name) {
      const newName = req.body.name.trim().toLowerCase();
      const duplicate = event.categories.some(
        (c) => String(c._id) !== String(req.params.categoryId) && String(c.discipline) === String(targetDiscipline) && c.name.trim().toLowerCase() === newName
      );
      if (duplicate) return res.status(409).json({ message: `Ya existe una categoría llamada "${req.body.name}" en esa disciplina.` });
    }

    if (req.body.name !== undefined) category.name = req.body.name.trim();
    if (req.body.description !== undefined) category.description = req.body.description;
    if (req.body.discipline !== undefined) category.discipline = req.body.discipline;
    if (req.body.allowedScales !== undefined) category.allowedScales = sanitizeAllowedScales(req.body.allowedScales);
    if (req.body.scoringWeights !== undefined) category.scoringWeights = req.body.scoringWeights;
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId/categories/:categoryId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    await Promise.all([
      JudgeAssignment.deleteMany({ event: req.params.eventId, category: req.params.categoryId }),
      PreSelection.deleteMany({ event: req.params.eventId, category: req.params.categoryId }),
      Score.deleteMany({ event: req.params.eventId, category: req.params.categoryId }),
      Entry.updateMany({ event: req.params.eventId, category: req.params.categoryId }, { $set: { isFinalist: false, finalistByTie: false, preselectVotes: 0, placement: null } }),
    ]);

    event.categories = event.categories.filter((c) => String(c._id) !== String(req.params.categoryId));
    await event.save();

    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/judges', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    const existing = event.judges.find((j) => String(j.modelist) === String(req.body.modelist));

    let pin;
    if (existing) {
      existing.eligibleDisciplines = req.body.eligibleDisciplines || [];
      pin = existing.pin;
      await event.save();
      return res.json({ event, pin, updated: true });
    }

    pin = String(Math.floor(100000 + Math.random() * 900000));
    const pinHash = await bcrypt.hash(pin, 10);
    event.judges.push({ modelist: req.body.modelist, pin, pinHash, eligibleDisciplines: req.body.eligibleDisciplines || [] });
    await event.save();
    res.status(201).json({ event, pin, updated: false });
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId/judges/:judgeId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;

    const judgeSub = event.judges.id(req.params.judgeId);
    const modelistId = judgeSub?.modelist;

    event.judges = event.judges.filter((j) => String(j._id) !== String(req.params.judgeId));
    await event.save();

    if (modelistId) {
      const affected = await JudgeAssignment.find({ event: event._id, judge: modelistId }).select('category').lean();
      const categoryIds = [...new Set(affected.map((a) => String(a.category)))];

      await Promise.all([
        JudgeAssignment.deleteMany({ event: event._id, judge: modelistId }),
        PreSelection.deleteMany({ event: event._id, judge: modelistId }),
        Score.deleteMany({ event: event._id, judge: modelistId }),
      ]);

      const preselectCount = event.preselectCount ?? 5;
      if (preselectCount > 0) {
        for (const categoryId of categoryIds) {
          await recomputeFinalists(event._id, categoryId, preselectCount);
        }
      }
    }

    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/register-entry', requireAuth, requireRole('modelist'), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event || event.isActive === false || !event.registrationOpen) {
      return res.status(400).json({ message: 'El registro está cerrado para este evento.' });
    }
    if (resultsLocked(event, res)) return;

    const resolved = resolveEntryCategoryScale(event, req.body.category, req.body.scale);
    if (resolved.error) return res.status(400).json({ message: resolved.error });

    const modelist = await Modelist.findById(req.user.modelist);
    if (emailEnabled() && modelist.email && !modelist.emailVerified) {
      return res.status(403).json({ message: 'Verifica tu correo electrónico antes de registrar modelos. Revisa tu bandeja o solicita un nuevo enlace desde tu cuenta.' });
    }
    const seqEvent = await Event.findByIdAndUpdate(
      req.params.eventId,
      { $inc: { entrySeq: 1 } },
      { new: true }
    ).select('entrySeq codePrefix').lean();
    const mc = await modelistCodeFor(req.params.eventId, modelist._id);
    const entry = await Entry.create({
      event: req.params.eventId,
      category: resolved.category._id,
      modelist: modelist._id,
      title: req.body.title,
      scale: resolved.scale || undefined,
      kitManufacturer: req.body.kitManufacturer,
      notes: req.body.notes,
      checkInCode: createPublicCode(),
      entryNumber: seqEvent.entrySeq,
      displayCode: sequentialCode(seqEvent.codePrefix || 'MDL', seqEvent.entrySeq),
      ...mc,
    });

    res.status(201).json({ entry, modelist });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/entries', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const entries = await Entry.find({ event: req.params.eventId }).populate('modelist', 'name phone city state country club').sort('category title');
    res.json(entries);
  } catch (error) {
    next(error);
  }
});

eventsRouter.patch('/:eventId/entries/:entryId/check-in', requireAuth, requireEventAdmin(), async (req, res, next) => {
  try {
    if (resultsLocked(await Event.findById(req.params.eventId), res)) return;
    const checkingIn = req.body.checkedIn !== false;
    const update = checkingIn
      ? { checkedIn: true, checkedInAt: new Date() }
      : { checkedIn: false, checkedInAt: null, isFinalist: false, finalistByTie: false, preselectVotes: 0, placement: null };

    const entry = await Entry.findOneAndUpdate(
      { _id: req.params.entryId, event: req.params.eventId },
      update,
      { new: true }
    );
    res.json(entry);
  } catch (error) {
    next(error);
  }
});

const ENTRY_PATCHABLE_FIELDS = ['title', 'kitManufacturer', 'notes'];

eventsRouter.patch('/:eventId/entries/:entryId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const [event, entry] = await Promise.all([
      Event.findById(req.params.eventId).lean(),
      Entry.findOne({ _id: req.params.entryId, event: req.params.eventId }),
    ]);
    if (!event || !entry) return res.status(404).json({ message: 'Entrada no encontrada.' });
    if (resultsLocked(event, res)) return;

    const resolved = resolveEntryCategoryScale(
      event,
      req.body.category ?? entry.category,
      req.body.scale ?? entry.scale
    );
    if (resolved.error) return res.status(400).json({ message: resolved.error });

    const categoryChanged = String(resolved.category._id) !== String(entry.category);

    for (const field of ENTRY_PATCHABLE_FIELDS) {
      if (req.body[field] !== undefined) entry[field] = req.body[field];
    }
    entry.scale = resolved.scale || undefined;
    if (categoryChanged) entry.category = resolved.category._id;

    if (categoryChanged) {
      entry.isFinalist = false;
      entry.finalistByTie = false;
      entry.preselectVotes = 0;
      entry.placement = null;
      await Promise.all([
        PreSelection.updateMany({ event: req.params.eventId, entries: entry._id }, { $pull: { entries: entry._id } }),
        Score.deleteMany({ event: req.params.eventId, entry: entry._id }),
      ]);
    }

    await entry.save();
    res.json(entry);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/assign-judges', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (resultsLocked(event, res)) return;
    const assignments = await assignJudgesForEvent(req.params.eventId, req.body.judgesPerCategory);
    res.status(201).json(assignments);
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/assignments', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    const disciplinesById = new Map((event?.disciplines || []).map((discipline) => [String(discipline._id), discipline]));
    const categoriesById = new Map((event?.categories || []).map((category) => [String(category._id), { ...category, disciplineDetails: disciplinesById.get(String(category.discipline)) }]));
    const assignments = await JudgeAssignment.find({ event: req.params.eventId }).populate('judge', 'name phone').sort('category').lean();
    res.json(assignments.map((assignment) => ({ ...assignment, categoryDetails: categoriesById.get(String(assignment.category)) })));
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/judging-status', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });

    const preselectCount = event.preselectCount ?? 5;
    const noCut = preselectCount === 0;

    const [assignments, selections, scores, presentEntries] = await Promise.all([
      JudgeAssignment.find({ event: req.params.eventId }).populate('judge', 'name email').lean(),
      PreSelection.find({ event: req.params.eventId }).select('category judge').lean(),
      Score.find({ event: req.params.eventId }).select('category judge').lean(),
      Entry.find({ event: req.params.eventId, checkedIn: true }).select('category isFinalist').lean(),
    ]);

    const preSelSet = new Set(selections.map((s) => `${s.category}:${s.judge}`));
    const scoreCountByCatJudge = new Map();
    for (const s of scores) {
      const k = `${s.category}:${s.judge}`;
      scoreCountByCatJudge.set(k, (scoreCountByCatJudge.get(k) || 0) + 1);
    }
    const presentByCat = new Map();
    const finalistsByCat = new Map();
    for (const e of presentEntries) {
      const k = String(e.category);
      presentByCat.set(k, (presentByCat.get(k) || 0) + 1);
      if (e.isFinalist) finalistsByCat.set(k, (finalistsByCat.get(k) || 0) + 1);
    }
    const assignmentsByCat = new Map();
    for (const a of assignments) {
      const k = String(a.category);
      if (!assignmentsByCat.has(k)) assignmentsByCat.set(k, []);
      assignmentsByCat.get(k).push(a);
    }

    const categories = (event.categories || []).map((cat) => {
      const catId = String(cat._id);
      const present = presentByCat.get(catId) || 0;
      const markedFinalists = finalistsByCat.get(catId) || 0;
      const finalistCount = noCut ? present : (markedFinalists > 0 ? markedFinalists : (present <= preselectCount ? present : 0));
      const catAssignments = assignmentsByCat.get(catId) || [];

      const skipCut = noCut || (present > 0 && present <= preselectCount);
      const judges = catAssignments.map((a) => {
        const jId = String(a.judge?._id || a.judge);
        return {
          judge: a.judge,
          preselected: skipCut || preSelSet.has(`${catId}:${jId}`),
          scored: scoreCountByCatJudge.get(`${catId}:${jId}`) || 0,
          finalized: !!a.scoresSubmittedAt,
        };
      });

      let status = 'sin_modelos';
      if (present > 0) {
        if (catAssignments.length === 0) status = 'sin_jueces';
        else if (!noCut && markedFinalists === 0 && present > preselectCount) status = 'preseleccion';
        else status = judges.every((j) => j.scored >= finalistCount) && finalistCount > 0 ? 'terminada' : 'jueceo';
      }

      return { category: cat, present, finalistCount, status, skipCut, judges };
    });

    res.json({ preselectCount, noCut, categories });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/categories/:categoryId/results', async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (!event?.resultsGenerated) {
      return res.status(404).json({ message: 'Los resultados aún no han sido publicados.' });
    }
    const categoryObj = event?.categories?.find((c) => String(c._id) === req.params.categoryId);
    const preselectCount = event?.preselectCount ?? 5;
    const present = await Entry.countDocuments({ event: req.params.eventId, category: req.params.categoryId, checkedIn: true });
    const skipCut = preselectCount === 0 || (present > 0 && present <= preselectCount);
    const results = await getCategoryResults(req.params.eventId, req.params.categoryId, categoryObj?.scoringWeights, { allCheckedIn: skipCut });
    res.json(results);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/assignments', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (resultsLocked(event, res)) return;
    const hasOwnEntry = await Entry.exists({
      event: req.params.eventId,
      category: req.body.category,
      modelist: req.body.judge,
    });
    if (hasOwnEntry) {
      return res.status(409).json({ message: 'No se puede asignar: el juez tiene un modelo inscrito en esta categoría.' });
    }
    const assignment = await JudgeAssignment.findOneAndUpdate(
      { event: req.params.eventId, category: req.body.category, judge: req.body.judge },
      { event: req.params.eventId, category: req.body.category, judge: req.body.judge },
      { upsert: true, new: true }
    );
    res.status(201).json(assignment);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId/assignments/:assignmentId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (resultsLocked(event, res)) return;
    await JudgeAssignment.findByIdAndDelete(req.params.assignmentId);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

async function recomputeFinalists(eventId, categoryId, preselectCount) {
  const [allAssignments, allSelections] = await Promise.all([
    JudgeAssignment.find({ event: eventId, category: categoryId }).lean(),
    PreSelection.find({ event: eventId, category: categoryId }).lean(),
  ]);

  const assignedJudgeIds = new Set(allAssignments.map((a) => String(a.judge)));
  const validSelections = allSelections.filter((s) => assignedJudgeIds.has(String(s.judge)));
  const allSubmitted = allAssignments.length > 0 && allAssignments.length === validSelections.length;

  if (!allSubmitted) {
    await Entry.updateMany(
      { event: eventId, category: categoryId, isFinalist: true },
      { $set: { isFinalist: false, finalistByTie: false, preselectVotes: 0 } }
    );
    return false;
  }

  const votes = new Map();
  for (const sel of validSelections) {
    for (const entryId of sel.entries) {
      const key = String(entryId);
      votes.set(key, (votes.get(key) || 0) + 1);
    }
  }
  const sortedVotes = Array.from(votes.entries()).sort((a, b) => b[1] - a[1]);
  const cutoff = Math.min(preselectCount, sortedVotes.length);
  const top = sortedVotes.slice(0, cutoff);
  const boundaryVotes = cutoff < sortedVotes.length ? sortedVotes[cutoff - 1]?.[1] : null;
  const tied = boundaryVotes === null ? [] : sortedVotes.slice(cutoff).filter(([, v]) => v === boundaryVotes);

  await Entry.updateMany(
    { event: eventId, category: categoryId },
    { $set: { isFinalist: false, finalistByTie: false, preselectVotes: 0 } }
  );
  await Promise.all([
    ...top.map(([entryId, voteCount]) =>
      Entry.findByIdAndUpdate(entryId, { $set: { isFinalist: true, finalistByTie: false, preselectVotes: voteCount } })
    ),
    ...tied.map(([entryId, voteCount]) =>
      Entry.findByIdAndUpdate(entryId, { $set: { isFinalist: true, finalistByTie: true, preselectVotes: voteCount } })
    ),
  ]);
  return true;
}

eventsRouter.post('/:eventId/categories/:categoryId/preselect', requireAuth, requireRole('judge'), async (req, res, next) => {
  try {
    const judgeId = req.user.modelist;

    const event = await Event.findById(req.params.eventId).lean();
    if (!event || event.isActive === false || event.registrationOpen !== false) {
      return res.status(403).json({ message: 'El jueceo aún no está disponible: el registro de modelos sigue abierto.' });
    }
    if (resultsLocked(event, res)) return;

    const assignment = await JudgeAssignment.findOne({ event: req.params.eventId, category: req.params.categoryId, judge: judgeId });

    if (!assignment) {
      return res.status(403).json({ message: 'El juez no está asignado a esta categoría.' });
    }

    const preselectCount = event.preselectCount ?? 5;
    if (preselectCount === 0) {
      return res.status(400).json({ message: 'Este evento no utiliza corte de preselección: todos los modelos presentes se califican.' });
    }

    const totalEntries = await Entry.countDocuments({ event: req.params.eventId, category: req.params.categoryId, checkedIn: true });
    if (totalEntries <= preselectCount) {
      return res.status(400).json({ message: 'Esta categoría no requiere corte: hay menos modelos presentes que el cupo de finalistas, así que todos avanzan.' });
    }
    const maxSelectable = Math.min(preselectCount, totalEntries);

    if (!Array.isArray(req.body.entries) || req.body.entries.length !== maxSelectable) {
      return res.status(400).json({ message: `Debes seleccionar ${maxSelectable} entrada(s).` });
    }

    const selection = await PreSelection.findOneAndUpdate(
      { event: req.params.eventId, category: req.params.categoryId, judge: judgeId },
      { entries: req.body.entries },
      { new: true, upsert: true }
    );

    const allSubmitted = await recomputeFinalists(req.params.eventId, req.params.categoryId, preselectCount);

    res.json({ selection, allSubmitted });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories/:categoryId/scores', requireAuth, requireRole('judge'), async (req, res, next) => {
  try {
    const judgeId = req.user.modelist;

    const event = await Event.findById(req.params.eventId).lean();
    if (!event || event.isActive === false || event.registrationOpen !== false) {
      return res.status(403).json({ message: 'El jueceo aún no está disponible: el registro de modelos sigue abierto.' });
    }
    if (resultsLocked(event, res)) return;

    const assignment = await JudgeAssignment.findOne({ event: req.params.eventId, category: req.params.categoryId, judge: judgeId });

    if (!assignment) {
      return res.status(403).json({ message: 'El juez no está asignado a esta categoría.' });
    }
    if (assignment.scoresSubmittedAt) {
      return res.status(403).json({ message: 'Tus calificaciones para esta categoría ya están cerradas y no se pueden modificar.' });
    }

    const { entry, basicConstruction, painting, detailing, presentation, comment } = req.body;

    const targetEntry = await Entry.findOne({
      _id: entry,
      event: req.params.eventId,
      category: req.params.categoryId,
      checkedIn: true,
    }).lean();
    if (!targetEntry) {
      return res.status(404).json({ message: 'La entrada no existe o no está presente en esta categoría.' });
    }
    if ((event.preselectCount ?? 5) > 0 && !targetEntry.isFinalist) {
      const presentCount = await Entry.countDocuments({ event: req.params.eventId, category: req.params.categoryId, checkedIn: true });
      if (presentCount > (event.preselectCount ?? 5)) {
        return res.status(400).json({ message: 'La entrada no es finalista. Solo se califican los modelos que pasaron el corte.' });
      }
    }

    const score = await Score.findOneAndUpdate(
      { event: req.params.eventId, category: req.params.categoryId, entry, judge: judgeId },
      { basicConstruction, painting, detailing, presentation, comment },
      { new: true, upsert: true, runValidators: true }
    );

    const categoryObj = event?.categories?.find((c) => String(c._id) === req.params.categoryId);
    const presentTotal = await Entry.countDocuments({ event: req.params.eventId, category: req.params.categoryId, checkedIn: true });
    const skipCut = (event.preselectCount ?? 5) === 0 || (presentTotal > 0 && presentTotal <= (event.preselectCount ?? 5));
    await computePlacements(req.params.eventId, req.params.categoryId, categoryObj?.scoringWeights, { allCheckedIn: skipCut });

    res.json(score);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories/:categoryId/finalize-scores', requireAuth, requireRole('judge'), async (req, res, next) => {
  try {
    const judgeId = req.user.modelist;

    const event = await Event.findById(req.params.eventId).lean();
    if (!event || event.isActive === false || event.registrationOpen !== false) {
      return res.status(403).json({ message: 'El jueceo aún no está disponible: el registro de modelos sigue abierto.' });
    }
    if (resultsLocked(event, res)) return;

    const assignment = await JudgeAssignment.findOne({ event: req.params.eventId, category: req.params.categoryId, judge: judgeId });
    if (!assignment) {
      return res.status(403).json({ message: 'El juez no está asignado a esta categoría.' });
    }
    if (assignment.scoresSubmittedAt) {
      return res.status(409).json({ message: 'Tus calificaciones ya están cerradas para esta categoría.' });
    }

    const preselectCount = event.preselectCount ?? 5;
    const filter = { event: req.params.eventId, category: req.params.categoryId };
    const [finalistCount, present] = await Promise.all([
      Entry.countDocuments({ ...filter, isFinalist: true }),
      Entry.countDocuments({ ...filter, checkedIn: true }),
    ]);
    const scorable = preselectCount === 0 ? present : (finalistCount > 0 ? finalistCount : (present <= preselectCount ? present : 0));

    if (scorable === 0) {
      return res.status(400).json({ message: 'Todavía no hay modelos por calificar en esta categoría.' });
    }

    const scored = await Score.countDocuments({ ...filter, judge: judgeId });
    if (scored < scorable) {
      return res.status(400).json({ message: `Aún te faltan modelos por calificar (${scored}/${scorable}).` });
    }

    assignment.scoresSubmittedAt = new Date();
    await assignment.save();

    res.json({ ok: true, scoresSubmittedAt: assignment.scoresSubmittedAt });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories/:categoryId/scores-lock', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const { action } = req.body;
    const filter = { event: req.params.eventId, category: req.params.categoryId };

    const eventForLock = await Event.findById(req.params.eventId).lean();
    if (resultsLocked(eventForLock, res)) return;

    if (action === 'reopen') {
      await JudgeAssignment.updateMany({ ...filter, scoresSubmittedAt: { $ne: null } }, { $unset: { scoresSubmittedAt: 1 } });
      return res.json({ ok: true, locked: false });
    }

    if (action === 'close') {
      const event = await Event.findById(req.params.eventId).lean();
      const preselectCount = event?.preselectCount ?? 5;
      const [finalistCount, present] = await Promise.all([
        Entry.countDocuments({ ...filter, isFinalist: true }),
        Entry.countDocuments({ ...filter, checkedIn: true }),
      ]);
      const scorable = preselectCount === 0 ? present : (finalistCount > 0 ? finalistCount : (present <= preselectCount ? present : 0));
      if (scorable === 0) {
        return res.status(400).json({ message: 'No hay modelos por calificar en esta categoría.' });
      }

      const assignments = await JudgeAssignment.find(filter).lean();
      const scores = await Score.find(filter).select('judge').lean();
      const scoreCountByJudge = new Map();
      for (const s of scores) {
        const k = String(s.judge);
        scoreCountByJudge.set(k, (scoreCountByJudge.get(k) || 0) + 1);
      }
      const pending = assignments.filter((a) => (scoreCountByJudge.get(String(a.judge)) || 0) < scorable);
      if (pending.length > 0) {
        return res.status(400).json({ message: `No se puede cerrar: ${pending.length} juez${pending.length !== 1 ? 'es' : ''} aún no termina${pending.length === 1 ? '' : 'n'} de calificar.` });
      }

      await JudgeAssignment.updateMany({ ...filter, scoresSubmittedAt: null }, { $set: { scoresSubmittedAt: new Date() } });
      return res.json({ ok: true, locked: true });
    }

    res.status(400).json({ message: 'Acción inválida.' });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/staff-register-entry', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event || event.isActive === false) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }
    if (resultsLocked(event, res)) return;

    if (event.registrationOpen === false) {
      return res.status(400).json({ message: 'El registro está cerrado para este evento. Reábrelo para registrar más modelos.' });
    }

    const { modelistEmail, modelistName, modelistPhone, modelistCity, modelistState, modelistCountry, modelistClub, modelistBirthDate, checkedIn, ...entryFields } = req.body;

    let modelist = modelistEmail ? await Modelist.findOne({ email: modelistEmail.toLowerCase().trim() }) : null;

    if (!modelist) {
      if (!modelistName) {
        return res.status(400).json({ message: 'Se requiere al menos el nombre del modelista.' });
      }
      modelist = await Modelist.create({
        name: modelistName,
        email: modelistEmail?.toLowerCase().trim() || undefined,
        phone: modelistPhone || undefined,
        city: modelistCity || undefined,
        state: modelistState || undefined,
        country: modelistCountry || undefined,
        club: modelistClub || undefined,
        birthDate: modelistBirthDate ? parseDateOnly(modelistBirthDate) : undefined,
      });
    }

    const resolved = resolveEntryCategoryScale(event, entryFields.category, entryFields.scale);
    if (resolved.error) return res.status(400).json({ message: resolved.error });

    const now = new Date();
    const seqEvent = await Event.findByIdAndUpdate(
      req.params.eventId,
      { $inc: { entrySeq: 1 } },
      { new: true }
    ).select('entrySeq codePrefix').lean();
    const mc = await modelistCodeFor(req.params.eventId, modelist._id);
    const entry = await Entry.create({
      event: req.params.eventId,
      category: resolved.category._id,
      modelist: modelist._id,
      title: entryFields.title,
      scale: resolved.scale || undefined,
      kitManufacturer: entryFields.kitManufacturer || undefined,
      notes: entryFields.notes || undefined,
      checkInCode: createPublicCode(),
      entryNumber: seqEvent.entrySeq,
      displayCode: sequentialCode(seqEvent.codePrefix || 'MDL', seqEvent.entrySeq),
      modelistNumber: mc.modelistNumber,
      modelistCode: mc.modelistCode,
      checkedIn: !!checkedIn,
      checkedInAt: checkedIn ? now : undefined,
    });

    res.status(201).json({ entry, modelist });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Ya existe un modelista con ese correo electrónico.' });
    }
    next(error);
  }
});

eventsRouter.post('/:eventId/event-admins', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findByIdAndUpdate(
      req.params.eventId,
      { $addToSet: { eventAdmins: { modelist: req.body.modelist } } },
      { new: true }
    );
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId/event-admins/:modelistId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findByIdAndUpdate(
      req.params.eventId,
      { $pull: { eventAdmins: { modelist: req.params.modelistId } } },
      { new: true }
    );
    res.json(event);
  } catch (error) {
    next(error);
  }
});

function validateAwardScope(event, body) {
  const discIds = new Set((event.disciplines || []).map((d) => String(d._id)));
  const catIds = new Set((event.categories || []).map((c) => String(c._id)));
  const disciplines = (body.disciplines || []).map(String).filter((id) => discIds.has(id));
  const categories = (body.categories || []).map(String).filter((id) => catIds.has(id));
  return { disciplines, categories };
}

// Una vez generados los resultados, las mutaciones de jueceo/premios quedan bloqueadas.

// Número de modelista único por evento (MDL-M001): reusa el del mismo modelista si ya tiene modelos.
async function modelistCodeFor(eventId, modelistId) {
  const existing = await Entry.findOne({ event: eventId, modelist: modelistId })
    .select('modelistNumber modelistCode').sort('entryNumber').lean();
  if (existing?.modelistCode) {
    return { modelistNumber: existing.modelistNumber, modelistCode: existing.modelistCode };
  }
  const seqEvent = await Event.findByIdAndUpdate(
    eventId, { $inc: { modelistSeq: 1 } }, { new: true }
  ).select('modelistSeq codePrefix').lean();
  return {
    modelistNumber: seqEvent.modelistSeq,
    modelistCode: sequentialModelistCode(seqEvent.codePrefix || 'MDL', seqEvent.modelistSeq),
  };
}

function resultsLocked(event, res) {
  if (event?.resultsGenerated) {
    res.status(409).json({ message: 'Los resultados del evento ya fueron generados — los datos de jueceo y premios no se pueden modificar.' });
    return true;
  }
  return false;
}

function awardScopeCategoryIds(event, award) {
  const discIds = new Set((award.disciplines || []).map(String));
  const catIds = new Set((award.categories || []).map(String));
  for (const c of event.categories) {
    if (discIds.has(String(c.discipline))) catIds.add(String(c._id));
  }
  return catIds;
}

eventsRouter.post('/:eventId/special-awards', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (resultsLocked(event, res)) return;
    if (!req.body.name?.trim()) return res.status(400).json({ message: 'El premio necesita un nombre.' });

    const scope = validateAwardScope(event, req.body);
    event.specialAwards.push({
      name: req.body.name.trim(),
      sponsor: req.body.sponsor?.trim(),
      ...scope,
    });
    await event.save();
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.patch('/:eventId/special-awards/:awardId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (resultsLocked(event, res)) return;
    const award = event?.specialAwards.id(req.params.awardId);
    if (!award) return res.status(404).json({ message: 'Premio no encontrado.' });

    if (req.body.name !== undefined) award.name = req.body.name.trim();
    if (req.body.sponsor !== undefined) award.sponsor = req.body.sponsor.trim();
    if (req.body.disciplines !== undefined || req.body.categories !== undefined) {
      const scope = validateAwardScope(event, req.body);
      award.disciplines = scope.disciplines;
      award.categories = scope.categories;
    }
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.delete('/:eventId/special-awards/:awardId', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (resultsLocked(event, res)) return;
    const award = event?.specialAwards.id(req.params.awardId);
    if (!award) return res.status(404).json({ message: 'Premio no encontrado.' });
    award.deleteOne();
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/special-awards/:awardId/winner', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (resultsLocked(event, res)) return;
    const award = event?.specialAwards.id(req.params.awardId);
    if (!award) return res.status(404).json({ message: 'Premio no encontrado.' });

    if (!req.body.entry) {
      award.winner = undefined;
      award.winnerSnapshot = undefined;
      award.decidedAt = undefined;
    } else {
      const entry = await Entry.findOne({ _id: req.body.entry, event: req.params.eventId, checkedIn: true }).populate('modelist', 'name').lean();
      if (!entry) return res.status(404).json({ message: 'La entrada no existe o no está presente en el evento.' });
      award.winner = entry._id;
      award.winnerSnapshot = { checkInCode: entry.displayCode || entry.checkInCode, title: entry.title, modelistName: entry.modelist?.name };
      award.decidedAt = new Date();
    }
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/special-awards/:awardId/candidates', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    const award = (event?.specialAwards || []).find((a) => String(a._id) === req.params.awardId);
    if (!award) return res.status(404).json({ message: 'Premio no encontrado.' });

    const scopeEmpty = (award.disciplines || []).length === 0 && (award.categories || []).length === 0;
    const scopeCatIds = awardScopeCategoryIds(event, award);
    const scopeAll = scopeEmpty || scopeCatIds.size === (event.categories || []).length;
    const includeAll = req.query.all === '1' || scopeAll;

    const entries = await Entry.find({ event: req.params.eventId, checkedIn: true })
      .select('title checkInCode displayCode entryNumber modelistCode scale kitManufacturer category modelist placement preselectVotes')
      .populate('modelist', 'name')
      .lean();

    const weightsByCat = new Map((event.categories || []).map((c) => [String(c._id), c.scoringWeights]));
    const scores = await Score.find({ event: req.params.eventId }).select('entry category basicConstruction painting detailing presentation').lean();
    const totals = new Map();
    for (const s of scores) {
      const key = String(s.entry);
      const cur = totals.get(key) || { total: 0, count: 0 };
      cur.total += weightedScore(s, weightsByCat.get(String(s.category)));
      cur.count += 1;
      totals.set(key, cur);
    }

    const catNameById = new Map((event.categories || []).map((c) => [String(c._id), `${c.number ? `${c.number} · ` : ''}${c.name}`]));
    const candidates = entries
      .map((e) => {
        const agg = totals.get(String(e._id));
        return {
          ...e,
          categoryName: catNameById.get(String(e.category)) || '',
          inScope: scopeEmpty || scopeCatIds.has(String(e.category)),
          weightedAverage: agg && agg.count ? agg.total / agg.count : null,
        };
      })
      .filter((e) => includeAll || e.inScope);

    const byCat = new Map();
    for (const e of candidates) {
      const k = String(e.category);
      if (!byCat.has(k)) byCat.set(k, []);
      byCat.get(k).push(e);
    }
    for (const group of byCat.values()) {
      const scored = group
        .filter((e) => e.weightedAverage != null)
        .sort((a, b) => b.weightedAverage - a.weightedAverage || (b.preselectVotes || 0) - (a.preselectVotes || 0));
      scored.forEach((e, idx) => { e.catRank = idx + 1; });
    }

    candidates.sort((a, b) => {
      if (a.inScope !== b.inScope) return a.inScope ? -1 : 1;
      return (a.catRank ?? a.placement ?? 9999) - (b.catRank ?? b.placement ?? 9999)
        || (b.weightedAverage ?? -1) - (a.weightedAverage ?? -1)
        || (b.preselectVotes || 0) - (a.preselectVotes || 0);
    });

    res.json(candidates);
  } catch (error) {
    next(error);
  }
});

// Papeleta PDF de un solo modelo.
eventsRouter.get('/:eventId/entries/:entryId/papeleta', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const [event, entry] = await Promise.all([
      Event.findById(req.params.eventId).lean(),
      Entry.findOne({ _id: req.params.entryId, event: req.params.eventId }).populate('modelist', 'name').lean(),
    ]);
    if (!event || !entry) return res.status(404).json({ message: 'Entrada no encontrada.' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="papeleta-${entry.displayCode || entry.checkInCode}.pdf"`);
    buildPapeletasPDF(event, [entry], res);
  } catch (error) {
    next(error);
  }
});

// Papeletas PDF de todos los modelos de un concursante.
eventsRouter.get('/:eventId/modelists/:modelistId/papeletas', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const [event, entries] = await Promise.all([
      Event.findById(req.params.eventId).lean(),
      Entry.find({ event: req.params.eventId, modelist: req.params.modelistId }).populate('modelist', 'name').sort('entryNumber').lean(),
    ]);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (!entries.length) return res.status(404).json({ message: 'El modelista no tiene modelos en este evento.' });

    const name = entries[0].modelist?.name?.replace(/[^\wáéíóúñü -]/gi, '') || 'concursante';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="papeletas-${name}.pdf"`);
    buildPapeletasPDF(event, entries, res);
  } catch (error) {
    next(error);
  }
});

// Cierra el evento de forma definitiva y genera los resultados. No hay vuelta atrás.
eventsRouter.post('/:eventId/generate-results', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });
    if (event.resultsGenerated) return res.status(409).json({ message: 'Los resultados ya fueron generados.' });

    const pendingAward = (event.specialAwards || []).find((a) => !a.winnerSnapshot?.checkInCode);
    if (pendingAward) {
      return res.status(400).json({ message: `El premio "${pendingAward.name}" aún no tiene ganador asignado.` });
    }

    const [assignments, presentEntries] = await Promise.all([
      JudgeAssignment.find({ event: req.params.eventId }).select('category judge scoresSubmittedAt').lean(),
      Entry.find({ event: req.params.eventId, checkedIn: true }).select('category').lean(),
    ]);
    const presentCatIds = new Set(presentEntries.map((e) => String(e.category)));

    for (const cat of event.categories) {
      const catId = String(cat._id);
      if (!presentCatIds.has(catId)) continue;
      const catAssignments = assignments.filter((a) => String(a.category) === catId);
      if (!catAssignments.length) {
        return res.status(400).json({ message: `La categoría "${cat.name}" tiene modelos presentes pero no tiene jueces asignados.` });
      }
      if (catAssignments.some((a) => !a.scoresSubmittedAt)) {
        return res.status(400).json({ message: `La categoría "${cat.name}" tiene jueces que aún no cierran sus calificaciones.` });
      }
    }

    event.resultsGenerated = true;
    event.resultsGeneratedAt = new Date();
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

// Datos de resultados del evento: podio por categoría (orden numérico) + premios especiales.
async function buildResultsData(event) {
  const preselectCount = event.preselectCount ?? 5;
  const sortedCats = [...(event.categories || [])].sort((a, b) => (a.number ?? 9999) - (b.number ?? 9999));

  const categories = [];
  for (const cat of sortedCats) {
    const present = await Entry.countDocuments({ event: event._id, category: cat._id, checkedIn: true });
    if (!present) continue;
    const skipCut = preselectCount === 0 || present <= preselectCount;
    const placements = await getCategoryResults(event._id, cat._id, cat.scoringWeights, { allCheckedIn: skipCut });
    const disqualified = await Entry.find({ event: event._id, category: cat._id, disqualified: true })
      .select('title displayCode checkInCode disqualifiedReason modelist').populate('modelist', 'name').lean();
    categories.push({
      category: { _id: cat._id, number: cat.number, name: cat.name },
      present,
      placements: placements.map((r, idx) => ({
        placement: r.placement ?? idx + 1,
        displayCode: r.entry.displayCode || r.entry.checkInCode,
        title: r.entry.title,
        modelist: r.entry.modelist?.name || '—',
        weightedAverage: r.weightedAverage,
        finalistByTie: r.entry.finalistByTie || false,
      })),
      disqualified: disqualified.map((d) => ({
        displayCode: d.displayCode || d.checkInCode,
        title: d.title,
        modelist: d.modelist?.name || '—',
        reason: d.disqualifiedReason || 'Descalificado',
      })),
    });
  }

  const specialAwards = (event.specialAwards || []).map((a) => ({
    _id: a._id,
    name: a.name,
    sponsor: a.sponsor,
    winner: a.winnerSnapshot || null,
  }));

  return { categories, specialAwards };
}

eventsRouter.get('/:eventId/results', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });

    const { categories, specialAwards } = await buildResultsData(event);

    res.json({ resultsGenerated: !!event.resultsGenerated, resultsGeneratedAt: event.resultsGeneratedAt, categories, specialAwards });
  } catch (error) {
    next(error);
  }
});

// PDF del reporte de ganadores.
eventsRouter.get('/:eventId/results.pdf', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });

    const data = await buildResultsData(event);
    data.resultsGeneratedAt = event.resultsGeneratedAt;
    data.partial = !event.resultsGenerated || req.query.partial === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="resultados-${event.codePrefix || 'evento'}.pdf"`);
    buildResultsPDF(event, data, res);
  } catch (error) {
    next(error);
  }
});
