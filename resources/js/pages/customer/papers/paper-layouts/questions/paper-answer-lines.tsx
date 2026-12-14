import { cn } from '@/lib/utils';
import { resolvePaperAnswerLineStyle } from '../types';
import type { GeneratedPaperQuestion } from '../types';

export function PaperAnswerLines({
    question,
    boxed = false,
}: {
    question: GeneratedPaperQuestion;
    boxed?: boolean;
}) {
    if (!(question.answerLines > 0)) {
        return null;
    }

    const style = resolvePaperAnswerLineStyle(question.answerLineStyle);
    const ruleCount = style === 'english' ? 4 : style === 'math' ? 2 : 1;
    const spacing = question.answerLineSpacing ?? 20;

    return (
        <div
            aria-hidden="true"
            data-paper-question-divider={boxed ? 't' : undefined}
            className={boxed ? undefined : 'mt-2'}
        >
            {Array.from({ length: question.answerLines }, (_, rowIndex) => (
                <div
                    key={rowIndex}
                    data-paper-answer-line-set
                    className="grid break-inside-avoid"
                    style={{
                        paddingTop: Math.max(0, spacing - 1),
                        rowGap: style === 'math' ? 11 : 7,
                    }}
                >
                    {Array.from({ length: ruleCount }, (_, ruleIndex) => (
                        <div
                            key={ruleIndex}
                            className={cn(
                                'border-b border-slate-400',
                                (style === 'urdu' ||
                                    (style === 'english' &&
                                        (ruleIndex === 1 ||
                                            ruleIndex === 2))) &&
                                    'border-dotted',
                            )}
                        />
                    ))}
                </div>
            ))}
        </div>
    );
}
