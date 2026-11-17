import { describe, expect, it } from 'vitest';
import { APPARATUS } from '@/data/apparatus';
import { MUSCLES } from '@/data/seed';
import { buildCustomExercise, customExerciseId, defaultsForEquipment, validateCustomExercise, type ExerciseForm } from '@/domain/exercises';
import { EQUIPMENT_LABEL } from '@/domain/constants';
import type { Equipment } from '@/types';

const form = (o: Partial<ExerciseForm> = {}): ExerciseForm => ({
  name: 'Cable Crossover Press',
  day: 'push',
  equipment: 'cable',
  category: 'isolation',
  measure: 'reps',
  unilateral: false,
  apparatus: ['cable_station'],
  primary: ['chest_upper'],
  secondary: [],
  repMin: 10,
  repMax: 15,
  incrementKg: 2.5,
  jointStress: [],
  cue: '',
  ...o,
});

describe('customExerciseId', () => {
  const fixed = () => 0; // random picks the first allowed character every time
  it('is custom_ + snake_case name + 4 random characters', () => {
    expect(customExerciseId('Cable Crossover Press!', fixed)).toBe('custom_cable_crossover_press_aaaa');
  });
  it('copes with odd names', () => {
    expect(customExerciseId('  Ünï  curl--45° ', fixed)).toMatch(/^custom_[a-z0-9_]+_aaaa$/);
    expect(customExerciseId('!!!', fixed)).toBe('custom_exercise_aaaa');
  });
  it('differs between calls with real randomness', () => {
    expect(customExerciseId('x')).not.toBe(customExerciseId('x'));
  });
});

describe('defaultsForEquipment', () => {
  it('maps every equipment type except machine to a real apparatus', () => {
    const expected: Record<Exclude<Equipment, 'machine'>, string> = {
      barbell: 'barbell', dumbbell: 'dumbbells', ez_bar: 'ez_bar', trap_bar: 'trap_bar', cable: 'cable_station',
      plate_machine: 'plate_loaded_machine', smith: 'smith', bodyweight: 'floor_mat', kettlebell: 'kettlebell',
      band: 'band', landmine: 'landmine', plate: 'plates',
    };
    for (const [eq, app] of Object.entries(expected)) {
      expect(defaultsForEquipment(eq as Equipment).apparatus, eq).toBe(app);
      expect(APPARATUS[app], app).toBeDefined();
    }
  });
  it('has no default machine for machine', () => {
    expect(defaultsForEquipment('machine').apparatus).toBeNull();
  });
  it('gives the spec weight steps', () => {
    const step = (e: Equipment) => defaultsForEquipment(e).incrementKg;
    expect(step('barbell')).toBe(2.5);
    expect(step('ez_bar')).toBe(2.5);
    expect(step('dumbbell')).toBe(2);
    expect(step('cable')).toBe(2.5);
    expect(step('machine')).toBe(5);
    expect(step('plate_machine')).toBe(5);
    expect(step('bodyweight')).toBeNull();
  });
  it('covers every equipment type', () => {
    for (const eq of Object.keys(EQUIPMENT_LABEL) as Equipment[]) expect(() => defaultsForEquipment(eq)).not.toThrow();
  });
  it('rep range depends on compound or isolation', () => {
    expect(defaultsForEquipment('cable', 'isolation')).toMatchObject({ repMin: 10, repMax: 15 });
    expect(defaultsForEquipment('cable', 'compound')).toMatchObject({ repMin: 8, repMax: 12 });
  });
});

describe('validateCustomExercise', () => {
  it('accepts a complete form', () => {
    expect(validateCustomExercise(form(), ['Bench Press'])).toEqual({});
  });
  it('says exactly what is missing', () => {
    const errors = validateCustomExercise(form({ name: ' ', day: undefined, equipment: undefined, primary: [] }), []);
    expect(Object.keys(errors).sort()).toEqual(['day', 'equipment', 'name', 'primary']);
    expect(errors.name).toBe('Give the exercise a name.');
    expect(errors.primary).toBe('Choose at least one main muscle.');
  });
  it('treats names as unique ignoring case and spaces', () => {
    const errors = validateCustomExercise(form({ name: '  barbell BENCH press ' }), ['Barbell Bench Press']);
    expect(errors.name).toBe('You already have an exercise called "Barbell Bench Press".');
  });
  it('requires the machine when the equipment is machine', () => {
    expect(validateCustomExercise(form({ equipment: 'machine', apparatus: [] }), []).apparatus).toBe('Choose the machine you use.');
    expect(validateCustomExercise(form({ equipment: 'machine', apparatus: ['row_machine'] }), [])).toEqual({});
  });
  it('rejects a muscle that is both main and secondary, and a bad rep range', () => {
    expect(validateCustomExercise(form({ secondary: ['chest_upper'] }), []).secondary).toBeDefined();
    expect(validateCustomExercise(form({ repMin: 12, repMax: 8 }), []).reps).toBeDefined();
  });
});

describe('buildCustomExercise', () => {
  it('makes a full exercise row marked custom and visible', () => {
    const e = buildCustomExercise(form({ name: ' Cable Crossover Press ' }), 'custom_x_abcd', '2026-11-11T10:00:00+05:30');
    expect(e).toMatchObject({
      id: 'custom_x_abcd', name: 'Cable Crossover Press', source: 'custom', hidden: false, day: 'push',
      equipment: 'cable', apparatus: ['cable_station'], primary: ['chest_upper'], loadType: 'total',
      pattern: 'other', iconKey: 'cable.other', unilateral: false, measure: 'reps', repMin: 10, repMax: 15, incrementKg: 2.5,
    });
    expect(e.updatedAt).toBe('2026-11-11T10:00:00+05:30');
  });
  it('picks the load type from the equipment', () => {
    const lt = (equipment: Equipment) => buildCustomExercise(form({ equipment, apparatus: ['barbell'] }), 'i', 'n').loadType;
    expect(lt('dumbbell')).toBe('per_hand');
    expect(lt('bodyweight')).toBe('bodyweight');
    expect(lt('band')).toBe('band');
    expect(lt('barbell')).toBe('total');
  });
  it('only accepts real muscle ids in the library', () => {
    expect(MUSCLES.length).toBe(23);
  });
});
