import { Entry } from '../models/Entry.js';
import { Score } from '../models/Score.js';

const DEFAULT_WEIGHTS = { basicConstruction: 1, painting: 1, detailing: 1, presentation: 1 };

function weightedScore(score, weights) {
  const w = weights || DEFAULT_WEIGHTS;
  const total = (w.basicConstruction || 1) + (w.painting || 1) + (w.detailing || 1) + (w.presentation || 1);
  return (
    score.basicConstruction * (w.basicConstruction || 1) +
    score.painting * (w.painting || 1) +
    score.detailing * (w.detailing || 1) +
    score.presentation * (w.presentation || 1)
  ) / total;
}

export async function getCategoryResults(eventId, categoryId, scoringWeights) {
  const finalistEntries = await Entry.find({ event: eventId, category: categoryId, isFinalist: true })
    .select('title scale kitManufacturer checkInCode preselectVotes placement')
    .lean();

  if (!finalistEntries.length) return [];

  const finalistIds = finalistEntries.map((e) => e._id);
  const scores = await Score.find({ event: eventId, category: categoryId, entry: { $in: finalistIds } }).lean();

  const totals = new Map();
  for (const score of scores) {
    const key = String(score.entry);
    const ws = weightedScore(score, scoringWeights);
    const current = totals.get(key) || { total: 0, scoreCount: 0 };
    current.total += ws;
    current.scoreCount += 1;
    totals.set(key, current);
  }

  return finalistEntries
    .map((entry) => {
      const agg = totals.get(String(entry._id)) || { total: 0, scoreCount: 0 };
      return {
        entry,
        preselectVotes: entry.preselectVotes || 0,
        placement: entry.placement,
        weightedAverage: agg.scoreCount ? agg.total / agg.scoreCount : 0,
        scoreCount: agg.scoreCount,
      };
    })
    .sort((a, b) => b.weightedAverage - a.weightedAverage || b.preselectVotes - a.preselectVotes);
}

export async function computePlacements(eventId, categoryId, scoringWeights) {
  const results = await getCategoryResults(eventId, categoryId, scoringWeights);
  const ops = results.map((r, idx) => ({
    updateOne: {
      filter: { _id: r.entry._id },
      update: { $set: { placement: idx + 1 } },
    },
  }));
  if (ops.length) await Entry.bulkWrite(ops);
  return results;
}
