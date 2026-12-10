import { cn } from '@/lib/utils';
import { QuestionContent } from '../papers/paper-layouts/questions/question-content';

export const urduFont = "[font-family:'Jameel_Noori_Nastaleeq',serif]";

export function BilingualContent({
    english,
    urdu,
    prompt = false,
}: {
    english: string | null;
    urdu: string | null;
    prompt?: boolean;
}) {
    const hasUrduTitle = english !== null && /\p{Script=Arabic}/u.test(english);

    return (
        <span
            className={cn(
                'block min-w-0 space-y-1 break-words',
                !prompt && 'text-sm',
            )}
        >
            {english && (
                <span
                    dir="auto"
                    lang={hasUrduTitle ? 'ur' : undefined}
                    className={cn('block text-left', hasUrduTitle && urduFont)}
                >
                    <QuestionContent as="span" value={english} />
                </span>
            )}
            {urdu && urdu !== english && (
                <span
                    lang="ur"
                    dir="rtl"
                    className={cn(
                        'block text-start leading-loose',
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
