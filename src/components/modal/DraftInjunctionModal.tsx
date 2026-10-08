import { Check, FileText, Loader2, Send, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { EvidencePanels } from '../alerts/EvidencePanels';
import { LEGAL_CORPUS_BY_ID } from '../../legal/corpus';
import { analyzeLegalRisk, formatCitation } from '../../services/legalAgent';
import {
  isLocalExplainEnabled,
  requestLocalExplain,
} from '../../services/localExplain';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import type { PermitCollection, PermitProperties } from '../../types';
import { generateLegalDraft } from '../../utils/legalDraft';

interface DraftInjunctionModalProps {
  permit: PermitProperties | null;
  permits: PermitCollection | null;
  onClose: () => void;
}

type SubmitState = 'idle' | 'submitting' | 'success';
type TabId = 'summary' | 'letter';
type PolishState = 'idle' | 'loading' | 'ready' | 'error';

export function DraftInjunctionModal({
  permit,
  permits: _permits,
  onClose,
}: DraftInjunctionModalProps) {
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [tab, setTab] = useState<TabId>('summary');
  const [enrichedPermit, setEnrichedPermit] = useState<PermitProperties | null>(
    null,
  );
  const [polishState, setPolishState] = useState<PolishState>('idle');
  const [polishError, setPolishError] = useState<string | null>(null);
  const [polishedExplanation, setPolishedExplanation] = useState<string | null>(
    null,
  );
  const [polishedDraft, setPolishedDraft] = useState<string | null>(null);
  const [rankedLawIds, setRankedLawIds] = useState<string[]>([]);
  const explainEnabled = isLocalExplainEnabled();

  useEffect(() => {
    if (!permit) {
      setEnrichedPermit(null);
      return;
    }
    setEnrichedPermit(permit);
    setSubmitState('idle');
    setTab('summary');
    setPolishState('idle');
    setPolishError(null);
    setPolishedExplanation(null);
    setPolishedDraft(null);
    setRankedLawIds([]);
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
      setRankedLawIds(res.rankedLawIds ?? res.usedCitationIds.slice(0, 3));
      setPolishState('ready');
      if (res.draft) setTab('letter');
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

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-md"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-modal-title"
    >
      <div className="modal-animate flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-gray-100 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h3
              id="draft-modal-title"
              className="flex items-center gap-2 text-lg font-bold text-gray-800"
            >
              <Sparkles className="h-5 w-5 text-brand-600" />
              Help with this permit
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              Plain summary · optional letter to the Environmental Board
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-gray-100 px-5 pt-2">
          <button
            type="button"
            onClick={() => setTab('summary')}
            className={`border-b-2 px-3 pb-2 text-sm font-medium ${
              tab === 'summary'
                ? 'border-brand-600 text-brand-800'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            Summary
          </button>
          <button
            type="button"
            onClick={() => setTab('letter')}
            className={`inline-flex items-center gap-1 border-b-2 px-3 pb-2 text-sm font-medium ${
              tab === 'letter'
                ? 'border-brand-600 text-brand-800'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Letter
          </button>
        </div>

        {tab === 'summary' ? (
          <div className="custom-scrollbar overflow-y-auto p-5 font-sans text-sm text-gray-700">
            <EvidencePanels
              brief={brief}
              conflictLayers={activePermit.conflictLayers}
              conflictZoneName={activePermit.conflictZoneName}
              overlapPercent={activePermit.overlapPercent}
              reason={activePermit.reason}
              decision={activePermit.decision}
            />

            {polishedExplanation && (
              <div className="mt-4 rounded-lg border border-brand-100 bg-brand-50/60 p-3">
                <p className="text-xs font-semibold text-brand-800">Clearer wording</p>
                <p className="mt-1 text-xs leading-relaxed text-gray-800">
                  {polishedExplanation}
                </p>
                {rankedLawIds.length > 0 && (
                  <div className="mt-2 border-t border-brand-100/80 pt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-700/80">
                      Preferred law matches (re-ranked)
                    </p>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-gray-700">
                      {rankedLawIds.map((id) => {
                        const chunk = LEGAL_CORPUS_BY_ID[id];
                        return (
                          <li key={id}>
                            {chunk ? formatCitation(chunk) : id}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {explainEnabled && brief.confidence !== 'blocked' && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handlePolish}
                  disabled={polishState === 'loading'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                  {polishState === 'loading' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {polishState === 'loading'
                    ? 'Rewriting…'
                    : 'Make the wording simpler'}
                </button>
                {polishError && (
                  <p className="mt-2 text-[11px] text-amber-800">{polishError}</p>
                )}
              </div>
            )}

            <p className="mt-5 text-[10px] text-gray-400">{brief.disclaimer}</p>
          </div>
        ) : polishedDraft ? (
          <div className="custom-scrollbar overflow-y-auto bg-white p-5 text-[15px] leading-relaxed text-gray-700">
            <p className="mb-3 text-[11px] font-medium text-gray-500">
              Draft letter — edit before you send. Not legal advice.
            </p>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-800">
              {polishedDraft}
            </pre>
          </div>
        ) : (
          <div className="custom-scrollbar overflow-y-auto bg-white p-5">
            <p className="mb-3 font-sans text-[11px] font-medium text-gray-500">
              Draft letter — edit before you send. Not legal advice.
            </p>
            <div
              className="font-serif text-[15px] leading-relaxed text-gray-700"
              dangerouslySetInnerHTML={{ __html: generateLegalDraft(activePermit) }}
            />
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50/50 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white"
          >
            Close
          </button>
          {tab === 'summary' && brief.confidence !== 'blocked' && (
            <button
              type="button"
              onClick={() => setTab('letter')}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              See letter
            </button>
          )}
          {tab === 'letter' && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitState !== 'idle' || brief.confidence === 'blocked'}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white ${
                submitState === 'success' ? 'bg-green-600' : 'bg-brand-600 hover:bg-brand-700'
              } ${submitState !== 'idle' || brief.confidence === 'blocked' ? 'opacity-80' : ''}`}
            >
              {submitState === 'submitting' && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitState === 'success' && <Check className="h-4 w-4" />}
              {submitState === 'idle' && <Send className="h-4 w-4" />}
              {submitState === 'submitting' && 'Sending…'}
              {submitState === 'success' && 'Sent'}
              {submitState === 'idle' && 'Mark as ready to send'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
