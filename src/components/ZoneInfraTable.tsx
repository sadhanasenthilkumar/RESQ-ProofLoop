import type { InfrastructureImpactItem, NavPageId } from '../shared/types.ts';

interface ZoneInfraTableProps {
  title: string;
  sectorColumnLabel: string;
  items: InfrastructureImpactItem[];
  onNavigate: (page: NavPageId) => void;
}

export function ZoneInfraTable({
  title,
  sectorColumnLabel,
  items,
  onNavigate,
}: ZoneInfraTableProps) {
  return (
    <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">{title}</h2>
        <button
          type="button"
          onClick={() => onNavigate('infrastructure')}
          className="text-xs text-[#22D3EE] hover:underline"
        >
          Open Full Infrastructure Analysis →
        </button>
      </div>
      <div className="overflow-x-auto max-h-96 overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#20324B] text-slate-400">
              <th className="py-2 pr-2">Facility</th>
              <th className="py-2 px-2">Type</th>
              <th className="py-2 px-2">{sectorColumnLabel}</th>
              <th className="py-2 pl-2">Access Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2E46]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-4 text-center text-slate-400">
                  OpenStreetMap facilities not loaded for this sector yet.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.facility.id}>
                  <td className="py-2 pr-2 font-medium text-[#E8EEF5]">{item.facility.name}</td>
                  <td className="py-2 px-2 font-mono text-[11px] uppercase text-slate-400">
                    {item.facility.category.replace('_', ' ')}
                  </td>
                  <td className="py-2 px-2 text-slate-300">{item.nearestZoneName}</td>
                  <td
                    className={`py-2 pl-2 font-semibold ${
                      item.accessibilityStatus === 'Potentially Isolated'
                        ? 'text-[#F05D5E]'
                        : item.accessibilityStatus === 'Constrained'
                          ? 'text-[#F5A623]'
                          : 'text-[#36C99A]'
                    }`}
                  >
                    {item.accessibilityStatus}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
