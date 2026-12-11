import {
    AlertCircleIcon,
    ListFilterIcon,
    LoaderCircleIcon,
    SearchIcon,
} from 'lucide-react';
import type { QatManualSelection } from '@/components/qat/generation-form';
import { QatOrPartnerSelect } from '@/components/qat/or-partner-select';
import { QatStepHeader } from '@/components/qat/step-header';
import { Switch } from '@/components/ui/switch';
import { QatQuestionStatement } from '@/pages/customer/qat/question';

const badgeClass =
    'rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300';

export function QatManualQuestionsCard({
    subjectSelected,
    chaptersSelected,
    loading,
    error,
    types,
    orOptions,
    pairError,
    onPairChange,
    questions,
    selected,
    search,
    typeFilter,
    selectedOnly,
    onSearchChange,
    onTypeChange,
    onSelectedOnlyChange,
    onToggle,
    onMarksChange,
}: QatManualSelection) {
    const ready = subjectSelected && chaptersSelected && !loading && !error;

    return (
        <section
            aria-labelledby="qat-manual-picker-title"
            className="min-w-0 overflow-hidden rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-[#fcfaff] to-indigo-50/60 shadow-sm dark:border-violet-900/50 dark:from-[#2b1c46] dark:via-slate-900 dark:to-[#24223d]"
        >
            <QatStepHeader
                id="qat-manual-picker-title"
                step={4}
                tone="purple"
                title="Pick your questions"
                description="Choose questions and set their marks"
                image="/images/qat/templates.webp"
            />
            <div className="space-y-4 px-5 pb-5 pt-1 sm:px-6">
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative w-full sm:w-52">
                        <SearchIcon
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-3 size-4 text-violet-400"
                        />
                        <input
                            aria-label="Search questions"
                            placeholder="Search questions"
                            value={search}
                            disabled={!ready || selectedOnly}
                            onChange={(event) =>
                                onSearchChange(event.target.value)
                            }
                            className="h-10 w-full rounded-lg border border-violet-200 bg-white pl-9 pr-3 text-xs outline-none transition-colors focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                    </div>
                    <select
                        aria-label="Filter question type"
                        value={typeFilter}
                        disabled={!ready || selectedOnly}
                        onChange={(event) => onTypeChange(event.target.value)}
                        className="h-10 w-full rounded-lg border border-violet-200 bg-white px-3 text-xs outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-40"
                    >
                        <option value="">All question types</option>
                        {types.map((type) => (
                            <option key={type.id} value={type.id}>
                                {type.name} ({type.total})
                            </option>
                        ))}
                    </select>
                    <div className="flex h-10 items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 shadow-sm transition-colors hover:border-violet-400 hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-violet-600 dark:hover:bg-violet-950/50 sm:ml-auto">
                        <label
                            htmlFor="qat-manual-selected-only"
                            className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                            Selected only
                        </label>
                        <Switch
                            id="qat-manual-selected-only"
                            aria-label="Selected only"
                            checked={selectedOnly}
                            disabled={!ready}
                            onCheckedChange={onSelectedOnlyChange}
                            className="data-[state=checked]:bg-violet-600"
                        />
                    </div>
                </div>
                {ready && orOptions.length > 0 && (
                    <div className="flex flex-wrap gap-2 rounded-xl border border-violet-100 bg-white/70 p-2.5 dark:border-violet-900 dark:bg-slate-900/70">
                        {orOptions.map((option) => (
                            <div
                                key={option.typeId}
                                className="flex min-w-0 max-w-full items-center gap-2 rounded-lg bg-violet-50 px-2 py-1 dark:bg-violet-950/50 [&>[data-slot=select-trigger]]:max-w-[60%]"
                            >
                                <span className="min-w-0 break-words text-xs font-semibold text-violet-900 dark:text-violet-200">
                                    {option.typeName}
                                </span>
                                <QatOrPartnerSelect
                                    option={option}
                                    onChange={onPairChange}
                                />
                            </div>
                        ))}
                    </div>
                )}
                {ready && pairError && (
                    <p
                        role="status"
                        className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                    >
                        {pairError}
                    </p>
                )}
                {error ? (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                        <AlertCircleIcon
                            aria-hidden="true"
                            className="mt-0.5 size-4 shrink-0"
                        />
                        {error}
                    </div>
                ) : !ready ? (
                    <p
                        role="status"
                        className="flex items-center gap-2 rounded-xl border border-violet-100 bg-white/80 p-5 text-xs text-slate-500 dark:border-violet-900 dark:bg-slate-900/70 dark:text-slate-400"
                    >
                        {loading && (
                            <LoaderCircleIcon
                                aria-hidden="true"
                                className="size-4 animate-spin text-violet-500 motion-reduce:animate-none"
                            />
                        )}
                        {loading
                            ? 'Loading questions…'
                            : subjectSelected
                              ? 'Select chapters to see their questions.'
                              : 'Select a class and subject to see questions.'}
                    </p>
                ) : (
                    <div
                        role="region"
                        aria-label="Available questions"
                        tabIndex={0}
                        className="max-h-[60vh] space-y-2.5 overflow-y-auto rounded-xl border border-violet-100 bg-white/50 p-2 outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-violet-900/70 dark:bg-slate-950/20 sm:p-3"
                    >
                        {questions.map((question) => {
                            const checked = Object.hasOwn(
                                selected,
                                question.id,
                            );

                            return (
                                <div
                                    key={question.id}
                                    style={{
                                        contentVisibility: 'auto',
                                        containIntrinsicSize: 'auto 160px',
                                    }}
                                    className={`rounded-xl border p-3 transition-colors ${checked ? 'border-brand-400 bg-sky-50 shadow-sm dark:border-brand-500 dark:bg-sky-950/40' : 'border-slate-200 bg-white hover:border-violet-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-violet-700'}`}
                                >
                                    <label className="flex cursor-pointer items-start gap-2.5">
                                        <input
                                            type="checkbox"
                                            aria-label={`Select question ${question.id}`}
                                            checked={checked}
                                            onChange={() =>
                                                onToggle(question.id)
                                            }
                                            className="mt-1 size-4 shrink-0 accent-brand-600"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <QatQuestionStatement
                                                question={question}
                                            />
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                <span className="rounded-md border border-brand-200 bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-800 dark:border-brand-500/50 dark:bg-brand-500/20 dark:text-brand-200">
                                                    {question.type_name}
                                                </span>
                                                <span className={badgeClass}>
                                                    {question.chapter_name}
                                                </span>
                                                {question.topic_name && (
                                                    <span
                                                        className={badgeClass}
                                                    >
                                                        {question.topic_name}
                                                    </span>
                                                )}
                                                {question.source_label && (
                                                    <span
                                                        className={badgeClass}
                                                    >
                                                        {question.source_label}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </label>
                                    {checked && (
                                        <div className="mt-2 flex items-center gap-2 pl-[26px]">
                                            <label
                                                htmlFor={`qat-manual-marks-${question.id}`}
                                                className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                                            >
                                                Marks:
                                            </label>
                                            <input
                                                id={`qat-manual-marks-${question.id}`}
                                                aria-label={`Question ${question.id} marks`}
                                                type="number"
                                                min={0.01}
                                                max={20}
                                                step={0.01}
                                                value={selected[question.id]}
                                                onChange={(event) =>
                                                    onMarksChange(
                                                        question.id,
                                                        Number(
                                                            event.target.value,
                                                        ),
                                                    )
                                                }
                                                className="h-8 w-20 rounded-lg border border-sky-200 bg-white px-2 text-xs font-medium outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                                            />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        {!questions.length && (
                            <div className="flex flex-col items-center gap-2 px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                                <ListFilterIcon
                                    aria-hidden="true"
                                    className="size-7 text-violet-300 dark:text-violet-600"
                                />
                                {selectedOnly
                                    ? 'No questions selected yet.'
                                    : search || typeFilter
                                      ? 'No questions match your filters.'
                                      : 'No questions are available for these chapters.'}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
