export type QatAnswerLineSettings = {
    line_spacing: number;
    default_line_count: number;
    types: Record<number, { line_count: number; show_lines: boolean }>;
};

export function QatAnswerLines({
    settings,
    typeId,
}: {
    settings: QatAnswerLineSettings;
    typeId: number;
}) {
    const type = settings.types[typeId];
    const count = type?.line_count ?? settings.default_line_count;

    if (type?.show_lines === false || count === 0) {
        return null;
    }

    return (
        <div aria-hidden="true" className="mt-1">
            {Array.from({ length: count }, (_, index) => (
                <div
                    key={index}
                    data-qat-answer-line
                    className="break-inside-avoid border-b border-slate-400"
                    style={{ height: settings.line_spacing }}
                />
            ))}
        </div>
    );
}
