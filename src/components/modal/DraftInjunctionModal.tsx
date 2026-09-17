import { Check, Loader2, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { PermitProperties } from '../../types';
import { generateLegalDraft } from '../../utils/legalDraft';

interface DraftInjunctionModalProps {
  permit: PermitProperties | null;
  onClose: () => void;
}

type SubmitState = 'idle' | 'submitting' | 'success';

export function DraftInjunctionModal({ permit, onClose }: DraftInjunctionModalProps) {
  const [submitState, setSubmitState] = useState<SubmitState>('idle');

  useEffect(() => {
    if (permit) setSubmitState('idle');
  }, [permit]);

  if (!permit) return null;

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
      <div className="modal-animate flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-gray-100 bg-white shadow-2xl">
        <div className="flex items-center justify-between rounded-t-2xl border-b border-gray-100 bg-gray-50/50 p-6">
          <div>
            <h3
              id="draft-modal-title"
              className="flex items-center gap-2 text-xl font-bold text-gray-800"
            >
              <Sparkles className="h-5 w-5 text-brand-600" />
              AI Agent: Draft Injunction
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Generated via RAG referencing Estonian Nature Conservation Act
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

        <div
          className="custom-scrollbar overflow-y-auto bg-white p-8 font-serif text-[15px] leading-relaxed text-gray-700"
          dangerouslySetInnerHTML={{ __html: generateLegalDraft(permit) }}
        />

        <div className="flex justify-end gap-3 rounded-b-2xl border-t border-gray-100 bg-gray-50/50 p-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-5 py-2.5 font-medium text-gray-700 transition-all hover:bg-white hover:shadow-sm"
          >
            Discard Draft
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitState !== 'idle'}
            className={`flex items-center gap-2 rounded-lg px-5 py-2.5 font-medium text-white shadow-md transition-all hover:shadow-lg ${
              submitState === 'success'
                ? 'bg-green-600 hover:bg-green-700'
                : 'bg-brand-600 hover:bg-brand-700'
            } ${submitState !== 'idle' ? 'cursor-not-allowed opacity-80' : ''}`}
          >
            {submitState === 'submitting' && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitState === 'success' && <Check className="h-4 w-4" />}
            {submitState === 'idle' && <Send className="h-4 w-4" />}
            {submitState === 'submitting' && 'Submitting...'}
            {submitState === 'success' && 'Submitted Successfully'}
            {submitState === 'idle' && 'Submit to Keskkonnaamet'}
          </button>
        </div>
      </div>
    </div>
  );
}
