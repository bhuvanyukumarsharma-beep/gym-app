// Your own calisthenics exercise (spec 6.5): the extra fields on the custom-exercise form. Pure; built by domain/exercises.ts.
import type { CaliFamily, CaliMeta, Discipline, ExerciseDay, KitItemId } from '@/types';
import type { ExerciseForm } from '@/domain/exercises';
import { CUSTOM_CALI_DIFFICULTY } from './constants';

/** What the calisthenics part of the form edits. `needs` is a checklist: every ticked item is required. */
export interface CaliForm {
  family?: CaliFamily;
  addLoadOk: boolean;
  needs: KitItemId[];
}

const PUSH: readonly CaliFamily[] = ['push_horizontal', 'push_vertical', 'dip', 'skill_planche', 'skill_handstand'];
const PULL: readonly CaliFamily[] = ['pull_vertical', 'pull_horizontal', 'muscle_up', 'skill_front_lever', 'skill_back_lever'];
const LEGS: readonly CaliFamily[] = ['squat', 'hinge', 'hamstring', 'calf', 'conditioning'];

/** The colour day of a family, so your own exercise looks like its neighbours. Core, flag and mobility are core. */
export function familyDay(f: CaliFamily): ExerciseDay {
  if (PUSH.includes(f)) return 'push';
  if (PULL.includes(f)) return 'pull';
  if (LEGS.includes(f)) return 'legs';
  return 'core';
}

/** A new exercise from calisthenics mode: Calisthenics, bodyweight, compound, reps, family still to choose. */
export function blankCaliForm(name = ''): ExerciseForm {
  return {
    name, equipment: 'bodyweight', category: 'compound', measure: 'reps', unilateral: false, apparatus: [],
    primary: [], secondary: [], repMin: 5, repMax: 12, incrementKg: null, jointStress: [], cue: '',
    discipline: 'cali', caliForm: { family: undefined, addLoadOk: false, needs: [] },
  };
}

export const isCaliForm = (f: Pick<ExerciseForm, 'discipline'>): boolean => f.discipline === 'cali' || f.discipline === 'both';

/** The stored calisthenics block. Fields the form does not edit (coaching, difficulty…) are kept from `prev` when editing. */
export function buildCaliMeta(c: CaliForm, prev?: CaliMeta): CaliMeta {
  const family = c.family as CaliFamily;
  return {
    difficulty: CUSTOM_CALI_DIFFICULTY, wristLoad: 'low', gtgOk: false, coaching: [], mistakes: [],
    ...prev,
    family,
    needs: c.needs.filter((i) => i !== 'floor').map((i) => [i]),
    addLoadOk: c.addLoadOk,
    skill: family.startsWith('skill_'),
  };
}

/** The form fields back from a stored block. A needs group with several choices keeps only its first item. */
export function caliFormFrom(discipline: Discipline | undefined, meta: CaliMeta | undefined): Pick<ExerciseForm, 'discipline' | 'caliForm'> {
  if (!meta || !discipline || discipline === 'gym') return {};
  return { discipline, caliForm: { family: meta.family, addLoadOk: meta.addLoadOk, needs: meta.needs.map((g) => g[0]).filter((i) => i !== 'floor') } };
}
