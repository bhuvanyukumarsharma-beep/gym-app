import { BodyWeightSheet } from './BodyWeightSheet';
import { useBodyLogs } from '@/data/hooks';
import { repo } from '@/data/repo';
import { latestBodyweight } from '@/domain/body';
import { DEFAULT_BODY_WEIGHT_KG } from '@/domain/constants';
import { isoDateLocal } from '@/domain/time';

/** The quick weigh-in (Home and the Body weight tab): starts from your 7-day average and saves one weight for today. */
export function WeighInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logs, ready } = useBodyLogs();
  const latest = latestBodyweight(logs, isoDateLocal(new Date()));
  return (
    <BodyWeightSheet
      open={open && ready}
      initial={latest ?? DEFAULT_BODY_WEIGHT_KG}
      fromHistory={latest != null}
      title="Weigh-in"
      subtitle="Saving again today replaces today's weight."
      skipLabel="Cancel"
      onSave={(kg) => {
        void repo.saveBodyWeight(kg);
        onClose();
      }}
      onSkip={onClose}
    />
  );
}
