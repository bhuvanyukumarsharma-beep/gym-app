// The welcome flow and the plan wizard (docs/calisthenics SPEC 3, 14.2). Pure. Your answers live in the address, so Back, a
// reload and a trip to the level test keep them.
import { CALI_DEFAULT_DAYS, CALI_DEFAULT_MINUTES, CALI_PLAN_DAYS, CALI_SESSION_MINUTES } from './constants';
import { spreadDays, type Goals, type Templates } from './plan';
import type { Plan, PlanTemplate, TrainingMode } from '@/types';

/** /welcome opens by itself on an empty phone with no training mode, until you finish or skip it (SPEC 3.1). */
export const welcomeNeeded = (s: { trainingMode: TrainingMode | undefined; hasData: boolean; seen: boolean }): boolean => !s.trainingMode && !s.hasData && !s.seen;

export const WELCOME_STEPS = ['hello', 'train', 'kit', 'goal', 'days', 'level', 'plan'] as const;
export type WelcomeStep = (typeof WELCOME_STEPS)[number];
export const isWelcomeStep = (s: string | null): s is WelcomeStep => (WELCOME_STEPS as readonly string[]).includes(s ?? '');

export interface PlanAnswers {
  mode: TrainingMode | null;
  goalId: string | null;
  /** A plan you chose yourself; null lets the goal choose. */
  templateId: string | null;
  days: number;
  minutes: number;
  preferredDays: number[];
  skillPractice: boolean;
  /** Grease the groove on the goal's exercise (SPEC 14.2). */
  gtg: boolean;
}

const MODES: readonly TrainingMode[] = ['gym', 'cali', 'both'];
const oneOf = (v: string | null, allowed: readonly number[], fallback: number): number => (allowed.includes(Number(v)) ? Number(v) : fallback);
/** The goal of a plan you chose yourself, when you have no other. */
export const DEFAULT_GOAL = 'general_strength';

/** The days a plan can have: any for a goal, only the ones it fits for a plan you chose yourself. */
export const dayChoices = (t: Pick<PlanTemplate, 'days'> | undefined): number[] => CALI_PLAN_DAYS.filter((d) => !t || t.days.includes(d));

export function readAnswers(q: URLSearchParams, known: { goals: Goals; templates: Templates }): PlanAnswers {
  const template = known.templates.get(q.get('tpl') ?? '');
  const templateId = template && !template.addon ? template.id : null;
  const goal = known.goals.get(q.get('goal') ?? '') ?? (templateId ? known.goals.get(DEFAULT_GOAL) : undefined);
  const allowed = dayChoices(templateId ? template : undefined);
  const days = oneOf(q.get('days'), allowed, allowed.includes(CALI_DEFAULT_DAYS) ? CALI_DEFAULT_DAYS : allowed[0]);
  const on = q.get('on');
  return {
    mode: MODES.find((m) => m === q.get('mode')) ?? null,
    goalId: goal?.id ?? null,
    templateId,
    days,
    minutes: oneOf(q.get('min'), CALI_SESSION_MINUTES, CALI_DEFAULT_MINUTES),
    preferredDays: on === null ? spreadDays(days) : on.split(',').map(Number).filter((d) => d >= 1 && d <= 7),
    skillPractice: q.get('practice') === '1' && goal?.skillLadder != null,
    gtg: q.get('gtg') === '1' && goal?.gtgExercise != null,
  };
}

export function answersToQuery(a: PlanAnswers): string {
  const q = new URLSearchParams();
  if (a.mode) q.set('mode', a.mode);
  if (a.goalId) q.set('goal', a.goalId);
  if (a.templateId) q.set('tpl', a.templateId);
  q.set('days', String(a.days));
  q.set('min', String(a.minutes));
  q.set('on', a.preferredDays.join(','));
  if (a.skillPractice) q.set('practice', '1');
  if (a.gtg) q.set('gtg', '1');
  return q.toString();
}

/** C11's "Change plan": the wizard at its days step, with the plan's goal and minutes and fewer days. The goal picks the plan. */
export const fewerDaysQuery = (plan: Pick<Plan, 'goalId' | 'minutes' | 'skillPractice'>, days: number): string =>
  `${answersToQuery({ mode: null, goalId: plan.goalId, templateId: null, days, minutes: plan.minutes, preferredDays: spreadDays(days), skillPractice: plan.skillPractice, gtg: false })}&step=2`;

/** "Choose a plan myself": every plan but the skill practice extra; the one beside the gym only in Both. */
export const templateChoices = (templates: readonly PlanTemplate[], mode: TrainingMode): PlanTemplate[] => templates.filter((t) => !t.addon && (!t.forMode || t.forMode === mode));
