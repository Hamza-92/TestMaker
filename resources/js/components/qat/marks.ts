export type QatMarksMode = 'per_question' | 'total';

export function blockMarks(
    marks: number,
    required: number,
    mode?: QatMarksMode,
): number {
    return mode === 'total' ? Number(marks) : required * marks;
}
