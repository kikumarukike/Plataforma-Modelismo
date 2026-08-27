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
import { getCategoryResults, computePlacements } from '../services/results.js';
import { createPublicCode } from '../utils/tokens.js';

export const eventsRouter = express.Router();

eventsRouter.get('/', async (req, res, next) => {
  try {
    const filter = {};
    let sort = '-date';
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) {
        const from = new Date(req.query.from);
        if (!isNaN(from)) { filter.date.$gte = from; sort = 'date'; }
      }
      if (req.query.to) {
        const to = new Date(req.query.to);
        if (!isNaN(to)) { filter.date.$lte = to; sort = 'date'; }
      }
      if (!Object.keys(filter.date).length) delete filter.date;
    }
    const events = await Event.find(filter).sort(sort);
    res.json(events);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/', requireAuth, requireRole('modelist'), requireSystemRole('admin'), async (req, res, next) => {
  try {
    const event = await Event.create(req.body);
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId', async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId).populate('judges.modelist', 'name email phone');
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/disciplines', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) return res.status(404).json({ message: 'Evento no encontrado.' });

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

    const affectedCategoryIds = event.categories
      .filter((c) => String(c.discipline) === String(req.params.disciplineId))
      .map((c) => c._id);

    await Promise.all([
      JudgeAssignment.deleteMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }),
      PreSelection.deleteMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }),
      Score.deleteMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }),
      Entry.updateMany({ event: req.params.eventId, category: { $in: affectedCategoryIds } }, { $set: { isFinalist: false, preselectVotes: 0, placement: null } }),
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
    if (req.body.judgesCount !== undefined) discipline.judgesCount = Number(req.body.judgesCount);
    if (req.body.scoringWeights !== undefined) discipline.scoringWeights = req.body.scoringWeights;
    await event.save();
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    const disciplineExists = event?.disciplines.some((discipline) => String(discipline._id) === String(req.body.discipline));

    if (!disciplineExists) {
      return res.status(400).json({ message: 'La disciplina de la categoría debe pertenecer a este evento.' });
    }

    const duplicate = event.categories.some(
      (c) => String(c.discipline) === String(req.body.discipline) && c.name.trim().toLowerCase() === req.body.name?.trim().toLowerCase()
    );
    if (duplicate) return res.status(409).json({ message: `Ya existe una categoría llamada "${req.body.name}" en esa disciplina.` });

    event.categories.push(req.body);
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

    await Promise.all([
      JudgeAssignment.deleteMany({ event: req.params.eventId, category: req.params.categoryId }),
      PreSelection.deleteMany({ event: req.params.eventId, category: req.params.categoryId }),
      Score.deleteMany({ event: req.params.eventId, category: req.params.categoryId }),
      Entry.updateMany({ event: req.params.eventId, category: req.params.categoryId }, { $set: { isFinalist: false, preselectVotes: 0, placement: null } }),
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
    const event = await Event.findByIdAndUpdate(
      req.params.eventId,
      { $pull: { judges: { _id: req.params.judgeId } } },
      { new: true }
    );
    res.json(event);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/register-entry', requireAuth, requireRole('modelist'), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event?.registrationOpen) {
      return res.status(400).json({ message: 'El registro está cerrado para este evento.' });
    }

    const modelist = await Modelist.findById(req.user.modelist);
    const entry = await Entry.create({
      event: req.params.eventId,
      category: req.body.category,
      modelist: modelist._id,
      title: req.body.title,
      scale: req.body.scale,
      kitManufacturer: req.body.kitManufacturer,
      notes: req.body.notes,
      checkInCode: createPublicCode(),
    });

    res.status(201).json({ entry, modelist });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/entries', async (req, res, next) => {
  try {
    const entries = await Entry.find({ event: req.params.eventId }).populate('modelist', 'name phone city state country club').sort('category title');
    res.json(entries);
  } catch (error) {
    next(error);
  }
});

eventsRouter.patch('/:eventId/entries/:entryId/check-in', requireAuth, requireEventAdmin(), async (req, res, next) => {
  try {
    const entry = await Entry.findOneAndUpdate(
      { _id: req.params.entryId, event: req.params.eventId },
      { checkedIn: true, checkedInAt: new Date() },
      { new: true }
    );
    res.json(entry);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/assign-judges', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const assignments = await assignJudgesForEvent(req.params.eventId, req.body.judgesPerCategory || 3);
    res.status(201).json(assignments);
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:eventId/assignments', async (req, res, next) => {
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

eventsRouter.get('/:eventId/categories/:categoryId/results', async (req, res, next) => {
  try {
    const results = await getCategoryResults(req.params.eventId, req.params.categoryId);
    res.json(results);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/assignments', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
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
    await JudgeAssignment.findByIdAndDelete(req.params.assignmentId);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories/:categoryId/preselect', requireAuth, requireRole('judge'), async (req, res, next) => {
  try {
    const judgeId = req.user.modelist;

    const assignment = await JudgeAssignment.findOne({ event: req.params.eventId, category: req.params.categoryId, judge: judgeId });

    if (!assignment) {
      return res.status(403).json({ message: 'El juez no está asignado a esta categoría.' });
    }

    const totalEntries = await Entry.countDocuments({ event: req.params.eventId, category: req.params.categoryId, checkedIn: true });
    const maxSelectable = Math.min(5, totalEntries);

    if (!Array.isArray(req.body.entries) || req.body.entries.length !== maxSelectable) {
      return res.status(400).json({ message: `Debes seleccionar ${maxSelectable} entrada(s).` });
    }

    const selection = await PreSelection.findOneAndUpdate(
      { event: req.params.eventId, category: req.params.categoryId, judge: judgeId },
      { entries: req.body.entries },
      { new: true, upsert: true }
    );

    const [allAssignments, allSelections] = await Promise.all([
      JudgeAssignment.find({ event: req.params.eventId, category: req.params.categoryId }).lean(),
      PreSelection.find({ event: req.params.eventId, category: req.params.categoryId }).lean(),
    ]);

    const allSubmitted = allAssignments.length > 0 && allAssignments.length === allSelections.length;

    if (allSubmitted) {
      const votes = new Map();
      for (const sel of allSelections) {
        for (const entryId of sel.entries) {
          const key = String(entryId);
          votes.set(key, (votes.get(key) || 0) + 1);
        }
      }
      const top = Array.from(votes.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const topIds = new Set(top.map(([id]) => id));

      await Entry.updateMany(
        { event: req.params.eventId, category: req.params.categoryId },
        { $set: { isFinalist: false, preselectVotes: 0 } }
      );
      await Promise.all(top.map(([entryId, voteCount]) =>
        Entry.findByIdAndUpdate(entryId, { $set: { isFinalist: true, preselectVotes: voteCount } })
      ));
    }

    res.json({ selection, allSubmitted });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/categories/:categoryId/scores', requireAuth, requireRole('judge'), async (req, res, next) => {
  try {
    const judgeId = req.user.modelist;
    const assignment = await JudgeAssignment.findOne({ event: req.params.eventId, category: req.params.categoryId, judge: judgeId });

    if (!assignment) {
      return res.status(403).json({ message: 'El juez no está asignado a esta categoría.' });
    }

    const { entry, basicConstruction, painting, detailing, presentation } = req.body;
    const score = await Score.findOneAndUpdate(
      { event: req.params.eventId, category: req.params.categoryId, entry, judge: judgeId },
      { basicConstruction, painting, detailing, presentation },
      { new: true, upsert: true, runValidators: true }
    );

    const event = await Event.findById(req.params.eventId).lean();
    const categoryObj = event?.categories?.find((c) => String(c._id) === req.params.categoryId);
    const discipline = event?.disciplines?.find((d) => String(d._id) === String(categoryObj?.discipline));
    await computePlacements(req.params.eventId, req.params.categoryId, discipline?.scoringWeights);

    res.json(score);
  } catch (error) {
    next(error);
  }
});

eventsRouter.post('/:eventId/staff-register-entry', requireAuth, requireRole('modelist'), requireEventAdmin(), async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }

    const { modelistEmail, modelistName, modelistPhone, modelistCity, modelistState, modelistCountry, modelistClub, checkedIn, ...entryFields } = req.body;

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
      });
    }

    const now = new Date();
    const entry = await Entry.create({
      event: req.params.eventId,
      category: entryFields.category,
      modelist: modelist._id,
      title: entryFields.title,
      scale: entryFields.scale || undefined,
      kitManufacturer: entryFields.kitManufacturer || undefined,
      notes: entryFields.notes || undefined,
      checkInCode: createPublicCode(),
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

eventsRouter.post('/:eventId/event-admins', requireAuth, requireRole('modelist'), requireSystemRole('admin'), async (req, res, next) => {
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

eventsRouter.delete('/:eventId/event-admins/:modelistId', requireAuth, requireRole('modelist'), requireSystemRole('admin'), async (req, res, next) => {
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
