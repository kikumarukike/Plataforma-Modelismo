import { Entry } from '../models/Entry.js';
import { Event } from '../models/Event.js';
import { JudgeAssignment } from '../models/JudgeAssignment.js';
import { Modelist } from '../models/Modelist.js';

export async function assignJudgesForEvent(eventId) {
  const event = await Event.findById(eventId).lean();

  if (!event) {
    throw new Error('Evento no encontrado.');
  }

  await JudgeAssignment.deleteMany({ event: eventId });

  const judgeIds = event.judges.map((judge) => judge.modelist);
  const judges = await Modelist.find({ _id: { $in: judgeIds } }).lean();
  const judgeConfigByModelist = new Map(event.judges.map((judge) => [String(judge.modelist), judge]));
  const entries = await Entry.find({ event: eventId }).lean();
  const checkedInEntries = entries.filter((e) => e.checkedIn);

  const disciplineById = new Map(event.disciplines.map((d) => [String(d._id), d]));

  const entriesPerCategory = new Map();
  for (const category of event.categories) {
    entriesPerCategory.set(
      String(category._id),
      checkedInEntries.filter((e) => String(e.category) === String(category._id)).length
    );
  }

  const modelLoadPerJudge = new Map(judges.map((judge) => [String(judge._id), 0]));
  const assignments = [];

  const sortedCategories = [...event.categories].sort(
    (a, b) => (entriesPerCategory.get(String(b._id)) || 0) - (entriesPerCategory.get(String(a._id)) || 0)
  );

  for (const category of sortedCategories) {
    const categoryEntryCount = entriesPerCategory.get(String(category._id)) || 0;

    const participatingModelists = new Set(
      entries
        .filter((entry) => String(entry.category) === String(category._id) && entry.modelist)
        .map((entry) => String(entry.modelist))
    );

    const eligibleJudges = judges
      .filter((judge) => {
        const config = judgeConfigByModelist.get(String(judge._id));
        return config?.eligibleDisciplines?.some((discipline) => String(discipline) === String(category.discipline));
      })
      .filter((judge) => !participatingModelists.has(String(judge._id)))
      .sort((a, b) => modelLoadPerJudge.get(String(a._id)) - modelLoadPerJudge.get(String(b._id)));

    const discipline = disciplineById.get(String(category.discipline));
    const judgesPerCategory = discipline?.judgesCount ?? 3;
    const selectedJudges = eligibleJudges.slice(0, judgesPerCategory);

    for (const judge of selectedJudges) {
      modelLoadPerJudge.set(String(judge._id), modelLoadPerJudge.get(String(judge._id)) + categoryEntryCount);
      assignments.push({ event: eventId, category: category._id, judge: judge._id });
    }
  }

  if (assignments.length > 0) {
    await JudgeAssignment.insertMany(assignments);
  }

  return assignments;
}
