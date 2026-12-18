import { Head, Link } from '@inertiajs/react';
import { ArrowLeftIcon, PrinterIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/tm';
import { cn } from '@/lib/utils';
import {
    GeneratedPaperView,
    paperTotalMarks,
    storageAssetUrl,
} from './generate';
import { ObjectiveAnswerViewControls } from './paper-layouts/objective-answer-view-controls';
import type { ObjectiveAnswerViewMode } from './paper-layouts/objective-answer-view-controls';
import {
    paperToolbarClass,
    paperToolbarPrintClass,
} from './paper-layouts/paper-toolbar-styles';
import {
    paperVersionCodes,
    variantForSet,
} from './paper-layouts/paper-variant';
import { PaperWatermark } from './paper-layouts/paper-watermark';
import {
    getPageDimensions,
    normalizePaperSettings,
} from './paper-layouts/types';
import type { GeneratedPaper } from './paper-layouts/types';

interface Props {
    papers: {
        id: number;
        subject: string | null;
        className: string | null;
        paper: GeneratedPaper;
        enableArabicFont: boolean;
        printSet: { activeSetIndex: number; numSets: number };
    }[];
    schoolDetails: {
        logo: string | null;
        address: string;
        showAddress: boolean;
    };
}

const noop = () => {};
const readOnlyView = {
    printAllSets: false,
    isDownloadingPdf: false,
    canViewSubjectiveAnswers: false,
    canEditWatermark: false,
    pickerTarget: null,
    pickerQuestions: [],
    pickerSearch: '',
    usedQuestionIds: new Set<number>(),
    savedPaperId: null,
    isDraft: false,
    isDirty: false,
    isSavingPaper: false,
    isSavingDraft: false,
    previewOnly: true,
    showSettingsDrawer: false,
    onActiveSetChange: noop,
    onNumSetsChange: noop,
    onViewModeChange: noop,
    onPrintAllSets: noop,
    onDownloadPdf: noop,
    onOpenSavePaperModal: noop,
    onOpenSaveAsTemplate: noop,
    onSaveDraft: noop,
    onGoBack: noop,
    onSaveDraftAndBack: noop,
    onDiscardAndBack: noop,
    onHeaderChange: noop,
    onSettingsChange: noop,
    onBubbleSheetMediumChange: noop,
    onAddSection: noop,
    onEditSection: noop,
    onDeleteSection: noop,
    onMoveSection: noop,
    onShuffleQuestions: noop,
    onEditQuestion: noop,
    onQuestionImageSizeChange: noop,
    onQuestionAnswerLinesChange: noop,
    onQuestionAnswerLineSpacingChange: noop,
    onQuestionAnswerLineStyleChange: noop,
    onRandomQuestion: noop,
    onPickQuestion: noop,
    onAddRandomQuestion: noop,
    onAddCustomQuestion: noop,
    onRemoveQuestion: noop,
    onColumnsChange: noop,
    onPickerSearchChange: noop,
    onPickerSelect: noop,
    onPickerClose: noop,
} satisfies Partial<Parameters<typeof GeneratedPaperView>[0]>;

export default function PrintPreview({ papers, schoolDetails }: Props) {
    const printSheet = useRef<HTMLDivElement>(null);
    const [preparingPrint, setPreparingPrint] = useState(false);
    const [viewMode, setViewMode] = useState<ObjectiveAnswerViewMode>('paper');
    const firstPaper = papers[0].paper;
    const settings = normalizePaperSettings(firstPaper.settings);
    const dimensions = getPageDimensions(
        settings.paperSize,
        settings.orientation,
    );
    const schoolLogoUrl = storageAssetUrl(schoolDetails.logo);

    async function print() {
        const sheet = printSheet.current;

        if (!sheet || preparingPrint) {
            return;
        }

        setPreparingPrint(true);
        const images = Array.from(sheet.querySelectorAll('img'), (image) => {
            image.loading = 'eager';

            return image.decode();
        });
        let timer: number | undefined;

        try {
            await Promise.race([
                Promise.allSettled([document.fonts.ready, ...images]),
                new Promise<void>((resolve) => {
                    timer = window.setTimeout(resolve, 10000);
                }),
            ]);
            window.print();
        } finally {
            window.clearTimeout(timer);
            setPreparingPrint(false);
        }
    }

    return (
        <>
            <Head title="Print Preview" />
            <div
                data-combined-print-preview
                className="min-w-0 pt-4 md:pt-6 print:pt-0"
            >
                <header className="sticky top-0 z-30 mb-3 bg-slate-50 dark:bg-slate-950 print:hidden">
                    <div className={cn(paperToolbarClass, 'justify-between')}>
                        <Button asChild size="sm" className="h-9 px-2.5">
                            <Link href="/papers">
                                <ArrowLeftIcon />
                                Saved Papers
                            </Link>
                        </Button>
                        <h1 className="text-sm font-semibold">Print Preview</h1>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <ObjectiveAnswerViewControls
                                viewMode={viewMode}
                                onViewModeChange={setViewMode}
                                disabled={preparingPrint}
                            />
                            <button
                                type="button"
                                className={cn(
                                    paperToolbarPrintClass,
                                    'focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60',
                                )}
                                disabled={preparingPrint}
                                onClick={() => void print()}
                            >
                                <PrinterIcon className="size-3.5" />
                                {preparingPrint
                                    ? 'Preparing…'
                                    : `Print ${papers.length} papers`}
                            </button>
                        </div>
                    </div>
                </header>
                <div className="overflow-x-auto overflow-y-hidden pb-2 print:overflow-visible print:pb-0">
                    <div
                        ref={printSheet}
                        data-paper-shell
                        data-paper-preview-only
                        data-combined-print={viewMode}
                        className="relative mx-auto bg-white text-black shadow-sm print:shadow-none"
                        style={{
                            width: `${dimensions.width}mm`,
                            padding: `${settings.marginTop}mm ${settings.marginRight}mm ${settings.marginBottom}mm ${settings.marginLeft}mm`,
                        }}
                    >
                        <PaperWatermark
                            type={settings.watermarkType}
                            schoolName={firstPaper.header.schoolName ?? ''}
                            logoUrl={
                                settings.watermarkLogoUrl.trim() ||
                                schoolLogoUrl
                            }
                            textSize={settings.watermarkTextSize}
                            logoSize={settings.watermarkLogoSize}
                            opacity={settings.watermarkOpacity / 100}
                            pageHeightMm={dimensions.height}
                            marginTopMm={settings.marginTop}
                            marginBottomMm={settings.marginBottom}
                        />
                        {papers.map(
                            (
                                {
                                    id,
                                    subject,
                                    className,
                                    paper,
                                    enableArabicFont,
                                    printSet: { activeSetIndex, numSets },
                                },
                                index,
                            ) => {
                                const printablePaper = {
                                    ...paper,
                                    versionCodes: paperVersionCodes(paper, id),
                                    header: {
                                        ...paper.header,
                                        className:
                                            paper.header.className?.trim() ||
                                            className ||
                                            '',
                                        subject:
                                            paper.header.subject?.trim() ||
                                            subject ||
                                            'Subject',
                                    },
                                };

                                return (
                                    <GeneratedPaperView
                                        {...readOnlyView}
                                        key={id}
                                        combinedPrint={
                                            index === 0
                                                ? 'full-header'
                                                : 'compact-header'
                                        }
                                        paper={variantForSet(
                                            printablePaper,
                                            activeSetIndex,
                                        )}
                                        rawPaper={printablePaper}
                                        activeSetIndex={activeSetIndex}
                                        numSets={numSets}
                                        viewMode={viewMode}
                                        settings={
                                            index === 0
                                                ? settings
                                                : normalizePaperSettings(
                                                      paper.settings,
                                                  )
                                        }
                                        totalMarks={paperTotalMarks(paper)}
                                        defaultWatermarkLogoUrl={schoolLogoUrl}
                                        schoolAddress={schoolDetails.address}
                                        showSchoolAddress={
                                            schoolDetails.showAddress
                                        }
                                        enableArabicFont={enableArabicFont}
                                    />
                                );
                            },
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
