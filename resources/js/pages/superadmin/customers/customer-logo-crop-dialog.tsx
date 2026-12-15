import { ScanIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const LOGO_SIZE = 512;
const IMAGE_DIAGONAL = 0.82;
const FRAME_INSET = 0.04;
const MIN_CROP_SIZE = 0.16;
const TRANSPARENCY_PATTERN = {
    backgroundImage:
        'conic-gradient(#e2e8f0 25%, #f8fafc 0 50%, #e2e8f0 0 75%, #f8fafc 0)',
    backgroundSize: '16px 16px',
};
const ARROW_OFFSETS = new Map([
    ['ArrowLeft', { x: -0.02, y: 0 }],
    ['ArrowRight', { x: 0.02, y: 0 }],
    ['ArrowUp', { x: 0, y: -0.02 }],
    ['ArrowDown', { x: 0, y: 0.02 }],
]);
const CROP_HANDLES = [
    {
        label: 'top left',
        x: -1,
        y: -1,
        className: 'top-0 left-0 cursor-nwse-resize',
    },
    {
        label: 'top right',
        x: 1,
        y: -1,
        className: 'top-0 left-full cursor-nesw-resize',
    },
    {
        label: 'bottom left',
        x: -1,
        y: 1,
        className: 'top-full left-0 cursor-nesw-resize',
    },
    {
        label: 'bottom right',
        x: 1,
        y: 1,
        className: 'top-full left-full cursor-nwse-resize',
    },
];

type Offset = { x: number; y: number };
type Crop = Offset & { size: number };

function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
}

function centeredCrop(size: number): Crop {
    return { x: (1 - size) / 2, y: (1 - size) / 2, size };
}

function adjustCrop(crop: Crop, offset: Offset, handle?: Offset): Crop {
    const edge = 1 - FRAME_INSET;

    if (!handle) {
        return {
            x: clamp(crop.x + offset.x, FRAME_INSET, edge - crop.size),
            y: clamp(crop.y + offset.y, FRAME_INSET, edge - crop.size),
            size: crop.size,
        };
    }

    const anchorX = handle.x < 0 ? crop.x + crop.size : crop.x;
    const anchorY = handle.y < 0 ? crop.y + crop.size : crop.y;
    const maxSize = Math.min(
        handle.x < 0 ? anchorX - FRAME_INSET : edge - anchorX,
        handle.y < 0 ? anchorY - FRAME_INSET : edge - anchorY,
    );
    const size = clamp(
        crop.size + (offset.x * handle.x + offset.y * handle.y) / 2,
        MIN_CROP_SIZE,
        maxSize,
    );

    return {
        x: handle.x < 0 ? anchorX - size : anchorX,
        y: handle.y < 0 ? anchorY - size : anchorY,
        size,
    };
}

export function CustomerLogoCropDialog({
    file,
    onApply,
    onCancel,
    onCloseAutoFocus,
}: {
    file: File;
    onApply: (logo: File) => void;
    onCancel: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const frame = useRef<HTMLDivElement>(null);
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [selection, setSelection] = useState<Crop | null>(null);
    const [exporting, setExporting] = useState(false);
    const drag = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        frameSize: number;
        crop: Crop;
        handle?: Offset;
    } | null>(null);

    useEffect(() => {
        let active = true;
        const url = URL.createObjectURL(file);
        const source = new Image();
        source.src = url;
        void source.decode().then(
            () => {
                if (active) {
                    setImage(source);
                }
            },
            () => {
                if (active) {
                    setError(
                        'This image could not be opened. Choose another PNG or JPG.',
                    );
                }
            },
        );

        return () => {
            active = false;
            URL.revokeObjectURL(url);
        };
    }, [file]);

    const imageDiagonal = image
        ? Math.hypot(image.naturalWidth, image.naturalHeight)
        : 1;
    const width = image
        ? (image.naturalWidth / imageDiagonal) * IMAGE_DIAGONAL
        : 0;
    const height = image
        ? (image.naturalHeight / imageDiagonal) * IMAGE_DIAGONAL
        : 0;
    const left = (1 - width) / 2;
    const top = (1 - height) / 2;
    const crop = selection ?? centeredCrop(Math.max(width, height) + 0.04);

    function startDrag(event: PointerEvent<HTMLElement>, handle?: Offset) {
        if (
            !image ||
            exporting ||
            event.button !== 0 ||
            !event.isPrimary ||
            !frame.current
        ) {
            return;
        }

        event.stopPropagation();
        drag.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            frameSize: frame.current.getBoundingClientRect().width,
            crop,
            handle,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function dragCrop(event: PointerEvent<HTMLDivElement>) {
        const start = drag.current;

        if (!start || start.pointerId !== event.pointerId) {
            return;
        }

        setSelection(
            adjustCrop(
                start.crop,
                {
                    x: (event.clientX - start.startX) / start.frameSize,
                    y: (event.clientY - start.startY) / start.frameSize,
                },
                start.handle,
            ),
        );
    }

    function adjustWithKeyboard(
        event: KeyboardEvent<HTMLElement>,
        handle?: Offset,
    ) {
        const offset = ARROW_OFFSETS.get(event.key);

        if (!offset || !image || exporting) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        setSelection((current) => adjustCrop(current ?? crop, offset, handle));
    }

    function fitWholeLogo() {
        // Fit the image's diagonal inside the circle with room around its corners.
        setSelection(centeredCrop(IMAGE_DIAGONAL / 0.92));
    }

    function useLogo() {
        if (!image || exporting) {
            return;
        }

        setExporting(true);
        setError(null);
        const canvas = document.createElement('canvas');
        canvas.width = LOGO_SIZE;
        canvas.height = LOGO_SIZE;
        const context = canvas.getContext('2d');

        if (!context) {
            setError('The cropped logo could not be saved.');
            setExporting(false);

            return;
        }

        context.imageSmoothingQuality = 'high';
        const outputScale = LOGO_SIZE / crop.size;
        context.drawImage(
            image,
            (left - crop.x) * outputScale,
            (top - crop.y) * outputScale,
            width * outputScale,
            height * outputScale,
        );
        canvas.toBlob((blob) => {
            if (!blob) {
                setError('The cropped logo could not be saved.');
                setExporting(false);

                return;
            }

            onApply(new File([blob], 'school-logo.png', { type: 'image/png' }));
        }, 'image/png');
    }

    const positionedLogo = image && (
        <img
            src={image.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none select-none"
            style={{
                width: `${width * 100}%`,
                height: `${height * 100}%`,
                left: `${left * 100}%`,
                top: `${top * 100}%`,
            }}
        />
    );

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !exporting) {
                    onCancel();
                }
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                className="gap-3 p-4 sm:p-5"
                style={{ width: 'min(29rem, calc(100% - 2rem))' }}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <DialogHeader>
                    <DialogTitle>Crop Logo</DialogTitle>
                </DialogHeader>

                <div
                    ref={frame}
                    className="relative mx-auto aspect-square overflow-hidden rounded-lg bg-muted"
                    style={{
                        ...TRANSPARENCY_PATTERN,
                        width: 'min(100%, 21.5rem, 55dvh)',
                    }}
                >
                    {positionedLogo}
                    {image && (
                        <div
                            role="group"
                            aria-label="Move square crop"
                            tabIndex={0}
                            className="absolute cursor-move touch-none shadow-[0_0_0_400px_rgba(15,23,42,0.42)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                            style={{
                                left: `${crop.x * 100}%`,
                                top: `${crop.y * 100}%`,
                                width: `${crop.size * 100}%`,
                                height: `${crop.size * 100}%`,
                            }}
                            onPointerDown={(event) => startDrag(event)}
                            onPointerMove={dragCrop}
                            onLostPointerCapture={() => {
                                drag.current = null;
                            }}
                            onKeyDown={(event) => adjustWithKeyboard(event)}
                        >
                            <div
                                role="img"
                                aria-label="Circle preview"
                                className="pointer-events-none absolute inset-0 overflow-hidden"
                            >
                                <div className="absolute inset-0 rounded-full border border-white/90 shadow-[0_0_0_400px_rgba(15,23,42,0.42)]" />
                            </div>
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 border border-white/90"
                            />
                            {CROP_HANDLES.map((handle) => (
                                <button
                                    key={handle.label}
                                    type="button"
                                    aria-label={`Resize crop from the ${handle.label} corner`}
                                    disabled={exporting}
                                    className={cn(
                                        'absolute z-10 grid size-6 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-sm focus-visible:bg-ring/50 focus-visible:outline-2 focus-visible:outline-ring',
                                        handle.className,
                                    )}
                                    onPointerDown={(event) =>
                                        startDrag(event, handle)
                                    }
                                    onKeyDown={(event) =>
                                        adjustWithKeyboard(event, handle)
                                    }
                                >
                                    <span
                                        aria-hidden="true"
                                        className="size-2.5 rounded-[2px] border border-slate-700 bg-white"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
                <DialogFooter className="flex-row flex-wrap justify-end">
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mr-auto"
                        onClick={fitWholeLogo}
                        disabled={!image || exporting}
                    >
                        <ScanIcon />
                        Fit whole logo
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={exporting}
                        onClick={onCancel}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        disabled={!image || exporting}
                        onClick={useLogo}
                    >
                        {exporting ? 'Preparing…' : 'Use Logo'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
