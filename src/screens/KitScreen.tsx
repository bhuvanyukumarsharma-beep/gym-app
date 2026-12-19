import { useLocation } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { KitEditor } from '@/components/cali/KitEditor';

/** Settings → My equipment (spec 17.2). */
export function KitScreen() {
  // Opened from the plan wizard, Back returns to it.
  const back = (useLocation().state as { back?: string } | null)?.back ?? '/settings';
  return (
    <div className="pb-6">
      <PageHeader title="My equipment" back={back} subtitle="Tick what you can train with" />
      <div className="px-4 pt-5"><KitEditor /></div>
    </div>
  );
}
