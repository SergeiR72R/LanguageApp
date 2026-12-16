import { allUnits, getUnit } from '../content';
import { wordQueue, wordsLeftToday } from './words';
import { verbQueue, verbsLeftToday } from './verbs';
import { conjQueue } from './conj';
import { conjugations } from '../content';
import { isHebrew } from './lang';

/** Hebrew: new verbs are learned as conjugation tables (binyanim); German: verbs with prepositions. */
const hasNewVerbs = (s: AppState) => (isHebrew() && conjugations.length ? conjQueue(s, 1).length > 0 : verbQueue(s, 1).length > 0);
import { daysBetween, today } from './date';
import { isLlmConfigured } from './ai/providers';
import { currentUnitId, dueCards, type AppState, type PlanItem } from './store';
import { STEPS, unitSteps, type StepId } from './steps';

/** Next not-done steps of a unit, in the fixed sequence. */
export function pendingSteps(s: Pick<AppState, 'units'>, unitId: string): StepId[] {
  const up = s.units[unitId];
  return unitSteps(getUnit(unitId))
    .map((x) => x.id)
    .filter((id) => !up?.steps[id]?.done);
}

/** More cards are due than the daily review limit — new material should wait. */
export function reviewOverloaded(s: Pick<AppState, 'cards' | 'mistakes' | 'settings'>, d = today()): boolean {
  return dueCards(s, d).length > s.settings.reviewLimit;
}

/**
 * Build today's plan:
 * 1. SRS review (consolidation of everything learned so far) – always first.
 * 2. The next steps of the current unit (amount depends on the daily time budget).
 * 3. Weekly consolidation test across completed units.
 * 4. Error work when the error notebook fills up; free conversation practice when AI is configured.
 */
export function buildPlan(s: AppState): PlanItem[] {
  const d = today();
  const items: PlanItem[] = [];
  if (dueCards(s, d).length > 0 || Object.keys(s.cards).length > 0) items.push({ kind: 'review' });

  // New words and verbs make tomorrow's review longer: when the review queue is already over the daily limit,
  // today's plan works it off first instead of adding more.
  if (!reviewOverloaded(s, d)) {
    if (wordsLeftToday(s) > 0 && wordQueue(s, 1).length > 0) items.push({ kind: 'words' });
    if (verbsLeftToday(s) > 0 && hasNewVerbs(s)) items.push({ kind: 'verbs' });
  }

  const cur = currentUnitId(s);
  if (cur && getUnit(cur)) {
    const budget = s.settings.dailyMinutes - (items.some((i) => i.kind === 'review') ? 10 : 0) - (items.some((i) => i.kind === 'words') ? 10 : 0);
    let used = 0;
    const steps = pendingSteps(s, cur);
    for (const step of steps) {
      const minutes = STEPS.find((x) => x.id === step)!.minutes;
      if (used > 0 && used + minutes > budget) break;
      items.push({ kind: 'step', unitId: cur, step });
      used += minutes;
    }
  }

  const completed = Object.values(s.units).filter((u) => u.completed).length;
  const last = s.consolidations[s.consolidations.length - 1]?.date;
  if (completed >= 1 && (!last || daysBetween(last, d) >= 7)) items.push({ kind: 'consolidation' });

  // exam training once a level is finished (and every 2 weeks after that until all mock exams are done)
  for (const level of ['A1', 'A2', 'B1', 'B2', 'C1'] as const) {
    const lvlUnits = allUnits.filter((u) => u.level === level);
    const finished = lvlUnits.length > 0 && lvlUnits.every((u) => s.units[u.id]?.completed);
    const lastExam = s.examResults.filter((r) => r.examId.startsWith(level.toLowerCase())).map((r) => r.date).sort().pop();
    if (finished && (!lastExam || daysBetween(lastExam, d) >= 14)) {
      items.push({ kind: 'exam', level });
      break;
    }
  }

  const openMistakes = s.mistakes.filter((m) => !m.resolved).length;
  if (isLlmConfigured(s.settings) && openMistakes >= 8) items.push({ kind: 'mistakes' });

  const hasSpeakingStep = items.some((i) => i.kind === 'step' && i.step === 'speaking');
  if (isLlmConfigured(s.settings) && !hasSpeakingStep && s.settings.dailyMinutes >= 40) items.push({ kind: 'conversation' });

  return items;
}

export const planItemKey = (item: PlanItem) => JSON.stringify(item);

/** Is a plan item finished today? Once finished it stays checked for the rest of the day. */
export function isPlanItemDone(s: AppState, item: PlanItem): boolean {
  const d = today();
  if (s.plan?.date === d && s.plan.done?.includes(planItemKey(item))) return true;
  switch (item.kind) {
    case 'review':
      // all due cards done, or today's limit reached (the rest moves to tomorrow)
      // cards answered "again" come back today — they don't keep the day's review open
      return dueCards(s, d).filter((c) => c.srs.last !== d).length === 0 || (s.activity[d]?.reviews ?? 0) >= s.settings.reviewLimit;
    case 'step': {
      const sp = s.units[item.unitId]?.steps[item.step];
      return !!sp?.done;
    }
    case 'consolidation':
      return s.consolidations.some((c) => c.date === d);
    case 'conversation':
      return s.conversations.some((c) => c.date === d);
    case 'mistakes':
      return (s.activity[d]?.drills ?? 0) > 0;
    case 'words':
      return wordsLeftToday(s) === 0 || wordQueue(s, 1).length === 0;
    case 'verbs':
      return verbsLeftToday(s) === 0 || !hasNewVerbs(s);
    case 'exam':
      return s.examResults.some((r) => r.date === d && r.examId.startsWith(item.level.toLowerCase()));
  }
}
