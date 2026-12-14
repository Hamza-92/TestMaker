import { CheckIcon, KeyRoundIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PaperViewMode } from './types';

const controls = [
    { mode: 'answer_key', label: 'Answer Key', Icon: KeyRoundIcon },
    { mode: 'answers_on_paper', label: 'Answers on Paper', Icon: CheckIcon },
] as const;

export type ObjectiveAnswerViewMode =
    | 'paper'
    | (typeof controls)[number]['mode'];

export function ObjectiveAnswerViewControls({
    viewMode,
    onViewModeChange,
    disabled = false,
}: {
    viewMode: PaperViewMode;
    onViewModeChange: (mode: ObjectiveAnswerViewMode) => void;
    disabled?: boolean;
}) {
    return controls.map(({ mode, label, Icon }) => {
        const checked = viewMode === mode;

        return (
            <button
                key={mode}
                type="button"
                role="switch"
                aria-checked={checked}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                disabled={disabled}
                onClick={() => onViewModeChange(checked ? 'paper' : mode)}
            >
                <Icon aria-hidden="true" className="size-3.5 text-slate-400" />
                <span className="whitespace-nowrap">{label}</span>
                <span
                    aria-hidden="true"
                    className={cn(
                        'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                        checked
                            ? 'bg-brand-600'
                            : 'bg-slate-200 dark:bg-slate-700',
                    )}
                >
                    <span
                        className={cn(
                            'size-3 rounded-full bg-white shadow-sm transition-transform',
                            checked ? 'translate-x-3' : 'translate-x-0',
                        )}
                    />
                </span>
            </button>
        );
    });
}
