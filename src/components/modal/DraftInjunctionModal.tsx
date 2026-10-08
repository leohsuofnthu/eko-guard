import { Check, Loader2, Scale, Send, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { EvidencePanels } from '../alerts/EvidencePanels';
import { RiskScorecardPanel } from '../alerts/RiskScorecardPanel';
import { analyzeLegalRisk, formatCitation } from '../../services/legalAgent';
import {
  isLocalExplainEnabled,
  requestLocalExplain,
} from '../../services/localExplain';
import { buildHarmScorecard } from '../../services/riskScorecard';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import type { PermitCollection, PermitProperties } from '../../types';
import { generateLegalDraft } from '../../utils/legalDraft';

interface DraftInjunctionModalProps {
  permit: PermitProperties | null;
  permits: PermitCollection | null;
  onClose: () => void;
}

type SubmitState = 'idle' | 'submitting' | 'success';
type TabId = 'brief' | 'draft';
type PolishState = 'idle' | 'loading' | 'ready' | 'error';

export function DraftInjunctionModal({
  permit,
  permits,
  onClose,
}: DraftInjunctionModalProps) {
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [tab, setTab] = useState<TabId>('brief');
  const [enrichedPermit, setEnrichedPermit] = useState<PermitProperties | null>(
    null,
  );
  const [polishState, setPolishState] = useState<PolishState>('idle');
  const [polishError, setPolishError] = useState<string | null>(null);
  const [polishedExplanation, setPolishedExplanation] = useState<string | null>(
    null,
  );
  const [polishedDraft, setPolishedDraft] = useState<string | null>(null);
  const [polishModel, setPolishModel] = useState<string | null>(null);
  const explainEnabled = isLocalExplainEnabled();

  useEffect(() => {
    if (!permit) {
      setEnrichedPermit(null);
      return;
    }
    setEnrichedPermit(permit);
    setSubmitState('idle');
    setTab('brief');
    setPolishState('idle');
    setPolishError(null);
    setPolishedExplanation(null);
    setPolishedDraft(null);
    setPolishModel(null);
    if (permit.reason) return;
    let cancelled = false;
    void fetchPermitDecisionReason(permit.id).then((reason) => {
      if (cancelled || !reason) return;
      setEnrichedPermit({ ...permit, reason });
    });
    return () => {
      cancelled = true;
    };
  }, [permit]);

  const activePermit = enrichedPermit ?? permit;

  const brief = useMemo(
    () => (activePermit ? analyzeLegalRisk(activePermit) : null),
    [activePermit],
  );

  const scorecard = useMemo(() => {
    if (!activePermit || !permits) return null;
    const feature = permits.features.find(
      (f) => f.properties.id === activePermit.id,
    );
    if (!feature?.geometry) return null;
    return buildHarmScorecard(
      { ...feature, properties: { ...feature.properties, ...activePermit } },
      permits,
    );
  }, [activePermit, permits]);

  if (!activePermit || !brief) return null;

  const handlePolish = () => {
    if (!explainEnabled || brief.confidence === 'blocked' || polishState === 'loading') {
      return;
    }
    setPolishState('loading');
    setPolishError(null);
    void requestLocalExplain(activePermit, 'both').then((res) => {
      if (!res.ok) {
        setPolishState('error');
        setPolishError(res.error);
        return;
      }
      setPolishedExplanation(res.explanation);
      setPolishedDraft(res.draft || null);
      setPolishModel(res.model);
      setPolishState('ready');
      if (res.draft) setTab('draft');
    });
  };

  const handleSubmit = () => {
    if (submitState !== 'idle') return;
    setSubmitState('submitting');
    setTimeout(() => {
      setSubmitState('success');
      setTimeout(onClose, 1500);
    }, 1200);
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const riskColor =
    brief.risk === 'high'
      ? 'bg-red-100 text-red-800 border-red-200'
      : brief.risk === 'medium'
        ? 'bg-amber-100 text-amber-900 border-amber-200'
        : 'bg-emerald-100 text-emerald-800 border-emerald-200';

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-md"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-modal-title"
    >
      <div className="modal-animate flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-gray-100 bg-white shadow-2xl">
        <div className="flex items-center justify-between rounded-t-2xl border-b border-gray-100 bg-gray-50/50 p-6">
          <div>
            <h3
              id="draft-modal-title"
              className="flex items-center gap-2 text-xl font-bold text-gray-800"
            >
              <Sparkles className="h-5 w-5 text-brand-600" />
              Legal agent
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Corpus triage (LKS, Forest Act, KeHJS, EU Natura) + injunction draft
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-gray-100 px-6 pt-3">
          <button
            type="button"
            onClick={() => setTab('brief')}
            className={`flex items-center gap-1.5 border-b-2 px-3 pb-2 text-sm font-medium ${
              tab === 'brief'
                ? 'border-brand-600 text-brand-800'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Scale className="h-4 w-4" />
            Risk brief
          </button>
          <button
            type="button"
            onClick={() => setTab('draft')}
            className={`border-b-2 px-3 pb-2 text-sm font-medium ${
              tab === 'draft'
                ? 'border-brand-600 text-brand-800'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            Injunction draft
          </button>
        </div>

        {tab === 'brief' ? (
          <div className="custom-scrollbar overflow-y-auto p-6 font-sans text-sm text-gray-700">
            {scorecard && (
              <div className="mb-4">
                <RiskScorecardPanel card={scorecard} />
              </div>
            )}

            <div className={`mb-4 rounded-lg border px-3 py-2 ${riskColor}`}>
              <p className="text-xs font-bold uppercase tracking-wide">
                Legal triage: {brief.risk}
              </p>
              <p className="mt-1">{brief.summary}</p>
            </div>

            <div className="mb-5">
              <EvidencePanels
                brief={brief}
                conflictLayers={activePermit.conflictLayers}
                conflictZoneName={activePermit.conflictZoneName}
                overlapPercent={activePermit.overlapPercent}
                reason={activePermit.reason}
                decision={activePermit.decision}
              />
            </div>

            {polishedExplanation && (
              <div className="mb-5 rounded-lg border border-brand-200 bg-brand-50/70 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-brand-800">
                  Local LLM explanation
                  {polishModel ? ` · ${polishModel}` : ''}
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-gray-800">
                  {polishedExplanation}
                </p>
              </div>
            )}

            {explainEnabled && brief.confidence !== 'blocked' && (
              <div className="mb-5">
                <button
                  type="button"
                  onClick={handlePolish}
                  disabled={polishState === 'loading'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-60"
                >
                  {polishState === 'loading' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {polishState === 'loading'
                    ? 'Polishing via Ollama…'
                    : polishState === 'ready'
                      ? 'Re-run local LLM polish'
                      : 'Polish with local LLM'}
                </button>
                {polishError && (
                  <p className="mt-2 text-[11px] text-amber-800">{polishError}</p>
                )}
                {!polishError && polishState === 'idle' && (
                  <p className="mt-1.5 text-[10px] text-gray-500">
                    Requires Ollama on this machine. Templates stay available if it fails.
                  </p>
                )}
              </div>
            )}

            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
              Findings
            </h4>
            <ul className="mb-5 space-y-2">
              {brief.findings.map((f) => (
                <li
                  key={f.id}
                  className="rounded-lg border border-gray-200 bg-gray-50 p-3"
                >
                  <p className="font-semibold text-gray-900">{f.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">
                    {f.detail}
                  </p>
                </li>
              ))}
            </ul>

            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
              Checklist
            </h4>
            <ul className="mb-5 space-y-1.5">
              {brief.checklist.map((item) => (
                <li
                  key={item.label}
                  className="flex items-start gap-2 text-xs text-gray-700"
                >
                  <span
                    className={`mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      item.status === 'flag'
                        ? 'bg-red-100 text-red-700'
                        : item.status === 'ok'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span>
                    <span className="font-medium">{item.label}</span>
                    <span className="text-gray-500"> — {item.note}</span>
                  </span>
                </li>
              ))}
            </ul>

            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
              Cited law
            </h4>
            <ul className="space-y-2">
              {brief.citations.map((c) => (
                <li
                  key={c.id}
                  className="rounded-lg border border-amber-200 bg-amber-50/80 p-3"
                >
                  <p className="text-xs font-semibold text-amber-950">
                    {formatCitation(c)}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                    {c.text}
                  </p>
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-[10px] font-medium text-brand-700 underline"
                  >
                    Open source
                  </a>
                </li>
              ))}
            </ul>

            <p className="mt-4 text-[10px] text-gray-400">{brief.disclaimer}</p>
          </div>
        ) : polishedDraft ? (
          <div className="custom-scrollbar overflow-y-auto bg-white p-8 font-serif text-[15px] leading-relaxed text-gray-700">
            <p className="mb-4 font-sans text-[10px] font-semibold uppercase tracking-wide text-brand-700">
              Local LLM draft{polishModel ? ` · ${polishModel}` : ''} — edit before sending
            </p>
            <pre className="whitespace-pre-wrap font-serif text-[15px] leading-relaxed text-gray-700">
              {polishedDraft}
            </pre>
          </div>
        ) : (
          <div
            className="custom-scrollbar overflow-y-auto bg-white p-8 font-serif text-[15px] leading-relaxed text-gray-700"
            dangerouslySetInnerHTML={{ __html: generateLegalDraft(activePermit) }}
          />
        )}

        <div className="flex flex-wrap justify-end gap-3 rounded-b-2xl border-t border-gray-100 bg-gray-50/50 p-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-5 py-2.5 font-medium text-gray-700 transition-all hover:bg-white hover:shadow-sm"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitState !== 'idle' || brief.confidence === 'blocked'}
            className={`flex items-center gap-2 rounded-lg px-5 py-2.5 font-medium text-white shadow-md transition-all hover:shadow-lg ${
              submitState === 'success'
                ? 'bg-green-600 hover:bg-green-700'
                : 'bg-brand-600 hover:bg-brand-700'
            } ${submitState !== 'idle' || brief.confidence === 'blocked' ? 'cursor-not-allowed opacity-80' : ''}`}
          >
            {submitState === 'submitting' && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitState === 'success' && <Check className="h-4 w-4" />}
            {submitState === 'idle' && <Send className="h-4 w-4" />}
            {submitState === 'submitting' && 'Submitting...'}
            {submitState === 'success' && 'Submitted Successfully'}
            {submitState === 'idle' &&
              (brief.confidence === 'blocked'
                ? 'Draft blocked'
                : 'Submit to Keskkonnaamet')}
          </button>
        </div>
      </div>
    </div>
  );
}
