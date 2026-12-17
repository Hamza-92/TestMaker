import { cn } from '@/lib/utils';
import { QuestionContent } from '../papers/paper-layouts/questions/question-content';

export const urduFont = "[font-family:'Jameel_Noori_Nastaleeq',serif]";

export function BilingualContent({
    english,
    urdu,
    prompt = false,
    sideBySide = false,
}: {
    english: string | null;
    urdu: string | null;
    prompt?: boolean;
    sideBySide?: boolean;
}) {
    const hasUrduTitle = english !== null && /\p{Script=Arabic}/u.test(english);

    return (
        <span
            className={cn(
                'min-w-0 break-words',
                sideBySide && english && urdu && urdu !== english
                    ? 'grid grid-cols-2 items-center gap-x-3 sm:gap-x-5'
                    : 'block space-y-1',
                !prompt && 'text-sm',
            )}
        >
            {english && (
                <span
                    dir="auto"
                    lang={hasUrduTitle ? 'ur' : undefined}
                    className={cn(
                        'block min-w-0 text-left',
                        hasUrduTitle && urduFont,
                        sideBySide &&
                            hasUrduTitle &&
                            'text-right text-lg leading-8',
                    )}
                >
                    <QuestionContent as="span" value={english} />
                </span>
            )}
            {urdu && urdu !== english && (
                <span
                    lang="ur"
                    dir="rtl"
                    className={cn(
                        'block min-w-0 text-start',
                        sideBySide ? 'leading-8' : 'leading-loose',
                        urduFont,
                        prompt ? 'text-xl' : 'text-lg',
                    )}
                >
                    <QuestionContent as="span" value={urdu} />
                </span>
            )}
        </span>
    );
}
