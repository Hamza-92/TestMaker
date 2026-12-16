export type QatAnswerLineSettings = {
    line_spacing?: number;
    default_line_spacing?: number;
    default_line_count: number;
    types: Record<
        number,
        { line_count: number; show_lines: boolean; line_spacing?: number }
    >;
};

export function QatAnswerLines({
    settings,
    typeIds,
}: {
    settings: QatAnswerLineSettings;
    typeIds: number[];
}) {
    const layout = typeIds
        .map((id) => settings.types[id])
        .filter((type) => type?.show_lines !== false)
        .map((type) => {
            const spacing = type?.line_spacing ?? settings.default_line_spacing;

            return {
                count: type?.line_count ?? settings.default_line_count,
                height:
                    spacing === undefined
                        ? (settings.line_spacing ?? 20)
                        : spacing * 20,
            };
        })
        .sort(
            (left, right) =>
                right.count - left.count || right.height - left.height,
        )[0];

    if (!layout?.count) {
        return null;
    }

    return (
        <div aria-hidden="true" className="mt-1 w-full">
            {Array.from({ length: layout.count }, (_, index) => (
                <div
                    key={index}
                    data-qat-answer-line
                    className="break-inside-avoid border-b border-slate-400"
                    style={{ height: layout.height }}
                />
            ))}
        </div>
    );
}
