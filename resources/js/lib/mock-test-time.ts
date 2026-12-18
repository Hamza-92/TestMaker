export function timeLeftLabel(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    return (
        [minutes && minutes + ' min', remainder && remainder + ' sec']
            .filter(Boolean)
            .join(' ') || '0 sec'
    );
}
