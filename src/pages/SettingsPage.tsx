import { RotateCcw, Settings2 } from 'lucide-react';
import type { OperationalRegionFilter } from '../components/Layout.tsx';

interface SettingsPageProps {
  selectedRegion: OperationalRegionFilter;
  onChangeRegion: (r: OperationalRegionFilter) => void;
  includeReferenceData: boolean;
  onToggleReferenceData: (next: boolean) => void;
  darkOpsStyle: boolean;
  onToggleDarkOpsStyle: (next: boolean) => void;
  geminiConfigured: boolean;
  onResetWorkspace: () => void;
}

export function SettingsPage({
  selectedRegion,
  onChangeRegion,
  includeReferenceData,
  onToggleReferenceData,
  darkOpsStyle,
  onToggleDarkOpsStyle,
  geminiConfigured,
  onResetWorkspace,
}: SettingsPageProps) {
  return (
    <div className="space-y-4 max-w-4xl">
      <div className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 flex items-center gap-2.5">
        <Settings2 className="w-4 h-4 text-[#22D3EE]" />
        <div>
          <h1 className="font-display font-bold text-base text-[#E8EEF5]">
            Operational Workspace Settings
          </h1>
          <p className="text-xs text-slate-400">
            Configure geospatial map tiles, data-source visibility, default operational region, and
            local workspace storage.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3.5 text-xs">
          <h2 className="font-display font-semibold text-sm text-[#E8EEF5] border-b border-[#20324B] pb-2">
            Display &amp; Data Controls
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="settings-default-region" className="block font-semibold text-slate-300">
              Default Operational Region
            </label>
            <select
              id="settings-default-region"
              value={selectedRegion}
              onChange={(e) => onChangeRegion(e.target.value as OperationalRegionFilter)}
              className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-2 text-[#E8EEF5]"
            >
              <option value="all">Tamil Nadu · Chennai &amp; The Nilgiris</option>
              <option value="chennai">Chennai Urban Flood Basin</option>
              <option value="nilgiris">The Nilgiris Escarpment</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span id="settings-data-visibility-label" className="block font-semibold text-slate-300">
              Data Classification Visibility
            </span>
            <div
              role="group"
              aria-labelledby="settings-data-visibility-label"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                aria-pressed={includeReferenceData}
                onClick={() => onToggleReferenceData(true)}
                className={`py-2 px-3 rounded font-semibold border ${
                  includeReferenceData
                    ? 'bg-[#22D3EE] text-[#0B1220] border-[#22D3EE]'
                    : 'bg-[#18263A] text-slate-300 border-[#273B59]'
                }`}
              >
                Live + Reference/Demo
              </button>
              <button
                type="button"
                aria-pressed={!includeReferenceData}
                onClick={() => onToggleReferenceData(false)}
                className={`py-2 px-3 rounded font-semibold border ${
                  !includeReferenceData
                    ? 'bg-[#22D3EE] text-[#0B1220] border-[#22D3EE]'
                    : 'bg-[#18263A] text-slate-300 border-[#273B59]'
                }`}
              >
                Live Only
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span id="settings-tile-style-label" className="block font-semibold text-slate-300">
              OpenStreetMap Tile Presentation
            </span>
            <div
              role="group"
              aria-labelledby="settings-tile-style-label"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                aria-pressed={darkOpsStyle}
                onClick={() => onToggleDarkOpsStyle(true)}
                className={`py-2 px-3 rounded font-semibold border ${
                  darkOpsStyle
                    ? 'bg-[#22D3EE] text-[#0B1220] border-[#22D3EE]'
                    : 'bg-[#18263A] text-slate-300 border-[#273B59]'
                }`}
              >
                Dark Ops Slate
              </button>
              <button
                type="button"
                aria-pressed={!darkOpsStyle}
                onClick={() => onToggleDarkOpsStyle(false)}
                className={`py-2 px-3 rounded font-semibold border ${
                  !darkOpsStyle
                    ? 'bg-[#22D3EE] text-[#0B1220] border-[#22D3EE]'
                    : 'bg-[#18263A] text-slate-300 border-[#273B59]'
                }`}
              >
                Standard OSM
              </button>
            </div>
          </div>
        </section>

        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3.5 text-xs flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5] border-b border-[#20324B] pb-2">
              External Integrations &amp; Storage
            </h2>
            <div className="space-y-2 font-mono text-[11px]">
              <div className="flex justify-between py-1 border-b border-[#1E2E46]">
                <span className="text-slate-300">Server Gemini AI Agents</span>
                <span className={geminiConfigured ? 'text-[#36C99A]' : 'text-[#F5A623]'}>
                  {geminiConfigured ? 'CONFIGURED' : 'DETERMINISTIC FALLBACK'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2E46]">
                <span className="text-slate-300">Open-Meteo Weather &amp; DEM</span>
                <span className="text-[#36C99A]">PUBLIC API ACTIVE</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2E46]">
                <span className="text-slate-300">NASA POWER &amp; GLC</span>
                <span className="text-[#36C99A]">PUBLIC API ACTIVE</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2E46]">
                <span className="text-slate-300">OpenStreetMap Overpass / OSRM</span>
                <span className="text-[#36C99A]">PUBLIC API ACTIVE</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onResetWorkspace}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded bg-[#18263A] hover:bg-[#F05D5E]/20 border border-[#F05D5E]/50 text-[#F05D5E] font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Local Evidence &amp; Resource Staging</span>
          </button>
        </section>
      </div>
    </div>
  );
}
