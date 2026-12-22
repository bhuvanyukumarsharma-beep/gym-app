import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MachinePicker } from '@/components/MachinePicker';
import { MuscleSelect } from '@/components/bodymap/MuscleSelect';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { PatternPicker } from '@/components/movement/PatternPicker';
import { SEED } from '@/data/seed';
import { KIT, KIT_BY_ID, LADDER_BY_ID } from '@/data/caliSeed';
import { blankCaliForm, familyDay, isCaliForm, type CaliForm } from '@/domain/cali/custom';
import { insertedAt } from '@/domain/cali/ladderView';
import { useLadderEdits } from '@/data/caliHooks';
import { LadderPlacePicker, type LadderPlace } from '@/components/cali/LadderPlacePicker';
import { FAMILY_LABEL, FAMILY_ORDER } from '@/domain/cali/picker';
import { Toggle } from '@/components/ui/Toggle';
import { DAY_LABEL, EQUIPMENT_LABEL } from '@/domain/constants';
import { defaultsForEquipment, formFromExercise, validateCustomExercise, type ExerciseForm } from '@/domain/exercises';
import type { Discipline, Equipment, Exercise, ExerciseDay, Measure } from '@/types';

const DAY_CHOICES: ExerciseDay[] = ['push', 'pull', 'legs', 'core'];
const MEASURES: { id: Measure; label: string }[] = [{ id: 'reps', label: 'Reps' }, { id: 'time_s', label: 'Time' }, { id: 'distance_m', label: 'Distance' }];
const DISCIPLINES: { id: Discipline; label: string }[] = [{ id: 'cali', label: 'Calisthenics' }, { id: 'both', label: 'Both' }, { id: 'gym', label: 'Gym only' }];
const NEED_CHOICES = KIT.filter((k) => k.id !== 'floor');

const blank = (day?: ExerciseDay, name = ''): ExerciseForm => ({
  name, day, equipment: undefined, category: 'isolation', measure: 'reps', unilateral: false, apparatus: [],
  primary: [], secondary: [], repMin: 10, repMax: 15, incrementKg: null, jointStress: [], cue: '',
});

/** Create ("/exercise/new") or edit ("/exercise/:id/edit") one of your own exercises. */
export function ExerciseFormScreen() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const nav = useNavigate();
  const { all, ready } = useExercises();
  const editing = id ? all.find((e) => e.id === id) : undefined;

  const [form, setForm] = useState<ExerciseForm>(() => {
    if (search.get('mode') === 'cali') return blankCaliForm(search.get('name') ?? '');
    const d = search.get('day');
    return blank(DAY_CHOICES.includes(d as ExerciseDay) ? (d as ExerciseDay) : undefined, search.get('name') ?? '');
  });
  const [loadedId, setLoadedId] = useState<string | undefined>();
  const [submitted, setSubmitted] = useState(false);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // "Put it on a ladder" (C2): undefined until your edits have loaded for an exercise being edited.
  const edits = useLadderEdits();
  const [place, setPlace] = useState<LadderPlace | null | undefined>(id ? undefined : null);
  const savedPlace = place === undefined ? (id ? insertedAt(edits, id) : null) : place;

  useEffect(() => {
    if (editing && editing.source === 'custom' && loadedId !== editing.id) {
      setForm(formFromExercise(editing));
      setLoadedId(editing.id);
    }
  }, [editing, loadedId]);

  const patch = (p: Partial<ExerciseForm>) => setForm((f) => ({ ...f, ...p }));
  // Calisthenics fields (spec 6.5) appear when the form was opened from calisthenics or edits a calisthenics exercise.
  const [caliFields] = useState(() => search.get('mode') === 'cali');
  const showCali = caliFields || !!form.caliForm;
  const isCali = isCaliForm(form);
  const cf: CaliForm = form.caliForm ?? { family: undefined, addLoadOk: false, needs: [] };
  const patchCali = (p: Partial<CaliForm>) => setForm((f) => ({ ...f, caliForm: { ...(f.caliForm ?? cf), ...p } }));
  // The pictures follow what it needs: rings show rings. Nothing ticked = the floor.
  const chooseNeeds = (needs: CaliForm['needs']) =>
    setForm((f) => ({ ...f, caliForm: { ...(f.caliForm ?? cf), needs }, apparatus: [...new Set(needs.map((n) => KIT_BY_ID.get(n)?.apparatus).filter((a): a is string => !!a))] }));
  const chooseDiscipline = (d: Discipline) => patch(d === 'gym' ? { discipline: undefined } : { discipline: d, equipment: form.equipment ?? 'bodyweight' });
  const colourDay = isCali && cf.family ? familyDay(cf.family) : form.day;
  // A place on a ladder of another family is dropped when you change the family.
  const shownPlace = savedPlace && cf.family && LADDER_BY_ID.get(savedPlace.ladderId)?.family === cf.family ? savedPlace : null;
  const otherNames = useMemo(() => all.filter((e) => e.id !== id).map((e) => e.name), [all, id]);
  const errors = useMemo(() => validateCustomExercise(form, otherNames), [form, otherNames]);
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  const chooseEquipment = (equipment: Equipment) => {
    const d = defaultsForEquipment(equipment, form.category);
    setForm((f) => ({ ...f, equipment, apparatus: d.apparatus ? [d.apparatus, ...f.apparatus.slice(1)] : [], incrementKg: d.incrementKg, repMin: d.repMin, repMax: d.repMax }));
  };
  const chooseCategory = (category: Exercise['category']) => {
    const was = defaultsForEquipment(form.equipment ?? 'barbell', form.category);
    const next = defaultsForEquipment(form.equipment ?? 'barbell', category);
    const untouched = form.repMin === was.repMin && form.repMax === was.repMax;
    patch({ category, ...(untouched ? { repMin: next.repMin, repMax: next.repMax } : {}) });
  };

  const goBack = () => (window.history.state?.idx > 0 ? nav(-1) : nav('/settings', { replace: true }));

  const save = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0 || saving) {
      if (errors.reps) setMore(true);
      return;
    }
    setSaving(true);
    try {
      const res = editing ? await repo.updateCustomExercise(editing.id, form) : await repo.createCustomExercise(form);
      if (res.ok) {
        if (isCali && shownPlace && cf.family) await repo.cali.putOnLadder(res.id, shownPlace.ladderId, shownPlace.afterStep);
        else if (editing && insertedAt(edits, editing.id)) await repo.cali.takeOffLadder(editing.id);
        goBack();
      }
    } finally {
      setSaving(false);
    }
  };

  if (id && ready && (!editing || editing.source !== 'custom')) {
    return (
      <div>
        <PageHeader title="Edit exercise" back="/settings" />
        <p className="p-6 text-muted">Only exercises you added yourself can be edited. Built-in exercises can be hidden from their info sheet.</p>
      </div>
    );
  }

  const label = (text: string, children: ReactNode, error?: string) => (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-muted">{text}</p>
      {children}
      {error && <p role="alert" className="mt-1.5 text-[13px] font-semibold text-danger">{error}</p>}
    </div>
  );
  const chip = (on: boolean, text: string, onClick: () => void) => (
    <button key={text} onClick={onClick} aria-pressed={on} className={`h-12 rounded-xl px-4 text-[15px] font-semibold ${on ? 'bg-btn text-on-btn' : 'border border-line bg-surface'}`}>{text}</button>
  );
  const num = (v: number | null, on: (n: number | null) => void, name: string) => (
    <input
      inputMode="decimal" aria-label={name} value={v ?? ''} placeholder="none"
      onChange={(e) => { const t = e.target.value.replace(',', '.'); on(t.trim() === '' || Number.isNaN(Number(t)) ? null : Number(t)); }}
      className="h-12 w-24 rounded-xl border border-line bg-surface px-3 text-[16px] outline-none focus:border-ink"
    />
  );

  return (
    <div className="pb-32" data-day={colourDay}>
      <PageHeader title={editing ? 'Edit exercise' : 'Add exercise'} back="/settings" subtitle="Your own exercise, kept on this phone" />
      <div className="space-y-6 px-4 pt-5">
        {label('Name', (
          <input value={form.name} onChange={(e) => patch({ name: e.target.value })} aria-label="Name" placeholder="e.g. Cable crossover press" className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-[16px] outline-none focus:border-ink" />
        ), show('name'))}

        {showCali && label('Kind', <div className="flex flex-wrap gap-2" data-testid="discipline">{DISCIPLINES.map((d) => chip((form.discipline ?? 'gym') === d.id, d.label, () => chooseDiscipline(d.id)))}</div>)}

        {isCali && (
          <>
            {label('Family', (
              <div className="flex flex-wrap gap-2" data-testid="family">
                {FAMILY_ORDER.map((f) => chip(cf.family === f, FAMILY_LABEL[f], () => patchCali({ family: f })))}
              </div>
            ), show('family'))}
            {cf.family && label('Put it on a ladder', <LadderPlacePicker family={cf.family} exerciseId={id} value={shownPlace} onChange={setPlace} />)}
            {label('Counted in', <div className="flex gap-2">{chip(form.measure === 'reps', 'Reps', () => patch({ measure: 'reps' }))}{chip(form.measure === 'time_s', 'Hold (seconds)', () => patch({ measure: 'time_s' }))}</div>)}
            {label('One arm or leg at a time', <div className="flex gap-2">{chip(!form.unilateral, 'No', () => patch({ unilateral: false }))}{chip(form.unilateral, 'Yes', () => patch({ unilateral: true }))}</div>)}
            <div className="overflow-hidden rounded-2xl bg-surface">
              <Toggle label="Can add weight" hint="A vest, a dip belt or a backpack, once it gets easy." on={cf.addLoadOk} onChange={(addLoadOk) => patchCali({ addLoadOk })} />
            </div>
            {label('Needs', (
              <>
                <p className="-mt-1 mb-2 text-[13px] text-muted">Tick everything it needs besides the floor. It only shows in your lists when you have all of it.</p>
                <div className="flex flex-wrap gap-2" data-testid="needs">
                  {NEED_CHOICES.map((k) => chip(cf.needs.includes(k.id), k.label, () => chooseNeeds(toggle(cf.needs, k.id))))}
                </div>
              </>
            ))}
          </>
        )}

        {!isCali && label('Day', <div className="flex flex-wrap gap-2">{DAY_CHOICES.map((d) => chip(form.day === d, DAY_LABEL[d], () => patch({ day: d })))}</div>, show('day'))}

        {!isCali && label('Equipment', (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((e) => chip(form.equipment === e, EQUIPMENT_LABEL[e], () => chooseEquipment(e)))}
          </div>
        ), show('equipment'))}

        {!isCali && label('Type of lift', <div className="flex gap-2">{chip(form.category === 'compound', 'Compound', () => chooseCategory('compound'))}{chip(form.category === 'isolation', 'Isolation', () => chooseCategory('isolation'))}</div>)}

        {label('How it moves', <PatternPicker value={form.pattern ?? 'other'} onChange={(pattern) => patch({ pattern })} primary={form.primary} day={colourDay} cali={isCali} />)}

        {!isCali && (form.equipment || form.apparatus.length > 0) && label('Machine or station', <MachinePicker value={form.apparatus} onChange={(apparatus) => patch({ apparatus })} day={form.day} error={show('apparatus')} />)}

        <section>
          <h2 className="font-display text-[22px] font-bold">Muscles</h2>
          <p className="mb-2 text-[13px] text-muted">Main = the muscles that do the work. Also = muscles that help.</p>
          <MuscleSelect primary={form.primary} secondary={form.secondary} onChange={(primary, secondary) => patch({ primary, secondary })} error={show('primary') ?? show('secondary')} />
        </section>

        <section>
          <button onClick={() => setMore((m) => !m)} aria-expanded={more} className="flex h-12 w-full items-center justify-between rounded-xl border border-line px-4 font-semibold">
            More options <span className="text-muted">{more ? 'Hide' : 'Show'}</span>
          </button>
          {more && (
            <div className="mt-4 space-y-5">
              {!isCali && label('Counted in', <div className="flex gap-2">{MEASURES.map((m) => chip(form.measure === m.id, m.label, () => patch({ measure: m.id })))}</div>)}
              {!isCali && label('One side at a time', <div className="flex gap-2">{chip(!form.unilateral, 'No', () => patch({ unilateral: false }))}{chip(form.unilateral, 'Yes', () => patch({ unilateral: true }))}</div>)}
              {label('Rep range', (
                <div className="flex items-center gap-2">
                  {num(form.repMin, (n) => patch({ repMin: n ?? 0 }), 'Lowest reps')}<span className="text-muted">to</span>{num(form.repMax, (n) => patch({ repMax: n ?? 0 }), 'Highest reps')}
                </div>
              ), show('reps'))}
              {!isCali && label('Weight step (kg)', num(form.incrementKg, (n) => patch({ incrementKg: n }), 'Weight step in kilograms'))}
              {label('Joints it stresses', (
                <div className="flex flex-wrap gap-2">
                  {SEED.joints.map((j) => chip(form.jointStress.includes(j.id), j.id.replace('_', ' '), () => patch({ jointStress: toggle(form.jointStress, j.id) })))}
                </div>
              ))}
              {label('Form cue', <textarea value={form.cue} onChange={(e) => patch({ cue: e.target.value })} aria-label="Form cue" rows={2} placeholder="One line to remember" className="w-full rounded-xl border border-line bg-surface p-3 text-[16px] outline-none focus:border-ink" />)}
            </div>
          )}
        </section>

        {editing && (
          <button onClick={() => { setDeleteError(''); setDeleting(true); }} className="h-12 w-full rounded-xl border border-danger font-semibold text-danger">Delete this exercise</button>
        )}
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          {submitted && Object.keys(errors).length > 0 && <p role="status" className="mb-2 text-center text-[13px] font-semibold text-danger">Fix the {Object.keys(errors).length === 1 ? 'item' : 'items'} marked above to save.</p>}
          <button onClick={save} disabled={saving} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">{editing ? 'Save changes' : 'Save exercise'}</button>
        </div>
      </div>

      <ConfirmDialog
        open={deleting}
        danger
        title="Delete this exercise?"
        confirmLabel="Delete"
        onCancel={() => setDeleting(false)}
        onConfirm={async () => {
          if (!editing) return;
          const res = await repo.deleteCustomExercise(editing.id);
          if (res.ok) {
            setDeleting(false);
            goBack();
          } else setDeleteError(res.reason);
        }}
      >
        {deleteError ? <span className="font-semibold text-danger">{deleteError}</span> : `“${editing?.name ?? ''}” has no logged sets, so nothing else is lost.`}
      </ConfirmDialog>
    </div>
  );
}

function toggle<T>(list: T[], x: T): T[] {
  return list.includes(x) ? list.filter((v) => v !== x) : [...list, x];
}
