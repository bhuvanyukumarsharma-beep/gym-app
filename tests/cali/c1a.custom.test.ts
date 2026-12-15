// C1a: your own calisthenics exercise (spec 6.5) through the same form, validation and builder as gym exercises.
import { describe, expect, it } from 'vitest';
import { blankCaliForm, familyDay } from '@/domain/cali/custom';
import { CUSTOM_CALI_DIFFICULTY } from '@/domain/cali/constants';
import { isAvailable } from '@/domain/cali/kit';
import { buildCustomExercise, formFromExercise, isGymExercise, validateCustomExercise, type ExerciseForm } from '@/domain/exercises';

const NOW = '2026-12-16T10:00:00';
const base = (p: Partial<ExerciseForm> = {}): ExerciseForm => ({
  ...blankCaliForm('Ring row to tuck'),
  primary: ['lats'],
  ...p,
});

describe('family to day', () => {
  it('maps every family to a colour day', () => {
    expect(familyDay('push_horizontal')).toBe('push');
    expect(familyDay('dip')).toBe('push');
    expect(familyDay('skill_planche')).toBe('push');
    expect(familyDay('pull_vertical')).toBe('pull');
    expect(familyDay('skill_front_lever')).toBe('pull');
    expect(familyDay('muscle_up')).toBe('pull');
    expect(familyDay('hinge')).toBe('legs');
    expect(familyDay('calf')).toBe('legs');
    expect(familyDay('core_compression')).toBe('core');
    expect(familyDay('skill_flag')).toBe('core');
    expect(familyDay('conditioning')).toBe('legs');
    expect(familyDay('mobility')).toBe('core');
  });
});

describe('the calisthenics form', () => {
  it('starts as Calisthenics, bodyweight, reps, with no family chosen', () => {
    const f = blankCaliForm('Wall walk');
    expect(f).toMatchObject({ name: 'Wall walk', discipline: 'cali', equipment: 'bodyweight', measure: 'reps', category: 'compound' });
    expect(f.caliForm).toEqual({ family: undefined, addLoadOk: false, needs: [] });
  });

  it('asks for a family, and the day comes from it', () => {
    expect(validateCustomExercise(base(), [])).toEqual({ family: 'Choose a family.' });
    const ok = base({ caliForm: { family: 'pull_horizontal', addLoadOk: false, needs: ['rings'] } });
    expect(validateCustomExercise(ok, [])).toEqual({});
  });

  it('still checks the name, muscles and reps', () => {
    const f = base({ name: ' ', primary: [], caliForm: { family: 'squat', addLoadOk: false, needs: [] } });
    expect(Object.keys(validateCustomExercise(f, [])).sort()).toEqual(['name', 'primary']);
    expect(validateCustomExercise(base({ name: 'Push-ups', caliForm: { family: 'squat', addLoadOk: false, needs: [] } }), ['Push-ups']).name).toBe('You already have an exercise called "Push-ups".');
  });

  it('builds a calisthenics exercise: each ticked item is required, the floor is implied', () => {
    const f = base({ measure: 'time_s', unilateral: true, caliForm: { family: 'pull_horizontal', addLoadOk: true, needs: ['floor', 'rings', 'bands'] } });
    const ex = buildCustomExercise(f, 'custom_ring_row_abcd', NOW);
    expect(ex).toMatchObject({ day: 'pull', equipment: 'bodyweight', loadType: 'bodyweight', measure: 'time_s', unilateral: true, discipline: 'cali', incrementKg: null });
    expect(ex.cali).toEqual({
      family: 'pull_horizontal', difficulty: CUSTOM_CALI_DIFFICULTY, needs: [['rings'], ['bands']], wristLoad: 'low',
      addLoadOk: true, gtgOk: false, skill: false, coaching: [], mistakes: [],
    });
    expect(isGymExercise(ex)).toBe(false);
    expect(isAvailable(ex, { items: ['rings'] })).toBe(false);
    expect(isAvailable(ex, { items: ['rings', 'bands'] })).toBe(true);
  });

  it('a skill family is a skill; Both keeps it in the gym lists too', () => {
    const ex = buildCustomExercise(base({ discipline: 'both', caliForm: { family: 'skill_handstand', addLoadOk: false, needs: ['wall'] } }), 'id', NOW);
    expect(ex.cali?.skill).toBe(true);
    expect(ex.day).toBe('push');
    expect(isGymExercise(ex)).toBe(true);
  });

  it('round-trips through the edit form, keeping anything the form does not edit', () => {
    const ex = buildCustomExercise(base({ caliForm: { family: 'dip', addLoadOk: true, needs: ['dip_bars'] } }), 'id', NOW);
    const edited = { ...ex, cali: { ...ex.cali!, coaching: ['Shoulders down'], difficulty: 6 } };
    const f = formFromExercise(edited);
    expect(f.discipline).toBe('cali');
    expect(f.caliForm).toEqual({ family: 'dip', addLoadOk: true, needs: ['dip_bars'] });
    const again = buildCustomExercise(f, 'id', NOW, edited);
    expect(again.cali).toMatchObject({ coaching: ['Shoulders down'], difficulty: 6, family: 'dip' });
  });

  it('a gym form is built exactly as before: no discipline, no calisthenics block', () => {
    const gym: ExerciseForm = {
      name: 'Cable fly', day: 'push', equipment: 'cable', category: 'isolation', measure: 'reps', unilateral: false, apparatus: ['cable_station'],
      primary: ['chest_upper'], secondary: [], repMin: 10, repMax: 15, incrementKg: 2.5, jointStress: [], cue: '',
    };
    const ex = buildCustomExercise(gym, 'id', NOW);
    expect('discipline' in ex).toBe(false);
    expect('cali' in ex).toBe(false);
    expect(formFromExercise(ex).caliForm).toBeUndefined();
    expect(validateCustomExercise(gym, [])).toEqual({});
  });
});
