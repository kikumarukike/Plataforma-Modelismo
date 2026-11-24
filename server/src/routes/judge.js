import express from 'express';
import { Entry } from '../models/Entry.js';
import { Event } from '../models/Event.js';
import { JudgeAssignment } from '../models/JudgeAssignment.js';
import { PreSelection } from '../models/PreSelection.js';
import { Score } from '../models/Score.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const judgeRouter = express.Router();

judgeRouter.use(requireAuth, requireRole('judge'), async (req, res, next) => {
  try {
    const event = await Event.findById(req.user.event).lean();
    if (!event || event.isActive === false) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }
    if (event.registrationOpen !== false) {
      return res.status(403).json({ message: 'El registro de modelos aún está abierto. El jueceo estará disponible cuando se cierre la mesa de registro.' });
    }
    next();
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/assignments', async (req, res, next) => {
  try {
    const event = await Event.findById(req.user.event).lean();
    const assignments = await JudgeAssignment.find({ event: req.user.event, judge: req.user.modelist }).lean();
    const disciplinesById = new Map(event.disciplines.map((discipline) => [String(discipline._id), discipline]));
    const categoriesById = new Map(event.categories.map((category) => [String(category._id), { ...category, disciplineDetails: disciplinesById.get(String(category.discipline)) }]));

    res.json(assignments.map((assignment) => ({ ...assignment, categoryDetails: categoriesById.get(String(assignment.category)) })));
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/categories/:categoryId/entries', async (req, res, next) => {
  try {
    const assignment = await JudgeAssignment.findOne({ event: req.user.event, category: req.params.categoryId, judge: req.user.modelist });

    if (!assignment) {
      return res.status(403).json({ message: 'El juez no está asignado a esta categoría.' });
    }

    const entries = await Entry.find({ event: req.user.event, category: req.params.categoryId, checkedIn: true })
      .select('title scale kitManufacturer notes checkInCode displayCode entryNumber')
      .sort('entryNumber')
      .lean();

    res.json(entries);
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/categories/:categoryId/preselection-status', async (req, res, next) => {
  try {
    const event = await Event.findById(req.user.event).lean();
    const preselectCount = event?.preselectCount ?? 5;
    const noCut = preselectCount === 0;

    const [allAssignments, allSelections, finalistsReady, present, myAssignment] = await Promise.all([
      JudgeAssignment.find({ event: req.user.event, category: req.params.categoryId }).lean(),
      PreSelection.find({ event: req.user.event, category: req.params.categoryId }).lean(),
      noCut ? Promise.resolve(true) : Entry.exists({ event: req.user.event, category: req.params.categoryId, isFinalist: true }),
      Entry.countDocuments({ event: req.user.event, category: req.params.categoryId, checkedIn: true }),
      JudgeAssignment.findOne({ event: req.user.event, category: req.params.categoryId, judge: req.user.modelist }).lean(),
    ]);

    const skipCut = noCut || (present > 0 && present <= preselectCount);

    const submittedJudgeIds = new Set(allSelections.map((s) => String(s.judge)));
    const alreadySubmitted = submittedJudgeIds.has(String(req.user.modelist));
    const totalJudges = allAssignments.length;
    const submittedCount = submittedJudgeIds.size;

    res.json({ alreadySubmitted, submittedCount, totalJudges, pendingCount: totalJudges - submittedCount, finalistsReady: skipCut || !!finalistsReady, preselectCount, noCut, skipCut, present, scoresSubmitted: !!myAssignment?.scoresSubmittedAt });
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/categories/:categoryId/scores', async (req, res, next) => {
  try {
    const scores = await Score.find({ event: req.user.event, category: req.params.categoryId, judge: req.user.modelist })
      .select('entry basicConstruction painting detailing presentation comment')
      .lean();
    res.json(scores);
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/categories/:categoryId/finalists', async (req, res, next) => {
  try {
    const event = await Event.findById(req.user.event).lean();
    const preselectCount = event?.preselectCount ?? 5;
    const filter = { event: req.user.event, category: req.params.categoryId };

    const [finalistCount, present] = await Promise.all([
      Entry.countDocuments({ ...filter, isFinalist: true }),
      Entry.countDocuments({ ...filter, checkedIn: true }),
    ]);
    const useAllPresent = preselectCount === 0 || (finalistCount === 0 && present <= preselectCount);

    const finalists = await Entry.find(useAllPresent ? { ...filter, checkedIn: true } : { ...filter, isFinalist: true })
      .select('title scale kitManufacturer notes checkInCode displayCode entryNumber preselectVotes placement finalistByTie')
      .sort({ preselectVotes: -1, entryNumber: 1 })
      .lean();

    res.json(finalists);
  } catch (error) {
    next(error);
  }
});
