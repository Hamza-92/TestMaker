import { ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { CustomerLogoCropDialog } from './customer-logo-crop-dialog';

export function CustomerLogoField({
    currentLogoUrl,
    error,
    onChange,
}: {
    currentLogoUrl?: string | null;
    error?: string;
    onChange: (logo: File | null) => void;
}) {
    const input = useRef<HTMLInputElement>(null);
    const uploadButton = useRef<HTMLButtonElement>(null);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);
    const preview = croppedPreview ?? currentLogoUrl;

    useEffect(() => {
        return () => {
            if (croppedPreview) {
                URL.revokeObjectURL(croppedPreview);
            }
        };
    }, [croppedPreview]);

    function selectLogo(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';

        if (!file) {
            return;
        }

        if (
            !['image/png', 'image/jpeg'].includes(file.type) &&
            !(file.type === '' && /\.(png|jpe?g)$/i.test(file.name))
        ) {
            setFileError('Choose a PNG or JPG image.');

            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            setFileError('Choose an image that is 2 MB or smaller.');

            return;
        }

        setFileError(null);
        setPendingFile(file);
    }

    return (
        <div className="space-y-1.5" role="group" aria-label="School Logo">
            <p className="text-sm font-medium">School Logo</p>
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    aria-label={
                        preview ? 'Change school logo' : 'Upload school logo'
                    }
                    className="flex size-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-input bg-muted/30 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => input.current?.click()}
                >
                    {preview ? (
                        <img
                            src={preview}
                            alt=""
                            className="size-full object-cover"
                        />
                    ) : (
                        <ImageIcon
                            aria-hidden="true"
                            className="size-5 text-muted-foreground"
                        />
                    )}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        ref={uploadButton}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => input.current?.click()}
                    >
                        {preview ? 'Change' : 'Upload'}
                    </Button>
                    {preview && (
                        <button
                            type="button"
                            onClick={() => {
                                setCroppedPreview(null);
                                setFileError(null);
                                onChange(null);
                            }}
                            className="text-xs text-destructive hover:underline"
                        >
                            Remove
                        </button>
                    )}
                    <p className="text-xs text-muted-foreground">
                        PNG, JPG · max 2 MB
                    </p>
                </div>
            </div>
            {(fileError || error) && (
                <p role="alert" className="text-xs text-destructive">
                    {fileError || error}
                </p>
            )}
            <input
                ref={input}
                type="file"
                aria-label="School logo image"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={selectLogo}
            />
            {pendingFile && (
                <CustomerLogoCropDialog
                    file={pendingFile}
                    onApply={(logo) => {
                        setCroppedPreview(URL.createObjectURL(logo));
                        setPendingFile(null);
                        onChange(logo);
                    }}
                    onCancel={() => setPendingFile(null)}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        uploadButton.current?.focus();
                    }}
                />
            )}
        </div>
    );
}
