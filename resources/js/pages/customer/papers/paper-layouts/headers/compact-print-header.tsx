import { cn } from '@/lib/utils';
import { containsUrduScript } from '../questions/bilingual-question-row';
import { QuestionContent } from '../questions/question-content';
import type { GeneratedPaperHeader } from '../types';
import { formatPaperHeaderDate } from './paper-header-date';

export function CompactPrintHeader({
    header,
    chapterNumbers,
}: {
    header: GeneratedPaperHeader;
    chapterNumbers: string;
}) {
    const fields = [
        ['Class', header.className],
        ['Subject', header.subject],
        ['Marks', String(header.marks ?? '')],
        ['Paper Code', header.paperCode],
        ['Time', header.duration],
        ['Chapters', chapterNumbers],
        ['Date', formatPaperHeaderDate(header.date ?? '')],
    ];

    return (
        <dl
            data-combined-paper-header
            data-compact-print-header
            className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-2 py-1"
        >
            {fields.map(([label, value]) => (
                <div
                    key={label}
                    className="flex min-w-0 items-baseline gap-1.5"
                >
                    <dt className="shrink-0 font-bold">{label}</dt>
                    <dd
                        dir="auto"
                        data-paper-urdu-content={
                            containsUrduScript(value ?? '') || undefined
                        }
                        className={cn(
                            'min-w-0 [overflow-wrap:anywhere]',
                            label === 'Paper Code' && 'font-bold',
                        )}
                    >
                        <QuestionContent
                            as="span"
                            inline
                            value={value?.trim() || '—'}
                        />
                    </dd>
                </div>
            ))}
        </dl>
    );
}
