import type { EpistemicClass } from '../../worldline/types';
import { snapshotEpistemicClass } from '../../worldline/scenario/run';
import { EpistemicBadge } from './FidelityBadge';

export function MetricReadout({
  label,
  value,
  epistemicClass,
  fallbackClass,
  detail,
}: {
  label: string;
  value: string;
  epistemicClass?: EpistemicClass;
  fallbackClass: EpistemicClass;
  detail?: string;
}) {
  const shown = snapshotEpistemicClass(epistemicClass, fallbackClass);
  return (
    <div className="wl-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <EpistemicBadge value={shown} />
      {detail ? <small>{detail}</small> : null}
    </div>
  );
}
