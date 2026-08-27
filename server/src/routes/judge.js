import express from 'express';
import { Entry } from '../models/Entry.js';
import { Event } from '../models/Event.js';
import { JudgeAssignment } from '../models/JudgeAssignment.js';
import { PreSelection } from '../models/PreSelection.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const judgeRouter = express.Router();

judgeRouter.use(requireAuth, requireRole('judge'));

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
      .select('title scale kitManufacturer notes checkInCode')
      .sort('checkInCode')
      .lean();

    res.json(entries);
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/categories/:categoryId/preselection-status', async (req, res, next) => {
  try {
    const [allAssignments, allSelections, finalistsReady] = await Promise.all([
      JudgeAssignment.find({ event: req.user.event, category: req.params.categoryId }).lean(),
      PreSelection.find({ event: req.user.event, category: req.params.categoryId }).lean(),
      Entry.exists({ event: req.user.event, category: req.params.categoryId, isFinalist: true }),
    ]);

    const submittedJudgeIds = new Set(allSelections.map((s) => String(s.judge)));
    const alreadySubmitted = submittedJudgeIds.has(String(req.user.modelist));
    const totalJudges = allAssignments.length;
    const submittedCount = submittedJudgeIds.size;

    res.json({ alreadySubmitted, submittedCount, totalJudges, pendingCount: totalJudges - submittedCount, finalistsReady: !!finalistsReady });
  } catch (error) {
    next(error);
  }
});

judgeRouter.get('/categories/:categoryId/finalists', async (req, res, next) => {
  try {
    const finalists = await Entry.find({ event: req.user.event, category: req.params.categoryId, isFinalist: true })
      .select('title scale kitManufacturer notes checkInCode preselectVotes placement')
      .sort({ preselectVotes: -1 })
      .lean();

    res.json(finalists);
  } catch (error) {
    next(error);
  }
});
