import { SITE_COLORS } from '@/components/AdminInbox';
import { SITES, type SiteKey } from '@/lib/admin/inbox-records';

/** サイト名の札。色は受付一覧と同じ */
export function SiteBadge({ site, count }: { site: SiteKey; count?: number }) {
  return (
    <span className="inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: SITE_COLORS[site].main }}>
      {SITES[site]}{count === undefined ? '' : ` ${count}件`}
    </span>
  );
}
