import { Plus, ShieldCheck } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { EvidenceVerificationCard } from '../components/EvidenceVerificationCard.tsx';
import {
  ClassificationLabel,
  VerificationStatusLabel,
} from '../components/StatusIndicators.tsx';
import { summarizeEvidenceVerification } from '../shared/evidence.ts';
import type {
  EvidenceCategory,
  EvidenceClassification,
  EvidenceItem,
  EvidenceVerificationStatus,
  EvidenceVerificationSummary,
} from '../shared/types.ts';
import {
  EVIDENCE_CATEGORIES,
  EVIDENCE_CLASSIFICATIONS,
  EVIDENCE_STATUSES,
  sanitizePlainText,
  validateEvidenceInput,
} from '../shared/validation.ts';

interface EvidenceVaultPageProps {
  chennaiVerification: EvidenceVerificationSummary;
  nilgirisVerification: EvidenceVerificationSummary;
  evidenceItems: EvidenceItem[];
  includeReferenceData: boolean;
  onAddEvidence: (item: EvidenceItem) => void;
  onUpdateEvidenceStatus: (id: string, status: EvidenceVerificationStatus) => void;
}

export function EvidenceVaultPage({
  chennaiVerification,
  nilgirisVerification,
  evidenceItems,
  includeReferenceData,
  onAddEvidence,
  onUpdateEvidenceStatus,
}: EvidenceVaultPageProps) {
  const [regionFilter, setRegionFilter] = useState<'All' | 'Chennai' | 'Nilgiris'>('All');
  const [classFilter, setClassFilter] = useState<'All' | EvidenceClassification>('All');

  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [region, setRegion] = useState<'Chennai' | 'Nilgiris'>('Chennai');
  const [category, setCategory] = useState<EvidenceCategory>('Field Observation');
  const [classification, setClassification] =
    useState<EvidenceClassification>('Recently Updated');
  const [status, setStatus] = useState<EvidenceVerificationStatus>('Unverified');
  const [geographicCoverage, setGeographicCoverage] = useState('Velachery / Adyar Ward');
  const [notes, setNotes] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const visibleEvidence = useMemo(() => {
    return evidenceItems.filter((item) => {
      if (!includeReferenceData && item.isDemo) return false;
      if (regionFilter !== 'All' && item.region !== regionFilter) return false;
      if (classFilter !== 'All' && item.classification !== classFilter) return false;
      return true;
    });
  }, [evidenceItems, includeReferenceData, regionFilter, classFilter]);

  const summary = useMemo(() => summarizeEvidenceVerification(visibleEvidence), [visibleEvidence]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const check = validateEvidenceInput({
      title,
      source,
      region,
      category,
      status,
    });
    if (!check.valid) {
      setFormErrors(check.errors);
      return;
    }
    setFormErrors({});

    onAddEvidence({
      id: `ev-${Date.now()}`,
      title: sanitizePlainText(title, 160),
      source: sanitizePlainText(source, 120),
      region,
      hazard: region === 'Chennai' ? 'chennai-flood' : 'nilgiris-landslide',
      timestamp: new Date().toISOString(),
      category,
      classification,
      status,
      geographicCoverage: sanitizePlainText(geographicCoverage || region, 120),
      notes: sanitizePlainText(notes || 'Logged via ProofLoop Evidence Vault.', 400),
      isDemo: classification === 'Demonstration',
    });

    setTitle('');
    setSource('');
    setNotes('');
  }

  return (
    <div className="space-y-4">
      <EvidenceVerificationCard
        title="Chennai Flood Datasets — Verification & Freshness Vault"
        verification={chennaiVerification}
      />

      <EvidenceVerificationCard
        title="The Nilgiris Landslide Datasets — Verification & Freshness Vault"
        verification={nilgirisVerification}
      />

      {/* Vault Field Ledger + Submission */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#20324B] pb-2.5">
            <div>
              <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
                Field &amp; Reference Evidence Records
              </h2>
              <p className="text-xs text-slate-400">
                {summary.corroborated}/{summary.total} corroborated ({summary.corroborationRatePercent}%)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value as 'All' | 'Chennai' | 'Nilgiris')}
                aria-label="Filter evidence by region"
                className="bg-[#18263A] border border-[#273B59] rounded px-2.5 py-1.5 text-[#E8EEF5]"
              >
                <option value="All">All Regions</option>
                <option value="Chennai">Chennai</option>
                <option value="Nilgiris">Nilgiris</option>
              </select>

              <select
                value={classFilter}
                onChange={(e) =>
                  setClassFilter(e.target.value as 'All' | EvidenceClassification)
                }
                aria-label="Filter evidence by classification"
                className="bg-[#18263A] border border-[#273B59] rounded px-2.5 py-1.5 text-[#E8EEF5]"
              >
                <option value="All">All Classes</option>
                {EVIDENCE_CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#1E2E46] text-xs">
            {visibleEvidence.length === 0 ? (
              <p className="text-slate-400 py-4">
                No evidence records match the current filter (or Live-Only mode hid reference/demo items).
              </p>
            ) : (
              visibleEvidence.map((item) => (
                <div key={item.id} className="py-3 space-y-1.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="font-semibold text-[#E8EEF5]">{item.title}</span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <ClassificationLabel classification={item.classification} />
                      <span className="text-slate-600">·</span>
                      <VerificationStatusLabel status={item.status} />
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3">
                    <span>{item.region}</span>
                    <span>{item.category}</span>
                    <span>{item.geographicCoverage}</span>
                    <span className="font-mono">{item.timestamp.slice(0, 16)}</span>
                  </div>
                  <p className="text-slate-300">{item.notes}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">Source: {item.source}</span>
                    <select
                      value={item.status}
                      onChange={(e) =>
                        onUpdateEvidenceStatus(
                          item.id,
                          e.target.value as EvidenceVerificationStatus
                        )
                      }
                      aria-label={`Verification status for ${item.title}`}
                      className="bg-[#18263A] border border-[#273B59] rounded px-2 py-1 text-[11px] text-[#E8EEF5]"
                    >
                      {EVIDENCE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3 h-fit">
          <div className="flex items-center gap-2 border-b border-[#20324B] pb-2">
            <ShieldCheck className="w-4 h-4 text-[#22D3EE]" />
            <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">
              Log Vault Evidence
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="ev-title" className="block text-[11px] text-slate-300 mb-1">
                Observation Title
              </label>
              <input
                id="ev-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Observation title..."
                aria-invalid={Boolean(formErrors.title)}
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-1.5 text-[#E8EEF5]"
              />
              {formErrors.title && <p className="text-[#F05D5E] text-[11px] mt-0.5">{formErrors.title}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ev-region" className="block text-[11px] text-slate-300 mb-1">
                  Region
                </label>
                <select
                  id="ev-region"
                  value={region}
                  onChange={(e) => {
                    const r = e.target.value as 'Chennai' | 'Nilgiris';
                    setRegion(r);
                    setGeographicCoverage(
                      r === 'Chennai' ? 'Velachery / Adyar Ward' : 'NH-181 Coonoor Ghat'
                    );
                  }}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                >
                  <option value="Chennai">Chennai</option>
                  <option value="Nilgiris">Nilgiris</option>
                </select>
              </div>
              <div>
                <label htmlFor="ev-classification" className="block text-[11px] text-slate-300 mb-1">
                  Classification
                </label>
                <select
                  id="ev-classification"
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as EvidenceClassification)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                >
                  {EVIDENCE_CLASSIFICATIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ev-category" className="block text-[11px] text-slate-300 mb-1">
                  Category
                </label>
                <select
                  id="ev-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EvidenceCategory)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                >
                  {EVIDENCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ev-status" className="block text-[11px] text-slate-300 mb-1">
                  Verification Status
                </label>
                <select
                  id="ev-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EvidenceVerificationStatus)}
                  className="w-full bg-[#18263A] border border-[#273B59] rounded px-2 py-1.5 text-[#E8EEF5]"
                >
                  {EVIDENCE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="ev-source" className="block text-[11px] text-slate-300 mb-1">
                Reporting Source
              </label>
              <input
                id="ev-source"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Reporting source (e.g., CMWSSB Engineer)"
                aria-invalid={Boolean(formErrors.source)}
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-1.5 text-[#E8EEF5]"
              />
              {formErrors.source && <p className="text-[#F05D5E] text-[11px] mt-0.5">{formErrors.source}</p>}
            </div>

            <div>
              <label htmlFor="ev-coverage" className="block text-[11px] text-slate-300 mb-1">
                Geographic Coverage
              </label>
              <input
                id="ev-coverage"
                type="text"
                value={geographicCoverage}
                onChange={(e) => setGeographicCoverage(e.target.value)}
                placeholder="Geographic coverage"
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-1.5 text-[#E8EEF5]"
              />
            </div>

            <div>
              <label htmlFor="ev-notes" className="block text-[11px] text-slate-300 mb-1">
                Field Notes &amp; Uncertainty
              </label>
              <textarea
                id="ev-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Field observations & uncertainty notes..."
                className="w-full bg-[#18263A] border border-[#273B59] rounded px-3 py-1.5 text-[#E8EEF5]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#22D3EE] hover:bg-cyan-300 text-[#0B1220] font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Evidence</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
