import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { EquipmentGraphic } from '@/components/equipment/EquipmentGraphic';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useKit } from '@/data/caliHooks';
import { KIT_BY_ID } from '@/data/caliSeed';
import { repo } from '@/data/repo';
import { formatKg } from '@/domain/format';
import { newId } from '@/domain/time';
import type { KitItemId, KitState } from '@/types';

const AT_HOME: KitItemId[] = ['floor', 'wall', 'raised_surface', 'bands', 'parallettes', 'ab_wheel', 'slider', 'added_weight', 'foot_anchor'];
const BARS: KitItemId[] = ['pullup_bar', 'dip_bars', 'low_bar', 'rings', 'vertical_pole'];

/** Settings → My equipment (spec 17.2): what you have, your bands from most to least help, and the weights you can add. */
export function KitScreen() {
  const { kit, ready } = useKit();
  // Opened from the plan wizard, Back returns to it.
  const back = (useLocation().state as { back?: string } | null)?.back ?? '/settings';
  const save = (patch: Partial<KitState>) => void repo.cali.saveKit({ ...kit, ...patch });
  const has = (id: KitItemId) => id === 'floor' || kit.items.includes(id);
  const toggle = (id: KitItemId) => save({ items: has(id) ? kit.items.filter((x) => x !== id) : [...kit.items, id] });

  const group = (title: string, ids: KitItemId[]) => (
    <section>
      <h2 className="mb-2 font-display text-[20px] font-bold">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        {ids.map((id) => {
          const item = KIT_BY_ID.get(id)!;
          const on = has(id);
          return (
            <li key={id}>
              <button
                role="switch"
                aria-checked={on}
                disabled={item.always}
                onClick={() => toggle(id)}
                className="flex min-h-[72px] w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-100"
              >
                <span className="shrink-0 rounded-xl bg-raised p-1" data-day="core">
                  <EquipmentGraphic id={item.apparatus} width={64} decorative />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{item.label}</span>
                  <span className="block text-[13px] leading-snug text-muted">{item.always ? 'Always on. ' : ''}{item.hint}</span>
                </span>
                <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full ${on ? 'bg-btn' : 'border border-line bg-raised'}`}>
                  <span className={`absolute top-1 size-5 rounded-full ${on ? 'right-1 bg-on-btn' : 'left-1 bg-muted'}`} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="pb-6">
      <PageHeader title="My equipment" back={back} subtitle="Tick what you can train with" />
      {ready && (
        <div className="space-y-7 px-4 pt-5">
          {group('At home', AT_HOME)}
          {group('Bars and rings', BARS)}
          {has('bands') && <Bands kit={kit} save={save} />}
          {has('added_weight') && <AddedWeights kit={kit} save={save} />}
          <p className="text-[14px] text-muted">The app only suggests exercises you can do with what’s ticked here.</p>
        </div>
      )}
    </div>
  );
}

/** Your bands, from most help to least help (spec 17.2). Rename in place, move with the arrows, delete with a check. */
function Bands({ kit, save }: { kit: KitState; save: (p: Partial<KitState>) => void }) {
  const [name, setName] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const bands = kit.bands;
  const move = (i: number, d: -1 | 1) => {
    const next = [...bands];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    save({ bands: next });
  };
  const add = () => {
    const label = name.trim();
    if (!label) return;
    save({ bands: [...bands, { id: newId(), label }] });
    setName('');
  };
  return (
    <section>
      <h2 className="font-display text-[20px] font-bold">Bands</h2>
      <p className="mb-2 text-[13px] text-muted">From most help (thickest) at the top to least help at the bottom.</p>
      {bands.length > 0 && (
        <ol className="divide-y divide-line overflow-hidden rounded-2xl bg-surface" aria-label="Bands">
          {bands.map((b, i) => (
            <li key={b.id} className="flex items-center gap-1 py-1 pl-3 pr-1">
              <span className="num w-6 shrink-0 text-[15px] text-muted">{i + 1}</span>
              <input
                defaultValue={b.label}
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== b.label && save({ bands: bands.map((x) => (x.id === b.id ? { ...x, label: e.target.value.trim() } : x)) })}
                aria-label={`Band ${i + 1} name`}
                className="h-12 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-[16px] font-semibold"
              />
              <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${b.label} up`} className="grid size-12 place-items-center text-[18px] disabled:opacity-30">↑</button>
              <button onClick={() => move(i, 1)} disabled={i === bands.length - 1} aria-label={`Move ${b.label} down`} className="grid size-12 place-items-center text-[18px] disabled:opacity-30">↓</button>
              <button onClick={() => setRemoving(b.id)} aria-label={`Delete ${b.label}`} className="grid size-12 place-items-center text-[20px] text-muted">×</button>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Band name, for example Red"
          aria-label="New band name"
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[16px]"
        />
        <button onClick={add} className="h-12 rounded-xl bg-btn px-5 font-bold text-on-btn">Add band</button>
      </div>
      <ConfirmDialog
        open={removing !== null}
        danger
        title={`Delete ${bands.find((b) => b.id === removing)?.label ?? 'this band'}?`}
        confirmLabel="Delete"
        cancelLabel="Keep"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          save({ bands: bands.filter((b) => b.id !== removing) });
          setRemoving(null);
        }}
      >
        Sets you logged with it keep its name in your history.
      </ConfirmDialog>
    </section>
  );
}

/** "Weights you can add" chips in kg (spec 17.2), for added-load steps when there is no gym profile. */
function AddedWeights({ kit, save }: { kit: KitState; save: (p: Partial<KitState>) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const n = Number(text.trim().replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0 || n > 200) return setError('Type a weight in kg, for example 5.');
    if (kit.addedWeightsKg.includes(n)) return setError(`${formatKg(n)} kg is already in the list.`);
    setError(null);
    setText('');
    save({ addedWeightsKg: [...kit.addedWeightsKg, n] });
  };
  return (
    <section>
      <h2 className="font-display text-[20px] font-bold">Weights you can add</h2>
      <p className="mb-2 text-[13px] text-muted">In kg: a vest, plates on a dip belt, or a loaded backpack.</p>
      <ul className="flex flex-wrap gap-2" aria-label="Weights you can add">
        {kit.addedWeightsKg.map((v) => (
          <li key={v}>
            <button onClick={() => save({ addedWeightsKg: kit.addedWeightsKg.filter((x) => x !== v) })} aria-label={`Remove ${formatKg(v)} kg`} className="num flex h-12 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-[16px] font-semibold">
              {formatKg(v)}
              <span aria-hidden className="text-muted">×</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => { setText(e.target.value); setError(null); }} onKeyDown={(e) => e.key === 'Enter' && add()} inputMode="decimal" aria-label="Add a weight" placeholder="kg" className="num h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[18px]" />
        <button onClick={add} className="h-12 rounded-xl bg-btn px-5 font-bold text-on-btn">Add</button>
      </div>
      {error && <p role="alert" className="mt-2 rounded-xl bg-danger/15 px-3 py-2 text-[14px]">{error}</p>}
    </section>
  );
}
