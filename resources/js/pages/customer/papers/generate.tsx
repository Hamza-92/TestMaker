import {
    Combobox,
    ComboboxButton,
    ComboboxOption,
    ComboboxOptions,
} from '@headlessui/react';

import { Head, router, usePage } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    BookmarkIcon,
    BookOpenIcon,
    ChevronDownIcon,
    CheckIcon,
    CircleDotIcon,
    ClockIcon,
    DownloadIcon,
    FileTextIcon,
    GraduationCapIcon,
    GripVerticalIcon,
    KeyRoundIcon,
    LayersIcon,
    LayoutTemplateIcon,
    ListChecksIcon,
    Link2Icon,
    LockKeyholeIcon,
    Loader2Icon,
    MinusIcon,
    PencilIcon,
    PlusIcon,
    PrinterIcon,
    CopyIcon,
    RectangleHorizontalIcon,
    RectangleVerticalIcon,
    RotateCcwIcon,
    SaveIcon,
    SearchIcon,
    SearchXIcon,
    SettingsIcon,
    ShuffleIcon,
    SparklesIcon,
    Trash2Icon,
    XIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { Button, Card } from '@/components/tm';
import type { ComboboxOptionItem } from '@/components/ui/floating-combobox';
import { FloatingCombobox } from '@/components/ui/floating-combobox';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { iconCardStyle, iconContainerStyle } from '@/lib/icon-appearance';
import { patternIcon } from '@/lib/pattern-appearance';
import { cn } from '@/lib/utils';
import type { Auth } from '@/types/auth';
import {
    createBalancedQuestionSelectionState,
    pickBalancedQuestions,
    recordBalancedQuestion,
} from './balanced-question-picker';
import { createPaperGenerationId } from './paper-generation-id';
import {
    AnswerKeySheet,
    SubjectiveAnswerSheet,
} from './paper-layouts/answer-key-sheet';
import {
    BubbleSheet,
    defaultBubbleSheetHeading,
} from './paper-layouts/bubble-sheet';
import { ConfirmDialog } from './paper-layouts/confirm-dialog';
import { GoBackDialog } from './paper-layouts/go-back-dialog';
import { BannerExamHeader } from './paper-layouts/headers/banner-exam-header';
import { CenteredExamHeader } from './paper-layouts/headers/centered-exam-header';
import { ClassicExamHeader } from './paper-layouts/headers/classic-exam-header';
import { CompactPrintHeader } from './paper-layouts/headers/compact-print-header';
import { FormalExamHeader } from './paper-layouts/headers/formal-exam-header';
import { LegacyExamHeader } from './paper-layouts/headers/legacy-exam-header';
import type { LegacyHeaderTemplate } from './paper-layouts/headers/legacy-exam-header';
import { formatPaperHeaderDate } from './paper-layouts/headers/paper-header-date';
import { TabularExamHeader } from './paper-layouts/headers/tabular-exam-header';
import { preferredPaperSettings } from './paper-layouts/paper-preferences';
import type { PaperPreferences } from './paper-layouts/paper-preferences';
import { PaperSettingsDrawer } from './paper-layouts/paper-settings-drawer';
import {
    paperToolbarClass,
    paperToolbarPrintClass,
} from './paper-layouts/paper-toolbar-styles';
import {
    SET_LABELS,
    setLabelFor,
    variantForSet,
} from './paper-layouts/paper-variant';
import { PaperWatermark } from './paper-layouts/paper-watermark';
import { updateQuestionImage } from './paper-layouts/questions/paper-image-edit';
import type { PaperImageChange } from './paper-layouts/questions/paper-image-edit';
import { PaperImageEditor } from './paper-layouts/questions/paper-image-editor';
import type { PaperImageTarget } from './paper-layouts/questions/paper-image-editor';
import {
    ArabicQuestionFontProvider,
    QuestionContent,
} from './paper-layouts/questions/question-content';
import type {
    PassageQuestionEdit,
    QuestionOptionEdit,
} from './paper-layouts/questions/question-edit-modal';
import { SaveAsTemplateModal } from './paper-layouts/save-as-template-modal';
import type { SaveAsTemplateValues } from './paper-layouts/save-as-template-modal';
import { SavePaperModal } from './paper-layouts/save-paper-modal';
import type { SavePaperValues } from './paper-layouts/save-paper-modal';
// Lazy-loaded: this modal pulls in browser-only editors (tinymce, mathlive)
// that have no SSR-safe exports. A static import drags them into the SSR
// module graph and crashes server rendering of /papers/generate with
// "mathlive does not provide an export named 'MathfieldElement'". Lazy loading
// keeps them out of SSR — the modal only ever mounts client-side on demand.
const QuestionEditModal = lazy(() =>
    import('./paper-layouts/questions/question-edit-modal').then((module) => ({
        default: module.QuestionEditModal,
    })),
);
const ESheetView = lazy(() =>
    import('./paper-layouts/e-sheet/e-sheet-view').then((module) => ({
        default: module.ESheetView,
    })),
);
import { FederalSubjectiveOrSection } from './paper-layouts/sections/federal-subjective-or-section';
import { MultipartSection } from './paper-layouts/sections/multipart-section';
import { SectionEditModal } from './paper-layouts/sections/section-edit-modal';
import { pickSectionTemplate } from './paper-layouts/templates';
import type { SectionTemplateProps } from './paper-layouts/templates/template-props';
import {
    clampSectionColumns,
    DEFAULT_PAPER_SETTINGS,
    getPageDimensions,
    PAPER_URDU_FONT_METRICS,
    normalizePaperSettings,
    objectiveSectionQuestionCount,
    paperChapterNumbers,
    paperPartLabel,
    resolveOrGroupLabel,
} from './paper-layouts/types';
import type { PaperHeaderTemplate, PaperLayout } from './paper-layouts/types';
import type {
    GeneratedPaper,
    GeneratedPaperHeader,
    GeneratedMultipartPart,
    GeneratedPaperQuestion,
    GeneratedPaperSection,
    GeneratedPaperSectioning,
    PaperAnswerLineStyle,
    PaperImageSize,
    PaperQuestionOption,
    PaperSettings,
    PaperViewMode,
} from './paper-layouts/types';

function printablePapers(): HTMLElement[] {
    return Array.from(
        document.querySelectorAll<HTMLElement>(
            '[data-paper-shell] [data-print-paper][data-paper-set-index]',
        ),
    ).sort(
        (left, right) =>
            Number(left.dataset.paperSetIndex) -
                Number(right.dataset.paperSetIndex) ||
            Number(left.dataset.paperCopyIndex) -
                Number(right.dataset.paperCopyIndex),
    );
}

interface Pattern {
    id: number;
    name: string;
    icon?: string | null;
    color?: string | null;
    paper_layouts: Record<string, PaperLayout>;
}

interface PatternClass {
    pattern_id: number;
    id: number;
    name: string;
    color?: string | null;
    circular_labels_default: boolean;
}

interface ClassSubject {
    pattern_id: number;
    class_id: number;
    subject_id: number;
    name: string;
    color?: string | null;
    name_ur?: string | null;
    medium?: ContentMedium | null;
    objective_layout?: 'standard' | 'federal-row' | 'pecta-single-line' | null;
    objective_bubbles?: boolean | number | null;
    federal_single_question_type_ids?: number[] | null;
    federal_optional_or_question_type_ids?: number[] | null;
    is_arabic: boolean;
}

interface Topic {
    id: number;
    name: string;
    name_eng?: string | null;
    name_ur?: string | null;
    question_count?: number;
    locked?: boolean;
    smart_excluded?: boolean;
}

interface Chapter {
    id: number;
    name: string;
    name_eng?: string | null;
    name_ur?: string | null;
    chapter_number: number | null;
    group_name: string | null;
    group_heading: string | null;
    question_count?: number;
    locked?: boolean;
    smart_excluded?: boolean;
    topics: Topic[];
}

function splitChapterColumns<T>(
    items: T[],
    estimateHeight: (item: T) => number,
): [T[], T[]] {
    const heights = items.map(estimateHeight);
    const halfHeight = heights.reduce((sum, height) => sum + height, 0) / 2;
    let splitIndex = 1;
    let firstColumnHeight = heights[0] ?? 0;

    while (
        splitIndex < heights.length - 1 &&
        firstColumnHeight + heights[splitIndex] / 2 < halfHeight
    ) {
        firstColumnHeight += heights[splitIndex];
        splitIndex++;
    }

    return [items.slice(0, splitIndex), items.slice(splitIndex)];
}

function chapterNumbersForSelection(
    chapters: Chapter[] | null,
    selectedChapterIds: number[],
): number[] {
    const selectedIds = new Set(selectedChapterIds);

    return [
        ...new Set(
            (chapters ?? [])
                .filter((chapter) => selectedIds.has(chapter.id))
                .map((chapter) => chapter.chapter_number)
                .filter(
                    (number): number is number =>
                        number !== null &&
                        Number.isInteger(number) &&
                        number > 0,
                ),
        ),
    ].sort((left, right) => left - right);
}

function selectableTopicIds(chapter: Chapter): number[] {
    return chapter.locked
        ? []
        : chapter.topics
              .filter((topic) => !topic.locked)
              .map((topic) => topic.id);
}

function isChapterSelectable(chapter: Chapter): boolean {
    return (
        !chapter.locked &&
        (chapter.topics.length === 0 || selectableTopicIds(chapter).length > 0)
    );
}

interface ChapterGroup {
    heading: string | null;
    items: Chapter[];
}

interface SavedPaperProp {
    id: number;
    name: string;
    is_draft: boolean;
    paper: GeneratedPaper;
    questionPoolsByType: Record<number, ManualQuestion[]>;
    questionSelection: QuestionSelectionState;
    /** Plain-object form of the chapter→topic selection map (Sets are not JSON-serializable). */
    chapterSelection: Record<string, number[]> | null;
    meta: {
        pattern: ComboboxOptionItem;
        klass: ComboboxOptionItem;
        subject: ComboboxOptionItem;
    } | null;
    pdfState?: Partial<PaperPdfState> | null;
}

interface PaperPdfState {
    activeSetIndex: number;
    numSets: number;
    viewMode: PaperViewMode;
}

function serializeChapterSelection(
    selected: Record<number, Set<number>>,
): Record<number, number[]> {
    const out: Record<number, number[]> = {};

    for (const [key, value] of Object.entries(selected)) {
        out[Number(key)] = [...value];
    }

    return out;
}

function deserializeChapterSelection(
    plain: Record<string, number[]> | null | undefined,
): Record<number, Set<number>> {
    if (!plain) {
        return {};
    }

    const out: Record<number, Set<number>> = {};

    for (const [key, value] of Object.entries(plain)) {
        out[Number(key)] = new Set(value);
    }

    return out;
}

function sectionHeadingNumber(
    sections: GeneratedPaperSection[],
    sectionIndex: number,
): number | null {
    const section = sections[sectionIndex];

    if (section.category === 'Subjective Questions') {
        if (section.orRole === 'alternative' && !section.layoutNumberGroup) {
            return null;
        }

        const currentKey =
            section.layoutNumberGroup ?? section.orGroupId ?? section.id;
        const numberKeys = sections
            .slice(0, sectionIndex)
            .filter(
                (candidate) => candidate.category === 'Subjective Questions',
            )
            .map(
                (candidate) =>
                    candidate.layoutNumberGroup ??
                    candidate.orGroupId ??
                    candidate.id,
            )
            .filter((key) => key !== currentKey);

        return 2 + new Set(numberKeys).size;
    }

    if (section.category === 'Objective Questions') {
        return sections.findIndex(
            (candidate) =>
                candidate.category === 'Objective Questions' &&
                candidate.orRole !== 'alternative',
        ) === sectionIndex
            ? 1
            : null;
    }

    return null;
}

function sharedNumberPresentation(
    sections: GeneratedPaperSection[],
    sectionIndex: number,
): {
    showNumber: boolean;
    englishPart: string | null;
    urduPart: string | null;
} {
    const section = sections[sectionIndex];
    const group = section.layoutNumberGroup;

    if (!group) {
        return { showNumber: true, englishPart: null, urduPart: null };
    }

    const members = sections
        .filter((candidate) => candidate.layoutNumberGroup === group)
        .sort(
            (left, right) =>
                (left.layoutItemOrder ?? Number.MAX_SAFE_INTEGER) -
                (right.layoutItemOrder ?? Number.MAX_SAFE_INTEGER),
        );
    const typeIds = Array.from(
        new Set(members.map((candidate) => candidate.questionTypeId)),
    );
    const partIndex = Math.max(0, typeIds.indexOf(section.questionTypeId));
    const englishPart = paperPartLabel(partIndex, 'English');

    return {
        showNumber:
            sections.findIndex(
                (candidate) => candidate.layoutNumberGroup === group,
            ) === sectionIndex,
        englishPart,
        urduPart: paperPartLabel(partIndex, 'Urdu'),
    };
}

interface AppliedTemplate {
    id: number;
    name: string;
    settings: Partial<PaperSettings>;
    structure: {
        sections: Array<{
            questionTypeId: number | null;
            category: string;
            title: string;
            requiredQuestions: number;
            totalQuestions: number;
            marksEach: number;
            columns?: number;
            orPairingId?: number | null;
            orQuestionTypeId?: number | null;
            orGroupTypeIds?: number[] | null;
            orRole?: 'primary' | 'alternative' | null;
            layoutNumberGroup?: string | null;
            layoutItemOrder?: number | null;
        }>;
        total_marks?: number;
    };
}

interface Props {
    schoolDetails: {
        name: string;
        address: string;
        showAddress: boolean;
        logo: string | null;
    };
    patterns: Pattern[];
    patternClasses: PatternClass[];
    classSubjects: ClassSubject[];
    sourceOptions: SourceOption[];
    savedPaper?: SavedPaperProp;
    autoDownloadPdf?: boolean;
    appliedTemplate?: AppliedTemplate;
    initialPatternId?: number | null;
    canViewSubjectiveAnswers: boolean;
    canEditWatermark: boolean;
    paperDefaults?: PaperPreferences | null;
}

interface SourceOption {
    value: string;
    label: string;
}

type StepState = 'active' | 'done' | 'upcoming';
type FormStep = 'chapters' | 'questions';
type SelectionMode = 'automatic' | 'manual';
type SourceFilterKey = string;
type SectionCategory = 'Objective Questions' | 'Subjective Questions';
type QuestionSectionField =
    | 'requiredQuestions'
    | 'marksPerQuestion'
    | 'choiceQuestions';

interface QuestionSelectionRow {
    id: string;
    chapterNumbers?: string;
    requiredQuestions: string;
    marksPerQuestion: string;
    choiceQuestions: string;
    selectedQuestionIds: number[];
    /** Legacy two-way OR selections. Kept for old drafts/templates. */
    orSelectedQuestionIds?: number[];
    /** Selected question IDs keyed by each alternative question type. */
    orSelectedQuestionIdsByType?: Record<string, number[]>;
}

interface MultipartTypeOption {
    id: number;
    name: string;
    nameUrdu?: string | null;
    headingEnglish?: string | null;
    headingUrdu?: string | null;
    questionTextRtl: boolean;
}

interface MultipartConfig {
    id: number;
    maxParts: number;
    choiceCount: number;
    headingEnglish?: string | null;
    headingUrdu?: string | null;
    partTypes: MultipartTypeOption[];
}

type PaperSectioningConfig = Pick<
    GeneratedPaperSectioning,
    'active' | 'groups' | 'custom'
>;

const INACTIVE_PAPER_SECTIONING: PaperSectioningConfig = {
    active: false,
    groups: [],
};

interface MultipartPartRow {
    id: string;
    questionTypeId: number | null;
    chapterNumbers: string;
    choiceQuestions: string;
    requiredQuestions: string;
    marksPerQuestion: string;
    selectedQuestionIds: number[];
}

interface MultipartSelectionState {
    id: string;
    /** Cards with the same ID share a heading and choice setting. */
    sectionId?: string;
    sectionChoiceCount?: number | null;
    configId: number;
    rows: MultipartPartRow[];
    selectionMode: SelectionMode;
    /** Compatibility values retained until multipart generation is finalized. */
    partTypeIds: number[];
    questionCount: string;
    choiceCount: string;
    marksPerPart: string;
}
interface QuestionTypePairing {
    id: number;
    questionTypeIds: number[];
}

interface OrTypeOption {
    id: number;
    label: string;
    questionTypeIds: number[];
    disabled?: boolean;
}

interface QuestionSelectionSection {
    id: string;
    questionTypeId: number;
    category: SectionCategory;
    title: string;
    titleEnglish?: string | null;
    titleUrdu?: string | null;
    heading?: string;
    headingEnglish?: string | null;
    headingUrdu?: string | null;
    questionTextRtl: boolean;
    availableCount: number;
    /** Default column count (1–5) for this question type, from the DB. */
    columnPerRow: number;
    sortOrder?: number | null;
    layoutNumberGroup?: string | null;
    layoutItemOrder?: number | null;
    layoutOrGroupId?: number | null;
    /** User disabled the scoped OR group for this generated paper only. */
    layoutOrGroupDisabled?: boolean;
    selectionMode?: SelectionMode;
    showChapterField?: boolean;
    orPairingId?: number | null;
    /** Legacy single alternative type. */
    orQuestionTypeId?: number | null;
    /** All question types in this OR group, including this section. */
    orGroupTypeIds?: number[];
    /** Alternative members for the primary section in this OR group. */
    orAlternativeQuestionTypeIds?: number[];
    rows: QuestionSelectionRow[];
}

function orAlternativeTypeIds(
    section: Pick<
        QuestionSelectionSection,
        | 'questionTypeId'
        | 'orQuestionTypeId'
        | 'orAlternativeQuestionTypeIds'
        | 'orGroupTypeIds'
    >,
): number[] {
    if (
        Array.isArray(section.orGroupTypeIds) &&
        section.orGroupTypeIds.length > 1 &&
        section.orGroupTypeIds[0] !== section.questionTypeId
    ) {
        return [];
    }

    if (Array.isArray(section.orAlternativeQuestionTypeIds)) {
        return section.orAlternativeQuestionTypeIds.filter(
            (id) => id !== section.questionTypeId,
        );
    }

    if (Array.isArray(section.orGroupTypeIds)) {
        return section.orGroupTypeIds.filter(
            (id) => id !== section.questionTypeId,
        );
    }

    return typeof section.orQuestionTypeId === 'number'
        ? [section.orQuestionTypeId]
        : [];
}

function orGroupTypeIds(
    section: Pick<
        QuestionSelectionSection,
        'questionTypeId' | 'orQuestionTypeId' | 'orGroupTypeIds'
    >,
): number[] {
    return Array.from(
        new Set([section.questionTypeId, ...orAlternativeTypeIds(section)]),
    );
}

function rowOrSelectedQuestionIds(
    row: QuestionSelectionRow,
    typeId: number,
): number[] {
    return (
        row.orSelectedQuestionIdsByType?.[String(typeId)] ??
        row.orSelectedQuestionIds ??
        []
    );
}
function questionTypeTitleForMedium(
    section: Pick<
        QuestionSelectionSection,
        'title' | 'titleEnglish' | 'titleUrdu'
    >,
    medium: ContentMedium,
): string {
    if (medium === 'Urdu') {
        return (
            section.titleUrdu?.trim() ||
            section.titleEnglish?.trim() ||
            section.title
        );
    }

    return section.titleEnglish?.trim() || section.title;
}

function questionSectionSelectionMode(
    section: Pick<QuestionSelectionSection, 'selectionMode'>,
): SelectionMode {
    return section.selectionMode ?? 'automatic';
}
interface QuestionSelectionState {
    multipart?: MultipartSelectionState[];
    multipartChoiceCount?: number | null;
    globalFilters: Record<SourceFilterKey, boolean>;
    sections: QuestionSelectionSection[];
    totalMarks: number;
}

interface QuestionTypeCount {
    id: string;
    questionTypeId: number;
    category: SectionCategory;
    title: string;
    titleEnglish?: string | null;
    titleUrdu?: string | null;
    heading?: string;
    headingEnglish?: string | null;
    headingUrdu?: string | null;
    questionTextRtl: boolean;
    availableCount: number;
    columnPerRow: number;
    sortOrder?: number | null;
    layoutNumberGroup?: string | null;
    layoutItemOrder?: number | null;
    layoutOrGroupId?: number | null;
}

type ContentMedium = 'English' | 'Urdu' | 'Both';

interface ManualQuestion {
    id: number;
    verseLayout?: boolean;
    summaryText: string;
    summaryTextEn?: string | null;
    summaryTextUr?: string | null;
    descriptionTextEn?: string | null;
    descriptionTextUr?: string | null;
    medium?: ContentMedium | null;
    schemaKey: string;
    isObjective: boolean;
    optionsOnly?: boolean;
    content: Record<string, unknown>;
    source: string | null;
    sourceLabel: string | null;
    difficulty: string | null;
    chapter: {
        id: number;
        name: string;
        chapterNumber: number | null;
    };
    topic: {
        id: number;
        name: string;
    } | null;
}

type ManualPickerSide = 'primary' | 'alternative';

interface ManualPickerRow {
    multipartSelectionId?: string;
    chapterNumbers?: string;
    section: QuestionSelectionSection;
    row: QuestionSelectionRow;
    target: number;
    side: ManualPickerSide;
    alternativeTypeId?: number;
    questionTypeId: number;
    selectedQuestionIds: number[];
    title: string;
}

interface ManualPickerTarget {
    sectionId: string;
    rowId: string;
    side: ManualPickerSide;
    alternativeTypeId?: number;
}

interface PaperQuestionPickerTarget {
    sectionId: string;
    questionId: string;
}

interface PaperSectionEditorTarget {
    sectionId: string;
}

interface PaperQuestionEditorTarget {
    sectionId: string;
    questionId: string;
}

function findSectionQuestion(
    section: GeneratedPaperSection | undefined,
    questionId: string,
): { question: GeneratedPaperQuestion; questionTypeId: number | null } | null {
    if (!section) {
        return null;
    }

    const question = section.questions.find((item) => item.id === questionId);

    if (question) {
        return { question, questionTypeId: section.questionTypeId };
    }

    for (const row of section.multipart?.rows ?? []) {
        const part = row.parts.find((item) => item.question.id === questionId);

        if (part) {
            return { question: part.question, questionTypeId: part.typeId };
        }
    }

    return null;
}

function updateSectionQuestion(
    section: GeneratedPaperSection,
    questionId: string,
    update: (question: GeneratedPaperQuestion) => GeneratedPaperQuestion,
): GeneratedPaperSection {
    return {
        ...section,
        questions: section.questions.map((question) =>
            question.id === questionId ? update(question) : question,
        ),
        multipart: section.multipart
            ? {
                  ...section.multipart,
                  rows: section.multipart.rows.map((row) => ({
                      ...row,
                      parts: row.parts.map((part) =>
                          part.question.id === questionId
                              ? { ...part, question: update(part.question) }
                              : part,
                      ),
                  })),
              }
            : section.multipart,
    };
}

function applyOptionEdits(
    options: PaperQuestionOption[],
    edits: QuestionOptionEdit[],
    passageQuestionId?: string,
): PaperQuestionOption[] {
    return options.map((option) => {
        const edit = edits.find(
            (item) =>
                item.optionId === option.id &&
                item.passageQuestionId === passageQuestionId,
        );

        return edit ? { ...option, text: edit.text } : option;
    });
}

function usesFederalQuestionCell(
    paper: GeneratedPaper,
    section: GeneratedPaperSection,
): boolean {
    return (
        paper.settings?.paperLayout === 'federal-board' &&
        !paper.sectioning?.custom &&
        section.category === 'Subjective Questions' &&
        !section.multipart &&
        (section.federalSingleQuestion === true ||
            section.federalOrFallback === true ||
            (Boolean(section.orGroupId && section.orRole) &&
                paper.sections.some(
                    (candidate) =>
                        candidate.orGroupId === section.orGroupId &&
                        candidate.orRole !== section.orRole,
                )))
    );
}

interface PaperQuestionPoolFilters {
    chapterIds: number[];
    topicIds: number[];
    sources: string[];
}

type AddPaperSectionKind = 'standard' | 'or' | 'multipart';

interface AddPaperStandardSectionValues {
    kind: 'standard';
    questionTypeId: number;
    requiredQuestions: number;
    totalQuestions: number;
    marksEach: number;
    selectedQuestions: ManualQuestion[];
    poolQuestions: ManualQuestion[];
}

interface AddPaperOrSectionValues {
    kind: 'or';
    pairingId: number;
    requiredQuestions: number;
    totalQuestions: number;
    marksEach: number;
    members: Array<{
        questionTypeId: number;
        selectedQuestions: ManualQuestion[];
        poolQuestions: ManualQuestion[];
    }>;
}

interface AddPaperMultipartPartValues {
    questionTypeId: number;
    marksEach: number;
    selectedQuestion: ManualQuestion;
    poolQuestions: ManualQuestion[];
}

interface AddPaperMultipartCardValues {
    parts: AddPaperMultipartPartValues[];
}

interface AddPaperMultipartSectionValues {
    kind: 'multipart';
    choiceCount: number | null;
    cards: AddPaperMultipartCardValues[];
}

type AddPaperSectionValues =
    | AddPaperStandardSectionValues
    | AddPaperOrSectionValues
    | AddPaperMultipartSectionValues;

const CHAPTER_ONLY_SELECTION = -1;
/**
 * Per-paper localStorage key. Using one key per paper id (and a "new" bucket
 * for unsaved papers) prevents drafts from clobbering each other when the user
 * edits multiple papers in sequence. The "new" bucket is also cleared whenever
 * a new paper is saved, so it doesn't leak into a later session.
 */
function draftKey(paperId: number | null): string {
    return `paper_active_draft:${paperId ?? 'new'}`;
}

const GENERATED_PAPER_SESSION_KEY = 'paper_generated_view';
const PAPER_SETUP_SESSION_VERSION = 1;
const PAPER_SETUP_SESSION_MAX_AGE = 24 * 60 * 60 * 1000;

function paperSetupSessionKey(userId: number | string): string {
    return `paper_setup:${userId}`;
}

function clearPaperSetupSession(userId: number | string): void {
    try {
        sessionStorage.removeItem(paperSetupSessionKey(userId));
    } catch {
        // sessionStorage unavailable
    }
}

interface PaperSetupSessionPayload {
    version: number;
    savedAt: number;
    templateId: number | null;
    initialPatternId: number | null;
    step: FormStep;
    patternId: number | null;
    classId: number | null;
    subjectId: number | null;
    chapterSelection: Record<number, number[]>;
}

interface DraftPayload {
    savedAt: number;
    paper: GeneratedPaper;
    questionPoolsByType: Record<number, ManualQuestion[]>;
    questionSelection: QuestionSelectionState;
    chapterSelection: Record<number, number[]>;
    meta: {
        pattern: ComboboxOptionItem;
        klass: ComboboxOptionItem;
        subject: ComboboxOptionItem;
    };
}

interface GeneratedPaperSessionPayload extends Omit<DraftPayload, 'meta'> {
    meta: DraftPayload['meta'] | null;
    chapterMedium: ContentMedium;
    questionTypePairings: QuestionTypePairing[];
    multipartConfig: MultipartConfig | null;
    paperSectioning: PaperSectioningConfig;
    savedPaperId: number | null;
    savedPaperName: string;
    savedPaperIsDraft: boolean;
    isDirty: boolean;
    activeSetIndex: number;
    numSets: number;
    viewMode: PaperViewMode;
}

function clearGeneratedPaperSession(): void {
    try {
        sessionStorage.removeItem(GENERATED_PAPER_SESSION_KEY);
    } catch {
        // sessionStorage unavailable
    }
}

function serializablePaperMeta(
    pattern: ComboboxOptionItem,
    klass: ComboboxOptionItem,
    subject: ComboboxOptionItem,
): DraftPayload['meta'] {
    const plainOption = (option: ComboboxOptionItem): ComboboxOptionItem => ({
        id: option.id,
        label: option.label,
        ...(option.searchLabel ? { searchLabel: option.searchLabel } : {}),
        ...(option.hint ? { hint: option.hint } : {}),
    });

    return {
        pattern: plainOption(pattern),
        klass: plainOption(klass),
        subject: plainOption(subject),
    };
}

const fallbackSourceOptions: SourceOption[] = [
    { value: 'exercise', label: 'Exercise' },
    { value: 'additional', label: 'Additional' },
    { value: 'past paper', label: 'Past Paper' },
    { value: 'exercise examples', label: 'Exercise Examples' },
    { value: 'conceptual questions', label: 'Conceptual Questions' },
];

function questionSourceBackgroundClass(
    source: string | null,
    selected = false,
): string {
    const normalizedSource = source?.trim().toLowerCase() ?? '';

    if (selected) {
        switch (normalizedSource) {
            case 'exercise':
                return 'bg-sky-100/75 dark:bg-sky-900/30';
            case 'additional':
                return 'bg-amber-100/75 dark:bg-amber-900/30';
            case 'past paper':
                return 'bg-violet-100/75 dark:bg-violet-900/30';
            case 'exercise examples':
                return 'bg-emerald-100/75 dark:bg-emerald-900/30';
            case 'conceptual questions':
                return 'bg-rose-100/75 dark:bg-rose-900/30';
            default:
                return 'bg-slate-100/80 dark:bg-slate-800/70';
        }
    }

    switch (normalizedSource) {
        case 'exercise':
            return 'bg-sky-50/70 hover:bg-sky-100/60 dark:bg-sky-950/25 dark:hover:bg-sky-900/30';
        case 'additional':
            return 'bg-amber-50/70 hover:bg-amber-100/60 dark:bg-amber-950/25 dark:hover:bg-amber-900/30';
        case 'past paper':
            return 'bg-violet-50/70 hover:bg-violet-100/60 dark:bg-violet-950/25 dark:hover:bg-violet-900/30';
        case 'exercise examples':
            return 'bg-emerald-50/70 hover:bg-emerald-100/60 dark:bg-emerald-950/25 dark:hover:bg-emerald-900/30';
        case 'conceptual questions':
            return 'bg-rose-50/70 hover:bg-rose-100/60 dark:bg-rose-950/25 dark:hover:bg-rose-900/30';
        default:
            return 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800';
    }
}

function questionSourceBadgeClass(source: string | null): string {
    switch (source?.trim().toLowerCase() ?? '') {
        case 'exercise':
            return 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300';
        case 'additional':
            return 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300';
        case 'past paper':
            return 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
        case 'exercise examples':
            return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
        case 'conceptual questions':
            return 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300';
        default:
            return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    }
}

function questionSourceItemLabel(
    source: string | null,
    sourceLabel: string | null,
): string {
    const normalizedValues = [source, sourceLabel]
        .filter((value): value is string => typeof value === 'string')
        .map((value) =>
            value
                .trim()
                .toLowerCase()
                .replace(/[_-]+/g, ' ')
                .replace(/\s+/g, ' '),
        );

    if (
        normalizedValues.includes('exercise') ||
        normalizedValues.includes('exercise question') ||
        normalizedValues.includes('exercise questions')
    ) {
        return 'Exercise Question';
    }

    if (
        normalizedValues.includes('exercise example') ||
        normalizedValues.includes('exercise examples')
    ) {
        return 'Exercise Example';
    }

    if (
        normalizedValues.includes('conceptual') ||
        normalizedValues.includes('conceptual question') ||
        normalizedValues.includes('conceptual questions')
    ) {
        return 'Conceptual Question';
    }

    if (
        normalizedValues.includes('past paper') ||
        normalizedValues.includes('past papers') ||
        normalizedValues.includes('past paper question') ||
        normalizedValues.includes('past paper questions')
    ) {
        return 'Past Paper Question';
    }

    if (
        normalizedValues.includes('additional') ||
        normalizedValues.includes('additional question') ||
        normalizedValues.includes('additional questions')
    ) {
        return 'Additional Question';
    }

    const label = (sourceLabel ?? source)?.trim();

    if (!label) {
        return 'No source';
    }

    if (/\b(?:question|example)$/i.test(label)) {
        return label;
    }

    if (/\bquestions$/i.test(label)) {
        return label.replace(/questions$/i, 'Question');
    }

    if (/\bexamples$/i.test(label)) {
        return label.replace(/examples$/i, 'Example');
    }

    return `${label} Question`;
}

function normalizeSourceOptions(sourceOptions: SourceOption[]): SourceOption[] {
    return sourceOptions.length > 0 ? sourceOptions : fallbackSourceOptions;
}

function questionSelectionSourceLabel(source: SourceOption): string {
    const normalizedValue = source.value.trim().toLowerCase();
    const normalizedLabel = source.label.trim().toLowerCase();

    if (
        normalizedValue === 'exercise example' ||
        normalizedValue === 'exercise examples' ||
        normalizedLabel === 'exercise example' ||
        normalizedLabel === 'exercise examples'
    ) {
        return 'Ex. Examples';
    }

    if (
        normalizedValue === 'conceptual question' ||
        normalizedValue === 'conceptual questions' ||
        normalizedLabel === 'conceptual question' ||
        normalizedLabel === 'conceptual questions'
    ) {
        return 'Conceptual';
    }

    return source.label;
}

function createGlobalFilters(
    sourceOptions: SourceOption[],
): Record<SourceFilterKey, boolean> {
    return Object.fromEntries(
        sourceOptions.map((source) => [
            source.value,
            source.value === 'exercise',
        ]),
    );
}

function toNumber(value: string): number {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : 0;
}

function onlyDigits(value: string): string {
    return value.replace(/\D/g, '');
}

function decimalMarks(value: string): string {
    const cleaned = value.replace(/[^\d.]/g, '');
    const point = cleaned.indexOf('.');

    return point === -1
        ? cleaned
        : `${cleaned.slice(0, point)}.${cleaned
              .slice(point + 1)
              .replace(/\./g, '')
              .slice(0, 2)}`;
}

function roundMarks(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function onlyChapterNumbers(value: string): string {
    return value.replace(/[^\d,\s]/g, '');
}

function parseChapterNumbers(value: string | undefined): number[] {
    if (!value) {
        return [];
    }

    return Array.from(
        new Set(
            value
                .split(',')
                .map((part) => Number(part.trim()))
                .filter(
                    (chapterNumber) =>
                        Number.isInteger(chapterNumber) && chapterNumber > 0,
                ),
        ),
    );
}

function multipartSelectionHasInput(
    selection: MultipartSelectionState,
): boolean {
    return selection.rows.some(
        (row) =>
            parseChapterNumbers(row.chapterNumbers).length > 0 ||
            typeof row.questionTypeId === 'number' ||
            toNumber(row.marksPerQuestion) > 0 ||
            row.selectedQuestionIds.length > 0,
    );
}

function questionMatchesChapterNumbers(
    question: ManualQuestion,
    chapterNumbers: number[],
): boolean {
    return (
        chapterNumbers.length === 0 ||
        (question.chapter.chapterNumber !== null &&
            chapterNumbers.includes(question.chapter.chapterNumber))
    );
}

function createMultipartPartRow(
    id: string,
    questionTypeId: number | null,
): MultipartPartRow {
    return {
        id,
        questionTypeId,
        chapterNumbers: '',
        // Every multipart part represents exactly one question.
        choiceQuestions: '1',
        requiredQuestions: '1',
        marksPerQuestion: '',
        selectedQuestionIds: [],
    };
}

function currentMultipartSelection(
    current: MultipartSelectionState | undefined,
    config: MultipartConfig,
    selectionId: string,
): MultipartSelectionState {
    const allowed = new Set(config.partTypes.map((type) => type.id));
    const existingRows =
        current?.configId === config.id && Array.isArray(current.rows)
            ? current.rows
                  .filter(
                      (row) =>
                          row.questionTypeId === null ||
                          allowed.has(row.questionTypeId),
                  )
                  .map((row) => ({
                      ...row,
                      chapterNumbers:
                          typeof row.chapterNumbers === 'string'
                              ? row.chapterNumbers
                              : '',
                      choiceQuestions: '1',
                      requiredQuestions: '1',
                  }))
            : [];
    const rows =
        existingRows.length >= 1
            ? existingRows.slice(0, config.maxParts)
            : [1, 2].map((index) =>
                  createMultipartPartRow(`multipart_part_${index}`, null),
              );
    const partTypeIds = rows
        .map((row) => row.questionTypeId)
        .filter((id): id is number => typeof id === 'number');
    const firstConfiguredRow = rows.find((row) => row.questionTypeId !== null);

    return {
        id: current?.id ?? selectionId,
        sectionId: current?.sectionId ?? 'multipart_group',
        sectionChoiceCount: current?.sectionChoiceCount,
        configId: config.id,
        rows,
        selectionMode:
            current?.configId === config.id
                ? current.selectionMode
                : 'automatic',
        partTypeIds,
        questionCount: '1',
        choiceCount: '1',
        marksPerPart: firstConfiguredRow?.marksPerQuestion ?? '',
    };
}
function normalizeQuestionSelection(value: unknown): QuestionSelectionState {
    const fallback: QuestionSelectionState = {
        globalFilters: {},
        sections: [],
        multipart: undefined,
        multipartChoiceCount: null,
        totalMarks: 0,
    };

    if (!value || typeof value !== 'object') {
        return fallback;
    }

    const source = value as Partial<QuestionSelectionState> & {
        multipart?: MultipartSelectionState | MultipartSelectionState[] | null;
    };
    const rawMultipart = source.multipart;
    const multipart = rawMultipart
        ? (Array.isArray(rawMultipart) ? rawMultipart : [rawMultipart]).map(
              (selection, index) => ({
                  ...selection,
                  id: selection.id || `multipart_${index + 1}`,
                  rows: Array.isArray(selection.rows)
                      ? selection.rows.map((row) => ({
                            ...row,
                            chapterNumbers:
                                typeof row.chapterNumbers === 'string'
                                    ? row.chapterNumbers
                                    : '',
                        }))
                      : [],
              }),
          )
        : undefined;

    return {
        globalFilters:
            source.globalFilters && typeof source.globalFilters === 'object'
                ? source.globalFilters
                : {},
        sections: Array.isArray(source.sections)
            ? source.sections.map((section) => ({
                  ...section,
                  showChapterField: section.showChapterField === true,
                  rows: Array.isArray(section.rows)
                      ? section.rows.map((row) => ({
                            ...row,
                            chapterNumbers:
                                typeof row.chapterNumbers === 'string'
                                    ? row.chapterNumbers
                                    : '',
                        }))
                      : [],
              }))
            : [],
        multipart,
        multipartChoiceCount:
            typeof source.multipartChoiceCount === 'number' &&
            Number.isFinite(source.multipartChoiceCount)
                ? Math.max(1, Math.floor(source.multipartChoiceCount))
                : null,
        totalMarks:
            typeof source.totalMarks === 'number' &&
            Number.isFinite(source.totalMarks)
                ? source.totalMarks
                : 0,
    };
}

function createQuestionRow(id: string): QuestionSelectionRow {
    return {
        id,
        chapterNumbers: '',
        requiredQuestions: '',
        marksPerQuestion: '',
        choiceQuestions: '',
        selectedQuestionIds: [],
        orSelectedQuestionIds: [],
        orSelectedQuestionIdsByType: {},
    };
}

function rowTarget(row: QuestionSelectionRow): number {
    return toNumber(row.choiceQuestions);
}

function rowRequiredQuestions(row: QuestionSelectionRow): number {
    const required = toNumber(row.requiredQuestions);

    return required > 0 ? required : rowTarget(row);
}

function lineTotal(row: QuestionSelectionRow): number {
    return roundMarks(
        rowRequiredQuestions(row) * toNumber(row.marksPerQuestion),
    );
}

function trimmedCount(value: string, maximum: number): string {
    if (value === '') {
        return '';
    }

    return String(Math.min(toNumber(value), Math.max(0, maximum)));
}

function normalizeQuestionRow(
    row: QuestionSelectionRow,
    availableCount: number,
): QuestionSelectionRow {
    const choiceQuestions = trimmedCount(row.choiceQuestions, availableCount);
    const requiredQuestions = trimmedCount(
        row.requiredQuestions,
        toNumber(choiceQuestions),
    );
    const normalized = {
        ...row,
        chapterNumbers:
            typeof row.chapterNumbers === 'string' ? row.chapterNumbers : '',
        requiredQuestions,
        marksPerQuestion:
            toNumber(choiceQuestions) === 0 ? '' : row.marksPerQuestion,
        choiceQuestions,
    };

    return {
        ...normalized,
        selectedQuestionIds: normalized.selectedQuestionIds.slice(
            0,
            rowTarget(normalized),
        ),
        orSelectedQuestionIds: (normalized.orSelectedQuestionIds ?? []).slice(
            0,
            rowTarget(normalized),
        ),
        orSelectedQuestionIdsByType: Object.fromEntries(
            Object.entries(normalized.orSelectedQuestionIdsByType ?? {}).map(
                ([typeId, ids]) => [
                    typeId,
                    (ids ?? []).slice(0, rowTarget(normalized)),
                ],
            ),
        ),
    };
}

function normalizeSectionRows(
    rows: QuestionSelectionRow[],
    availableCount: number,
): QuestionSelectionRow[] {
    let remaining = availableCount;

    return rows.map((row) => {
        const normalized = normalizeQuestionRow(row, remaining);

        remaining = Math.max(0, remaining - rowTarget(normalized));

        return normalized;
    });
}

function availableForQuestionRow(
    section: QuestionSelectionSection,
    rowId: string,
): number {
    const usedByOtherRows = section.rows.reduce(
        (sum, row) => sum + (row.id === rowId ? 0 : rowTarget(row)),
        0,
    );

    return Math.max(0, section.availableCount - usedByOtherRows);
}

function shuffledQuestions(questions: ManualQuestion[]): ManualQuestion[] {
    return shuffleItems(questions);
}

function shuffleItems<T>(items: readonly T[]): T[] {
    const shuffled = [...items];

    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [
            shuffled[swapIndex],
            shuffled[index],
        ];
    }

    return shuffled;
}

function localizedPaperHtml(
    english: unknown,
    urdu: unknown,
    medium: ContentMedium | null | undefined,
    fallback = '',
    forceBilingual = false,
): string {
    const englishText = typeof english === 'string' ? english.trim() : '';
    const urduText = typeof urdu === 'string' ? urdu.trim() : '';
    const resolvedMedium =
        medium ??
        (englishText !== '' && urduText !== ''
            ? 'Both'
            : urduText !== ''
              ? 'Urdu'
              : 'English');

    if (resolvedMedium === 'English') {
        return englishText || urduText || fallback;
    }

    if (resolvedMedium === 'Urdu') {
        return urduText || englishText || fallback;
    }

    if (
        englishText !== '' &&
        urduText !== '' &&
        (forceBilingual || englishText !== urduText)
    ) {
        return (
            '<div>' +
            englishText +
            '</div><div dir="rtl">' +
            urduText +
            '</div>'
        );
    }

    return englishText || urduText || fallback;
}

function plainQuestionText(value: string): string {
    const normalizedEntities = value
        .replace(/&(?:nbsp|npsp);/gi, ' ')
        .replace(/&#(?:160|xA0);/gi, ' ')
        .replace(/<[^>]*>/g, ' ');

    if (typeof DOMParser === 'undefined') {
        return normalizedEntities.replace(/\s+/g, ' ').trim();
    }

    const decoded =
        new DOMParser().parseFromString(normalizedEntities, 'text/html').body
            .textContent ?? normalizedEntities;

    return decoded.replace(/\s+/g, ' ').trim();
}

function RichTextLabel({
    value,
    className,
}: {
    value: string | null | undefined;
    className?: string;
}) {
    if (!value) {
        return null;
    }

    return (
        <QuestionContent as="span" inline value={value} className={className} />
    );
}

function manualQuestionDisplayHtmlForMedium(
    question: ManualQuestion,
    medium: 'English' | 'Urdu',
): string {
    const content = question.content as Record<string, unknown> | null;
    const passageKey = medium === 'English' ? 'passage_en' : 'passage_ur';
    const passageValue = content?.[passageKey];
    const passageText =
        typeof passageValue === 'string' ? passageValue.trim() : '';
    const summaryText =
        medium === 'English'
            ? (question.summaryTextEn?.trim() ?? '')
            : (question.summaryTextUr?.trim() ?? '');

    return question.schemaKey === 'objective_passage_mcq' && passageText !== ''
        ? passageText
        : summaryText || question.summaryText;
}

function sameStatementFromManual(question: ManualQuestion): string | null {
    if (question.schemaKey !== 'subjective_same_statement') {
        return null;
    }

    const content = question.content as Record<string, unknown> | null;
    const sharedEn =
        typeof content?.shared_en === 'string' ? content.shared_en.trim() : '';
    const sharedUr =
        typeof content?.shared_ur === 'string' ? content.shared_ur.trim() : '';

    if (question.medium === 'Urdu') {
        return sharedUr !== ''
            ? localizedPaperHtml('', sharedUr, 'Urdu')
            : sharedEn !== ''
              ? localizedPaperHtml(sharedEn, '', 'English')
              : null;
    }

    const shared = sharedEn || sharedUr;

    return shared === '' ? null : localizedPaperHtml(shared, '', 'English');
}

function manualQuestionDescriptionForMedium(
    question: ManualQuestion,
    medium: 'English' | 'Urdu',
): string | null {
    if (question.isObjective) {
        return null;
    }

    if (question.schemaKey === 'subjective_same_statement') {
        return sameStatementFromManual(question);
    }

    const content = question.content as Record<string, unknown> | null;
    const primaryKey = medium === 'Urdu' ? 'guidance_ur' : 'guidance_en';
    const secondaryKey = medium === 'Urdu' ? 'guidance_en' : 'guidance_ur';
    const primaryContent = content?.[primaryKey];
    const secondaryContent = content?.[secondaryKey];
    const description = [
        primaryContent,
        medium === 'Urdu'
            ? question.descriptionTextUr
            : question.descriptionTextEn,
        secondaryContent,
        medium === 'Urdu'
            ? question.descriptionTextEn
            : question.descriptionTextUr,
    ].find((value): value is string =>
        typeof value === 'string' && value.trim() !== '',
    );

    if (
        !description ||
        description.trim() ===
            manualQuestionDisplayHtmlForMedium(question, medium).trim()
    ) {
        return null;
    }

    return description.trim();
}

function ManualPickerSubjectiveDescription({
    question,
    medium,
}: {
    question: ManualQuestion;
    medium: 'English' | 'Urdu';
}) {
    const description = manualQuestionDescriptionForMedium(question, medium);

    if (!description) {
        return null;
    }

    return (
        <span
            dir={
                question.schemaKey === 'subjective_same_statement'
                    ? 'auto'
                    : medium === 'Urdu'
                      ? 'rtl'
                      : 'ltr'
            }
            className="mt-2 block border-s-2 border-slate-200 ps-2 text-xs leading-5 font-normal text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
            <RichTextLabel value={description} />
        </span>
    );
}

function paperQuestionFromManual(
    question: ManualQuestion,
    id: string,
): GeneratedPaperQuestion {
    const passageQuestions = passageQuestionsFromManual(question, id);
    const passageText = passageTextFromManual(question);
    const groupedItems = question.content.items;
    const groupedItem =
        question.schemaKey === 'subjective_grouped' &&
        Array.isArray(groupedItems) &&
        groupedItems.length === 1 &&
        groupedItems[0] &&
        typeof groupedItems[0] === 'object'
            ? (groupedItems[0] as Record<string, unknown>)
            : null;
    const federalStatement = groupedItem
        ? localizedPaperHtml(
              groupedItem.prompt_en,
              groupedItem.prompt_ur,
              question.medium,
          )
        : '';
    const descriptionFor = (locale: 'en' | 'ur'): string => {
        if (
            question.isObjective ||
            question.schemaKey === 'subjective_same_statement'
        ) {
            return '';
        }

        const contentDescription = question.content[
            (groupedItem ? 'intro_' : 'guidance_') + locale
        ];
        const description =
            (
                typeof contentDescription === 'string' &&
                contentDescription.trim() !== ''
                    ? contentDescription
                    : groupedItem
                      ? null
                      : locale === 'en'
                        ? question.descriptionTextEn
                        : question.descriptionTextUr
            )?.trim() ?? '';
        const summary = groupedItem
            ? groupedItem['prompt_' + locale]
            : locale === 'en'
              ? question.summaryTextEn
              : question.summaryTextUr;
        const summaryHtml = typeof summary === 'string' ? summary.trim() : '';
        const descriptionText = plainQuestionText(description);
        const hasEmbeddedContent = /<(?:img|math|svg)\b/i.test(description);

        if (
            description === '' ||
            (descriptionText === '' && !hasEmbeddedContent) ||
            description === summaryHtml ||
            (descriptionText !== '' &&
                descriptionText === plainQuestionText(summaryHtml) &&
                !hasEmbeddedContent)
        ) {
            return '';
        }

        return description;
    };
    const description = localizedPaperHtml(
        descriptionFor('en'),
        descriptionFor('ur'),
        question.medium,
    );

    return {
        id,
        sourceQuestionId: question.id,
        verseLayout: question.verseLayout === true,
        optionsOnly: question.optionsOnly,
        text: question.optionsOnly
            ? ''
            : passageQuestions
              ? passageText
              : localizedPaperHtml(
                    question.summaryTextEn,
                    question.summaryTextUr,
                    question.medium,
                    question.summaryText,
                    question.schemaKey === 'subjective_same_statement',
                ),
        description: description || null,
        federalStatement: federalStatement || null,
        sameStatement: sameStatementFromManual(question),
        source: question.source,
        sourceLabel: question.sourceLabel,
        chapterLabel: manualQuestionChapterLabel(question),
        topicLabel: question.topic?.name ?? null,
        imageUrl: null,
        imageSize: 'md',
        options: passageQuestions ? [] : paperOptionsFromManual(question),
        passageQuestions,
        answerLines: question.isObjective ? 0 : 0,
        answerText: answerTextFromManual(question),
    };
}

function backfillFederalGroupedQuestions(
    paper: GeneratedPaper,
    pools: Record<number, ManualQuestion[]>,
): GeneratedPaper {
    const questionsById = new Map(
        Object.values(pools)
            .flat()
            .map((question) => [question.id, question] as const),
    );
    let changed = false;
    const sections = paper.sections.map((section) => {
        if (!section.orGroupId || !section.orRole) {
            return section;
        }

        let sectionChanged = false;
        const questions = section.questions.map((question) => {
            if (
                question.sourceQuestionId === null ||
                (question.federalStatement && question.description)
            ) {
                return question;
            }

            const source = questionsById.get(question.sourceQuestionId);

            if (!source || source.schemaKey !== 'subjective_grouped') {
                return question;
            }

            const updated = paperQuestionFromManual(source, question.id);

            if (!updated.federalStatement) {
                return question;
            }

            const federalStatement =
                question.federalStatement || updated.federalStatement;
            const description = question.description ?? updated.description;

            if (
                federalStatement === question.federalStatement &&
                description === question.description
            ) {
                return question;
            }

            changed = true;
            sectionChanged = true;

            return { ...question, federalStatement, description };
        });

        return sectionChanged ? { ...section, questions } : section;
    });

    return changed ? { ...paper, sections } : paper;
}

function federalizeGeneratedSections(
    sections: GeneratedPaperSection[],
    questionPools: Record<number, ManualQuestion[]>,
    nextSectionId: (prefix?: string) => string,
    nextQuestionId: (prefix?: string) => string,
    {
        chapterNumbersBySection = {},
        singleQuestionTypeIds = [],
        optionalOrQuestionTypeIds = [],
        usedQuestionIds = [],
    }: {
        chapterNumbersBySection?: Record<string, number[]>;
        singleQuestionTypeIds?: number[] | null;
        optionalOrQuestionTypeIds?: number[] | null;
        usedQuestionIds?: Iterable<number>;
    } = {},
): { sections: GeneratedPaperSection[]; error: string | null } {
    const reservedQuestionIds = new Set([
        ...usedQuestionIds,
        ...sections.flatMap((section) =>
            [
                ...section.questions,
                ...(section.multipart?.rows.flatMap((row) =>
                    row.parts.map((part) => part.question),
                ) ?? []),
            ]
                .map((question) => question.sourceQuestionId)
                .filter((id): id is number => id !== null),
        ),
    ]);
    const federalSections: GeneratedPaperSection[] = [];
    const balanceState = createBalancedQuestionSelectionState();
    const questionsById = new Map(
        Object.values(questionPools)
            .flat()
            .map((question) => [question.id, question] as const),
    );

    reservedQuestionIds.forEach((questionId) => {
        const question = questionsById.get(questionId);

        if (question) {
            recordBalancedQuestion(balanceState, question);
        }
    });

    for (const section of sections) {
        const alreadyPaired = Boolean(
            section.orGroupId &&
            sections.some(
                (candidate) =>
                    candidate.id !== section.id &&
                    candidate.orGroupId === section.orGroupId,
            ),
        );

        if (
            section.category !== 'Subjective Questions' ||
            section.multipart ||
            section.orRole === 'alternative' ||
            alreadyPaired ||
            section.questionTypeId === null
        ) {
            federalSections.push(section);
            continue;
        }

        if (singleQuestionTypeIds?.includes(section.questionTypeId)) {
            federalSections.push({ ...section, federalSingleQuestion: true });
            continue;
        }

        const candidates = pickBalancedQuestions(
            (questionPools[section.questionTypeId] ?? []).filter(
                (question) =>
                    !reservedQuestionIds.has(question.id) &&
                    questionMatchesChapterNumbers(
                        question,
                        chapterNumbersBySection[section.id] ?? [],
                    ),
            ),
            section.questions.length,
            balanceState,
        );

        const missingAlternatives =
            section.questions.length - candidates.length;

        if (
            missingAlternatives > 0 &&
            !optionalOrQuestionTypeIds?.includes(section.questionTypeId)
        ) {
            return {
                sections,
                error: `Federal Board layout needs ${missingAlternatives} more unused questions for ${plainQuestionText(section.title)}.`,
            };
        }

        if (candidates.length === 0) {
            federalSections.push({
                ...section,
                federalOrFallback: missingAlternatives > 0,
            });
            continue;
        }

        candidates.forEach((question) => reservedQuestionIds.add(question.id));
        const groupId = nextSectionId('federal_or');
        const primary: GeneratedPaperSection = {
            ...section,
            federalOrFallback: missingAlternatives > 0 || undefined,
            federalAutoOr: true,
            orGroupId: groupId,
            orPairingId: null,
            orQuestionTypeId: section.questionTypeId,
            orGroupTypeIds: [section.questionTypeId],
            orRole: 'primary',
            orLabel: 'OR',
        };
        const alternative: GeneratedPaperSection = {
            ...section,
            id: nextSectionId('federal_alt'),
            questions: candidates.map((question) =>
                paperQuestionFromManual(question, nextQuestionId('federal_q')),
            ),
            federalAutoOr: true,
            orGroupId: groupId,
            orPairingId: null,
            orQuestionTypeId: section.questionTypeId,
            orGroupTypeIds: [section.questionTypeId],
            orRole: 'alternative',
            orLabel: 'OR',
        };

        federalSections.push(primary, alternative);
    }

    return { sections: federalSections, error: null };
}

function passageTextFromManual(question: ManualQuestion): string {
    const content = question.content as Record<string, unknown> | null;

    if (!content) {
        return question.summaryText;
    }

    const passageEn =
        typeof content.passage_en === 'string' ? content.passage_en.trim() : '';
    const passageUr =
        typeof content.passage_ur === 'string' ? content.passage_ur.trim() : '';

    return localizedPaperHtml(
        passageEn,
        passageUr,
        question.medium,
        question.summaryText,
    );
}

function manualQuestionDisplayHtml(question: ManualQuestion): string {
    return question.schemaKey === 'objective_passage_mcq'
        ? passageTextFromManual(question)
        : question.summaryText;
}

function passageQuestionsFromManual(
    question: ManualQuestion,
    id: string,
): GeneratedPaperQuestion['passageQuestions'] {
    if (question.schemaKey !== 'objective_passage_mcq') {
        return undefined;
    }

    const content = question.content as Record<string, unknown> | null;
    const items = content?.items;

    if (!Array.isArray(items)) {
        return undefined;
    }

    const passageQuestions = items
        .map((item, index) => {
            if (!item || typeof item !== 'object') {
                return null;
            }

            const itemData = item as Record<string, unknown>;
            const textEn =
                typeof itemData.prompt_en === 'string'
                    ? itemData.prompt_en.trim()
                    : '';
            const textUr =
                typeof itemData.prompt_ur === 'string'
                    ? itemData.prompt_ur.trim()
                    : '';
            const text = localizedPaperHtml(textEn, textUr, question.medium);
            const passageId = id + '_passage_' + index;
            const options = paperOptionsFromContent(
                itemData.options,
                passageId,
                question.medium,
            );

            if (text === '' && options.length === 0) {
                return null;
            }

            return {
                id: passageId,
                text: text || 'Passage question',
                options,
            };
        })
        .filter(
            (
                item,
            ): item is NonNullable<
                GeneratedPaperQuestion['passageQuestions']
            >[number] => item !== null,
        );

    return passageQuestions.length > 0 ? passageQuestions : undefined;
}

function answerTextFromManual(question: ManualQuestion): string | null {
    const content = question.content as Record<string, unknown> | null;

    if (question.optionsOnly) {
        return null;
    }

    if (!content) {
        return null;
    }

    if (question.schemaKey === 'objective_true_false') {
        const flag = String(content.correct_boolean ?? '').toLowerCase();

        if (flag === 'true') {
            return localizedPaperHtml('True', 'درست', question.medium);
        }

        if (flag === 'false') {
            return localizedPaperHtml('False', 'غلط', question.medium);
        }

        return null;
    }

    const en =
        typeof content.answer_en === 'string' ? content.answer_en.trim() : '';
    const ur =
        typeof content.answer_ur === 'string' ? content.answer_ur.trim() : '';
    const answer = localizedPaperHtml(en, ur, question.medium);

    return answer !== '' ? answer : null;
}

function createCustomPaperQuestion(id: string): GeneratedPaperQuestion {
    return {
        id,
        sourceQuestionId: null,
        text: 'New question text',
        source: null,
        sourceLabel: null,
        chapterLabel: null,
        topicLabel: null,
        imageUrl: null,
        imageSize: 'md',
        options: [],
        answerLines: 0,
    };
}

function paperOptionsFromManual(
    question: ManualQuestion,
    medium = question.medium,
): PaperQuestionOption[] {
    if (question.schemaKey === 'objective_true_false') {
        const flag = String(
            (question.content as Record<string, unknown>).correct_boolean ?? '',
        ).toLowerCase();

        return [
            {
                id: `${question.id}_true`,
                text: localizedPaperHtml('True', 'درست', medium),
                isCorrect: flag === 'true',
            },
            {
                id: `${question.id}_false`,
                text: localizedPaperHtml('False', 'غلط', medium),
                isCorrect: flag === 'false',
            },
        ];
    }

    return paperOptionsFromContent(
        question.content.options,
        question.id + '_option',
        question.medium,
    );
}

function manualPickerOptionsForMedium(
    question: ManualQuestion,
    medium: 'English' | 'Urdu',
): PaperQuestionOption[] {
    if (!question.isObjective || question.schemaKey === 'objective_passage_mcq') {
        return [];
    }

    return question.schemaKey === 'objective_true_false'
        ? paperOptionsFromManual(question, medium)
        : paperOptionsFromContent(
              question.content.options,
              `${question.id}_option`,
              medium,
          );
}

function ManualPickerObjectiveOptions({
    question,
    medium,
}: {
    question: ManualQuestion;
    medium: 'English' | 'Urdu';
}) {
    const options = manualPickerOptionsForMedium(question, medium);

    if (options.length === 0) {
        return null;
    }

    return (
        <span
            dir={medium === 'Urdu' ? 'rtl' : 'ltr'}
            className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-2"
        >
            {options.map((option, index) => (
                <span
                    key={option.id}
                    className="flex min-w-0 items-start gap-1.5 text-xs font-normal text-slate-600 dark:text-slate-300"
                >
                    <span className="shrink-0 font-semibold text-slate-500 dark:text-slate-400">
                        ({String.fromCharCode(65 + index)})
                    </span>
                    <RichTextLabel value={option.text} />
                </span>
            ))}
        </span>
    );
}

function paperOptionsFromContent(
    options: unknown,
    idPrefix: string,
    medium?: ContentMedium | null,
): PaperQuestionOption[] {
    if (!Array.isArray(options)) {
        return [];
    }

    return options
        .map((option, index): PaperQuestionOption | null => {
            if (!option || typeof option !== 'object') {
                return null;
            }

            const value = option as Record<string, unknown>;
            const text = localizedPaperHtml(
                value.text_en,
                value.text_ur,
                medium,
            );

            if (text === '') {
                return null;
            }

            return {
                id: idPrefix + '_' + index,
                text,
                isCorrect: Boolean(value.is_correct),
            };
        })
        .filter((option): option is PaperQuestionOption => option !== null);
}

function multipartSelectionMarks(selection: MultipartSelectionState): number {
    return roundMarks(
        selection.rows.reduce(
            (sum, row) => sum + toNumber(row.marksPerQuestion),
            0,
        ),
    );
}

function multipartSectionId(selection: MultipartSelectionState): string {
    return selection.sectionId ?? 'multipart_group';
}

function multipartSelectionGroups(state: QuestionSelectionState) {
    const groups = new Map<string, MultipartSelectionState[]>();

    for (const selection of state.multipart ?? []) {
        const sectionId = multipartSectionId(selection);
        groups.set(sectionId, [...(groups.get(sectionId) ?? []), selection]);
    }

    return Array.from(groups, ([id, cards]) => ({
        id,
        cards,
        choiceCount:
            cards[0]?.sectionChoiceCount === undefined &&
            id === 'multipart_group'
                ? (state.multipartChoiceCount ?? null)
                : (cards[0]?.sectionChoiceCount ?? null),
    }));
}

function multipartChoiceMarks(state: QuestionSelectionState): number {
    return roundMarks(
        multipartSelectionGroups(state).reduce((total, group) => {
            const marks = group.cards
                .filter(multipartSelectionHasInput)
                .map(multipartSelectionMarks);
            const requiredCount =
                typeof group.choiceCount === 'number'
                    ? Math.max(1, Math.min(group.choiceCount, marks.length))
                    : marks.length;
            const allMarksMatch = marks.every((value) => value === marks[0]);

            return (
                total +
                (requiredCount < marks.length && allMarksMatch
                    ? requiredCount * marks[0]
                    : marks.reduce((sum, value) => sum + value, 0))
            );
        }, 0),
    );
}

function multipartChoiceMarksMismatch(state: QuestionSelectionState): boolean {
    return multipartSelectionGroups(state).some((group) => {
        const marks = group.cards
            .filter(multipartSelectionHasInput)
            .map(multipartSelectionMarks);

        return (
            typeof group.choiceCount === 'number' &&
            group.choiceCount < marks.length &&
            marks.every((value) => value > 0) &&
            marks.some((value) => value !== marks[0])
        );
    });
}

export function paperTotalMarks(paper: GeneratedPaper): number {
    const countedMultipartGroups = new Set<string>();

    return roundMarks(
        paper.sections.reduce((sum, section) => {
            if (section.orRole === 'alternative') {
                return sum;
            }

            if (!section.multipart) {
                return sum + section.requiredQuestions * section.marksEach;
            }

            const groupId = section.multipart.groupId;

            if (!groupId) {
                return (
                    sum +
                    section.multipart.rows.length *
                        section.multipart.choiceCount *
                        section.multipart.marksEach
                );
            }

            if (countedMultipartGroups.has(groupId)) {
                return sum;
            }

            countedMultipartGroups.add(groupId);
            const groupSections = paper.sections.filter(
                (candidate) => candidate.multipart?.groupId === groupId,
            );
            const marks = groupSections.map(
                (candidate) => candidate.multipart?.marksEach ?? 0,
            );
            const allMarksMatch = marks.every((value) => value === marks[0]);
            const choiceCount = groupSections[0]?.multipart?.groupChoiceCount;

            if (
                typeof choiceCount === 'number' &&
                choiceCount > 0 &&
                choiceCount < marks.length &&
                allMarksMatch
            ) {
                return sum + choiceCount * marks[0];
            }

            return sum + marks.reduce((total, value) => total + value, 0);
        }, 0),
    );
}

function sectionTotal(section: QuestionSelectionSection): number {
    return roundMarks(
        section.rows.reduce((sum, row) => sum + lineTotal(row), 0),
    );
}

function withTotalMarks(state: QuestionSelectionState): QuestionSelectionState {
    const alternativeTypeIds = new Set(
        state.sections.flatMap((section) => orAlternativeTypeIds(section)),
    );

    return {
        ...state,
        totalMarks: roundMarks(
            state.sections.reduce(
                (sum, section) =>
                    alternativeTypeIds.has(section.questionTypeId)
                        ? sum
                        : sum + sectionTotal(section),
                0,
            ) + multipartChoiceMarks(state),
        ),
    };
}
function sortIncomingQuestionTypes(
    sections: QuestionTypeCount[],
): QuestionTypeCount[] {
    return [...sections].sort((left, right) => {
        if (left.category !== right.category) {
            return left.category === 'Objective Questions' ? -1 : 1;
        }

        const leftOrder = left.sortOrder ?? Number.MAX_SAFE_INTEGER;
        const rightOrder = right.sortOrder ?? Number.MAX_SAFE_INTEGER;

        return (
            leftOrder - rightOrder || left.questionTypeId - right.questionTypeId
        );
    });
}

const OBJECTIVE_PAPER_SECTION_KEY = 'objective';
const FALLBACK_PAPER_SECTION_KEY = 'fallback';

function configuredPaperSectionKey(
    questionTypeId: number,
    sectioning: Pick<GeneratedPaperSectioning, 'groups'> | undefined,
): string {
    const group = sectioning?.groups.find((candidate) =>
        candidate.questionTypeIds.includes(questionTypeId),
    );

    return group ? `configured:${group.id}` : FALLBACK_PAPER_SECTION_KEY;
}

function paperSectionKeyForType(
    questionTypeId: number,
    category: SectionCategory,
    sectioning: Pick<GeneratedPaperSectioning, 'groups'> | undefined,
): string {
    return category === 'Objective Questions'
        ? OBJECTIVE_PAPER_SECTION_KEY
        : configuredPaperSectionKey(questionTypeId, sectioning);
}

function paperSectionKeyForBlock(
    block: GeneratedPaperSection[],
    sectioning: Pick<GeneratedPaperSectioning, 'groups'>,
): string {
    const primary =
        block.find((section) => section.orRole === 'primary') ?? block[0];

    if (!primary || primary.category === 'Objective Questions') {
        return OBJECTIVE_PAPER_SECTION_KEY;
    }

    if (primary.multipart) {
        const typeIds = primary.multipart.rows.flatMap((row) =>
            row.parts
                .map((part) => part.typeId)
                .filter((id): id is number => typeof id === 'number'),
        );
        const keys = new Set(
            typeIds.map((id) => configuredPaperSectionKey(id, sectioning)),
        );

        return keys.size === 1
            ? ([...keys][0] ?? FALLBACK_PAPER_SECTION_KEY)
            : FALLBACK_PAPER_SECTION_KEY;
    }

    return typeof primary.questionTypeId === 'number'
        ? configuredPaperSectionKey(primary.questionTypeId, sectioning)
        : FALLBACK_PAPER_SECTION_KEY;
}

function organizeGeneratedPaperSections(
    sections: GeneratedPaperSection[],
    sectioning: PaperSectioningConfig,
): GeneratedPaperSection[] {
    if (!sectioning.active) {
        return sections;
    }

    const blocks = sections.reduce<GeneratedPaperSection[][]>(
        (groups, section) => {
            const blockKey = section.orGroupId ?? section.id;
            const previous = groups.at(-1);
            const previousKey = previous?.[0]?.orGroupId ?? previous?.[0]?.id;

            if (previous && previousKey === blockKey) {
                previous.push(section);
            } else {
                groups.push([section]);
            }

            return groups;
        },
        [],
    );
    const buckets = new Map<string, GeneratedPaperSection[][]>();

    for (const block of blocks) {
        const key = paperSectionKeyForBlock(block, sectioning);
        const bucket = buckets.get(key) ?? [];
        bucket.push(
            block.map((section) => ({ ...section, paperSectionKey: key })),
        );
        buckets.set(key, bucket);
    }

    const orderedKeys = [
        OBJECTIVE_PAPER_SECTION_KEY,
        ...sectioning.groups.map((group) => `configured:${group.id}`),
        FALLBACK_PAPER_SECTION_KEY,
    ];

    return orderedKeys.flatMap((key) =>
        (buckets.get(key) ?? []).flatMap((block) => block),
    );
}

function insertGeneratedPaperSections(
    existingSections: GeneratedPaperSection[],
    addedSections: GeneratedPaperSection[],
    questionTypeOrder: number[],
    sectioning: PaperSectioningConfig | undefined,
): GeneratedPaperSection[] {
    if (addedSections.length === 0) {
        return existingSections;
    }

    const activeSectioning = sectioning?.active ? sectioning : null;
    const addedSectionKey = activeSectioning
        ? paperSectionKeyForBlock(addedSections, activeSectioning)
        : undefined;
    const preparedSections = addedSections.map((section) =>
        addedSectionKey
            ? { ...section, paperSectionKey: addedSectionKey }
            : section,
    );
    const typeRanks = new Map(
        questionTypeOrder.map((questionTypeId, index) => [
            questionTypeId,
            index,
        ]),
    );
    const orderedSectionKeys = activeSectioning
        ? [
              OBJECTIVE_PAPER_SECTION_KEY,
              ...activeSectioning.groups.map(
                  (group) => `configured:${group.id}`,
              ),
              FALLBACK_PAPER_SECTION_KEY,
          ]
        : [];

    const blocks = existingSections.reduce<GeneratedPaperSection[][]>(
        (groups, section) => {
            const blockKey = section.orGroupId ?? section.id;
            const previous = groups.at(-1);
            const previousKey = previous?.[0]?.orGroupId ?? previous?.[0]?.id;

            if (previous && previousKey === blockKey) {
                previous.push(section);
            } else {
                groups.push([section]);
            }

            return groups;
        },
        [],
    );

    const blockRank = (block: GeneratedPaperSection[]): [number, number] => {
        const primary =
            block.find((section) => section.orRole === 'primary') ?? block[0];

        if (!primary) {
            return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
        }

        let sectionRank: number;

        if (activeSectioning) {
            const key =
                primary.paperSectionKey ??
                paperSectionKeyForBlock(block, activeSectioning);
            const keyIndex = orderedSectionKeys.indexOf(key);
            sectionRank =
                keyIndex === -1 ? orderedSectionKeys.length : keyIndex;
        } else {
            sectionRank = primary.category === 'Objective Questions' ? 0 : 1;
        }

        if (primary.multipart) {
            const multipartRanks = primary.multipart.rows
                .flatMap((row) => row.parts)
                .map((part) => part.typeId)
                .filter((id): id is number => typeof id === 'number')
                .map(
                    (questionTypeId) =>
                        typeRanks.get(questionTypeId) ??
                        Number.MAX_SAFE_INTEGER - 1,
                );

            return [
                sectionRank,
                multipartRanks.length > 0
                    ? Math.min(...multipartRanks)
                    : Number.MAX_SAFE_INTEGER,
            ];
        }

        const ranks = block
            .map((section) => section.questionTypeId)
            .filter((id): id is number => typeof id === 'number')
            .map(
                (questionTypeId) =>
                    typeRanks.get(questionTypeId) ??
                    Number.MAX_SAFE_INTEGER - 1,
            );

        return [
            sectionRank,
            ranks.length > 0 ? Math.min(...ranks) : Number.MAX_SAFE_INTEGER - 1,
        ];
    };
    const addedRank = blockRank(preparedSections);
    const insertionIndex = blocks.findIndex((block) => {
        const rank = blockRank(block);

        return (
            rank[0] > addedRank[0] ||
            (rank[0] === addedRank[0] && rank[1] > addedRank[1])
        );
    });

    if (insertionIndex === -1) {
        return [...existingSections, ...preparedSections];
    }

    return blocks.flatMap((block, index) =>
        index === insertionIndex ? [...preparedSections, ...block] : block,
    );
}

function mergeQuestionSections(
    incoming: QuestionTypeCount[],
    existing: QuestionSelectionSection[],
    pairings: QuestionTypePairing[],
): QuestionSelectionSection[] {
    const existingByType = new Map(
        existing.map((section) => [section.questionTypeId, section]),
    );
    const orderedIncoming = sortIncomingQuestionTypes(incoming);
    const incomingIds = new Set(
        orderedIncoming.map((section) => section.questionTypeId),
    );
    const groupById = new Map(pairings.map((group) => [group.id, group]));

    const merged = orderedIncoming.map((item) => {
        const current = existingByType.get(item.questionTypeId);
        const sectionId = current?.id ?? `sec_type_${item.questionTypeId}`;
        const layoutOrGroupDisabled =
            current?.layoutOrGroupDisabled === true &&
            current.layoutOrGroupId === item.layoutOrGroupId;
        const requestedGroupId = layoutOrGroupDisabled
            ? null
            : (item.layoutOrGroupId ?? current?.orPairingId ?? null);
        const group =
            typeof requestedGroupId === 'number'
                ? groupById.get(requestedGroupId)
                : null;
        const memberIds =
            group?.questionTypeIds ?? current?.orGroupTypeIds ?? [];
        const keepsGroup =
            group !== null &&
            group !== undefined &&
            memberIds.includes(item.questionTypeId) &&
            memberIds.every((id) => incomingIds.has(id));
        const isGroupPrimary =
            keepsGroup && memberIds[0] === item.questionTypeId;
        const alternativeIds = isGroupPrimary
            ? memberIds.filter((id) => id !== item.questionTypeId)
            : [];

        return {
            id: sectionId,
            questionTypeId: item.questionTypeId,
            category: item.category,
            title: item.title,
            titleEnglish: item.titleEnglish,
            titleUrdu: item.titleUrdu,
            heading: item.heading || item.title,
            headingEnglish: item.headingEnglish,
            headingUrdu: item.headingUrdu,
            questionTextRtl: item.questionTextRtl,
            availableCount: item.availableCount,
            columnPerRow: item.columnPerRow,
            sortOrder: item.sortOrder,
            layoutNumberGroup: item.layoutNumberGroup,
            layoutItemOrder: item.layoutItemOrder,
            layoutOrGroupId: item.layoutOrGroupId,
            layoutOrGroupDisabled,
            selectionMode: current?.selectionMode ?? 'automatic',
            showChapterField: current?.showChapterField ?? false,
            orPairingId: isGroupPrimary ? group?.id : null,
            orQuestionTypeId: isGroupPrimary
                ? (alternativeIds[0] ?? null)
                : null,
            orGroupTypeIds: isGroupPrimary ? memberIds : undefined,
            orAlternativeQuestionTypeIds: isGroupPrimary
                ? alternativeIds
                : undefined,
            rows: normalizeSectionRows(
                current?.rows ?? [createQuestionRow(`${sectionId}_row_001`)],
                item.availableCount,
            ),
        };
    });

    const mergedByType = new Map(
        merged.map((section) => [section.questionTypeId, section]),
    );

    return merged.map((section) => {
        const memberIds = orGroupTypeIds(section);
        const groupIsActive =
            typeof section.orPairingId === 'number' &&
            memberIds.length > 1 &&
            memberIds.every((id) => mergedByType.has(id));
        const availableCount = groupIsActive
            ? Math.min(
                  ...memberIds.map(
                      (id) =>
                          mergedByType.get(id)?.availableCount ??
                          section.availableCount,
                  ),
              )
            : section.availableCount;

        return {
            ...section,
            rows: normalizeSectionRows(section.rows, availableCount),
        };
    });
}
function TriCheckbox({
    state,
    onChange,
    label,
    size = 'md',
    disabled = false,
}: {
    state: 'unchecked' | 'checked' | 'indeterminate';
    onChange: () => void;
    label: string;
    size?: 'sm' | 'md';
    disabled?: boolean;
}) {
    const checkboxSize = size === 'sm' ? 'size-4' : 'size-[18px]';

    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={
                state === 'indeterminate' ? 'mixed' : state === 'checked'
            }
            aria-label={label}
            onClick={onChange}
            disabled={disabled}
            className={cn(
                'flex shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition-all disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:border-slate-700 dark:disabled:bg-slate-800',
                checkboxSize,
                state === 'checked'
                    ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                    : state === 'indeterminate'
                      ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                      : 'border-slate-300 bg-white hover:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-400',
            )}
        >
            {state === 'checked' && (
                <CheckIcon className="size-3" strokeWidth={3} />
            )}
            {state === 'indeterminate' && (
                <MinusIcon className="size-3" strokeWidth={3} />
            )}
        </button>
    );
}

function SourceCheckbox({
    checked,
    label,
    onChange,
}: {
    checked: boolean;
    label: string;
    onChange: () => void;
}) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={onChange}
            className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors',
                checked
                    ? 'border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-100',
            )}
        >
            <span
                className={cn(
                    'flex size-4 items-center justify-center rounded-[5px] border transition-colors',
                    checked
                        ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                        : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950',
                )}
            >
                {checked && <CheckIcon className="size-3" strokeWidth={3} />}
            </span>
            <span>{label}</span>
        </button>
    );
}

function MediumSelector({
    value,
    onChange,
}: {
    value: ContentMedium;
    onChange: (medium: ContentMedium) => void;
}) {
    const options: ContentMedium[] = ['Both', 'English', 'Urdu'];

    return (
        <div className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-1 dark:border-slate-800 dark:bg-slate-950/60">
            {options.map((option) => (
                <button
                    key={option}
                    type="button"
                    aria-pressed={value === option}
                    onClick={() => onChange(option)}
                    className={cn(
                        'inline-flex h-7 cursor-pointer items-center rounded-md px-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none',
                        value === option
                            ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
                    )}
                >
                    {option}
                </button>
            ))}
        </div>
    );
}
function AutoPickSwitch({
    enabled,
    onChange,
}: {
    enabled: boolean;
    onChange: (enabled: boolean) => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Auto Pick"
            onClick={() => onChange(!enabled)}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:border-brand-500/30 dark:hover:bg-brand-500/10"
        >
            <SparklesIcon className="size-3.5 text-brand-600 dark:text-brand-300" />
            <span>Auto Pick</span>
            <span
                className={cn(
                    'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                    enabled
                        ? 'bg-brand-600 dark:bg-brand-500'
                        : 'bg-slate-300 dark:bg-slate-700',
                )}
                aria-hidden="true"
            >
                <span
                    className={cn(
                        'size-4 rounded-full bg-white shadow-sm transition-transform dark:bg-slate-100',
                        enabled ? 'translate-x-4' : 'translate-x-0.5',
                    )}
                />
            </span>
        </button>
    );
}

function ChapterFieldSwitch({
    enabled,
    onChange,
}: {
    enabled: boolean;
    onChange: (enabled: boolean) => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Show Chapter Field"
            onClick={() => onChange(!enabled)}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:border-brand-500/30 dark:hover:bg-brand-500/10"
        >
            <BookOpenIcon className="size-3.5 text-brand-600 dark:text-brand-300" />
            <span>Show Chapter Field</span>
            <span
                className={cn(
                    'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                    enabled
                        ? 'bg-brand-600 dark:bg-brand-500'
                        : 'bg-slate-300 dark:bg-slate-700',
                )}
                aria-hidden="true"
            >
                <span
                    className={cn(
                        'size-4 rounded-full bg-white shadow-sm transition-transform dark:bg-slate-100',
                        enabled ? 'translate-x-4' : 'translate-x-0.5',
                    )}
                />
            </span>
        </button>
    );
}

function StepPill({
    index,
    label,
    state,
}: {
    index: number;
    label: string;
    state: StepState;
}) {
    return (
        <div className="flex items-center gap-2">
            <div
                className={cn(
                    'flex size-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors',
                    state === 'active' &&
                        'bg-brand-600 text-white ring-4 ring-brand-500/15 dark:bg-brand-500 dark:text-white dark:ring-brand-400/15',
                    state === 'done' &&
                        'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300',
                    state === 'upcoming' &&
                        'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
                )}
            >
                {state === 'done' ? (
                    <CheckIcon className="size-3.5" strokeWidth={3} />
                ) : (
                    index
                )}
            </div>
            <span
                className={cn(
                    'text-xs font-medium',
                    state === 'upcoming'
                        ? 'text-slate-400 dark:text-slate-500'
                        : 'text-slate-800 dark:text-slate-100',
                )}
            >
                {label}
            </span>
        </div>
    );
}

function ScopeOptionCard({
    option,
    icon: Icon,
    index,
    onSelect,
}: {
    option: ComboboxOptionItem;
    icon: LucideIcon;
    index: number;
    onSelect: () => void;
}) {
    return (
        <Card
            padding="none"
            interactive
            className="group tm-appear tm-icon-card overflow-hidden"
            style={{
                ...iconCardStyle(option.color),
                animationDelay: String(Math.min(index, 9) * 28) + 'ms',
            }}
        >
            <button
                type="button"
                onClick={onSelect}
                className="flex min-h-[62px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none focus-visible:ring-inset"
            >
                <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg"
                    style={iconContainerStyle(option.color)}
                >
                    <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {option.displayLabel ?? (
                        <QuestionContent
                            as="span"
                            inline
                            value={option.label}
                        />
                    )}
                </span>
                <ArrowRightIcon className="size-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 dark:text-slate-500" />
            </button>
        </Card>
    );
}

function ScopePicker({
    pattern,
    klass,
    subject,
    patternOptions,
    classOptions,
    subjectOptions,
    onPatternChange,
    onClassChange,
    onSubjectChange,
    chapters,
    allChaptersState,
    onToggleAllChapters,
    onOpenBubbleSheet,
}: {
    pattern: ComboboxOptionItem | null;
    klass: ComboboxOptionItem | null;
    subject: ComboboxOptionItem | null;
    patternOptions: ComboboxOptionItem[];
    classOptions: ComboboxOptionItem[];
    subjectOptions: ComboboxOptionItem[];
    onPatternChange: (value: ComboboxOptionItem | null) => void;
    onClassChange: (value: ComboboxOptionItem | null) => void;
    onSubjectChange: (value: ComboboxOptionItem | null) => void;
    chapters: Chapter[] | null;
    allChaptersState: () => 'unchecked' | 'checked' | 'indeterminate';
    onToggleAllChapters: () => void;
    onOpenBubbleSheet: () => void;
}) {
    const level = !pattern
        ? 'pattern'
        : !klass
          ? 'class'
          : !subject
            ? 'subject'
            : 'ready';
    const options =
        level === 'pattern'
            ? patternOptions
            : level === 'class'
              ? classOptions
              : subjectOptions;
    const icon =
        level === 'pattern'
            ? FileTextIcon
            : level === 'class'
              ? GraduationCapIcon
              : BookOpenIcon;
    const title =
        level === 'pattern'
            ? 'Choose a pattern'
            : level === 'class'
              ? 'Choose a class'
              : level === 'subject'
                ? 'Choose a subject'
                : 'Chapters & topics';
    const select = (option: ComboboxOptionItem) => {
        if (level === 'pattern') {
            onPatternChange(option);
        } else if (level === 'class') {
            onClassChange(option);
        } else {
            onSubjectChange(option);
        }
    };

    return (
        <Card padding="md" className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                    {level !== 'pattern' && (
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="shrink-0 cursor-pointer border-slate-300 bg-slate-100 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                            aria-label="Go back"
                            onClick={() =>
                                level === 'ready'
                                    ? onSubjectChange(null)
                                    : level === 'subject'
                                      ? onClassChange(null)
                                      : onPatternChange(null)
                            }
                        >
                            <ArrowLeftIcon />
                            Back
                        </Button>
                    )}
                    {title && (
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                            {title}
                        </h2>
                    )}
                </div>
                {level === 'pattern' && (
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-full cursor-pointer sm:w-auto"
                        onClick={onOpenBubbleSheet}
                    >
                        <CircleDotIcon />
                        Bubble Sheet
                    </Button>
                )}
                {level === 'ready' && chapters?.some(isChapterSelectable) && (
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-full cursor-pointer sm:w-auto"
                        onClick={onToggleAllChapters}
                    >
                        {allChaptersState() === 'checked' ? (
                            <MinusIcon />
                        ) : (
                            <CheckIcon />
                        )}
                        {allChaptersState() === 'checked'
                            ? 'Clear all'
                            : 'Select all'}
                    </Button>
                )}
            </div>

            {(pattern || klass || subject) && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                    {[
                        pattern && { value: pattern, clear: onPatternChange },
                        klass && { value: klass, clear: onClassChange },
                        subject && { value: subject, clear: onSubjectChange },
                    ]
                        .filter(Boolean)
                        .map((item, index) => {
                            const crumb = item as {
                                value: ComboboxOptionItem;
                                clear: (
                                    value: ComboboxOptionItem | null,
                                ) => void;
                            };

                            return (
                                <span
                                    key={crumb.value.id}
                                    className="inline-flex items-center gap-1.5"
                                >
                                    {index > 0 && (
                                        <ArrowRightIcon className="size-3.5 text-slate-400" />
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => crumb.clear(null)}
                                        className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
                                    >
                                        <span className="truncate">
                                            {crumb.value.displayLabel ?? (
                                                <QuestionContent
                                                    as="span"
                                                    inline
                                                    value={crumb.value.label}
                                                />
                                            )}
                                        </span>
                                        <CheckIcon
                                            className="size-3.5 shrink-0"
                                            strokeWidth={2.5}
                                        />
                                    </button>
                                </span>
                            );
                        })}
                </div>
            )}

            {level !== 'ready' ? (
                options.length > 0 ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {options.map((option, index) => (
                            <ScopeOptionCard
                                key={option.id}
                                option={option}
                                icon={
                                    option.icon
                                        ? patternIcon(option.icon)
                                        : icon
                                }
                                index={index}
                                onSelect={() => select(option)}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                        No options are available for this step.
                    </div>
                )
            ) : null}
        </Card>
    );
}
function CategoryDivider({
    title,
    leadingAction,
    action,
}: {
    title: string;
    leadingAction?: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
            <div className="flex min-w-0 items-center gap-3">
                {leadingAction}
                <div className="h-px min-w-0 flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>
            <h3 className="text-center text-sm font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                {title}
            </h3>
            <div className="flex min-w-0 items-center gap-3">
                <div className="h-px min-w-0 flex-1 bg-slate-200 dark:bg-slate-800" />
                {action}
            </div>
        </div>
    );
}

function MultipartChoiceControl({
    value,
    count,
    onChange,
}: {
    value: number | null;
    count: number;
    onChange: (value: string) => void;
}) {
    const selectedValue = value === null ? 'all' : String(value);
    const selectedLabel = value === null ? 'All' : 'Any ' + value;

    return (
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Choice</span>
            <Combobox
                value={selectedValue}
                onChange={(next: string | null) =>
                    onChange(next === null || next === 'all' ? '' : next)
                }
            >
                <div className="relative">
                    <ComboboxButton
                        aria-label="Multipart question choice"
                        className="group/choice flex h-7 min-w-20 cursor-pointer items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors outline-none hover:border-slate-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:focus:border-brand-400 dark:focus:ring-brand-400/20"
                    >
                        <span>{selectedLabel}</span>
                        <ChevronDownIcon className="size-3.5 shrink-0 text-slate-400 transition-transform group-data-open/choice:rotate-180 dark:text-slate-500" />
                    </ComboboxButton>
                    <ComboboxOptions
                        transition
                        className="absolute top-full right-0 z-[70] mt-1.5 max-h-60 min-w-24 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 transition duration-100 ease-out outline-none data-closed:scale-95 data-closed:opacity-0 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40"
                    >
                        <ComboboxOption
                            value="all"
                            className={({ focus, selected }) =>
                                cn(
                                    'flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                                    focus
                                        ? 'bg-brand-50 text-brand-900 dark:bg-brand-500/10 dark:text-brand-100'
                                        : 'text-slate-700 dark:text-slate-300',
                                    selected &&
                                        'font-semibold text-brand-800 dark:text-brand-200',
                                )
                            }
                        >
                            {({ selected }) => (
                                <>
                                    <span>All</span>
                                    {selected && (
                                        <CheckIcon className="size-3.5 text-brand-600 dark:text-brand-400" />
                                    )}
                                </>
                            )}
                        </ComboboxOption>
                        {Array.from({ length: count }, (_, index) => {
                            const choice = index + 1;

                            return (
                                <ComboboxOption
                                    key={choice}
                                    value={String(choice)}
                                    className={({ focus, selected }) =>
                                        cn(
                                            'flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                                            focus
                                                ? 'bg-brand-50 text-brand-900 dark:bg-brand-500/10 dark:text-brand-100'
                                                : 'text-slate-700 dark:text-slate-300',
                                            selected &&
                                                'font-semibold text-brand-800 dark:text-brand-200',
                                        )
                                    }
                                >
                                    {({ selected }) => (
                                        <>
                                            <span>Any {choice}</span>
                                            {selected && (
                                                <CheckIcon className="size-3.5 text-brand-600 dark:text-brand-400" />
                                            )}
                                        </>
                                    )}
                                </ComboboxOption>
                            );
                        })}
                    </ComboboxOptions>
                </div>
            </Combobox>
        </label>
    );
}

function NumberField({
    value,
    label,
    placeholder,
    max,
    decimal = false,
    disabled = false,
    onChange,
}: {
    value: string;
    label: string;
    placeholder: string;
    max?: number;
    decimal?: boolean;
    disabled?: boolean;
    onChange: (value: string) => void;
}) {
    return (
        <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                {label}
            </span>
            <input
                autoComplete="off"
                type={decimal ? 'text' : 'number'}
                inputMode={decimal ? 'decimal' : 'numeric'}
                min="0"
                max={max}
                disabled={disabled}
                value={value}
                placeholder={placeholder}
                onChange={(event) =>
                    onChange(
                        decimal
                            ? decimalMarks(event.target.value)
                            : onlyDigits(event.target.value),
                    )
                }
                className="h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 transition-colors outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-400 dark:focus:ring-brand-400/20 dark:disabled:bg-slate-900 dark:disabled:text-slate-600"
            />
        </label>
    );
}

function ChapterNumbersField({
    value,
    onChange,
}: {
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <label className="block min-w-0">
            <span className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Chapter Numbers
            </span>
            <input
                autoComplete="off"
                type="text"
                inputMode="numeric"
                value={value}
                placeholder="e.g. 1, 3, 5"
                onChange={(event) =>
                    onChange(onlyChapterNumbers(event.target.value))
                }
                className="h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 transition-colors outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-400 dark:focus:ring-brand-400/20"
            />
        </label>
    );
}

function draftTimeAgo(timestamp: number): string {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);

    if (minutes < 1) {
        return 'just now';
    }

    if (minutes < 60) {
        return `${minutes}m ago`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
        return `${hours}h ago`;
    }

    return `${Math.floor(hours / 24)}d ago`;
}

export function storageAssetUrl(value: unknown): string {
    if (typeof value !== 'string') {
        return '';
    }

    const path = value.trim();

    if (path === '') {
        return '';
    }

    if (/^(https?:|data:|blob:)/i.test(path) || path.startsWith('/')) {
        return path;
    }

    return `/storage/${path}`;
}

function PaperHeader({
    template,
    header,
    chapterNumbers,
    logoUrl,
    address,
    showAddress,
    schoolNameSize,
    addressSize,
    paddingX,
    paddingY,
    onChange,
    onChapterNumbersChange,
}: {
    template: PaperHeaderTemplate;
    header: Parameters<typeof ClassicExamHeader>[0]['header'];
    chapterNumbers: string;
    logoUrl: string;
    address: string;
    showAddress: boolean;
    schoolNameSize: number;
    addressSize: number;
    paddingX: number;
    paddingY: number;
    onChange: Parameters<typeof ClassicExamHeader>[0]['onChange'];
    onChapterNumbersChange?: (value: string) => void;
}) {
    const onEditableChange = (
        field: keyof GeneratedPaperHeader,
        value: string,
    ) => {
        if (
            field === 'date' ||
            field === 'duration' ||
            field === 'exam' ||
            field === 'type'
        ) {
            onChange(field, value);
        }
    };

    if (template.startsWith('legacy-')) {
        return (
            <LegacyExamHeader
                template={template as LegacyHeaderTemplate}
                header={header}
                chapterNumbers={chapterNumbers}
                logoUrl={logoUrl}
                address={address}
                showAddress={showAddress}
                schoolNameSize={schoolNameSize}
                addressSize={addressSize}
                onChange={onEditableChange}
                onChapterNumbersChange={onChapterNumbersChange}
            />
        );
    }

    if (template === 'banner') {
        return (
            <BannerExamHeader
                header={header}
                logoUrl={logoUrl || undefined}
                address={address}
                showAddress={showAddress}
                schoolNameSize={schoolNameSize}
                addressSize={addressSize}
                paddingX={paddingX}
                paddingY={paddingY}
                onChange={onEditableChange}
            />
        );
    }

    if (template === 'formal') {
        return (
            <FormalExamHeader
                header={header}
                logoUrl={logoUrl || undefined}
                address={address}
                showAddress={showAddress}
                schoolNameSize={schoolNameSize}
                addressSize={addressSize}
                paddingX={paddingX}
                paddingY={paddingY}
                onChange={onEditableChange}
            />
        );
    }

    if (template === 'centered') {
        return (
            <CenteredExamHeader
                header={header}
                logoUrl={logoUrl || undefined}
                address={address}
                showAddress={showAddress}
                schoolNameSize={schoolNameSize}
                addressSize={addressSize}
                paddingX={paddingX}
                paddingY={paddingY}
                onChange={onEditableChange}
            />
        );
    }

    if (template === 'tabular') {
        return (
            <TabularExamHeader
                header={header}
                logoUrl={logoUrl || undefined}
                address={address}
                showAddress={showAddress}
                schoolNameSize={schoolNameSize}
                addressSize={addressSize}
                paddingX={paddingX}
                paddingY={paddingY}
                onChange={onEditableChange}
            />
        );
    }

    return (
        <ClassicExamHeader
            header={header}
            chapterNumbers={chapterNumbers}
            logoUrl={logoUrl || undefined}
            address={address}
            showAddress={showAddress}
            schoolNameSize={schoolNameSize}
            addressSize={addressSize}
            paddingX={paddingX}
            paddingY={paddingY}
            onChange={onEditableChange}
            onChapterNumbersChange={onChapterNumbersChange}
        />
    );
}

export default function GeneratePaper({
    schoolDetails,
    patterns,
    patternClasses,
    classSubjects,
    sourceOptions,
    savedPaper,
    autoDownloadPdf = false,
    appliedTemplate,
    initialPatternId,
    canViewSubjectiveAnswers,
    canEditWatermark,
    paperDefaults,
}: Props) {
    const { auth } = usePage().props as { auth: Auth };
    const defaultWatermarkLogoUrl = storageAssetUrl(schoolDetails.logo);
    const configuredSchoolName = schoolDetails.name.trim();
    const defaultSchoolName = configuredSchoolName || 'School Name';
    const defaultSettings = preferredPaperSettings(paperDefaults);
    const defaultPaperTopMargin = defaultSettings.marginTop;
    const schoolAddress = schoolDetails.address;
    const showSchoolAddress = schoolDetails.showAddress;

    useEffect(() => {
        document.body.setAttribute('data-paper-workflow', '');

        return () => document.body.removeAttribute('data-paper-workflow');
    }, []);

    useEffect(
        () =>
            router.on('before', () => {
                clearGeneratedPaperSession();
                clearPaperSetupSession(auth.user.id);
            }),
        [auth.user.id],
    );

    const sourceFilters = useMemo(
        () => normalizeSourceOptions(sourceOptions),
        [sourceOptions],
    );
    const [step, setStep] = useState<FormStep>('chapters');
    const [pattern, setPattern] = useState<ComboboxOptionItem | null>(() => {
        const initialPattern = patterns.find(
            (item) => item.id === initialPatternId,
        );

        return initialPattern
            ? { id: initialPattern.id, label: initialPattern.name }
            : null;
    });
    const [klass, setKlass] = useState<ComboboxOptionItem | null>(null);
    const [subject, setSubject] = useState<ComboboxOptionItem | null>(null);
    const [chapters, setChapters] = useState<Chapter[] | null>(null);
    const [chapterMedium, setChapterMedium] =
        useState<ContentMedium>('English');
    const [loadingChapters, setLoadingChapters] = useState(false);
    const [chapterLoadError, setChapterLoadError] = useState<string | null>(
        null,
    );
    const [chapterRequestVersion, setChapterRequestVersion] = useState(0);
    const [selected, setSelected] = useState<Record<number, Set<number>>>({});
    const [setupReady, setSetupReady] = useState(false);
    const pendingSetupQuestionsStepRef = useRef(false);
    const [isFooterSticky, setIsFooterSticky] = useState(false);
    const footerSentinelRef = useRef<HTMLDivElement>(null);
    const questionRowSequence = useRef(0);
    const paperSectionSequence = useRef(0);
    const paperQuestionSequence = useRef(0);
    const [draggedQuestionTypeId, setDraggedQuestionTypeId] = useState<
        string | null
    >(null);
    const [dragOverQuestionTypeId, setDragOverQuestionTypeId] = useState<
        string | null
    >(null);
    const [loadingQuestionSections, setLoadingQuestionSections] =
        useState(false);
    const [questionSectionError, setQuestionSectionError] = useState<
        string | null
    >(null);
    const [manualPickerTarget, setManualPickerTarget] =
        useState<ManualPickerTarget | null>(null);
    const [manualQuestions, setManualQuestions] = useState<ManualQuestion[]>(
        [],
    );
    const [loadingManualQuestions, setLoadingManualQuestions] = useState(false);
    const [manualQuestionError, setManualQuestionError] = useState<
        string | null
    >(null);
    const [manualSearch, setManualSearch] = useState('');
    const [showSelectedManualQuestions, setShowSelectedManualQuestions] =
        useState(false);
    const [generatedPaper, setGeneratedPaper] = useState<GeneratedPaper | null>(
        null,
    );
    const [questionPoolsByType, setQuestionPoolsByType] = useState<
        Record<number, ManualQuestion[]>
    >({});
    const [generatingPaper, setGeneratingPaper] = useState(false);
    const [paperGenerationError, setPaperGenerationError] = useState<
        string | null
    >(null);
    const [paperQuestionPickerTarget, setPaperQuestionPickerTarget] =
        useState<PaperQuestionPickerTarget | null>(null);
    const [paperQuestionSearch, setPaperQuestionSearch] = useState('');
    const [paperSectionEditorTarget, setPaperSectionEditorTarget] =
        useState<PaperSectionEditorTarget | null>(null);
    const [paperQuestionEditorTarget, setPaperQuestionEditorTarget] =
        useState<PaperQuestionEditorTarget | null>(null);
    const [isAddSectionModalOpen, setIsAddSectionModalOpen] = useState(false);
    const [questionSelection, setQuestionSelection] =
        useState<QuestionSelectionState>({
            globalFilters: createGlobalFilters(sourceFilters),
            sections: [],
            multipart: undefined,
            multipartChoiceCount: null,
            totalMarks: 0,
        });
    const [multipartConfig, setMultipartConfig] =
        useState<MultipartConfig | null>(null);
    const [paperSectioning, setPaperSectioning] =
        useState<PaperSectioningConfig>(INACTIVE_PAPER_SECTIONING);
    const [questionTypePairings, setQuestionTypePairings] = useState<
        QuestionTypePairing[]
    >([]);
    const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved'>(
        'idle',
    );
    const [recoveryDraft, setRecoveryDraft] = useState<DraftPayload | null>(
        null,
    );
    const autoSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastSavedRef = useRef<number | null>(null);
    const isRestoringRef = useRef(false);
    const restoredGeneratedSessionRef = useRef(false);
    const [pendingTemplate] = useState<AppliedTemplate | null>(
        appliedTemplate ?? null,
    );
    const templateStructureAppliedRef = useRef(false);
    const templateSettingsAppliedRef = useRef(false);
    const [isSaveAsTemplateOpen, setIsSaveAsTemplateOpen] = useState(false);
    const [isSavingTemplate, setIsSavingTemplate] = useState(false);
    const [saveTemplateError, setSaveTemplateError] = useState<string | null>(
        null,
    );
    const [activeSetIndex, setActiveSetIndex] = useState(0);
    const [numSets, setNumSets] = useState(paperDefaults?.numSets ?? 1);
    const [viewMode, setViewMode] = useState<PaperViewMode>(
        paperDefaults?.viewMode ?? 'paper',
    );
    const [printAllSets, setPrintAllSets] = useState(false);
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
    const pdfDownloadStarted = useRef(false);
    const pdfDownloadBusy = useRef(false);
    const sideBySidePrintBusy = useRef(false);
    const [savedPaperId, setSavedPaperId] = useState<number | null>(null);
    const [savedPaperName, setSavedPaperName] = useState('');
    const [savedPaperIsDraft, setSavedPaperIsDraft] = useState(false);
    const [isSavePaperModalOpen, setIsSavePaperModalOpen] = useState(false);
    const [isSavingPaper, setIsSavingPaper] = useState(false);
    const [isSavingDraft, setIsSavingDraft] = useState(false);
    const [savePaperError, setSavePaperError] = useState<string | null>(null);
    const [isDirty, setIsDirty] = useState(false);

    useEffect(() => {
        if (generatedPaper) {
            return;
        }

        setPaperSectioning(INACTIVE_PAPER_SECTIONING);
    }, [generatedPaper, pattern?.id, klass?.id, subject?.id]);

    const patternOptions = useMemo<ComboboxOptionItem[]>(
        () =>
            patterns.map((item) => ({
                id: item.id,
                color: item.color,
                icon: item.icon,
                label: item.name,
                searchLabel: plainQuestionText(item.name),
                displayLabel: (
                    <QuestionContent as="span" inline value={item.name} />
                ),
            })),
        [patterns],
    );

    const selectedSubjectAssignment = classSubjects.find(
        (item) =>
            item.pattern_id === pattern?.id &&
            item.class_id === klass?.id &&
            item.subject_id === subject?.id,
    );
    const selectedPaperLayout =
        patterns.find((item) => item.id === pattern?.id)?.paper_layouts[
            String(klass?.id)
        ] ?? 'standard';
    const selectedFederalSingleIds =
        selectedPaperLayout === 'federal-board'
            ? (selectedSubjectAssignment?.federal_single_question_type_ids ??
              undefined)
            : undefined;

    function paperSubjectAssignment(scope: GeneratedPaper['scope']) {
        if (!scope) {
            return selectedSubjectAssignment;
        }

        return classSubjects.find(
            (item) =>
                item.pattern_id === scope.patternId &&
                item.class_id === scope.classId &&
                item.subject_id === scope.subjectId,
        );
    }

    const classOptions = useMemo<ComboboxOptionItem[]>(() => {
        if (!pattern) {
            return [];
        }

        return patternClasses
            .filter((item) => item.pattern_id === pattern.id)
            .map((item) => ({
                id: item.id,
                color: item.color,
                label: item.name,
                searchLabel: plainQuestionText(item.name),
                displayLabel: (
                    <QuestionContent as="span" inline value={item.name} />
                ),
            }));
    }, [pattern, patternClasses]);

    const subjectOptions = useMemo<ComboboxOptionItem[]>(() => {
        if (!pattern || !klass) {
            return [];
        }

        return classSubjects
            .filter(
                (item) =>
                    item.pattern_id === pattern.id &&
                    item.class_id === klass.id,
            )
            .map((item) => ({
                id: item.subject_id,
                color: item.color,
                label: item.name,
                searchLabel: plainQuestionText(item.name),
                displayLabel: (
                    <QuestionContent as="span" inline value={item.name} />
                ),
            }));
    }, [pattern, klass, classSubjects]);

    const subjectUsesArabicFont = classSubjects.some(
        (item) =>
            item.pattern_id === pattern?.id &&
            item.class_id === klass?.id &&
            item.subject_id === subject?.id &&
            item.is_arabic,
    );

    const selectedChapterIds = useMemo(
        () =>
            Object.entries(selected)
                .filter(([, topicIds]) => topicIds.size > 0)
                .map(([chapterId]) => Number(chapterId)),
        [selected],
    );
    const selectedChapterNumbers = useMemo(
        () => chapterNumbersForSelection(chapters, selectedChapterIds),
        [chapters, selectedChapterIds],
    );

    const selectedTopicIds = useMemo(
        () =>
            Object.values(selected)
                .flatMap((topicIds) => [...topicIds])
                .filter((topicId) => topicId > 0),
        [selected],
    );

    const activeSourceValues = useMemo(
        () =>
            sourceFilters
                .filter(
                    (item) =>
                        questionSelection.globalFilters[item.value] ??
                        item.value === 'exercise',
                )
                .map((item) => item.value),
        [questionSelection.globalFilters, sourceFilters],
    );

    const selectedChapterCount = selectedChapterIds.length;
    const canContinueToQuestions = selectedChapterCount > 0;
    const foldedAlternativeTypeIds = useMemo(
        () =>
            new Set(
                questionSelection.sections.flatMap((section) =>
                    orAlternativeTypeIds(section),
                ),
            ),
        [questionSelection.sections],
    );
    const questionSelectionRows = useMemo(
        () =>
            questionSelection.sections
                .filter(
                    (section) =>
                        !foldedAlternativeTypeIds.has(section.questionTypeId),
                )
                .flatMap((section) =>
                    section.rows
                        .map((row) => ({
                            section,
                            row,
                            target: rowTarget(row),
                        }))
                        .filter((item) => item.target > 0),
                ),
        [foldedAlternativeTypeIds, questionSelection.sections],
    );
    const manualPickerRows = useMemo(() => {
        const standardRows = questionSelectionRows.flatMap(
            (item): ManualPickerRow[] => {
                if (questionSectionSelectionMode(item.section) !== 'manual') {
                    return [];
                }

                const rows: ManualPickerRow[] = [
                    {
                        ...item,
                        chapterNumbers: item.section.showChapterField
                            ? item.row.chapterNumbers
                            : undefined,
                        side: 'primary',
                        questionTypeId: item.section.questionTypeId,
                        selectedQuestionIds: item.row.selectedQuestionIds,
                        title: questionTypeTitleForMedium(
                            item.section,
                            chapterMedium,
                        ),
                    },
                ];

                return rows.concat(
                    orAlternativeTypeIds(item.section).map(
                        (alternativeTypeId) => {
                            const alternative = questionSelection.sections.find(
                                (section) =>
                                    section.questionTypeId ===
                                    alternativeTypeId,
                            );

                            return {
                                ...item,
                                chapterNumbers: item.section.showChapterField
                                    ? item.row.chapterNumbers
                                    : undefined,
                                side: 'alternative',
                                alternativeTypeId,
                                questionTypeId: alternativeTypeId,
                                selectedQuestionIds: rowOrSelectedQuestionIds(
                                    item.row,
                                    alternativeTypeId,
                                ),
                                title: alternative
                                    ? questionTypeTitleForMedium(
                                          alternative,
                                          chapterMedium,
                                      )
                                    : 'OR alternative',
                            };
                        },
                    ),
                );
            },
        );

        const multipartSelections = questionSelection.multipart ?? [];
        const multipartRows = multipartSelections.flatMap(
            (selection): ManualPickerRow[] => {
                if (selection.selectionMode !== 'manual') {
                    return [];
                }

                return selection.rows.flatMap((part): ManualPickerRow[] => {
                    if (part.questionTypeId === null || rowTarget(part) === 0) {
                        return [];
                    }

                    const type = multipartConfig?.partTypes.find(
                        (candidate) => candidate.id === part.questionTypeId,
                    );
                    const syntheticRow = {
                        id: part.id,
                        requiredQuestions: part.requiredQuestions,
                        marksPerQuestion: part.marksPerQuestion,
                        choiceQuestions: part.choiceQuestions,
                        selectedQuestionIds: part.selectedQuestionIds,
                    } satisfies QuestionSelectionRow;
                    const syntheticSection = {
                        id: `multipart_${selection.id}_${part.id}`,
                        questionTypeId: part.questionTypeId,
                        category: 'Subjective Questions',
                        title: type?.name ?? 'Multipart part',
                        titleEnglish: type?.name ?? 'Multipart part',
                        titleUrdu: type?.nameUrdu ?? null,
                        heading: type?.name ?? 'Multipart part',
                        headingEnglish: type?.name ?? 'Multipart part',
                        headingUrdu: type?.nameUrdu ?? null,
                        questionTextRtl: type?.questionTextRtl ?? false,
                        availableCount: rowTarget(part),
                        columnPerRow: 1,
                        selectionMode: 'manual' as SelectionMode,
                        rows: [syntheticRow],
                    } satisfies QuestionSelectionSection;

                    return [
                        {
                            multipartSelectionId: selection.id,
                            chapterNumbers: part.chapterNumbers,
                            section: syntheticSection,
                            row: syntheticRow,
                            target: rowTarget(part),
                            side: 'primary',
                            questionTypeId: part.questionTypeId,
                            selectedQuestionIds: part.selectedQuestionIds,
                            title:
                                chapterMedium === 'Urdu'
                                    ? type?.nameUrdu ||
                                      type?.name ||
                                      'Multipart part'
                                    : (type?.name ?? 'Multipart part'),
                        },
                    ];
                });
            },
        );

        return [...standardRows, ...multipartRows];
    }, [
        chapterMedium,
        multipartConfig,
        questionSelection.multipart,
        questionSelection.sections,
        questionSelectionRows,
    ]);
    const activeManualPickerRow = useMemo(
        () =>
            manualPickerTarget
                ? (manualPickerRows.find(
                      (item) =>
                          item.section.id === manualPickerTarget.sectionId &&
                          item.row.id === manualPickerTarget.rowId &&
                          item.side === manualPickerTarget.side &&
                          item.alternativeTypeId ===
                              manualPickerTarget.alternativeTypeId,
                  ) ?? null)
                : null,
        [manualPickerRows, manualPickerTarget],
    );
    const selectedManualQuestionIds = useMemo(
        () =>
            new Set(
                manualPickerRows.flatMap((item) => item.selectedQuestionIds),
            ),
        [manualPickerRows],
    );
    const isManualSelectionComplete = manualPickerRows.every(
        (item) => item.selectedQuestionIds.length === item.target,
    );
    const multipartSelections = questionSelection.multipart ?? [];
    const multipartGroups = multipartSelectionGroups(questionSelection);
    const configuredMultipartSelections = multipartSelections.filter(
        multipartSelectionHasInput,
    );
    const activeManualQuestionTypeId =
        activeManualPickerRow?.questionTypeId ?? null;
    const activeManualSelectedQuestionIds = useMemo(
        () => new Set(activeManualPickerRow?.selectedQuestionIds ?? []),
        [activeManualPickerRow?.selectedQuestionIds],
    );
    const filteredManualQuestions = useMemo(() => {
        const search = manualSearch.trim().toLowerCase();
        const chapterNumbers = parseChapterNumbers(
            activeManualPickerRow?.chapterNumbers,
        );

        return manualQuestions.filter((question) => {
            const matchesSelected =
                !showSelectedManualQuestions ||
                activeManualSelectedQuestionIds.has(question.id);
            const matchesSearch =
                search === '' ||
                plainQuestionText(question.summaryText)
                    .toLowerCase()
                    .includes(search) ||
                plainQuestionText(question.chapter.name)
                    .toLowerCase()
                    .includes(search) ||
                (question.topic
                    ? plainQuestionText(question.topic.name)
                          .toLowerCase()
                          .includes(search)
                    : false) ||
                (question.sourceLabel
                    ? plainQuestionText(question.sourceLabel)
                          .toLowerCase()
                          .includes(search)
                    : false);

            return (
                questionMatchesChapterNumbers(question, chapterNumbers) &&
                matchesSelected &&
                matchesSearch
            );
        });
    }, [
        activeManualPickerRow?.chapterNumbers,
        activeManualSelectedQuestionIds,
        manualQuestions,
        manualSearch,
        showSelectedManualQuestions,
    ]);
    const generatedSourceQuestionIds = useMemo(
        () =>
            new Set(
                generatedPaper?.sections.flatMap((section) =>
                    [
                        ...section.questions,
                        ...(section.multipart?.rows.flatMap((row) =>
                            row.parts.map((part) => part.question),
                        ) ?? []),
                    ]
                        .map((question) => question.sourceQuestionId)
                        .filter((id): id is number => id !== null),
                ) ?? [],
            ),
        [generatedPaper],
    );
    const activePaperPickerContext = useMemo(() => {
        if (!generatedPaper || !paperQuestionPickerTarget) {
            return null;
        }

        const section = generatedPaper.sections.find(
            (item) => item.id === paperQuestionPickerTarget.sectionId,
        );
        const match = findSectionQuestion(
            section,
            paperQuestionPickerTarget.questionId,
        );

        if (!section || !match || match.questionTypeId === null) {
            return null;
        }

        return { section, ...match };
    }, [generatedPaper, paperQuestionPickerTarget]);
    const activePaperSectionEditorContext = useMemo(() => {
        if (!generatedPaper || !paperSectionEditorTarget) {
            return null;
        }

        return (
            generatedPaper.sections.find(
                (section) => section.id === paperSectionEditorTarget.sectionId,
            ) ?? null
        );
    }, [generatedPaper, paperSectionEditorTarget]);
    const activePaperQuestionEditorContext = useMemo(() => {
        if (!generatedPaper || !paperQuestionEditorTarget) {
            return null;
        }

        const displayedPaper = variantForSet(generatedPaper, activeSetIndex);
        const section = displayedPaper.sections.find(
            (item) => item.id === paperQuestionEditorTarget.sectionId,
        );
        const match = findSectionQuestion(
            section,
            paperQuestionEditorTarget.questionId,
        );

        if (!section || !match) {
            return null;
        }

        return {
            section,
            ...match,
            usesFederalStatement:
                usesFederalQuestionCell(generatedPaper, section) &&
                Boolean(match.question.federalStatement),
        };
    }, [generatedPaper, paperQuestionEditorTarget, activeSetIndex]);
    const filteredPaperPickerQuestions = useMemo(() => {
        if (!activePaperPickerContext?.questionTypeId) {
            return [];
        }

        const search = paperQuestionSearch.trim().toLowerCase();
        const pool =
            questionPoolsByType[activePaperPickerContext.questionTypeId] ?? [];

        return pool.filter((question) => {
            const matchesSearch =
                search === '' ||
                plainQuestionText(question.summaryText)
                    .toLowerCase()
                    .includes(search) ||
                plainQuestionText(question.chapter.name)
                    .toLowerCase()
                    .includes(search) ||
                (question.topic
                    ? plainQuestionText(question.topic.name)
                          .toLowerCase()
                          .includes(search)
                    : false) ||
                (question.sourceLabel
                    ? plainQuestionText(question.sourceLabel)
                          .toLowerCase()
                          .includes(search)
                    : false);

            return matchesSearch;
        });
    }, [
        activePaperPickerContext?.questionTypeId,
        paperQuestionSearch,
        questionPoolsByType,
    ]);

    const stepStates: {
        scope: StepState;
        chapters: StepState;
        questions: StepState;
    } = {
        scope: pattern && klass && subject ? 'done' : 'active',
        chapters:
            step === 'questions'
                ? 'done'
                : pattern && klass && subject
                  ? canContinueToQuestions
                      ? 'done'
                      : 'active'
                  : 'upcoming',
        questions: step === 'questions' ? 'active' : 'upcoming',
    };

    const chapterGroups = useMemo(() => {
        if (!chapters) {
            return [] as ChapterGroup[];
        }

        const groups: ChapterGroup[] = [];

        for (const chapter of chapters) {
            const heading = chapter.group_heading || chapter.group_name || null;
            const last = groups[groups.length - 1];

            if (last && last.heading === heading) {
                last.items.push(chapter);
            } else {
                groups.push({ heading, items: [chapter] });
            }
        }

        return groups;
    }, [chapters]);

    const isChapterWiseSubject =
        chapters !== null &&
        chapters.length > 0 &&
        chapters.every((chapter) => chapter.topics.length === 0);
    const isUngroupedChapterList =
        isChapterWiseSubject &&
        chapterGroups.length === 1 &&
        chapterGroups[0].heading === null;
    const isUrduChapterMedium = chapterMedium === 'Urdu';

    const renderChapterCard = (chapter: Chapter) => (
        <ChapterCard
            key={chapter.id}
            chapter={chapter}
            medium={chapterMedium}
            state={chapterState(chapter)}
            selectedTopics={selected[chapter.id] ?? new Set()}
            onToggleChapter={() => toggleChapter(chapter)}
            onToggleTopic={(topicId) => toggleTopic(chapter.id, topicId)}
        />
    );

    const renderDirectChapterGroup = (group: ChapterGroup, index: number) => (
        <DirectChapterGroup
            key={`${group.heading ?? 'none'}-${index}`}
            group={group}
            medium={chapterMedium}
            state={chapterGroupState(group)}
            selected={selected}
            onToggleGroup={() => toggleChapterGroup(group)}
            onToggleChapter={toggleChapter}
        />
    );

    const directChapterColumns = useMemo(
        () =>
            splitChapterColumns(
                chapterGroups,
                (group) => 48 + group.items.length * 44,
            ),
        [chapterGroups],
    );

    const topicWiseColumns = useMemo<[Chapter[], Chapter[]]>(() => {
        const columns: [Chapter[], Chapter[]] = [[], []];
        const heights: [number, number] = [0, 0];
        let activeColumn: 0 | 1 = 0;

        for (const chapter of chapters ?? []) {
            const chapterHeight = 68 + Math.max(chapter.topics.length, 1) * 34;
            const otherColumn: 0 | 1 = activeColumn === 0 ? 1 : 0;

            if (
                columns[0].length > 0 &&
                heights[activeColumn] + chapterHeight > heights[otherColumn]
            ) {
                activeColumn = otherColumn;
            }

            columns[activeColumn].push(chapter);
            heights[activeColumn] += chapterHeight;
        }

        return columns;
    }, [chapters]);

    useEffect(() => {
        const sentinel = footerSentinelRef.current;

        if (!sentinel) {
            return;
        }

        const observer = new IntersectionObserver(([entry]) => {
            setIsFooterSticky(!entry.isIntersecting);
        });

        observer.observe(sentinel);

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!pattern || !klass || !subject) {
            return;
        }

        const abortController = new AbortController();
        const params = new URLSearchParams({
            pattern_id: String(pattern.id),
            class_id: String(klass.id),
            subject_id: String(subject.id),
        });

        queueMicrotask(() => {
            if (!abortController.signal.aborted) {
                setLoadingChapters(true);
                setChapterLoadError(null);
                setChapters(null);
            }
        });

        fetch(`/papers/generate/chapters?${params.toString()}`, {
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            signal: abortController.signal,
            credentials: 'same-origin',
            cache: 'no-store',
        })
            .then(async (response) => {
                if (
                    response.redirected &&
                    new URL(response.url).pathname === '/login'
                ) {
                    window.location.assign(response.url);

                    throw new DOMException(
                        'Authentication required',
                        'AbortError',
                    );
                }

                if (!response.ok) {
                    const payload = (await response
                        .json()
                        .catch(() => null)) as { message?: string } | null;

                    throw new Error(
                        payload?.message ||
                            `Unable to load chapters (${response.status}).`,
                    );
                }

                return response.json();
            })
            .then((data: { chapters: Chapter[]; medium?: ContentMedium }) => {
                if (!Array.isArray(data.chapters)) {
                    throw new Error('The chapter response was not valid.');
                }

                setChapters(data.chapters);
                const availableChapters = new Map(
                    data.chapters.map((chapter) => [chapter.id, chapter]),
                );

                setSelected((current) => {
                    const next: Record<number, Set<number>> = {};

                    for (const [chapterId, selectedTopics] of Object.entries(
                        current,
                    )) {
                        const chapter = availableChapters.get(
                            Number(chapterId),
                        );

                        if (!chapter || !isChapterSelectable(chapter)) {
                            continue;
                        }

                        const allowedIds =
                            chapter.topics.length > 0
                                ? selectableTopicIds(chapter)
                                : [CHAPTER_ONLY_SELECTION];
                        const retained = new Set(
                            allowedIds.filter((id) => selectedTopics.has(id)),
                        );

                        if (retained.size > 0) {
                            next[chapter.id] = retained;
                        }
                    }

                    return next;
                });
                setChapterMedium(data.medium ?? 'English');
            })
            .catch((error) => {
                if (error?.name !== 'AbortError') {
                    setChapters([]);
                    setChapterLoadError(
                        error instanceof Error
                            ? error.message
                            : 'Unable to load chapters. Please try again.',
                    );
                }
            })
            .finally(() => {
                if (!abortController.signal.aborted) {
                    setLoadingChapters(false);
                }
            });

        return () => abortController.abort();
    }, [pattern, klass, subject, chapterRequestVersion]);

    useEffect(() => {
        if (step !== 'questions' || selectedChapterIds.length === 0) {
            return;
        }

        const abortController = new AbortController();
        const params = new URLSearchParams();

        selectedChapterIds.forEach((id) =>
            params.append('chapter_ids[]', String(id)),
        );
        selectedTopicIds.forEach((id) =>
            params.append('topic_ids[]', String(id)),
        );
        activeSourceValues.forEach((source) =>
            params.append('sources[]', source),
        );
        params.set('medium', chapterMedium);

        queueMicrotask(() => {
            if (!abortController.signal.aborted) {
                setLoadingQuestionSections(true);
                setQuestionSectionError(null);
            }
        });

        fetch(`/papers/generate/question-types?${params.toString()}`, {
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            signal: abortController.signal,
            credentials: 'same-origin',
        })
            .then((response) =>
                response.ok
                    ? response.json()
                    : Promise.reject(response.statusText),
            )
            .then(
                (data: {
                    sections: QuestionTypeCount[];
                    groups?: QuestionTypePairing[];
                    multipart?: MultipartConfig | null;
                    paperSectioning?: PaperSectioningConfig;
                }) => {
                    const pairings = data.groups ?? [];
                    setQuestionTypePairings(pairings);
                    setMultipartConfig(data.multipart ?? null);
                    setPaperSectioning(
                        data.paperSectioning ?? INACTIVE_PAPER_SECTIONING,
                    );
                    setQuestionSelection((current) =>
                        withTotalMarks({
                            ...current,
                            multipart: data.multipart
                                ? current.multipart?.length
                                    ? current.multipart.map(
                                          (selection, index) =>
                                              currentMultipartSelection(
                                                  selection,
                                                  data.multipart as MultipartConfig,
                                                  selection.id ||
                                                      `multipart_${index + 1}`,
                                              ),
                                      )
                                    : [
                                          currentMultipartSelection(
                                              undefined,
                                              data.multipart,
                                              'multipart_1',
                                          ),
                                      ]
                                : undefined,
                            sections: mergeQuestionSections(
                                data.sections,
                                current.sections,
                                pairings,
                            ),
                        }),
                    );
                },
            )
            .catch((error) => {
                if (error?.name !== 'AbortError') {
                    setQuestionSectionError(
                        'Unable to load question counts. Please try again.',
                    );
                    setQuestionTypePairings([]);
                    setMultipartConfig(null);
                    setPaperSectioning(INACTIVE_PAPER_SECTIONING);
                    setQuestionSelection((current) =>
                        withTotalMarks({ ...current, sections: [] }),
                    );
                }
            })
            .finally(() => setLoadingQuestionSections(false));

        return () => abortController.abort();
    }, [
        activeSourceValues,
        chapterMedium,
        selectedChapterIds,
        selectedTopicIds,
        step,
    ]);

    useEffect(() => {
        if (!setupReady || !pendingSetupQuestionsStepRef.current) {
            return;
        }

        if (step === 'questions') {
            pendingSetupQuestionsStepRef.current = false;

            return;
        }

        if (loadingChapters || chapters === null) {
            return;
        }

        if (!chapterLoadError && selectedChapterIds.length > 0) {
            setStep('questions');
        } else {
            pendingSetupQuestionsStepRef.current = false;
        }
    }, [
        setupReady,
        step,
        loadingChapters,
        chapters,
        chapterLoadError,
        selectedChapterIds.length,
    ]);

    useEffect(() => {
        if (
            !pendingTemplate ||
            templateStructureAppliedRef.current ||
            questionSelection.sections.length === 0
        ) {
            return;
        }

        const structureByType = new Map<
            number,
            AppliedTemplate['structure']['sections'][number]
        >();

        for (const section of pendingTemplate.structure.sections) {
            if (typeof section.questionTypeId === 'number') {
                structureByType.set(section.questionTypeId, section);
            }
        }

        if (structureByType.size === 0) {
            return;
        }

        setQuestionSelection((current) =>
            withTotalMarks({
                ...current,
                sections: current.sections.map((section) => {
                    const match = structureByType.get(section.questionTypeId);

                    if (!match) {
                        return section;
                    }

                    const rows =
                        section.rows.length > 0
                            ? [...section.rows]
                            : [
                                  createQuestionRow(
                                      String(questionRowSequence.current++),
                                  ),
                              ];
                    const firstRow = rows[0];
                    rows[0] = normalizeQuestionRow(
                        {
                            ...firstRow,
                            requiredQuestions: String(
                                match.requiredQuestions ?? '',
                            ),
                            marksPerQuestion: String(match.marksEach ?? ''),
                            choiceQuestions: String(
                                match.totalQuestions ??
                                    match.requiredQuestions ??
                                    '',
                            ),
                        },
                        section.availableCount,
                    );

                    const pairing =
                        typeof match.orPairingId === 'number'
                            ? questionTypePairings.find(
                                  (candidate) =>
                                      candidate.id === match.orPairingId,
                              )
                            : undefined;
                    const savedGroupTypeIds = Array.isArray(
                        match.orGroupTypeIds,
                    )
                        ? match.orGroupTypeIds.filter(
                              (typeId): typeId is number =>
                                  Number.isInteger(typeId),
                          )
                        : [];
                    const groupTypeIds =
                        savedGroupTypeIds.length > 1
                            ? savedGroupTypeIds
                            : (pairing?.questionTypeIds ?? []);
                    const validPairing =
                        typeof match.orPairingId === 'number' &&
                        groupTypeIds.length > 1 &&
                        groupTypeIds.includes(section.questionTypeId) &&
                        (paperSectioning.custom ||
                            !groupTypeIds.some((id) =>
                                selectedFederalSingleIds?.includes(id),
                            )) &&
                        (match.orRole === 'primary' ||
                            match.orRole === 'alternative');
                    const alternativeTypeIds = validPairing
                        ? groupTypeIds.filter(
                              (typeId) => typeId !== section.questionTypeId,
                          )
                        : [];

                    return {
                        ...section,
                        columnPerRow: match.columns ?? section.columnPerRow,
                        orPairingId: validPairing
                            ? match.orPairingId
                            : section.orPairingId,
                        orQuestionTypeId: validPairing
                            ? (match.orQuestionTypeId ??
                              alternativeTypeIds[0] ??
                              null)
                            : section.orQuestionTypeId,
                        orGroupTypeIds: validPairing
                            ? groupTypeIds
                            : section.orGroupTypeIds,
                        orAlternativeQuestionTypeIds: validPairing
                            ? alternativeTypeIds
                            : section.orAlternativeQuestionTypeIds,
                        layoutNumberGroup:
                            match.layoutNumberGroup ??
                            section.layoutNumberGroup,
                        layoutItemOrder:
                            match.layoutItemOrder ?? section.layoutItemOrder,
                        rows,
                    };
                }),
            }),
        );

        templateStructureAppliedRef.current = true;
    }, [
        pendingTemplate,
        questionSelection.sections.length,
        questionTypePairings,
        selectedFederalSingleIds,
        paperSectioning.custom,
    ]);

    useEffect(() => {
        if (
            !pendingTemplate ||
            templateSettingsAppliedRef.current ||
            !generatedPaper
        ) {
            return;
        }

        updatePaperSettings(pendingTemplate.settings);
        templateSettingsAppliedRef.current = true;
        // updatePaperSettings intentionally uses the just-generated paper and
        // pools; re-running this effect after every editor change would apply
        // the template repeatedly.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingTemplate, generatedPaper]);

    useEffect(() => {
        if (
            !manualPickerTarget ||
            activeManualQuestionTypeId === null ||
            selectedChapterIds.length === 0
        ) {
            return;
        }

        const abortController = new AbortController();
        const params = new URLSearchParams({
            question_type_id: String(activeManualQuestionTypeId),
        });

        selectedChapterIds.forEach((id) =>
            params.append('chapter_ids[]', String(id)),
        );
        selectedTopicIds.forEach((id) =>
            params.append('topic_ids[]', String(id)),
        );
        activeSourceValues.forEach((source) =>
            params.append('sources[]', source),
        );
        params.set('medium', chapterMedium);

        queueMicrotask(() => {
            if (!abortController.signal.aborted) {
                setLoadingManualQuestions(true);
                setManualQuestionError(null);
                setManualQuestions([]);
            }
        });

        fetch(`/papers/generate/questions?${params.toString()}`, {
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            signal: abortController.signal,
            credentials: 'same-origin',
        })
            .then((response) =>
                response.ok
                    ? response.json()
                    : Promise.reject(response.statusText),
            )
            .then((data: { questions: ManualQuestion[] }) =>
                setManualQuestions(data.questions),
            )
            .catch((error) => {
                if (error?.name !== 'AbortError') {
                    setManualQuestionError(
                        'Unable to load questions. Please try again.',
                    );
                    setManualQuestions([]);
                }
            })
            .finally(() => setLoadingManualQuestions(false));

        return () => abortController.abort();
    }, [
        activeManualQuestionTypeId,
        activeSourceValues,
        chapterMedium,
        manualPickerTarget,
        selectedChapterIds,
        selectedTopicIds,
    ]);

    useEffect(() => {
        try {
            if (!savedPaper) {
                const sessionRaw = sessionStorage.getItem(
                    GENERATED_PAPER_SESSION_KEY,
                );

                if (sessionRaw) {
                    const session = JSON.parse(
                        sessionRaw,
                    ) as GeneratedPaperSessionPayload;

                    isRestoringRef.current = true;
                    restoredGeneratedSessionRef.current = true;
                    setGeneratedPaper({
                        ...session.paper,
                        settings: normalizePaperSettings(
                            session.paper.settings,
                        ),
                    });
                    setQuestionPoolsByType({});
                    setQuestionSelection(
                        normalizeQuestionSelection(session.questionSelection),
                    );
                    setSelected(
                        deserializeChapterSelection(session.chapterSelection),
                    );
                    setPattern(session.meta?.pattern ?? null);
                    setKlass(session.meta?.klass ?? null);
                    setSubject(session.meta?.subject ?? null);
                    setChapterMedium(session.chapterMedium ?? 'English');
                    setQuestionTypePairings(session.questionTypePairings ?? []);
                    setMultipartConfig(session.multipartConfig ?? null);
                    setPaperSectioning(
                        session.paperSectioning ?? INACTIVE_PAPER_SECTIONING,
                    );
                    setSavedPaperId(session.savedPaperId ?? null);
                    setSavedPaperName(session.savedPaperName ?? '');
                    setSavedPaperIsDraft(session.savedPaperIsDraft ?? false);
                    setIsDirty(session.isDirty ?? true);
                    setActiveSetIndex(session.activeSetIndex ?? 0);
                    setNumSets(session.numSets ?? 1);
                    setViewMode(
                        session.viewMode === 'subjective_answers' &&
                            !canViewSubjectiveAnswers
                            ? 'paper'
                            : (session.viewMode ?? 'paper'),
                    );
                    setRecoveryDraft(null);
                    setSetupReady(true);

                    return;
                }
            }

            if (!savedPaper) {
                const setupRaw = sessionStorage.getItem(
                    paperSetupSessionKey(auth.user.id),
                );

                if (setupRaw) {
                    const setup = JSON.parse(
                        setupRaw,
                    ) as PaperSetupSessionPayload;
                    const validSnapshot =
                        setup !== null &&
                        typeof setup === 'object' &&
                        setup.version === PAPER_SETUP_SESSION_VERSION &&
                        Number.isFinite(setup.savedAt) &&
                        setup.savedAt <= Date.now() &&
                        Date.now() - setup.savedAt <
                            PAPER_SETUP_SESSION_MAX_AGE &&
                        setup.templateId === (appliedTemplate?.id ?? null) &&
                        setup.initialPatternId === (initialPatternId ?? null);

                    if (validSnapshot) {
                        const restoredPattern = patterns.find(
                            (item) => item.id === setup.patternId,
                        );
                        const restoredClass = restoredPattern
                            ? patternClasses.find(
                                  (item) =>
                                      item.pattern_id === restoredPattern.id &&
                                      item.id === setup.classId,
                              )
                            : null;
                        const restoredSubject = restoredClass
                            ? classSubjects.find(
                                  (item) =>
                                      item.pattern_id === restoredPattern?.id &&
                                      item.class_id === restoredClass.id &&
                                      item.subject_id === setup.subjectId,
                              )
                            : null;

                        setPattern(
                            restoredPattern
                                ? {
                                      id: restoredPattern.id,
                                      label: restoredPattern.name,
                                  }
                                : null,
                        );
                        setKlass(
                            restoredClass
                                ? {
                                      id: restoredClass.id,
                                      label: restoredClass.name,
                                  }
                                : null,
                        );
                        setSubject(
                            restoredSubject
                                ? {
                                      id: restoredSubject.subject_id,
                                      label: restoredSubject.name,
                                  }
                                : null,
                        );

                        if (restoredSubject) {
                            const chapterSelection: Record<
                                number,
                                Set<number>
                            > = {};

                            if (
                                setup.chapterSelection &&
                                typeof setup.chapterSelection === 'object' &&
                                !Array.isArray(setup.chapterSelection)
                            ) {
                                for (const [chapterId, topicIds] of Object.entries(
                                    setup.chapterSelection,
                                )) {
                                    const id = Number(chapterId);

                                    if (
                                        Number.isInteger(id) &&
                                        id > 0 &&
                                        Array.isArray(topicIds)
                                    ) {
                                        const validTopicIds = topicIds.filter(
                                            (topicId) =>
                                                Number.isInteger(topicId) &&
                                                (topicId > 0 ||
                                                    topicId ===
                                                        CHAPTER_ONLY_SELECTION),
                                        );

                                        if (validTopicIds.length > 0) {
                                            chapterSelection[id] = new Set(
                                                validTopicIds,
                                            );
                                        }
                                    }
                                }
                            }

                            setSelected(chapterSelection);
                            pendingSetupQuestionsStepRef.current =
                                setup.step === 'questions' &&
                                Object.keys(chapterSelection).length > 0;
                            templateStructureAppliedRef.current =
                                appliedTemplate !== undefined &&
                                setup.step === 'questions';
                        }
                    } else {
                        clearPaperSetupSession(auth.user.id);
                    }
                }
            }

        } catch {
            clearGeneratedPaperSession();
            clearPaperSetupSession(auth.user.id);
        }

        try {
            // Look up the draft for the paper we're editing (or the "new" bucket
            // if this is a fresh paper). savedPaper.id is read directly from the
            // prop because the savedPaperId state hook hasn't been set yet on
            // the first effect tick.
            const raw = localStorage.getItem(draftKey(savedPaper?.id ?? null));

            if (raw) {
                setRecoveryDraft(JSON.parse(raw) as DraftPayload);
            }
        } catch {
            // Ignore unavailable or corrupted local draft recovery data.
        }

        setSetupReady(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!generatedPaper) {
            return;
        }

        const isStandaloneBubbleSheet =
            generatedPaper.documentKind === 'bubble-sheet';

        if (!isStandaloneBubbleSheet && (!pattern || !klass || !subject)) {
            return;
        }

        try {
            sessionStorage.setItem(
                GENERATED_PAPER_SESSION_KEY,
                JSON.stringify({
                    savedAt: Date.now(),
                    paper: generatedPaper,
                    // Full question pools can exceed the browser's storage
                    // quota. They are reloaded in the background after a
                    // refresh instead of being embedded in this snapshot.
                    questionPoolsByType: {},
                    questionSelection,
                    chapterSelection: serializeChapterSelection(selected),
                    meta:
                        pattern && klass && subject
                            ? serializablePaperMeta(pattern, klass, subject)
                            : null,
                    chapterMedium,
                    questionTypePairings,
                    multipartConfig,
                    paperSectioning,
                    savedPaperId,
                    savedPaperName,
                    savedPaperIsDraft,
                    isDirty,
                    activeSetIndex,
                    numSets,
                    viewMode,
                } satisfies GeneratedPaperSessionPayload),
            );
            clearPaperSetupSession(auth.user.id);
        } catch {
            clearGeneratedPaperSession();
        }
    }, [
        generatedPaper,
        questionSelection,
        selected,
        pattern,
        klass,
        subject,
        chapterMedium,
        questionTypePairings,
        multipartConfig,
        paperSectioning,
        savedPaperId,
        savedPaperName,
        savedPaperIsDraft,
        isDirty,
        activeSetIndex,
        numSets,
        viewMode,
        auth.user.id,
    ]);

    useEffect(() => {
        if (!setupReady || generatedPaper || savedPaper) {
            return;
        }

        if (!pattern && !klass && !subject) {
            clearPaperSetupSession(auth.user.id);

            return;
        }

        try {
            sessionStorage.setItem(
                paperSetupSessionKey(auth.user.id),
                JSON.stringify({
                    version: PAPER_SETUP_SESSION_VERSION,
                    savedAt: Date.now(),
                    templateId: appliedTemplate?.id ?? null,
                    initialPatternId: initialPatternId ?? null,
                    step: pendingSetupQuestionsStepRef.current
                        ? 'questions'
                        : step,
                    patternId: pattern ? Number(pattern.id) : null,
                    classId: klass ? Number(klass.id) : null,
                    subjectId: subject ? Number(subject.id) : null,
                    chapterSelection: serializeChapterSelection(selected),
                } satisfies PaperSetupSessionPayload),
            );
        } catch {
            // sessionStorage unavailable
        }
    }, [
        setupReady,
        generatedPaper,
        savedPaper,
        appliedTemplate?.id,
        initialPatternId,
        auth.user.id,
        step,
        pattern,
        klass,
        subject,
        selected,
    ]);

    useEffect(() => {
        // Only autosave when the user has actually changed something. Without
        // this gate the mount-time restore of a saved paper would itself trip
        // the autosave timer and immediately overwrite any genuine unsaved
        // changes already sitting in localStorage with the server's last-saved
        // state — silently destroying recovery data.
        if (!isDirty) {
            return;
        }

        if (!generatedPaper || !pattern || !klass || !subject) {
            return;
        }

        setDraftStatus('saving');

        if (autoSaveRef.current) {
            clearTimeout(autoSaveRef.current);
        }

        autoSaveRef.current = setTimeout(() => {
            try {
                localStorage.setItem(
                    draftKey(savedPaperId),
                    JSON.stringify({
                        savedAt: Date.now(),
                        paper: generatedPaper,
                        questionPoolsByType,
                        questionSelection,
                        chapterSelection: serializeChapterSelection(selected),
                        meta: serializablePaperMeta(pattern, klass, subject),
                    } satisfies DraftPayload),
                );
                setDraftStatus('saved');
            } catch {
                setDraftStatus('idle');
            }
        }, 1500);

        return () => {
            if (autoSaveRef.current) {
                clearTimeout(autoSaveRef.current);
            }
        };
    }, [
        isDirty,
        generatedPaper,
        questionPoolsByType,
        questionSelection,
        selected,
        pattern,
        klass,
        subject,
        savedPaperId,
    ]);

    useEffect(() => {
        if (draftStatus !== 'saved') {
            return;
        }

        const timer = setTimeout(() => setDraftStatus('idle'), 3000);

        return () => clearTimeout(timer);
    }, [draftStatus]);

    useEffect(() => {
        if (!savedPaper) {
            return;
        }

        isRestoringRef.current = true;
        // Backfill / migrate settings: handles the original single-fontFamily
        // shape and any missing/unrecognized fields.
        setGeneratedPaper({
            ...savedPaper.paper,
            settings: normalizePaperSettings(savedPaper.paper.settings),
        });
        setQuestionPoolsByType(savedPaper.questionPoolsByType ?? {});
        setQuestionSelection(
            normalizeQuestionSelection(savedPaper.questionSelection),
        );
        setSelected(deserializeChapterSelection(savedPaper.chapterSelection));

        const restoredNumSets = Math.max(
            1,
            Math.min(3, Number(savedPaper.pdfState?.numSets) || 1),
        );
        const restoredActiveSet = Math.max(
            0,
            Math.min(
                restoredNumSets - 1,
                Number(savedPaper.pdfState?.activeSetIndex) || 0,
            ),
        );
        const restoredViewMode = savedPaper.pdfState?.viewMode;
        const allowedViewMode: PaperViewMode =
            restoredViewMode === 'answer_key' ||
            restoredViewMode === 'answers_on_paper' ||
            (restoredViewMode === 'subjective_answers' &&
                canViewSubjectiveAnswers)
                ? restoredViewMode
                : 'paper';

        setNumSets(restoredNumSets);
        setActiveSetIndex(restoredActiveSet);
        setViewMode(allowedViewMode);
        setPrintAllSets(false);

        if (savedPaper.meta) {
            setPattern(savedPaper.meta.pattern ?? null);
            setKlass(savedPaper.meta.klass ?? null);
            setSubject(savedPaper.meta.subject ?? null);
        }

        setSavedPaperId(savedPaper.id);
        setSavedPaperName(savedPaper.name);
        setSavedPaperIsDraft(savedPaper.is_draft);
        lastSavedRef.current = Date.now();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (generatedPaper === null) {
            return;
        }

        // Mount-time and post-save restores set isRestoringRef so the freshly
        // applied server state doesn't get mis-flagged as dirty. Any other
        // change to generatedPaper is the user editing — mark it dirty so the
        // autosave effect can persist it to localStorage.
        if (isRestoringRef.current) {
            isRestoringRef.current = false;

            return;
        }

        setIsDirty(true);
    }, [generatedPaper]);

    function resetQuestionSelection() {
        clearGeneratedPaperSession();
        setQuestionSelection({
            globalFilters: createGlobalFilters(sourceFilters),
            sections: [],
            multipart: undefined,
            multipartChoiceCount: null,
            totalMarks: 0,
        });
        setQuestionTypePairings([]);
        setMultipartConfig(null);
        setManualPickerTarget(null);
        setManualQuestions([]);
        setManualQuestionError(null);
        setManualSearch('');
        setShowSelectedManualQuestions(false);
        setGeneratedPaper(null);
        setQuestionPoolsByType({});
        setGeneratingPaper(false);
        setPaperGenerationError(null);
        setPaperQuestionPickerTarget(null);
        setPaperQuestionSearch('');
        setPaperSectionEditorTarget(null);
        setPaperQuestionEditorTarget(null);
        setQuestionSectionError(null);
    }

    function handlePatternChange(value: ComboboxOptionItem | null) {
        pendingSetupQuestionsStepRef.current = false;
        setPattern(value);
        setKlass(null);
        setSubject(null);
        setChapters(null);
        setChapterLoadError(null);
        setSelected({});
        setStep('chapters');
        resetQuestionSelection();
    }

    function handleClassChange(value: ComboboxOptionItem | null) {
        pendingSetupQuestionsStepRef.current = false;
        setKlass(value);
        setSubject(null);
        setChapters(null);
        setChapterLoadError(null);
        setSelected({});
        setStep('chapters');
        resetQuestionSelection();
    }

    function handleSubjectChange(value: ComboboxOptionItem | null) {
        pendingSetupQuestionsStepRef.current = false;
        setSubject(value);
        const assignedMedium = classSubjects.find(
            (item) =>
                item.pattern_id === pattern?.id &&
                item.class_id === klass?.id &&
                item.subject_id === value?.id,
        )?.medium;

        if (
            assignedMedium === 'English' ||
            assignedMedium === 'Urdu' ||
            assignedMedium === 'Both'
        ) {
            setChapterMedium(assignedMedium);
        }

        setChapterLoadError(null);
        setSelected({});
        setStep('chapters');
        resetQuestionSelection();
    }

    function toggleTopic(chapterId: number, topicId: number) {
        const chapter = chapters?.find((item) => item.id === chapterId);

        if (
            !chapter ||
            !isChapterSelectable(chapter) ||
            !selectableTopicIds(chapter).includes(topicId)
        ) {
            return;
        }

        clearManualQuestionSelections();
        setSelected((current) => {
            const next = { ...current };
            const set = new Set(next[chapterId] ?? []);

            if (set.has(topicId)) {
                set.delete(topicId);
            } else {
                set.add(topicId);
            }

            if (set.size === 0) {
                delete next[chapterId];
            } else {
                next[chapterId] = set;
            }

            return next;
        });
    }

    function toggleChapter(chapter: Chapter) {
        if (!isChapterSelectable(chapter)) {
            return;
        }

        clearManualQuestionSelections();
        setSelected((current) => {
            const next = { ...current };
            const currentSet = next[chapter.id] ?? new Set<number>();

            if (chapter.topics.length === 0) {
                if (currentSet.has(CHAPTER_ONLY_SELECTION)) {
                    delete next[chapter.id];
                } else {
                    next[chapter.id] = new Set([CHAPTER_ONLY_SELECTION]);
                }

                return next;
            }

            const topicIds = selectableTopicIds(chapter);
            const allSelected = topicIds.every((id) => currentSet.has(id));

            if (allSelected) {
                delete next[chapter.id];
            } else {
                next[chapter.id] = new Set(topicIds);
            }

            return next;
        });
    }

    function chapterState(
        chapter: Chapter,
    ): 'unchecked' | 'checked' | 'indeterminate' {
        if (!isChapterSelectable(chapter)) {
            return 'unchecked';
        }

        const selectedTopics = selected[chapter.id];

        if (!selectedTopics || selectedTopics.size === 0) {
            return 'unchecked';
        }

        if (chapter.topics.length === 0) {
            return selectedTopics.has(CHAPTER_ONLY_SELECTION)
                ? 'checked'
                : 'unchecked';
        }

        if (
            selectableTopicIds(chapter).every((id) => selectedTopics.has(id))
        ) {
            return 'checked';
        }

        return 'indeterminate';
    }

    function allChaptersState(): 'unchecked' | 'checked' | 'indeterminate' {
        const availableChapters = chapters?.filter(isChapterSelectable) ?? [];

        if (availableChapters.length === 0) {
            return 'unchecked';
        }

        const states = availableChapters.map((chapter) => chapterState(chapter));

        if (states.every((state) => state === 'checked')) {
            return 'checked';
        }

        return states.some((state) => state !== 'unchecked')
            ? 'indeterminate'
            : 'unchecked';
    }

    function chapterGroupState(
        group: ChapterGroup,
    ): 'unchecked' | 'checked' | 'indeterminate' {
        const availableChapters = group.items.filter(isChapterSelectable);

        if (availableChapters.length === 0) {
            return 'unchecked';
        }

        const states = availableChapters.map((chapter) => chapterState(chapter));

        if (states.every((state) => state === 'checked')) {
            return 'checked';
        }

        return states.some((state) => state !== 'unchecked')
            ? 'indeterminate'
            : 'unchecked';
    }

    function toggleChapterGroup(group: ChapterGroup) {
        const shouldClear = chapterGroupState(group) === 'checked';

        setSelected((current) => {
            const next = { ...current };

            for (const chapter of group.items.filter(isChapterSelectable)) {
                if (shouldClear) {
                    delete next[chapter.id];
                } else {
                    next[chapter.id] =
                        chapter.topics.length > 0
                            ? new Set(selectableTopicIds(chapter))
                            : new Set([CHAPTER_ONLY_SELECTION]);
                }
            }

            return next;
        });
    }

    function toggleAllChapters() {
        const availableChapters = chapters?.filter(isChapterSelectable) ?? [];

        if (availableChapters.length === 0) {
            return;
        }

        clearManualQuestionSelections();

        if (allChaptersState() === 'checked') {
            setSelected({});

            return;
        }

        const all: Record<number, Set<number>> = {};

        for (const chapter of availableChapters) {
            all[chapter.id] =
                chapter.topics.length > 0
                    ? new Set(selectableTopicIds(chapter))
                    : new Set([CHAPTER_ONLY_SELECTION]);
        }

        setSelected(all);
    }

    function reset() {
        pendingSetupQuestionsStepRef.current = false;
        clearPaperSetupSession(auth.user.id);
        setStep('chapters');
        setPattern(null);
        setKlass(null);
        setSubject(null);
        setChapters(null);
        setSelected({});
        resetQuestionSelection();
    }

    function handleNext() {
        if (!canContinueToQuestions) {
            return;
        }

        setStep('questions');
    }

    function handleBackToChapters() {
        setStep('chapters');
    }

    function handleAutoPickChange(sectionId: string, enabled: boolean) {
        setQuestionSelection((current) => ({
            ...current,
            sections: current.sections.map((section) =>
                section.id === sectionId
                    ? {
                          ...section,
                          selectionMode: enabled ? 'automatic' : 'manual',
                      }
                    : section,
            ),
        }));

        if (enabled && manualPickerTarget?.sectionId === sectionId) {
            closeManualQuestionPicker();
        }
    }

    function handleChapterFieldVisibilityChange(
        sectionId: string,
        enabled: boolean,
    ) {
        setQuestionSelection((current) => ({
            ...current,
            sections: current.sections.map((section) =>
                section.id === sectionId
                    ? {
                          ...section,
                          showChapterField: enabled,
                          rows: section.rows.map((row) => ({
                              ...row,
                              chapterNumbers: enabled
                                  ? (row.chapterNumbers ?? '')
                                  : '',
                          })),
                      }
                    : section,
            ),
        }));

        if (manualPickerTarget?.sectionId === sectionId) {
            closeManualQuestionPicker();
        }
    }

    function handleSectionChapterNumbersChange(
        sectionId: string,
        rowId: string,
        chapterNumbers: string,
    ) {
        setQuestionSelection((current) => ({
            ...current,
            sections: current.sections.map((section) =>
                section.id === sectionId
                    ? {
                          ...section,
                          rows: section.rows.map((row) =>
                              row.id === rowId
                                  ? {
                                        ...row,
                                        chapterNumbers,
                                        selectedQuestionIds: [],
                                        orSelectedQuestionIds: [],
                                        orSelectedQuestionIdsByType: {},
                                    }
                                  : row,
                          ),
                      }
                    : section,
            ),
        }));

        if (manualPickerTarget?.sectionId === sectionId) {
            closeManualQuestionPicker();
        }
    }

    function handleMultipartAutoPickChange(
        selectionId: string,
        enabled: boolean,
    ) {
        setQuestionSelection((current) => ({
            ...current,
            multipart: current.multipart?.map((selection) =>
                selection.id === selectionId
                    ? {
                          ...selection,
                          selectionMode: enabled ? 'automatic' : 'manual',
                      }
                    : selection,
            ),
        }));

        if (
            enabled &&
            manualPickerTarget?.sectionId.startsWith(
                `multipart_${selectionId}_`,
            )
        ) {
            closeManualQuestionPicker();
        }
    }
    function addMultipartCard(sectionId: string) {
        if (!multipartConfig) {
            return;
        }

        setQuestionSelection((current) => {
            const selections = current.multipart ?? [];
            const selectionId = `multipart_${Date.now()}_${selections.length + 1}`;
            const sectionChoiceCount = multipartSelectionGroups(current).find(
                (group) => group.id === sectionId,
            )?.choiceCount ?? null;

            return withTotalMarks({
                ...current,
                multipart: [
                    ...selections,
                    {
                        ...currentMultipartSelection(
                            undefined,
                            multipartConfig,
                            selectionId,
                        ),
                        sectionId,
                        sectionChoiceCount,
                    },
                ],
            });
        });
    }
    function addMultipartSection() {
        if (!multipartConfig) {
            return;
        }

        setQuestionSelection((current) => {
            const sectionId = `multipart_group_${Date.now()}_${(current.multipart ?? []).length + 1}`;
            const selection = currentMultipartSelection(
                undefined,
                multipartConfig,
                `${sectionId}_card_1`,
            );

            return withTotalMarks({
                ...current,
                multipart: [
                    ...(current.multipart ?? []),
                    { ...selection, sectionId },
                ],
            });
        });
    }
    function deleteMultipartSection(sectionId: string) {
        if (multipartSelectionGroups(questionSelection).length <= 1) {
            return;
        }

        const removedCards = (questionSelection.multipart ?? []).filter(
            (selection) => multipartSectionId(selection) === sectionId,
        );

        if (
            removedCards.some((selection) =>
                manualPickerTarget?.sectionId.startsWith(
                    `multipart_${selection.id}_`,
                ),
            )
        ) {
            closeManualQuestionPicker();
        }

        setQuestionSelection((current) => {
            if (multipartSelectionGroups(current).length <= 1) {
                return current;
            }

            return withTotalMarks({
                ...current,
                multipart: current.multipart?.filter(
                    (selection) => multipartSectionId(selection) !== sectionId,
                ),
            });
        });
    }
    function deleteMultipartCard(selectionId: string) {
        setQuestionSelection((current) => {
            const selections = current.multipart ?? [];
            const target = selections.find(
                (selection) => selection.id === selectionId,
            );

            if (!target) {
                return current;
            }

            const sectionId = multipartSectionId(target);
            const groupCards = selections.filter(
                (selection) => multipartSectionId(selection) === sectionId,
            );

            if (groupCards.length <= 1) {
                return current;
            }

            const remaining = selections.filter(
                (selection) => selection.id !== selectionId,
            );

            return withTotalMarks({
                ...current,
                multipart: remaining.map((selection) =>
                    multipartSectionId(selection) === sectionId &&
                    typeof selection.sectionChoiceCount === 'number'
                        ? {
                              ...selection,
                              sectionChoiceCount: Math.min(
                                  selection.sectionChoiceCount,
                                  groupCards.length - 1,
                              ),
                          }
                        : selection,
                ),
                multipartChoiceCount:
                    sectionId === 'multipart_group' &&
                    typeof current.multipartChoiceCount === 'number'
                        ? Math.min(
                              current.multipartChoiceCount,
                              groupCards.length - 1,
                          )
                        : current.multipartChoiceCount,
            });
        });

        if (
            manualPickerTarget?.sectionId.startsWith(
                `multipart_${selectionId}_`,
            )
        ) {
            closeManualQuestionPicker();
        }
    }
    function handleMultipartChoiceChange(sectionId: string, value: string) {
        const choiceCount = value === '' ? null : Math.max(1, Number(value));
        setQuestionSelection((current) =>
            withTotalMarks({
                ...current,
                multipart: current.multipart?.map((selection) =>
                    multipartSectionId(selection) === sectionId
                        ? { ...selection, sectionChoiceCount: choiceCount }
                        : selection,
                ),
                multipartChoiceCount:
                    sectionId === 'multipart_group'
                        ? choiceCount
                        : current.multipartChoiceCount,
            }),
        );
    }
    function openManualQuestionPicker(
        sectionId: string,
        rowId: string,
        side: ManualPickerSide = 'primary',
        alternativeTypeId?: number,
    ) {
        const row = manualPickerRows.find(
            (item) =>
                item.section.id === sectionId &&
                item.row.id === rowId &&
                item.side === side &&
                item.alternativeTypeId === alternativeTypeId,
        );

        if (!row) {
            return;
        }

        setManualSearch('');
        setShowSelectedManualQuestions(false);
        setManualPickerTarget({ sectionId, rowId, side, alternativeTypeId });
    }

    function closeManualQuestionPicker() {
        setManualPickerTarget(null);
        setManualSearch('');
        setShowSelectedManualQuestions(false);
    }

    function nextPaperQuestionId(prefix = 'paper_q') {
        paperQuestionSequence.current += 1;

        return `${prefix}_${paperQuestionSequence.current}`;
    }

    function nextPaperSectionId(prefix = 'paper_sec') {
        paperSectionSequence.current += 1;

        return `${prefix}_${paperSectionSequence.current}`;
    }

    function questionPoolParams(
        questionTypeId: number,
        filters?: PaperQuestionPoolFilters,
    ) {
        const params = new URLSearchParams({
            question_type_id: String(questionTypeId),
        });
        const chapterIds = filters?.chapterIds ?? selectedChapterIds;
        const topicIds = filters?.topicIds ?? selectedTopicIds;
        const sources = filters?.sources ?? activeSourceValues;
        chapterIds.forEach((id) => params.append('chapter_ids[]', String(id)));
        topicIds.forEach((id) => params.append('topic_ids[]', String(id)));
        sources.forEach((source) => params.append('sources[]', source));
        params.set('medium', chapterMedium);

        return params;
    }

    async function fetchQuestionPool(
        questionTypeId: number,
        filters?: PaperQuestionPoolFilters,
    ) {
        const response = await fetch(
            `/papers/generate/questions?${questionPoolParams(questionTypeId, filters).toString()}`,
            {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                credentials: 'same-origin',
            },
        );

        if (!response.ok) {
            throw new Error('Unable to load questions for paper generation.');
        }

        const data = (await response.json()) as { questions: ManualQuestion[] };

        return data.questions;
    }

    useEffect(() => {
        if (!restoredGeneratedSessionRef.current || !generatedPaper) {
            return;
        }

        const questionTypeIds = [
            ...new Set(
                generatedPaper.sections.flatMap((section) => [
                    ...(typeof section.questionTypeId === 'number'
                        ? [section.questionTypeId]
                        : []),
                    ...(section.multipart?.rows.flatMap((row) =>
                        row.parts
                            .map((part) => part.typeId)
                            .filter((typeId): typeId is number =>
                                Number.isInteger(typeId),
                            ),
                    ) ?? []),
                ]),
            ),
        ];

        if (questionTypeIds.length === 0) {
            restoredGeneratedSessionRef.current = false;

            return;
        }

        let cancelled = false;

        void Promise.all(
            questionTypeIds.map(
                async (questionTypeId) =>
                    [
                        questionTypeId,
                        await fetchQuestionPool(questionTypeId),
                    ] as const,
            ),
        )
            .then((entries) => {
                if (!cancelled) {
                    setQuestionPoolsByType(Object.fromEntries(entries));
                    restoredGeneratedSessionRef.current = false;
                }
            })
            .catch(() => {
                if (!cancelled) {
                    restoredGeneratedSessionRef.current = false;
                }
            });

        return () => {
            cancelled = true;
        };
        // The pool loader intentionally runs only for a restored generated
        // session; its query inputs are all listed below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        generatedPaper,
        selectedChapterIds,
        selectedTopicIds,
        activeSourceValues,
        chapterMedium,
    ]);

    useEffect(() => {
        if (Object.keys(questionPoolsByType).length === 0) {
            return;
        }

        setGeneratedPaper((current) =>
            current
                ? backfillFederalGroupedQuestions(current, questionPoolsByType)
                : current,
        );
    }, [questionPoolsByType]);

    async function searchPaperQuestionPool(
        questionTypeId: number,
        filters: PaperQuestionPoolFilters,
    ) {
        return fetchQuestionPool(questionTypeId, filters);
    }

    async function handleGeneratePaper() {
        if (generatingPaper) {
            return;
        }

        setGeneratingPaper(true);
        setPaperGenerationError(null);

        try {
            if (loadingQuestionSections) {
                throw new Error(
                    'Wait for the question counts to finish loading.',
                );
            }

            if (
                multipartConfig &&
                configuredMultipartSelections.some((selection) =>
                    selection.rows.some(
                        (row) => typeof row.questionTypeId !== 'number',
                    ),
                )
            ) {
                throw new Error(
                    'Select a question type for each multipart part.',
                );
            }

            if (!isManualSelectionComplete) {
                throw new Error(
                    'Pick the requested number of questions for each manual selection.',
                );
            }

            if (multipartChoiceMarksMismatch(questionSelection)) {
                throw new Error(
                    'Multipart questions with a choice must have equal marks.',
                );
            }

            const usesCustomLayout =
                paperSectioning.custom === true ||
                questionSelection.sections.some(
                    (section) => typeof section.layoutItemOrder === 'number',
                );
            const selectionSections =
                !usesCustomLayout && selectedFederalSingleIds?.length
                    ? questionSelection.sections.map((section) =>
                          orGroupTypeIds(section).some((id) =>
                              selectedFederalSingleIds.includes(id),
                          )
                              ? {
                                    ...section,
                                    orPairingId: null,
                                    orQuestionTypeId: null,
                                    orGroupTypeIds: undefined,
                                    orAlternativeQuestionTypeIds: undefined,
                                }
                              : section,
                      )
                    : questionSelection.sections;
            const alternativeTypeIds = new Set(
                selectionSections.flatMap((section) =>
                    orAlternativeTypeIds(section),
                ),
            );
            const activeRows = selectionSections
                .filter(
                    (section) =>
                        !alternativeTypeIds.has(section.questionTypeId),
                )
                .flatMap((section) =>
                    section.rows
                        .map((row) => ({
                            section,
                            row,
                            target: rowTarget(row),
                        }))
                        .filter((item) => item.target > 0),
                );

            if (
                activeRows.length === 0 &&
                (!multipartConfig || configuredMultipartSelections.length === 0)
            ) {
                throw new Error(
                    'Enter how many questions to choose for at least one type.',
                );
            }

            const multipartTypeIds = multipartConfig
                ? [
                      ...new Set(
                          (questionSelection.multipart ?? [])
                              .filter(multipartSelectionHasInput)
                              .flatMap((selection) => selection.partTypeIds),
                      ),
                  ]
                : [];
            const questionTypeIds = [
                ...new Set([
                    ...activeRows.flatMap((item) => [
                        item.section.questionTypeId,
                        ...orAlternativeTypeIds(item.section),
                    ]),
                    ...multipartTypeIds,
                ]),
            ];
            const poolEntries = await Promise.all(
                questionTypeIds.map(async (questionTypeId) => [
                    questionTypeId,
                    await fetchQuestionPool(questionTypeId),
                ]),
            );
            const pools = Object.fromEntries(poolEntries) as Record<
                number,
                ManualQuestion[]
            >;
            const usedQuestionIds = new Set<number>();
            const balanceState = createBalancedQuestionSelectionState();
            const sectionsByType = new Map(
                selectionSections.map((section) => [
                    section.questionTypeId,
                    section,
                ]),
            );
            const orLabel =
                chapterMedium === 'Urdu'
                    ? '\u06cc\u0627'
                    : chapterMedium === 'Both'
                      ? 'OR / \u06cc\u0627'
                      : 'OR';

            function selectQuestions(
                questionTypeId: number,
                manualIds: number[],
                target: number,
                title: string,
                mode: SelectionMode,
                chapterNumberInput?: string,
            ): ManualQuestion[] {
                const chapterNumbers = parseChapterNumbers(chapterNumberInput);
                const pool = (pools[questionTypeId] ?? []).filter((question) =>
                    questionMatchesChapterNumbers(question, chapterNumbers),
                );
                const selectedQuestions =
                    mode === 'manual'
                        ? manualIds
                              .map((id) =>
                                  pool.find((question) => question.id === id),
                              )
                              .filter((question): question is ManualQuestion =>
                                  Boolean(question),
                              )
                        : pickBalancedQuestions(
                              pool.filter(
                                  (question) =>
                                      !usedQuestionIds.has(question.id),
                              ),
                              target,
                              balanceState,
                          );

                if (selectedQuestions.length < target) {
                    throw new Error(
                        'Not enough questions found for ' +
                            plainQuestionText(title) +
                            '.',
                    );
                }

                selectedQuestions.forEach((question) => {
                    usedQuestionIds.add(question.id);

                    if (mode === 'manual') {
                        recordBalancedQuestion(balanceState, question);
                    }
                });

                return selectedQuestions;
            }

            function generatedSectionFromSelection(
                sourceSection: QuestionSelectionSection,
                row: QuestionSelectionRow,
                selectedQuestions: ManualQuestion[],
                id: string,
                metadata: Pick<
                    GeneratedPaperSection,
                    | 'orGroupId'
                    | 'orPairingId'
                    | 'orQuestionTypeId'
                    | 'orGroupTypeIds'
                    | 'orRole'
                    | 'orLabel'
                >,
            ): GeneratedPaperSection {
                return {
                    id,
                    questionTypeId: sourceSection.questionTypeId,
                    category: sourceSection.category,
                    title: sourceSection.heading || sourceSection.title,
                    titleEnglish:
                        chapterMedium !== 'Urdu'
                            ? sourceSection.headingEnglish ||
                              sourceSection.titleEnglish ||
                              sourceSection.title
                            : null,
                    titleUrdu:
                        chapterMedium !== 'English'
                            ? sourceSection.headingUrdu ||
                              sourceSection.titleUrdu ||
                              sourceSection.title
                            : null,
                    questionTextRtl: sourceSection.questionTextRtl,
                    requiredQuestions: rowRequiredQuestions(row),
                    totalQuestions: rowTarget(row),
                    marksEach: toNumber(row.marksPerQuestion),
                    questions: selectedQuestions.map((question) =>
                        paperQuestionFromManual(
                            question,
                            nextPaperQuestionId(),
                        ),
                    ),
                    columns: clampSectionColumns(sourceSection.columnPerRow, 1),
                    layoutNumberGroup: sourceSection.layoutNumberGroup,
                    layoutItemOrder: sourceSection.layoutItemOrder,
                    ...metadata,
                };
            }

            const standardSections = activeRows.flatMap(
                ({ section, row }): GeneratedPaperSection[] => {
                    const mode = questionSectionSelectionMode(section);
                    const primaryQuestions = selectQuestions(
                        section.questionTypeId,
                        row.selectedQuestionIds,
                        rowTarget(row),
                        section.title,
                        mode,
                        section.showChapterField
                            ? row.chapterNumbers
                            : undefined,
                    );
                    const alternativeIds = orAlternativeTypeIds(section);
                    const alternatives = alternativeIds
                        .map((typeId) => sectionsByType.get(typeId))
                        .filter(
                            (
                                candidate,
                            ): candidate is QuestionSelectionSection =>
                                candidate !== undefined,
                        );

                    if (
                        alternatives.length === 0 ||
                        typeof section.orPairingId !== 'number'
                    ) {
                        return [
                            generatedSectionFromSelection(
                                section,
                                row,
                                primaryQuestions,
                                section.id + '_' + row.id,
                                {
                                    orGroupId: null,
                                    orPairingId: null,
                                    orQuestionTypeId: null,
                                    orGroupTypeIds: null,
                                    orRole: null,
                                    orLabel: null,
                                },
                            ),
                        ];
                    }

                    const groupId = 'or_' + section.id + '_' + row.id;
                    const groupTypeIds = [
                        section.questionTypeId,
                        ...alternatives.map(
                            (alternative) => alternative.questionTypeId,
                        ),
                    ];
                    const generatedAlternatives = alternatives.map(
                        (alternative) =>
                            generatedSectionFromSelection(
                                alternative,
                                row,
                                selectQuestions(
                                    alternative.questionTypeId,
                                    rowOrSelectedQuestionIds(
                                        row,
                                        alternative.questionTypeId,
                                    ),
                                    rowTarget(row),
                                    alternative.title,
                                    mode,
                                    section.showChapterField
                                        ? row.chapterNumbers
                                        : undefined,
                                ),
                                section.id +
                                    '_' +
                                    row.id +
                                    '_or_' +
                                    alternative.questionTypeId,
                                {
                                    orGroupId: groupId,
                                    orPairingId: section.orPairingId,
                                    orQuestionTypeId: section.questionTypeId,
                                    orGroupTypeIds: groupTypeIds,
                                    orRole: 'alternative',
                                    orLabel,
                                },
                            ),
                    );

                    return [
                        generatedSectionFromSelection(
                            section,
                            row,
                            primaryQuestions,
                            section.id + '_' + row.id,
                            {
                                orGroupId: groupId,
                                orPairingId: section.orPairingId,
                                orQuestionTypeId:
                                    alternatives[0].questionTypeId,
                                orGroupTypeIds: groupTypeIds,
                                orRole: 'primary',
                                orLabel,
                            },
                        ),
                        ...generatedAlternatives,
                    ];
                },
            );
            const multipartGroupsForPaper = multipartConfig
                ? multipartSelectionGroups(questionSelection)
                      .map((group) => ({
                          ...group,
                          cards: group.cards.filter(multipartSelectionHasInput),
                      }))
                      .filter((group) => group.cards.length > 0)
                : [];
            const multipartSections: GeneratedPaperSection[] = multipartConfig
                ? multipartGroupsForPaper.flatMap((group) =>
                      group.cards.map((selection) => {
                          const configuredParts = selection.rows.filter(
                              (part) => typeof part.questionTypeId === 'number',
                          );
                          const parts = configuredParts.map(
                              (part, partIndex) => {
                                  const type = multipartConfig.partTypes.find(
                                      (item) => item.id === part.questionTypeId,
                                  );
                                  const selectedQuestions = selectQuestions(
                                      part.questionTypeId as number,
                                      part.selectedQuestionIds,
                                      1,
                                      type?.name ?? 'Multipart question type',
                                      selection.selectionMode,
                                      part.chapterNumbers,
                                  );

                                  return {
                                      key: String.fromCharCode(65 + partIndex),
                                      typeId: part.questionTypeId,
                                      typeTitle: type?.name ?? 'Question',
                                      typeTitleEnglish:
                                          type?.headingEnglish || type?.name,
                                      typeTitleUrdu:
                                          type?.headingUrdu || type?.nameUrdu,
                                      questionTextRtl:
                                          type?.questionTextRtl ?? false,
                                      marksEach: toNumber(
                                          part.marksPerQuestion,
                                      ),
                                      question: paperQuestionFromManual(
                                          selectedQuestions[0],
                                          nextPaperQuestionId('multipart_q'),
                                      ),
                                  };
                              },
                          );
                          const marksEach = roundMarks(
                              parts.reduce(
                                  (sum, part) => sum + part.marksEach,
                                  0,
                              ),
                          );

                          return {
                              id: `multipart_${selection.id}`,
                              questionTypeId: null,
                              category: 'Subjective Questions',
                              title:
                                  multipartConfig.headingEnglish ||
                                  'Multipart questions',
                              titleEnglish:
                                  chapterMedium !== 'Urdu'
                                      ? multipartConfig.headingEnglish ||
                                        'Multipart questions'
                                      : null,
                              titleUrdu:
                                  chapterMedium !== 'English'
                                      ? multipartConfig.headingUrdu
                                      : null,
                              requiredQuestions: parts.length,
                              totalQuestions: 1,
                              marksEach,
                              questions: [],
                              columns: 1,
                              multipart: {
                                  choiceCount: 1,
                                  marksEach,
                                  groupId: group.id,
                                  groupChoiceCount: group.choiceCount,
                                  groupQuestionCount: group.cards.length,
                                  headingEnglish:
                                      multipartConfig.headingEnglish,
                                  headingUrdu: multipartConfig.headingUrdu,
                                  rows: [{ parts }],
                              },
                              orGroupId: null,
                              orPairingId: null,
                              orQuestionTypeId: null,
                              orGroupTypeIds: null,
                              orRole: null,
                              orLabel: null,
                          };
                      }),
                  )
                : [];
            let sections = organizeGeneratedPaperSections(
                [...standardSections, ...multipartSections],
                paperSectioning,
            );
            const effectivePaperLayout = usesCustomLayout
                ? 'standard'
                : selectedPaperLayout;
            const objectiveAssignment = selectedSubjectAssignment;
            const circularLabelsDefault = patternClasses.some(
                (item) =>
                    item.pattern_id === pattern?.id &&
                    item.id === klass?.id &&
                    item.circular_labels_default,
            );

            const chapterNumbersBySection = Object.fromEntries(
                activeRows
                    .filter(({ section }) => section.showChapterField === true)
                    .map(({ section, row }) => [
                        section.id + '_' + row.id,
                        parseChapterNumbers(row.chapterNumbers),
                    ]),
            );

            if (effectivePaperLayout === 'federal-board') {
                const federalized = federalizeGeneratedSections(
                    sections,
                    pools,
                    nextPaperSectionId,
                    nextPaperQuestionId,
                    {
                        chapterNumbersBySection,
                        singleQuestionTypeIds: selectedFederalSingleIds,
                        optionalOrQuestionTypeIds:
                            selectedSubjectAssignment?.federal_optional_or_question_type_ids,
                    },
                );

                if (federalized.error) {
                    throw new Error(federalized.error);
                }

                sections = federalized.sections;
            }

            const newPaper: GeneratedPaper = {
                id: createPaperGenerationId(),
                scope: pattern && klass && subject ? {
                    patternId: Number(pattern.id),
                    classId: Number(klass.id),
                    subjectId: Number(subject.id),
                } : undefined,
                selectedChapterNumbers,
                header: {
                    schoolName: defaultSchoolName,
                    schoolAddress: showSchoolAddress ? schoolAddress : '',
                    exam: '',
                    className: klass?.label ?? '',
                    section: '',
                    subject: subject?.label ?? '',
                    studentName: '',
                    type: '',
                    date: '',
                    duration: '2 hours',
                    marks: questionSelection.totalMarks,
                    passingMarks: 0,
                    rollNo: '',
                    ...paperDefaults?.header,
                },
                sections,
                sectioning: {
                    ...paperSectioning,
                    active: usesCustomLayout ? true : paperSectioning.active,
                    custom: usesCustomLayout ? true : paperSectioning.custom,
                    medium: chapterMedium,
                },
                settings: {
                    ...defaultSettings,
                    objectiveOptionBubblesEnabled:
                        defaultSettings.objectiveOptionBubblesEnabled ||
                        circularLabelsDefault,
                    marginTop: defaultPaperTopMargin,
                    paperLayout: effectivePaperLayout,
                    objectiveLayout:
                        objectiveAssignment?.objective_layout === 'federal-row' ||
                        objectiveAssignment?.objective_layout ===
                            'pecta-single-line'
                            ? objectiveAssignment.objective_layout
                            : DEFAULT_PAPER_SETTINGS.objectiveLayout,
                    objectiveBubblesEnabled:
                        objectiveAssignment?.objective_layout ===
                            'federal-row' &&
                        Boolean(objectiveAssignment.objective_bubbles),
                    showSections: defaultSettings.showSections,
                },
            };
            const chargeResponse = await fetch('/papers/generate/charge', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN':
                        (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content ?? '',
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    generation_key: newPaper.id,
                    scope: newPaper.scope,
                    sections: newPaper.sections,
                    ...(sections.some((section) => section.federalOrFallback)
                        ? {
                              chapter_ids: selectedChapterIds,
                              topic_ids: selectedTopicIds,
                              sources: activeSourceValues,
                              federal_chapter_numbers: chapterNumbersBySection,
                          }
                        : {}),
                }),
            });

            if (!chargeResponse.ok) {
                const error = (await chargeResponse.json()) as { errors?: { paper?: string[] } };

                throw new Error(error.errors?.paper?.[0] ?? 'Unable to check the remaining question allowance.');
            }

            setQuestionPoolsByType(pools);
            setGeneratedPaper(newPaper);
            setPaperQuestionPickerTarget(null);
        } catch (error) {
            setPaperGenerationError(
                error instanceof Error
                    ? error.message
                    : 'Unable to generate the paper. Please try again.',
            );
        } finally {
            setGeneratingPaper(false);
        }
    }

    function openStandaloneBubbleSheet() {
        resetQuestionSelection();
        setPattern(null);
        setKlass(null);
        setSubject(null);
        setChapters(null);
        setSelected({});
        setChapterMedium('English');
        setPaperSectioning(INACTIVE_PAPER_SECTIONING);
        setActiveSetIndex(0);
        setNumSets(1);
        setViewMode('paper');
        setPrintAllSets(false);
        setSavedPaperId(null);
        setSavedPaperName('');
        setSavedPaperIsDraft(false);
        setIsDirty(false);
        isRestoringRef.current = true;
        setGeneratedPaper({
            id: `bubble_sheet_${Date.now()}`,
            documentKind: 'bubble-sheet',
            header: {
                schoolName: defaultSchoolName,
                schoolAddress: showSchoolAddress ? schoolAddress : '',
                exam: '',
                className: '',
                section: '',
                subject: '',
                studentName: '',
                type: 'Bubble Sheet',
                date: '',
                duration: '',
                marks: 0,
                passingMarks: 0,
                rollNo: '',
            },
            sections: [],
            sectioning: {
                ...INACTIVE_PAPER_SECTIONING,
                medium: 'English',
            },
            settings: {
                ...defaultSettings,
                marginTop: defaultPaperTopMargin,
                bubbleSheetEnabled: true,
                bubbleSheetMode: 'only',
            },
        });
    }

    function returnToPaperSetup() {
        if (autoSaveRef.current) {
            clearTimeout(autoSaveRef.current);
        }

        clearGeneratedPaperSession();

        setGeneratedPaper(null);
        setPaperQuestionPickerTarget(null);
        setPaperQuestionSearch('');
        setPaperGenerationError(null);
        setPaperSectionEditorTarget(null);
        setPaperQuestionEditorTarget(null);
        setDraftStatus('idle');
        setSavedPaperId(null);
        setSavedPaperName('');
        setSavedPaperIsDraft(false);
        setIsDirty(false);
        setIsSavePaperModalOpen(false);
        setIsSavingPaper(false);
        setIsSavingDraft(false);
        setSavePaperError(null);
        lastSavedRef.current = null;
        isRestoringRef.current = false;
    }

    function saveDraft() {
        if (!generatedPaper || !pattern || !klass || !subject) {
            return;
        }

        try {
            localStorage.setItem(
                draftKey(savedPaperId),
                JSON.stringify({
                    savedAt: Date.now(),
                    paper: generatedPaper,
                    questionPoolsByType,
                    questionSelection,
                    chapterSelection: serializeChapterSelection(selected),
                    meta: serializablePaperMeta(pattern, klass, subject),
                } satisfies DraftPayload),
            );
        } catch {
            // localStorage unavailable
        }
    }

    function clearDraft() {
        // Clear the active paper's draft, plus the "new" bucket — that one
        // accumulates edits before the first save and becomes stale the
        // moment the paper gets an id.
        localStorage.removeItem(draftKey(savedPaperId));
        localStorage.removeItem(draftKey(null));
        setRecoveryDraft(null);
    }

    // Used by the recovery banner's Dismiss button. Removes the persisted
    // draft so it doesn't pop up again on the next reload.
    function dismissRecoveryDraft() {
        try {
            localStorage.removeItem(draftKey(savedPaperId));
        } catch {
            // localStorage unavailable
        }

        setRecoveryDraft(null);
    }

    function restoreDraft(draft: DraftPayload) {
        setGeneratedPaper({
            ...draft.paper,
            settings: normalizePaperSettings(draft.paper.settings),
        });
        setQuestionPoolsByType(draft.questionPoolsByType);
        setQuestionSelection(
            normalizeQuestionSelection(draft.questionSelection),
        );
        setSelected(deserializeChapterSelection(draft.chapterSelection));
        setPattern(draft.meta.pattern);
        setKlass(draft.meta.klass);
        setSubject(draft.meta.subject);
        setRecoveryDraft(null);
    }

    // Toolbar "Save as Draft" — persists current state to the server as a
    // draft and stays on the page. Differs from `saveDraftAndBack` which
    // also navigates back to setup after saving.
    async function saveAsDraft() {
        if (isSavingDraft) {
            return;
        }

        setIsSavingDraft(true);

        const ok = await saveDraftToServer();

        setIsSavingDraft(false);

        if (ok) {
            // DB now has the latest state — flush dirty flag and wipe the
            // localStorage recovery copy so a later reload doesn't dangle a
            // stale "Unsaved changes" banner.
            isRestoringRef.current = true;
            setIsDirty(false);
            lastSavedRef.current = Date.now();
            clearDraft();
            toast.success('Draft saved');
        } else {
            toast.error(savePaperError ?? 'Could not save draft. Try again.');
        }
    }

    async function saveDraftAndBack() {
        if (isSavingDraft) {
            return;
        }

        setIsSavingDraft(true);
        saveDraft();

        const ok = await saveDraftToServer();

        setIsSavingDraft(false);

        if (ok) {
            toast.success('Draft saved');
            returnToPaperSetup();
        } else {
            toast.error(
                savePaperError ??
                    'Could not save draft. Your work is still here.',
            );
        }
    }

    function discardAndBack() {
        clearDraft();
        returnToPaperSetup();
    }

    async function saveDraftToServer(): Promise<boolean> {
        if (!generatedPaper || !pattern || !klass || !subject) {
            return false;
        }

        const csrfToken =
            (
                document.querySelector(
                    'meta[name="csrf-token"]',
                ) as HTMLMetaElement
            )?.content ?? '';

        const payload = {
            name: defaultPaperName() || 'Untitled Draft',
            is_draft: true,
            subject: generatedPaper.header.subject || null,
            class_name: generatedPaper.header.className || null,
            total_marks: paperTotalMarks(generatedPaper),
            paper_data: {
                paper: generatedPaper,
                questionPoolsByType,
                questionSelection,
                chapterSelection: serializeChapterSelection(selected),
                meta:
                    pattern && klass && subject
                        ? serializablePaperMeta(pattern, klass, subject)
                        : null,
                pdfState: {
                    activeSetIndex,
                    numSets,
                    viewMode,
                } satisfies PaperPdfState,
            },
        };

        const headers = {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CSRF-TOKEN': csrfToken,
            'X-Requested-With': 'XMLHttpRequest',
        };

        setSavePaperError(null);

        try {
            // Three branches:
            //   - Existing record → PUT (covers both is_draft=true and is_draft=false;
            //     the payload sets is_draft=true so a saved paper gets demoted to draft).
            //   - No record yet → POST and capture the new id so subsequent saves update
            //     the same row instead of creating duplicates.
            const response =
                savedPaperId !== null
                    ? await fetch(`/papers/${savedPaperId}`, {
                          method: 'PUT',
                          headers,
                          body: JSON.stringify(payload),
                          credentials: 'same-origin',
                      })
                    : await fetch('/papers', {
                          method: 'POST',
                          headers,
                          body: JSON.stringify(payload),
                          credentials: 'same-origin',
                      });

            if (!response.ok) {
                throw new Error(
                    `Server returned ${response.status} ${response.statusText}`,
                );
            }

            if (savedPaperId === null) {
                const data = (await response.json()) as { id: number };

                setSavedPaperId(data.id);
            }

            setSavedPaperIsDraft(true);

            return true;
        } catch (error) {
            setSavePaperError(
                error instanceof Error
                    ? error.message
                    : 'Failed to save draft.',
            );

            return false;
        }
    }

    async function savePaperToServer(
        values: SavePaperValues,
        quickSave = false,
    ) {
        if (!generatedPaper || isSavingPaper) {
            return;
        }

        setIsSavingPaper(true);
        setSavePaperError(null);

        const csrfToken =
            (
                document.querySelector(
                    'meta[name="csrf-token"]',
                ) as HTMLMetaElement
            )?.content ?? '';

        const updatedPaper: GeneratedPaper = {
            ...generatedPaper,
            header: {
                ...generatedPaper.header,
                exam: values.examType,
                section: values.section,
                date: values.date,
                duration: values.timeAllowed,
                marks: Number(values.examMarks) || generatedPaper.header.marks,
                passingMarks: Number(values.passingMarks) || 0,
            },
        };

        const payload = {
            name: values.name,
            is_draft: false,
            subject: updatedPaper.header.subject || null,
            class_name: updatedPaper.header.className || null,
            total_marks: paperTotalMarks(updatedPaper),
            paper_data: {
                paper: updatedPaper,
                questionPoolsByType,
                questionSelection,
                chapterSelection: serializeChapterSelection(selected),
                meta:
                    pattern && klass && subject
                        ? serializablePaperMeta(pattern, klass, subject)
                        : null,
                pdfState: {
                    activeSetIndex,
                    numSets,
                    viewMode,
                } satisfies PaperPdfState,
            },
        };

        try {
            let newId = savedPaperId;

            if (newId !== null) {
                const res = await fetch(`/papers/${newId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': csrfToken,
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                    body: JSON.stringify(payload),
                    credentials: 'same-origin',
                });

                if (!res.ok) {
                    throw new Error('Failed to save paper.');
                }
            } else {
                const res = await fetch('/papers', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': csrfToken,
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                    body: JSON.stringify(payload),
                    credentials: 'same-origin',
                });

                if (!res.ok) {
                    throw new Error('Failed to save paper.');
                }

                const data = (await res.json()) as { id: number };
                newId = data.id;
                setSavedPaperId(newId);
            }

            // Apply the header changes to the paper view
            isRestoringRef.current = true;
            setGeneratedPaper(updatedPaper);
            setSavedPaperName(values.name);
            setSavedPaperIsDraft(false);
            lastSavedRef.current = Date.now();
            setIsDirty(false);
            setIsSavePaperModalOpen(false);
            clearDraft();
            toast.success('Paper saved');
        } catch (error) {
            const message =
                error instanceof Error ? error.message : 'Failed to save paper.';

            setSavePaperError(message);

            if (quickSave) {
                toast.error(message);
            }
        } finally {
            setIsSavingPaper(false);
        }
    }

    function prefilledSavePaperValues(paper: GeneratedPaper): SavePaperValues {
        return {
            name: savedPaperName || defaultPaperName(),
            examType: paper.header.exam,
            section: paper.header.section,
            date: paper.header.date,
            timeAllowed: paper.header.duration,
            examMarks: String(
                paperTotalMarks(paper) || paper.header.marks || '',
            ),
            passingMarks: String(paper.header.passingMarks || ''),
        };
    }

    function quickSavePaper() {
        if (generatedPaper) {
            void savePaperToServer(prefilledSavePaperValues(generatedPaper), true);
        }
    }

    function defaultPaperName(): string {
        if (!generatedPaper) {
            return '';
        }

        return (
            [
                generatedPaper.header.exam,
                generatedPaper.header.subject,
                generatedPaper.header.className,
            ]
                .filter(Boolean)
                .join(' – ') || 'My Paper'
        );
    }

    function printGeneratedPaper() {
        if (!generatedPaper) {
            return;
        }

        const settings = normalizePaperSettings(generatedPaper.settings);

        if (settings.sideBySideCopiesEnabled) {
            void printSideBySideCopies(settings);

            return;
        }

        flushSync(() => setPrintAllSets(true));
        const cleanup = () => {
            window.removeEventListener('afterprint', cleanup);
            setPrintAllSets(false);
        };

        window.addEventListener('afterprint', cleanup);

        try {
            window.print();
        } catch (error) {
            cleanup();
            toast.error(
                error instanceof Error ? error.message : 'Could not prepare the paper for printing.',
            );
        }
    }

    async function printSideBySideCopies(settings: PaperSettings) {
        if (
            !generatedPaper ||
            sideBySidePrintBusy.current ||
            pdfDownloadBusy.current
        ) {
            return;
        }

        sideBySidePrintBusy.current = true;
        flushSync(() => setPrintAllSets(true));
        const root = document.createElement('div');
        root.setAttribute('data-side-by-side-print-root', '');
        const progress = toast.loading('Preparing side by side print…');
        const cleanup = () => {
            window.removeEventListener('afterprint', cleanup);
            root.remove();
            document.body.removeAttribute('data-side-by-side-print');
            setPrintAllSets(false);
            sideBySidePrintBusy.current = false;
        };

        try {
            const papers = printablePapers().filter(
                (paper) => paper.dataset.paperCopyIndex === '0',
            );

            if (papers.length === 0) {
                throw new Error('The paper is not ready to print.');
            }

            for (const paper of papers) {
                const column = paper.cloneNode(true) as HTMLElement;
                column.setAttribute('data-side-by-side-column', '');
                column
                    .querySelectorAll('[data-paper-watermark]')
                    .forEach((watermark) => watermark.remove());
                column
                    .querySelectorAll<HTMLInputElement>(
                        '[data-paper-header] input',
                    )
                    .forEach((input) => {
                        const value = document.createElement('span');
                        value.textContent = input.value;
                        value.className = input.className;
                        value.style.whiteSpace = 'normal';
                        value.style.overflowWrap = 'anywhere';
                        input.replaceWith(value);
                    });

                for (let copy = 0; copy < settings.printCopies; copy++) {
                    const pair = document.createElement('table');
                    pair.setAttribute('data-side-by-side-print-pair', '');
                    const row = pair.createTBody().insertRow();
                    row.insertCell().append(column.cloneNode(true));
                    row.insertCell().append(column.cloneNode(true));
                    root.append(pair);
                }
            }

            const watermark = papers[0]
                .querySelector('[data-paper-watermark]')
                ?.cloneNode(true) as HTMLElement | undefined;

            if (watermark) {
                // The browser repeats this layer on each sheet it lays out.
                const layer = document.createElement('div');
                layer.setAttribute('data-side-by-side-print-watermarks', '');
                watermark.style.removeProperty('top');
                watermark.style.removeProperty('height');
                layer.append(watermark, watermark.cloneNode(true));
                root.append(layer);
            }

            const images = Array.from(root.querySelectorAll('img'));
            images.forEach((image) => {
                image.loading = 'eager';
            });
            document.body.append(root);
            document.body.setAttribute('data-side-by-side-print', '');
            await Promise.allSettled([
                document.fonts.ready,
                ...images.map((image) => image.decode()),
            ]);
            toast.dismiss(progress);
            window.addEventListener('afterprint', cleanup);
            window.print();
        } catch (error) {
            cleanup();
            toast.error(
                error instanceof Error
                    ? error.message
                    : 'Could not prepare the paper for printing.',
                { id: progress },
            );
        }
    }

    async function downloadGeneratedPaperPdf() {
        if (
            !generatedPaper ||
            pdfDownloadBusy.current ||
            sideBySidePrintBusy.current
        ) {
            return;
        }

        pdfDownloadBusy.current = true;
        setIsDownloadingPdf(true);
        const name = savedPaperName || defaultPaperName() || 'Paper';
        const progress = toast.loading('Downloading PDF…');
        let missingImages = 0;

        try {
            const { downloadPaperPdf } =
                await import('./paper-layouts/download-paper-pdf');
            // Mount the existing print variants; use their DOM, never a second
            // implementation of question selection or paper layout.
            flushSync(() => setPrintAllSets(true));
            const settings = normalizePaperSettings(generatedPaper.settings);
            const sideBySide = settings.sideBySideCopiesEnabled;
            const papers = printablePapers().filter(
                (paper) => paper.dataset.paperCopyIndex === '0',
            );
            await downloadPaperPdf({
                papers,
                settings,
                name,
                sideBySidePairs: sideBySide ? settings.printCopies : 0,
                copiesPerPaper: sideBySide ? 1 : settings.printCopies,
                fastPdf: true,
                capturePagesIndividually: autoDownloadPdf,
                onMissingImages: (count) => {
                    missingImages = count;
                },
            });
            toast.success(
                missingImages
                    ? 'PDF downloaded. Unavailable images were omitted.'
                    : 'PDF downloaded',
                { id: progress },
            );
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : 'Could not generate PDF.',
                { id: progress },
            );
        } finally {
            setPrintAllSets(false);
            pdfDownloadBusy.current = false;
            setIsDownloadingPdf(false);
        }
    }

    // Saved-paper links open the same renderer and download after hydration.
    useEffect(() => {
        if (
            !autoDownloadPdf ||
            !generatedPaper ||
            savedPaperId !== savedPaper?.id ||
            pdfDownloadStarted.current
        ) {
            return;
        }

        const timer = setTimeout(() => {
            pdfDownloadStarted.current = true;
            void downloadGeneratedPaperPdf();
        }, 0);

        return () => clearTimeout(timer);
    });

    async function saveAsTemplateToServer(values: SaveAsTemplateValues) {
        if (!generatedPaper || isSavingTemplate) {
            return;
        }

        setIsSavingTemplate(true);
        setSaveTemplateError(null);

        const csrfToken =
            (
                document.querySelector(
                    'meta[name="csrf-token"]',
                ) as HTMLMetaElement
            )?.content ?? '';

        const structure = {
            sections: generatedPaper.sections.map((section) => ({
                questionTypeId: section.questionTypeId,
                category: section.category,
                title: section.title,
                requiredQuestions: section.requiredQuestions,
                totalQuestions: section.totalQuestions,
                marksEach: section.marksEach,
                columns: section.columns ?? null,
                orPairingId: section.orPairingId ?? null,
                orQuestionTypeId: section.orQuestionTypeId ?? null,
                orGroupTypeIds: section.orGroupTypeIds ?? null,
                orRole: section.orRole ?? null,
                layoutNumberGroup: section.layoutNumberGroup ?? null,
                layoutItemOrder: section.layoutItemOrder ?? null,
            })),
        };

        try {
            const res = await fetch('/templates', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    name: values.name,
                    description: values.description || null,
                    settings: generatedPaper.settings,
                    structure,
                }),
                credentials: 'same-origin',
            });

            if (!res.ok) {
                throw new Error(`Server returned ${res.status}`);
            }

            setIsSaveAsTemplateOpen(false);
            toast.success('Template saved');
        } catch (error) {
            setSaveTemplateError(
                error instanceof Error
                    ? error.message
                    : 'Failed to save template.',
            );
        } finally {
            setIsSavingTemplate(false);
        }
    }

    function updatePaperHeader(
        field: keyof GeneratedPaperHeader,
        value: string,
    ) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      header: {
                          ...current.header,
                          [field]: field === 'marks' ? toNumber(value) : value,
                      },
                  }
                : current,
        );
    }

    function updatePaperChapterNumbers(value: string) {
        setGeneratedPaper((current) =>
            current ? { ...current, chapterNumbersText: value } : current,
        );
    }

    function updatePaperSettings(patch: Partial<PaperSettings>) {
        if (!generatedPaper) {
            return;
        }

        const previousSettings = normalizePaperSettings(
            generatedPaper.settings,
        );
        const nextSettings = normalizePaperSettings({
            ...previousSettings,
            ...patch,
            ...(patch.paperLayout === 'federal-board'
                ? { showSections: true }
                : {}),
        });
        let sections = generatedPaper.sections;

        if (
            !generatedPaper.sectioning?.custom &&
            previousSettings.paperLayout !== 'federal-board' &&
            nextSettings.paperLayout === 'federal-board'
        ) {
            const assignment = paperSubjectAssignment(generatedPaper.scope);
            const federalized = federalizeGeneratedSections(
                sections,
                questionPoolsByType,
                nextPaperSectionId,
                nextPaperQuestionId,
                {
                    chapterNumbersBySection: Object.fromEntries(
                        questionSelection.sections
                            .filter(
                                (section) => section.showChapterField === true,
                            )
                            .flatMap((section) =>
                                section.rows.map((row) => [
                                    section.id + '_' + row.id,
                                    parseChapterNumbers(row.chapterNumbers),
                                ]),
                            ),
                    ),
                    singleQuestionTypeIds:
                        assignment?.federal_single_question_type_ids,
                    optionalOrQuestionTypeIds:
                        assignment?.federal_optional_or_question_type_ids,
                },
            );

            if (federalized.error) {
                toast.error(federalized.error);

                return;
            }

            sections = federalized.sections;
        } else if (
            !generatedPaper.sectioning?.custom &&
            previousSettings.paperLayout === 'federal-board' &&
            nextSettings.paperLayout !== 'federal-board'
        ) {
            sections = sections
                .filter(
                    (section) =>
                        !(
                            section.federalAutoOr &&
                            section.orRole === 'alternative'
                        ),
                )
                .map((section) =>
                    section.federalAutoOr || section.federalOrFallback
                        ? {
                              ...section,
                              federalAutoOr: false,
                              federalOrFallback: undefined,
                              orGroupId: null,
                              orPairingId: null,
                              orQuestionTypeId: null,
                              orGroupTypeIds: null,
                              orRole: null,
                              orLabel: null,
                          }
                        : section,
                );
        }

        setGeneratedPaper({
            ...generatedPaper,
            sections,
            settings: nextSettings,
        });
    }

    function updateBubbleSheetMedium(medium: ContentMedium) {
        setChapterMedium(medium);
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sectioning: {
                          ...(current.sectioning ?? INACTIVE_PAPER_SECTIONING),
                          medium,
                      },
                  }
                : current,
        );
    }

    function updatePaperQuestionContent(
        sectionId: string,
        questionId: string,
        value: string,
        updateFederalStatement = false,
        optionEdits: QuestionOptionEdit[] = [],
        passageEdits: PassageQuestionEdit[] = [],
    ) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? updateSectionQuestion(
                                    section,
                                    questionId,
                                    (question) => ({
                                        ...question,
                                        text: value,
                                        ...(section.category ===
                                            'Objective Questions' &&
                                        (optionEdits.length > 0 ||
                                            passageEdits.length > 0)
                                            ? {
                                                  options: applyOptionEdits(
                                                      question.options,
                                                      optionEdits,
                                                  ),
                                                  passageQuestions:
                                                      question.passageQuestions?.map(
                                                          (part) => ({
                                                              ...part,
                                                              text:
                                                                  passageEdits.find(
                                                                      (edit) =>
                                                                          edit.passageQuestionId ===
                                                                          part.id,
                                                                  )?.text ??
                                                                  part.text,
                                                              options:
                                                                  applyOptionEdits(
                                                                      part.options,
                                                                      optionEdits,
                                                                      part.id,
                                                                  ),
                                                          }),
                                                      ),
                                              }
                                            : {}),
                                        ...(updateFederalStatement
                                            ? { federalStatement: value }
                                            : {}),
                                    }),
                                )
                              : section,
                      ),
                  }
                : current,
        );
    }

    function updatePaperQuestionImageSize(
        sectionId: string,
        questionId: string,
        imageSize: PaperImageSize,
    ) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? updateSectionQuestion(
                                    section,
                                    questionId,
                                    (question) => ({
                                        ...question,
                                        imageSize,
                                        imageWidth: undefined,
                                        imageHeight: undefined,
                                    }),
                                )
                              : section,
                      ),
                  }
                : current,
        );
    }

    function updatePaperQuestionImage(
        sectionId: string,
        questionId: string,
        change: PaperImageChange,
    ) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? updateSectionQuestion(
                                    section,
                                    questionId,
                                    (question) =>
                                        updateQuestionImage(question, change),
                                )
                              : section,
                      ),
                  }
                : current,
        );
    }

    function updatePaperQuestionAnswerLines(
        sectionId: string,
        questionId: string,
        changes: Partial<
            Pick<
                GeneratedPaperQuestion,
                'answerLines' | 'answerLineSpacing' | 'answerLineStyle'
            >
        >,
    ) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? updateSectionQuestion(
                                    section,
                                    questionId,
                                    (question) => ({
                                        ...question,
                                        ...changes,
                                    }),
                                )
                              : section,
                      ),
                  }
                : current,
        );
    }

    function openPaperQuestionEditor(sectionId: string, questionId: string) {
        setPaperQuestionEditorTarget({ sectionId, questionId });
    }

    function closePaperQuestionEditor() {
        setPaperQuestionEditorTarget(null);
    }

    function savePaperQuestionEdit(
        value: string,
        optionEdits: QuestionOptionEdit[],
        passageEdits: PassageQuestionEdit[],
    ) {
        if (!activePaperQuestionEditorContext) {
            return;
        }

        updatePaperQuestionContent(
            activePaperQuestionEditorContext.section.id,
            activePaperQuestionEditorContext.question.id,
            value,
            activePaperQuestionEditorContext.usesFederalStatement,
            optionEdits,
            passageEdits,
        );
        closePaperQuestionEditor();
    }

    function replacePaperQuestionWithManual(
        sectionId: string,
        questionId: string,
        replacement: ManualQuestion,
    ) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? updateSectionQuestion(
                                    section,
                                    questionId,
                                    (question) => ({
                                        ...paperQuestionFromManual(
                                            replacement,
                                            question.id,
                                        ),
                                        imageSize: question.imageSize,
                                        answerLines: question.answerLines,
                                        answerLineSpacing:
                                            question.answerLineSpacing,
                                        answerLineStyle:
                                            question.answerLineStyle,
                                    }),
                                )
                              : section,
                      ),
                  }
                : current,
        );
    }

    function replacePaperQuestionRandom(sectionId: string, questionId: string) {
        if (!generatedPaper) {
            return;
        }

        const section = generatedPaper.sections.find(
            (item) => item.id === sectionId,
        );
        const match = findSectionQuestion(section, questionId);

        if (!match || match.questionTypeId === null) {
            return;
        }

        const usedIds = new Set(generatedSourceQuestionIds);

        if (match.question.sourceQuestionId !== null) {
            usedIds.delete(match.question.sourceQuestionId);
        }

        const candidates = (
            questionPoolsByType[match.questionTypeId] ?? []
        ).filter((question) => !usedIds.has(question.id));
        const replacement = shuffledQuestions(candidates)[0];

        if (replacement) {
            replacePaperQuestionWithManual(sectionId, questionId, replacement);
        }
    }

    function openPaperQuestionPicker(sectionId: string, questionId: string) {
        setPaperQuestionSearch('');
        setPaperQuestionPickerTarget({ sectionId, questionId });
    }

    function closePaperQuestionPicker() {
        setPaperQuestionPickerTarget(null);
        setPaperQuestionSearch('');
    }

    function pickPaperQuestion(replacement: ManualQuestion) {
        if (!activePaperPickerContext) {
            return;
        }

        replacePaperQuestionWithManual(
            activePaperPickerContext.section.id,
            activePaperPickerContext.question.id,
            replacement,
        );
        closePaperQuestionPicker();
    }

    function addRandomPaperQuestion(sectionId: string) {
        if (!generatedPaper) {
            return;
        }

        const target = generatedPaper.sections.find(
            (section) => section.id === sectionId,
        );

        if (!target?.questionTypeId) {
            return;
        }

        const affectedSections = target.orGroupId
            ? generatedPaper.sections.filter(
                  (section) => section.orGroupId === target.orGroupId,
              )
            : [target];
        const reservedQuestionIds = new Set(generatedSourceQuestionIds);
        const additions = new Map<string, GeneratedPaperQuestion>();

        for (const section of affectedSections) {
            if (!section.questionTypeId) {
                return;
            }

            const candidates = (
                questionPoolsByType[section.questionTypeId] ?? []
            ).filter((question) => !reservedQuestionIds.has(question.id));
            const nextQuestion = shuffledQuestions(candidates)[0];

            if (!nextQuestion) {
                toast.error(
                    target.orGroupId
                        ? 'Both OR alternatives need an unused question before the choice count can increase.'
                        : 'No unused questions are available for this section.',
                );

                return;
            }

            reservedQuestionIds.add(nextQuestion.id);
            additions.set(
                section.id,
                paperQuestionFromManual(nextQuestion, nextPaperQuestionId()),
            );
        }

        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) => {
                          const addition = additions.get(section.id);

                          return addition
                              ? {
                                    ...section,
                                    totalQuestions: section.totalQuestions + 1,
                                    questions: [...section.questions, addition],
                                }
                              : section;
                      }),
                  }
                : current,
        );
    }

    function addCustomPaperQuestion(sectionId: string) {
        setGeneratedPaper((current) => {
            if (!current) {
                return current;
            }

            const target = current.sections.find(
                (section) => section.id === sectionId,
            );

            if (!target) {
                return current;
            }

            return {
                ...current,
                sections: current.sections.map((section) => {
                    const belongsToTarget =
                        section.id === target.id ||
                        (target.orGroupId &&
                            section.orGroupId === target.orGroupId);

                    return belongsToTarget
                        ? {
                              ...section,
                              totalQuestions: section.totalQuestions + 1,
                              questions: [
                                  ...section.questions,
                                  createCustomPaperQuestion(
                                      nextPaperQuestionId('custom_q'),
                                  ),
                              ],
                          }
                        : section;
                }),
            };
        });
    }

    function removePaperQuestion(sectionId: string, questionId: string) {
        setGeneratedPaper((current) => {
            if (!current) {
                return current;
            }

            const target = current.sections.find(
                (section) => section.id === sectionId,
            );
            const questionIndex = target?.questions.findIndex(
                (question) => question.id === questionId,
            );

            if (!target || questionIndex === undefined || questionIndex < 0) {
                return current;
            }

            return {
                ...current,
                sections: current.sections.map((section) => {
                    const belongsToTarget =
                        section.id === target.id ||
                        (target.orGroupId &&
                            section.orGroupId === target.orGroupId);

                    if (!belongsToTarget) {
                        return section;
                    }

                    const questions = section.questions.filter(
                        (_, index) => index !== questionIndex,
                    );

                    return {
                        ...section,
                        totalQuestions: questions.length,
                        requiredQuestions: Math.min(
                            section.requiredQuestions,
                            questions.length,
                        ),
                        questions,
                    };
                }),
            };
        });
    }

    function openPaperSectionEditor(sectionId: string) {
        setPaperSectionEditorTarget({ sectionId });
    }

    function closePaperSectionEditor() {
        setPaperSectionEditorTarget(null);
    }

    function savePaperSectionEdit(values: {
        titleEnglish: string;
        titleUrdu: string;
        requiredQuestions: number;
        marksEach: number;
    }) {
        if (!activePaperSectionEditorContext) {
            return;
        }

        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) => {
                          const sameOrGroup =
                              activePaperSectionEditorContext.orGroupId &&
                              section.orGroupId ===
                                  activePaperSectionEditorContext.orGroupId;
                          const isEditedSection =
                              section.id === activePaperSectionEditorContext.id;

                          if (!isEditedSection && !sameOrGroup) {
                              return section;
                          }

                          return {
                              ...section,
                              title: isEditedSection
                                  ? values.titleEnglish || values.titleUrdu
                                  : section.title,
                              titleEnglish: isEditedSection
                                  ? values.titleEnglish || null
                                  : section.titleEnglish,
                              titleUrdu: isEditedSection
                                  ? values.titleUrdu || null
                                  : section.titleUrdu,
                              requiredQuestions: Math.min(
                                  values.requiredQuestions,
                                  section.questions.length,
                              ),
                              marksEach: values.marksEach,
                          };
                      }),
                  }
                : current,
        );
        closePaperSectionEditor();
    }

    function deletePaperSection(sectionId: string) {
        setGeneratedPaper((current) => {
            if (!current) {
                return current;
            }

            const target = current.sections.find(
                (section) => section.id === sectionId,
            );
            const groupId = target?.orGroupId;

            return {
                ...current,
                sections: current.sections.filter((section) =>
                    groupId
                        ? section.orGroupId !== groupId
                        : section.id !== sectionId,
                ),
            };
        });
    }

    function movePaperSection(sectionId: string, direction: -1 | 1) {
        setGeneratedPaper((current) => {
            if (!current) {
                return current;
            }

            const target = current.sections.find(
                (section) => section.id === sectionId,
            );

            if (!target || target.orRole === 'alternative') {
                return current;
            }

            const blocks = current.sections.reduce<GeneratedPaperSection[][]>(
                (groups, section) => {
                    const groupKey = section.orGroupId ?? section.id;
                    const lastGroup = groups.at(-1);
                    const lastKey =
                        lastGroup?.[0]?.orGroupId ?? lastGroup?.[0]?.id;

                    if (lastGroup && lastKey === groupKey) {
                        lastGroup.push(section);
                    } else {
                        groups.push([section]);
                    }

                    return groups;
                },
                [],
            );
            const targetKey = target.orGroupId ?? target.id;
            const currentIndex = blocks.findIndex(
                (block) => (block[0]?.orGroupId ?? block[0]?.id) === targetKey,
            );
            const nextIndex = currentIndex + direction;

            if (
                currentIndex === -1 ||
                nextIndex < 0 ||
                nextIndex >= blocks.length
            ) {
                return current;
            }

            const reordered = [...blocks];
            [reordered[currentIndex], reordered[nextIndex]] = [
                reordered[nextIndex],
                reordered[currentIndex],
            ];

            return {
                ...current,
                sections: reordered.flat(),
            };
        });
    }

    function updatePaperSectionColumns(sectionId: string, value: number) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? {
                                    ...section,
                                    columns: clampSectionColumns(value),
                                }
                              : section,
                      ),
                  }
                : current,
        );
    }

    function shufflePaperSection(sectionId: string) {
        setGeneratedPaper((current) =>
            current
                ? {
                      ...current,
                      sections: current.sections.map((section) =>
                          section.id === sectionId
                              ? {
                                    ...section,
                                    questions: shuffleItems(
                                        section.questions,
                                    ).map((question) => ({
                                        ...question,
                                        options:
                                            section.category ===
                                            'Objective Questions'
                                                ? shuffleItems(question.options)
                                                : question.options,
                                        passageQuestions:
                                            section.category ===
                                                'Objective Questions' &&
                                            question.passageQuestions
                                                ? shuffleItems(
                                                      question.passageQuestions,
                                                  ).map((passageQuestion) => ({
                                                      ...passageQuestion,
                                                      options: shuffleItems(
                                                          passageQuestion.options,
                                                      ),
                                                  }))
                                                : question.passageQuestions,
                                    })),
                                }
                              : section,
                      ),
                  }
                : current,
        );
    }

    function openAddPaperSectionModal() {
        setIsAddSectionModalOpen(true);
    }

    function closeAddPaperSectionModal() {
        setIsAddSectionModalOpen(false);
    }

    async function addPaperSection(values: AddPaperSectionValues) {
        const isFederal =
            normalizePaperSettings(generatedPaper?.settings).paperLayout ===
                'federal-board' && !generatedPaper?.sectioning?.custom;
        const federalAssignment = isFederal
            ? paperSubjectAssignment(generatedPaper?.scope)
            : undefined;
        const singleTypeIds =
            federalAssignment?.federal_single_question_type_ids ?? [];

        if (values.kind === 'or') {
            const pairing = questionTypePairings.find(
                (candidate) => candidate.id === values.pairingId,
            );
            const memberSections = pairing?.questionTypeIds
                .map((questionTypeId) =>
                    questionSelection.sections.find(
                        (section) => section.questionTypeId === questionTypeId,
                    ),
                )
                .filter(
                    (section): section is QuestionSelectionSection =>
                        section !== undefined,
                );

            if (
                !pairing ||
                !memberSections ||
                memberSections.length !== pairing.questionTypeIds.length ||
                memberSections.length < 2 ||
                pairing.questionTypeIds.some((id) => singleTypeIds.includes(id))
            ) {
                throw new Error('Select an available OR group first.');
            }

            const totalQuestions = Math.max(1, values.totalQuestions);
            const requiredQuestions = Math.min(
                Math.max(1, values.requiredQuestions),
                totalQuestions,
            );
            const marksEach = Math.max(0, values.marksEach);
            const reservedQuestionIds = new Set(generatedSourceQuestionIds);
            const pools: Record<number, ManualQuestion[]> = {};
            const selectedByType = new Map<number, ManualQuestion[]>();

            for (const member of memberSections) {
                const submittedMember = values.members.find(
                    (candidate) =>
                        candidate.questionTypeId === member.questionTypeId,
                );
                const selectedQuestions = (
                    submittedMember?.selectedQuestions ?? []
                )
                    .filter((question) => !reservedQuestionIds.has(question.id))
                    .slice(0, totalQuestions);

                if (selectedQuestions.length < totalQuestions) {
                    throw new Error(
                        `Select ${totalQuestions} unused questions for ${plainQuestionText(member.title)}.`,
                    );
                }

                selectedQuestions.forEach((question) =>
                    reservedQuestionIds.add(question.id),
                );
                pools[member.questionTypeId] =
                    submittedMember?.poolQuestions ?? [];
                selectedByType.set(member.questionTypeId, selectedQuestions);
            }

            const groupId = nextPaperSectionId('paper_or_group');
            const groupTypeIds = memberSections.map(
                (section) => section.questionTypeId,
            );
            const orLabel =
                chapterMedium === 'Urdu'
                    ? '\u06cc\u0627'
                    : chapterMedium === 'Both'
                      ? 'OR / \u06cc\u0627'
                      : 'OR';
            const primary = memberSections[0];
            const newSections = memberSections.map(
                (member, memberIndex): GeneratedPaperSection => ({
                    id: nextPaperSectionId('paper_sec'),
                    questionTypeId: member.questionTypeId,
                    category: member.category,
                    title: member.heading || member.title,
                    titleEnglish:
                        chapterMedium !== 'Urdu'
                            ? member.headingEnglish ||
                              member.titleEnglish ||
                              member.title
                            : null,
                    titleUrdu:
                        chapterMedium !== 'English'
                            ? member.headingUrdu ||
                              member.titleUrdu ||
                              member.title
                            : null,
                    questionTextRtl: member.questionTextRtl,
                    requiredQuestions,
                    totalQuestions,
                    marksEach,
                    questions: (
                        selectedByType.get(member.questionTypeId) ?? []
                    ).map((question) =>
                        paperQuestionFromManual(
                            question,
                            nextPaperQuestionId(),
                        ),
                    ),
                    columns: clampSectionColumns(member.columnPerRow, 1),
                    orGroupId: groupId,
                    orPairingId: pairing.id,
                    orQuestionTypeId:
                        memberIndex === 0
                            ? (memberSections[1]?.questionTypeId ?? null)
                            : primary.questionTypeId,
                    orGroupTypeIds: groupTypeIds,
                    orRole: memberIndex === 0 ? 'primary' : 'alternative',
                    orLabel,
                }),
            );

            setQuestionPoolsByType((current) => ({ ...current, ...pools }));
            setGeneratedPaper((current) => {
                if (!current) {
                    return current;
                }

                return {
                    ...current,
                    sections: insertGeneratedPaperSections(
                        current.sections,
                        newSections,
                        questionSelection.sections.map(
                            (section) => section.questionTypeId,
                        ),
                        current.sectioning,
                    ),
                };
            });
            closeAddPaperSectionModal();

            return;
        }

        if (values.kind === 'multipart') {
            if (!multipartConfig || values.cards.length === 0) {
                throw new Error(
                    'Configure at least one multipart question first.',
                );
            }

            const pools: Record<number, ManualQuestion[]> = {};
            const reservedQuestionIds = new Set(generatedSourceQuestionIds);
            const groupId = nextPaperSectionId('multipart_group');
            const groupQuestionCount = values.cards.length;
            const groupChoiceCount =
                typeof values.choiceCount === 'number'
                    ? Math.min(
                          Math.max(1, values.choiceCount),
                          groupQuestionCount,
                      )
                    : null;
            const newSections: GeneratedPaperSection[] = [];

            for (const [cardIndex, card] of values.cards.entries()) {
                if (card.parts.length < 1) {
                    throw new Error(
                        `Multipart question ${cardIndex + 1} needs at least one part.`,
                    );
                }

                const parts: GeneratedMultipartPart[] = [];

                for (const [partIndex, part] of card.parts.entries()) {
                    const type = multipartConfig.partTypes.find(
                        (candidate) => candidate.id === part.questionTypeId,
                    );

                    if (!type) {
                        throw new Error(
                            `Select a question type for multipart ${cardIndex + 1}, part ${String.fromCharCode(65 + partIndex)}.`,
                        );
                    }

                    if (reservedQuestionIds.has(part.selectedQuestion.id)) {
                        throw new Error(
                            `Select an unused question for multipart ${cardIndex + 1}, part ${String.fromCharCode(65 + partIndex)}.`,
                        );
                    }

                    reservedQuestionIds.add(part.selectedQuestion.id);
                    pools[part.questionTypeId] = Array.from(
                        new Map(
                            [
                                ...(pools[part.questionTypeId] ?? []),
                                ...part.poolQuestions,
                            ].map((question) => [question.id, question]),
                        ).values(),
                    );
                    parts.push({
                        key: String.fromCharCode(65 + partIndex),
                        typeId: part.questionTypeId,
                        typeTitle: type.name,
                        typeTitleEnglish: type.headingEnglish || type.name,
                        typeTitleUrdu: type.headingUrdu || type.nameUrdu,
                        questionTextRtl: type.questionTextRtl,
                        marksEach: Math.max(0, part.marksEach),
                        question: paperQuestionFromManual(
                            part.selectedQuestion,
                            nextPaperQuestionId('multipart_q'),
                        ),
                    });
                }

                const marksEach = roundMarks(
                    parts.reduce((total, part) => total + part.marksEach, 0),
                );

                newSections.push({
                    id: nextPaperSectionId('multipart'),
                    questionTypeId: null,
                    category: 'Subjective Questions',
                    title:
                        multipartConfig.headingEnglish || 'Multipart questions',
                    titleEnglish:
                        chapterMedium !== 'Urdu'
                            ? multipartConfig.headingEnglish ||
                              'Multipart questions'
                            : null,
                    titleUrdu:
                        chapterMedium !== 'English'
                            ? multipartConfig.headingUrdu
                            : null,
                    requiredQuestions: parts.length,
                    totalQuestions: 1,
                    marksEach,
                    questions: [],
                    columns: 1,
                    multipart: {
                        choiceCount: 1,
                        marksEach,
                        groupId,
                        groupChoiceCount,
                        groupQuestionCount,
                        headingEnglish: multipartConfig.headingEnglish,
                        headingUrdu: multipartConfig.headingUrdu,
                        rows: [{ parts }],
                    },
                    orGroupId: null,
                    orPairingId: null,
                    orQuestionTypeId: null,
                    orGroupTypeIds: null,
                    orRole: null,
                    orLabel: null,
                });
            }

            if (
                typeof groupChoiceCount === 'number' &&
                groupChoiceCount < groupQuestionCount &&
                newSections.some(
                    (section) =>
                        section.multipart?.marksEach !==
                        newSections[0]?.multipart?.marksEach,
                )
            ) {
                throw new Error(
                    'Multipart questions must have the same total marks when a choice is selected.',
                );
            }

            setQuestionPoolsByType((current) => ({ ...current, ...pools }));
            setGeneratedPaper((current) => {
                if (!current) {
                    return current;
                }

                return {
                    ...current,
                    sections: insertGeneratedPaperSections(
                        current.sections,
                        newSections,
                        questionSelection.sections.map(
                            (section) => section.questionTypeId,
                        ),
                        current.sectioning,
                    ),
                };
            });
            closeAddPaperSectionModal();

            return;
        }

        const questionType = questionSelection.sections.find(
            (section) => section.questionTypeId === values.questionTypeId,
        );

        if (!questionType) {
            throw new Error('Select a question type first.');
        }

        const totalQuestions = Math.max(1, values.totalQuestions);
        const requiredQuestions = Math.min(
            Math.max(1, values.requiredQuestions),
            totalQuestions,
        );
        const marksEach = Math.max(0, values.marksEach);
        const selectedQuestions = values.selectedQuestions.filter(
            (question) => !generatedSourceQuestionIds.has(question.id),
        );

        if (selectedQuestions.length < totalQuestions) {
            throw new Error(
                `Select ${totalQuestions} unused questions for ${questionType.title}.`,
            );
        }

        const newSection: GeneratedPaperSection = {
            id: nextPaperSectionId('paper_sec'),
            questionTypeId: questionType.questionTypeId,
            category: questionType.category,
            title: questionType.heading || questionType.title,
            titleEnglish:
                chapterMedium !== 'Urdu'
                    ? questionType.headingEnglish ||
                      questionType.titleEnglish ||
                      questionType.title
                    : null,
            titleUrdu:
                chapterMedium !== 'English'
                    ? questionType.headingUrdu ||
                      questionType.titleUrdu ||
                      questionType.title
                    : null,
            questionTextRtl: questionType.questionTextRtl,
            requiredQuestions,
            totalQuestions,
            marksEach,
            questions: selectedQuestions.map((question) =>
                paperQuestionFromManual(question, nextPaperQuestionId()),
            ),
            columns: clampSectionColumns(questionType.columnPerRow, 1),
        };
        const pool = { [values.questionTypeId]: values.poolQuestions };
        const added = isFederal
            ? federalizeGeneratedSections(
                  [newSection],
                  pool,
                  nextPaperSectionId,
                  nextPaperQuestionId,
                  {
                      singleQuestionTypeIds: singleTypeIds,
                      optionalOrQuestionTypeIds:
                          federalAssignment?.federal_optional_or_question_type_ids,
                      usedQuestionIds: generatedSourceQuestionIds,
                  },
              )
            : { sections: [newSection], error: null };

        if (added.error) {
            throw new Error(added.error);
        }

        setQuestionPoolsByType((current) => ({ ...current, ...pool }));
        setGeneratedPaper((current) => {
            if (!current) {
                return current;
            }

            const paperSectionKey = current.sectioning?.active
                ? paperSectionKeyForType(
                      values.questionTypeId,
                      questionType.category,
                      current.sectioning,
                  )
                : undefined;

            return {
                ...current,
                sections: insertGeneratedPaperSections(
                    current.sections,
                    added.sections.map((section) => ({
                        ...section,
                        paperSectionKey,
                    })),
                    questionSelection.sections.map(
                        (section) => section.questionTypeId,
                    ),
                    current.sectioning,
                ),
            };
        });
        closeAddPaperSectionModal();
    }

    function toggleManualQuestion(questionId: number) {
        if (!activeManualPickerRow) {
            return;
        }

        const {
            section: activeSection,
            row: activeRow,
            target,
            side,
            alternativeTypeId,
        } = activeManualPickerRow;

        if (
            activeSection.id.startsWith('multipart_') &&
            activeManualPickerRow.multipartSelectionId
        ) {
            const selectionId = activeManualPickerRow.multipartSelectionId;

            setQuestionSelection((current) =>
                withTotalMarks({
                    ...current,
                    multipart: current.multipart?.map((selection) =>
                        selection.id === selectionId
                            ? {
                                  ...selection,
                                  rows: selection.rows.map((part) =>
                                      part.id === activeRow.id
                                          ? {
                                                ...part,
                                                selectedQuestionIds:
                                                    part.selectedQuestionIds.includes(
                                                        questionId,
                                                    )
                                                        ? part.selectedQuestionIds.filter(
                                                              (id) =>
                                                                  id !==
                                                                  questionId,
                                                          )
                                                        : [
                                                              ...part.selectedQuestionIds,
                                                              questionId,
                                                          ],
                                            }
                                          : part,
                                  ),
                              }
                            : selection,
                    ),
                }),
            );

            return;
        }

        setQuestionSelection((current) => ({
            ...current,
            sections: current.sections.map((section) =>
                section.id === activeSection.id
                    ? {
                          ...section,
                          rows: section.rows.map((row) => {
                              if (row.id !== activeRow.id) {
                                  return row;
                              }

                              const selectedIds =
                                  side === 'alternative' &&
                                  typeof alternativeTypeId === 'number'
                                      ? rowOrSelectedQuestionIds(
                                            row,
                                            alternativeTypeId,
                                        )
                                      : row.selectedQuestionIds;
                              const isSelected =
                                  selectedIds.includes(questionId);

                              if (isSelected) {
                                  const nextIds = selectedIds.filter(
                                      (id) => id !== questionId,
                                  );

                                  if (
                                      side === 'alternative' &&
                                      typeof alternativeTypeId === 'number'
                                  ) {
                                      const nextByType = {
                                          ...(row.orSelectedQuestionIdsByType ??
                                              {}),
                                          [String(alternativeTypeId)]: nextIds,
                                      };

                                      return {
                                          ...row,
                                          orSelectedQuestionIdsByType:
                                              nextByType,
                                          orSelectedQuestionIds:
                                              orAlternativeTypeIds(
                                                  activeSection,
                                              )[0] === alternativeTypeId
                                                  ? nextIds
                                                  : row.orSelectedQuestionIds,
                                      };
                                  }

                                  return {
                                      ...row,
                                      selectedQuestionIds: nextIds,
                                  };
                              }

                              if (
                                  selectedManualQuestionIds.has(questionId) ||
                                  selectedIds.length >= target
                              ) {
                                  return row;
                              }

                              const nextIds = [...selectedIds, questionId];

                              if (
                                  side === 'alternative' &&
                                  typeof alternativeTypeId === 'number'
                              ) {
                                  const nextByType = {
                                      ...(row.orSelectedQuestionIdsByType ??
                                          {}),
                                      [String(alternativeTypeId)]: nextIds,
                                  };

                                  return {
                                      ...row,
                                      orSelectedQuestionIdsByType: nextByType,
                                      orSelectedQuestionIds:
                                          orAlternativeTypeIds(
                                              activeSection,
                                          )[0] === alternativeTypeId
                                              ? nextIds
                                              : row.orSelectedQuestionIds,
                                  };
                              }

                              return { ...row, selectedQuestionIds: nextIds };
                          }),
                      }
                    : section,
            ),
        }));
    }
    function updateOrGroupTypes(sectionId: string, selectedTypeIds: number[]) {
        const selectedIds = Array.from(new Set(selectedTypeIds));

        if (selectedIds.length < 2) {
            updateOrPairing(sectionId, null);

            return;
        }

        setQuestionSelection((current) => {
            const primary = current.sections.find(
                (section) => section.id === sectionId,
            );

            if (!primary) {
                return current;
            }

            const normalizedIds = Array.from(
                new Set([primary.questionTypeId, ...selectedIds]),
            );
            const group = questionTypePairings.find(
                (candidate) =>
                    candidate.questionTypeIds.length === normalizedIds.length &&
                    normalizedIds.every((typeId) =>
                        candidate.questionTypeIds.includes(typeId),
                    ),
            );

            if (!group) {
                return current;
            }

            const groupMemberIds = new Set(group.questionTypeIds);
            const groupMembers = current.sections.filter((section) =>
                groupMemberIds.has(section.questionTypeId),
            );
            const currentGroupId = primary.orPairingId;
            const conflicts = groupMembers.some(
                (section) =>
                    section.id !== primary.id &&
                    typeof section.orPairingId === 'number' &&
                    section.orPairingId !== currentGroupId,
            );

            if (
                groupMembers.length !== group.questionTypeIds.length ||
                groupMembers.some(
                    (section) => section.category !== 'Subjective Questions',
                ) ||
                conflicts
            ) {
                return current;
            }

            const selectedMemberIds = normalizedIds.filter((typeId) =>
                groupMemberIds.has(typeId),
            );
            const alternativeIds = selectedMemberIds.filter(
                (typeId) => typeId !== primary.questionTypeId,
            );
            const availableCount = Math.min(
                ...selectedMemberIds.map(
                    (typeId) =>
                        current.sections.find(
                            (section) => section.questionTypeId === typeId,
                        )?.availableCount ?? 0,
                ),
            );
            const clearGroupState = (section: QuestionSelectionSection) => ({
                ...section,
                orPairingId: null,
                orQuestionTypeId: null,
                orGroupTypeIds: undefined,
                orAlternativeQuestionTypeIds: undefined,
                rows: section.rows.map((row) => ({
                    ...row,
                    orSelectedQuestionIds: [],
                    orSelectedQuestionIdsByType: {},
                })),
            });
            const nextByType = Object.fromEntries(
                alternativeIds.map((typeId) => [String(typeId), []]),
            );

            return withTotalMarks({
                ...current,
                sections: current.sections
                    .map((section) =>
                        groupMemberIds.has(section.questionTypeId) ||
                        (typeof currentGroupId === 'number' &&
                            section.orPairingId === currentGroupId)
                            ? {
                                  ...clearGroupState(section),
                                  layoutOrGroupDisabled: false,
                              }
                            : section,
                    )
                    .map((section) =>
                        section.id === primary.id
                            ? {
                                  ...section,
                                  orPairingId: group.id,
                                  orQuestionTypeId: alternativeIds[0] ?? null,
                                  orGroupTypeIds: selectedMemberIds,
                                  orAlternativeQuestionTypeIds: alternativeIds,
                                  layoutOrGroupDisabled: false,
                                  rows: normalizeSectionRows(
                                      section.rows,
                                      availableCount,
                                  ).map((row) => ({
                                      ...row,
                                      orSelectedQuestionIds: [],
                                      orSelectedQuestionIdsByType: nextByType,
                                  })),
                              }
                            : section,
                    ),
            });
        });
    }
    function updateOrPairing(sectionId: string, pairingId: number | null) {
        if (
            manualPickerTarget?.sectionId === sectionId &&
            manualPickerTarget.side === 'alternative'
        ) {
            closeManualQuestionPicker();
        }

        setQuestionSelection((current) => {
            const primary = current.sections.find(
                (section) => section.id === sectionId,
            );

            if (!primary) {
                return current;
            }

            const currentMemberIds = new Set(orGroupTypeIds(primary));
            const clearGroupState = (section: QuestionSelectionSection) => ({
                ...section,
                orPairingId: null,
                orQuestionTypeId: null,
                orGroupTypeIds: undefined,
                orAlternativeQuestionTypeIds: undefined,
                rows: section.rows.map((row) => ({
                    ...row,
                    orSelectedQuestionIds: [],
                    orSelectedQuestionIdsByType: {},
                })),
            });

            if (pairingId === null) {
                return withTotalMarks({
                    ...current,
                    sections: current.sections.map((section) =>
                        section.id === primary.id ||
                        currentMemberIds.has(section.questionTypeId) ||
                        section.orPairingId === primary.orPairingId
                            ? {
                                  ...clearGroupState(section),
                                  layoutOrGroupDisabled:
                                      typeof section.layoutOrGroupId ===
                                      'number',
                              }
                            : section,
                    ),
                });
            }

            const group = questionTypePairings.find(
                (candidate) => candidate.id === pairingId,
            );
            const memberIds = group?.questionTypeIds ?? [];
            const members = memberIds.map((id) =>
                current.sections.find(
                    (section) => section.questionTypeId === id,
                ),
            );

            if (
                !group ||
                memberIds.length < 2 ||
                members.some(
                    (section) =>
                        !section || section.category !== 'Subjective Questions',
                )
            ) {
                return current;
            }

            const memberIdSet = new Set(memberIds);
            const conflicts = current.sections.some(
                (section) =>
                    memberIdSet.has(section.questionTypeId) &&
                    typeof section.orPairingId === 'number' &&
                    section.orPairingId !== pairingId,
            );

            if (conflicts) {
                return current;
            }

            const availableCount = Math.min(
                ...members.map((section) => section?.availableCount ?? 0),
            );
            const alternativeIds = memberIds.filter(
                (id) => id !== primary.questionTypeId,
            );
            const nextByType = Object.fromEntries(
                alternativeIds.map((typeId) => [String(typeId), []]),
            );

            return withTotalMarks({
                ...current,
                sections: current.sections
                    .map((section) => {
                        const isMember = memberIdSet.has(
                            section.questionTypeId,
                        );
                        const isCurrentGroup =
                            section.orPairingId === primary.orPairingId &&
                            typeof primary.orPairingId === 'number';

                        if (isMember || isCurrentGroup) {
                            return {
                                ...clearGroupState(section),
                                layoutOrGroupDisabled: false,
                            };
                        }

                        return section;
                    })
                    .map((section) =>
                        section.id === primary.id
                            ? {
                                  ...section,
                                  orPairingId: group.id,
                                  orQuestionTypeId: alternativeIds[0] ?? null,
                                  orGroupTypeIds: memberIds,
                                  orAlternativeQuestionTypeIds: alternativeIds,
                                  layoutOrGroupDisabled: false,
                                  rows: normalizeSectionRows(
                                      section.rows,
                                      availableCount,
                                  ).map((row) => ({
                                      ...row,
                                      orSelectedQuestionIds: [],
                                      orSelectedQuestionIdsByType: nextByType,
                                  })),
                              }
                            : section,
                    ),
            });
        });
    }
    function updateGlobalFilter(key: SourceFilterKey) {
        setQuestionSelection((current) => ({
            ...current,
            globalFilters: {
                ...current.globalFilters,
                [key]: !(current.globalFilters[key] ?? key === 'exercise'),
            },
            sections: current.sections.map((section) => ({
                ...section,
                rows: section.rows.map((row) => ({
                    ...row,
                    selectedQuestionIds: [],
                    orSelectedQuestionIds: [],
                    orSelectedQuestionIdsByType: {},
                })),
            })),
            multipart: current.multipart?.map((selection) => ({
                ...selection,
                rows: selection.rows.map((part) => ({
                    ...part,
                    selectedQuestionIds: [],
                })),
            })),
        }));
    }

    function updateAllGlobalFilters() {
        setQuestionSelection((current) => {
            const selectAll = sourceFilters.some(
                (source) =>
                    !(
                        current.globalFilters[source.value] ??
                        source.value === 'exercise'
                    ),
            );
            const globalFilters = { ...current.globalFilters };

            sourceFilters.forEach((source) => {
                globalFilters[source.value] = selectAll;
            });

            return {
                ...current,
                globalFilters,
                sections: current.sections.map((section) => ({
                    ...section,
                    rows: section.rows.map((row) => ({
                        ...row,
                        selectedQuestionIds: [],
                        orSelectedQuestionIds: [],
                        orSelectedQuestionIdsByType: {},
                    })),
                })),
                multipart: current.multipart?.map((selection) => ({
                    ...selection,
                    rows: selection.rows.map((part) => ({
                        ...part,
                        selectedQuestionIds: [],
                    })),
                })),
            };
        });
    }

    function clearManualQuestionSelections() {
        setQuestionSelection((current) => ({
            ...current,
            sections: current.sections.map((section) => ({
                ...section,
                rows: section.rows.map((row) => ({
                    ...row,
                    selectedQuestionIds: [],
                    orSelectedQuestionIds: [],
                    orSelectedQuestionIdsByType: {},
                })),
            })),
            multipart: current.multipart?.map((selection) => ({
                ...selection,
                rows: selection.rows.map((part) => ({
                    ...part,
                    selectedQuestionIds: [],
                })),
            })),
        }));
    }

    function sourceChecked(value: string) {
        return questionSelection.globalFilters[value] ?? value === 'exercise';
    }

    function updateSectionValue(
        sectionId: string,
        rowId: string,
        field: QuestionSectionField,
        value: string,
    ) {
        setQuestionSelection((current) =>
            withTotalMarks({
                ...current,
                sections: current.sections.map((section) =>
                    section.id === sectionId
                        ? {
                              ...section,
                              rows: section.rows.map((row) => {
                                  if (row.id !== rowId) {
                                      return row;
                                  }

                                  const alternative =
                                      typeof section.orQuestionTypeId ===
                                      'number'
                                          ? current.sections.find(
                                                (candidate) =>
                                                    candidate.questionTypeId ===
                                                    section.orQuestionTypeId,
                                            )
                                          : null;
                                  const effectiveSection = alternative
                                      ? {
                                            ...section,
                                            availableCount: Math.min(
                                                section.availableCount,
                                                alternative.availableCount,
                                            ),
                                        }
                                      : section;

                                  return normalizeQuestionRow(
                                      {
                                          ...row,
                                          [field]: value,
                                      },
                                      availableForQuestionRow(
                                          effectiveSection,
                                          rowId,
                                      ),
                                  );
                              }),
                          }
                        : section,
                ),
            }),
        );
    }

    function deleteQuestionRow(sectionId: string, rowId: string) {
        setQuestionSelection((current) =>
            withTotalMarks({
                ...current,
                sections: current.sections.map((section) =>
                    section.id === sectionId && section.rows.length > 1
                        ? {
                              ...section,
                              rows: section.rows.filter(
                                  (row) => row.id !== rowId,
                              ),
                          }
                        : section,
                ),
            }),
        );
    }

    function addQuestionRow(sectionId: string) {
        questionRowSequence.current += 1;
        const rowId = `${sectionId}_row_added_${questionRowSequence.current}`;

        setQuestionSelection((current) =>
            withTotalMarks({
                ...current,
                sections: current.sections.map((section) =>
                    section.id === sectionId
                        ? {
                              ...section,
                              rows: [...section.rows, createQuestionRow(rowId)],
                          }
                        : section,
                ),
            }),
        );
    }

    function reorderQuestionTypes(
        category: SectionCategory,
        draggedSectionId: string,
        targetSectionId: string,
    ) {
        if (draggedSectionId === targetSectionId) {
            return;
        }

        setQuestionSelection((current) => {
            const categorySections = current.sections.filter(
                (section) => section.category === category,
            );
            const draggedIndex = categorySections.findIndex(
                (section) => section.id === draggedSectionId,
            );
            const targetIndex = categorySections.findIndex(
                (section) => section.id === targetSectionId,
            );

            if (draggedIndex === -1 || targetIndex === -1) {
                return current;
            }

            const reordered = [...categorySections];
            const [draggedSection] = reordered.splice(draggedIndex, 1);

            reordered.splice(targetIndex, 0, draggedSection);

            let reorderedIndex = 0;

            return {
                ...current,
                sections: current.sections.map((section) =>
                    section.category === category
                        ? reordered[reorderedIndex++]
                        : section,
                ),
            };
        });
    }

    function handleQuestionTypeDragStart(
        event: DragEvent<HTMLDivElement>,
        sectionId: string,
    ) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', sectionId);
        setDraggedQuestionTypeId(sectionId);
    }

    function handleQuestionTypeDragOver(
        event: DragEvent<HTMLDivElement>,
        section: QuestionSelectionSection,
    ) {
        const draggedSectionId =
            event.dataTransfer.getData('text/plain') || draggedQuestionTypeId;
        const draggedSection = questionSelection.sections.find(
            (item) => item.id === draggedSectionId,
        );

        if (!draggedSection || draggedSection.category !== section.category) {
            setDragOverQuestionTypeId(null);

            return;
        }

        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDragOverQuestionTypeId(section.id);
    }

    function handleQuestionTypeDrop(
        event: DragEvent<HTMLDivElement>,
        section: QuestionSelectionSection,
    ) {
        event.preventDefault();

        const draggedSectionId =
            event.dataTransfer.getData('text/plain') || draggedQuestionTypeId;

        if (!draggedSectionId) {
            return;
        }

        const draggedSection = questionSelection.sections.find(
            (item) => item.id === draggedSectionId,
        );

        if (draggedSection?.category === section.category) {
            reorderQuestionTypes(
                section.category,
                draggedSectionId,
                section.id,
            );
        }

        setDraggedQuestionTypeId(null);
        setDragOverQuestionTypeId(null);
    }

    function handleQuestionTypeDragEnd() {
        setDraggedQuestionTypeId(null);
        setDragOverQuestionTypeId(null);
    }

    function renderQuestionCategory(category: SectionCategory) {
        const multipartTypeIds = new Set(
            multipartConfig?.partTypes.map((type) => type.id) ?? [],
        );
        const sections = questionSelection.sections.filter(
            (section) =>
                section.category === category &&
                !foldedAlternativeTypeIds.has(section.questionTypeId) &&
                !multipartTypeIds.has(section.questionTypeId),
        );
        const sectionsByType = new Map(
            questionSelection.sections.map((section) => [
                section.questionTypeId,
                section,
            ]),
        );

        if (sections.length === 0) {
            return null;
        }

        return (
            <div className="space-y-2.5">
                <CategoryDivider title={category} />
                <div className="space-y-2.5">
                    {sections.map((section) => {
                        const orTypeOptions: OrTypeOption[] =
                            category === 'Subjective Questions'
                                ? (() => {
                                      const candidateGroups =
                                          questionTypePairings.filter(
                                              (group) => {
                                                  if (
                                                      !group.questionTypeIds.includes(
                                                          section.questionTypeId,
                                                      )
                                                  ) {
                                                      return false;
                                                  }

                                                  const members =
                                                      group.questionTypeIds
                                                          .map((typeId) =>
                                                              sectionsByType.get(
                                                                  typeId,
                                                              ),
                                                          )
                                                          .filter(
                                                              (
                                                                  candidate,
                                                              ): candidate is QuestionSelectionSection =>
                                                                  candidate !==
                                                                  undefined,
                                                          );

                                                  return (
                                                      members.length ===
                                                          group.questionTypeIds
                                                              .length &&
                                                      !members.some(
                                                          (candidate) =>
                                                              typeof candidate.orPairingId ===
                                                                  'number' &&
                                                              candidate.orPairingId !==
                                                                  section.orPairingId,
                                                      )
                                                  );
                                              },
                                          );

                                      return candidateGroups
                                          .map((group) => ({
                                              id: group.id,
                                              questionTypeIds:
                                                  group.questionTypeIds,
                                              label: group.questionTypeIds
                                                  .filter(
                                                      (typeId) =>
                                                          typeId !==
                                                          section.questionTypeId,
                                                  )
                                                  .map((typeId) =>
                                                      plainQuestionText(
                                                          questionTypeTitleForMedium(
                                                              sectionsByType.get(
                                                                  typeId,
                                                              ) as QuestionSelectionSection,
                                                              chapterMedium,
                                                          ),
                                                      ),
                                                  )
                                                  .join(', '),
                                              disabled: false,
                                          }))
                                          .sort((left, right) =>
                                              left.label.localeCompare(
                                                  right.label,
                                              ),
                                          );
                                  })()
                                : [];
                        const alternativeSections = orAlternativeTypeIds(
                            section,
                        )
                            .map((typeId) => sectionsByType.get(typeId))
                            .filter(
                                (
                                    candidate,
                                ): candidate is QuestionSelectionSection =>
                                    candidate !== undefined,
                            );

                        return (
                            <QuestionSelectionCard
                                key={section.id}
                                section={section}
                                medium={chapterMedium}
                                alternativeSections={alternativeSections}
                                orTypeOptions={orTypeOptions}
                                selectedOrTypeIds={orGroupTypeIds(section)}
                                autoPick={
                                    questionSectionSelectionMode(section) ===
                                    'automatic'
                                }
                                onChapterFieldVisibilityChange={
                                    handleChapterFieldVisibilityChange
                                }
                                onChapterNumbersChange={
                                    handleSectionChapterNumbersChange
                                }
                                onAutoPickChange={handleAutoPickChange}
                                onOrGroupTypesChange={updateOrGroupTypes}
                                onChange={updateSectionValue}
                                onDeleteRow={deleteQuestionRow}
                                onAddRow={addQuestionRow}
                                onOpenManualPicker={openManualQuestionPicker}
                                isDragging={
                                    draggedQuestionTypeId === section.id
                                }
                                isDragTarget={
                                    dragOverQuestionTypeId === section.id &&
                                    draggedQuestionTypeId !== section.id
                                }
                                onDragStart={handleQuestionTypeDragStart}
                                onDragOver={handleQuestionTypeDragOver}
                                onDrop={handleQuestionTypeDrop}
                                onDragEnd={handleQuestionTypeDragEnd}
                            />
                        );
                    })}
                </div>
            </div>
        );
    }

    return (
        <>
            <Head
                title={
                    generatedPaper?.documentKind === 'bubble-sheet'
                        ? 'Bubble Sheet'
                        : generatedPaper
                          ? 'Generated Paper'
                          : 'Generate Paper'
                }
            />

            {generatedPaper ? (
                <>
                    {recoveryDraft &&
                        generatedPaper.documentKind !== 'bubble-sheet' && (
                            <div className="mb-3 flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10 print:hidden">
                                <div className="flex items-center gap-3">
                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                                        <ClockIcon className="size-4" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                                            Unsaved changes from your last
                                            session
                                        </p>
                                        <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
                                            Auto-saved{' '}
                                            {draftTimeAgo(
                                                recoveryDraft.savedAt,
                                            )}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            restoreDraft(recoveryDraft)
                                        }
                                        className="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                                    >
                                        Restore Changes
                                    </button>
                                    <button
                                        type="button"
                                        onClick={dismissRecoveryDraft}
                                        className="cursor-pointer rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-50 dark:border-amber-500/30 dark:bg-transparent dark:text-amber-300 dark:hover:bg-amber-500/10"
                                    >
                                        Discard
                                    </button>
                                </div>
                            </div>
                        )}
                    <GeneratedPaperView
                        paper={variantForSet(generatedPaper, activeSetIndex)}
                        rawPaper={generatedPaper}
                        eSheetScope={pattern && klass && subject ? {
                            patternId: Number(pattern.id),
                            classId: Number(klass.id),
                            subjectId: Number(subject.id),
                        } : undefined}
                        defaultHeaderTemplate={
                            paperDefaults?.settings?.headerTemplate
                        }
                        fallbackChapterNumbers={selectedChapterNumbers.join(', ')}
                        activeSetIndex={activeSetIndex}
                        numSets={numSets}
                        viewMode={viewMode}
                        onActiveSetChange={setActiveSetIndex}
                        onNumSetsChange={setNumSets}
                        onViewModeChange={setViewMode}
                        printAllSets={printAllSets}
                        onPrintAllSets={() => void printGeneratedPaper()}
                        isDownloadingPdf={isDownloadingPdf}
                        onDownloadPdf={() => void downloadGeneratedPaperPdf()}
                        totalMarks={paperTotalMarks(generatedPaper)}
                        defaultWatermarkLogoUrl={defaultWatermarkLogoUrl}
                        schoolAddress={schoolAddress}
                        showSchoolAddress={showSchoolAddress}
                        canViewSubjectiveAnswers={canViewSubjectiveAnswers}
                        canEditWatermark={canEditWatermark}
                        enableArabicFont={subjectUsesArabicFont}
                        pickerTarget={activePaperPickerContext}
                        pickerQuestions={filteredPaperPickerQuestions}
                        pickerSearch={paperQuestionSearch}
                        usedQuestionIds={generatedSourceQuestionIds}
                        savedPaperId={savedPaperId}
                        isDraft={savedPaperIsDraft}
                        isDirty={isDirty}
                        isSavingPaper={isSavingPaper}
                        isSavingDraft={isSavingDraft}
                        onOpenSavePaperModal={() =>
                            setIsSavePaperModalOpen(true)
                        }
                        onQuickSavePaper={quickSavePaper}
                        onOpenSaveAsTemplate={() => {
                            setSaveTemplateError(null);
                            setIsSaveAsTemplateOpen(true);
                        }}
                        onSaveDraft={() => void saveAsDraft()}
                        onGoBack={returnToPaperSetup}
                        onSaveDraftAndBack={() => void saveDraftAndBack()}
                        onDiscardAndBack={discardAndBack}
                        onHeaderChange={updatePaperHeader}
                        onChapterNumbersChange={updatePaperChapterNumbers}
                        settings={{
                            ...DEFAULT_PAPER_SETTINGS,
                            ...(generatedPaper.settings ?? {}),
                        }}
                        onSettingsChange={updatePaperSettings}
                        onBubbleSheetMediumChange={updateBubbleSheetMedium}
                        onAddSection={openAddPaperSectionModal}
                        onQuestionImageSizeChange={updatePaperQuestionImageSize}
                        onQuestionImageChange={updatePaperQuestionImage}
                        onQuestionAnswerLinesChange={(
                            sectionId,
                            questionId,
                            answerLines,
                        ) =>
                            updatePaperQuestionAnswerLines(
                                sectionId,
                                questionId,
                                { answerLines },
                            )
                        }
                        onQuestionAnswerLineSpacingChange={(
                            sectionId,
                            questionId,
                            answerLineSpacing,
                        ) =>
                            updatePaperQuestionAnswerLines(
                                sectionId,
                                questionId,
                                { answerLineSpacing },
                            )
                        }
                        onQuestionAnswerLineStyleChange={(
                            sectionId,
                            questionId,
                            answerLineStyle,
                        ) =>
                            updatePaperQuestionAnswerLines(
                                sectionId,
                                questionId,
                                { answerLineStyle },
                            )
                        }
                        onEditSection={openPaperSectionEditor}
                        onDeleteSection={deletePaperSection}
                        onMoveSection={movePaperSection}
                        onShuffleQuestions={shufflePaperSection}
                        onEditQuestion={openPaperQuestionEditor}
                        onRandomQuestion={replacePaperQuestionRandom}
                        onPickQuestion={openPaperQuestionPicker}
                        onAddRandomQuestion={addRandomPaperQuestion}
                        onAddCustomQuestion={addCustomPaperQuestion}
                        onRemoveQuestion={removePaperQuestion}
                        onColumnsChange={updatePaperSectionColumns}
                        onPickerSearchChange={setPaperQuestionSearch}
                        onPickerSelect={pickPaperQuestion}
                        onPickerClose={closePaperQuestionPicker}
                    />

                    {activePaperQuestionEditorContext && (
                        <Suspense fallback={null}>
                            <QuestionEditModal
                                key={
                                    activePaperQuestionEditorContext.question.id
                                }
                                objectiveMedium={
                                    activePaperQuestionEditorContext.section
                                        .category === 'Objective Questions'
                                        ? (generatedPaper.sectioning?.medium ??
                                          'Both')
                                        : undefined
                                }
                                question={{
                                    ...(activePaperQuestionEditorContext.section
                                        .category === 'Objective Questions'
                                        ? {
                                              optionsOnly:
                                                  activePaperQuestionEditorContext
                                                      .question.optionsOnly,
                                              options:
                                                  activePaperQuestionEditorContext
                                                      .question.options,
                                              passageQuestions:
                                                  activePaperQuestionEditorContext
                                                      .question
                                                      .passageQuestions,
                                          }
                                        : {}),
                                    text: activePaperQuestionEditorContext.usesFederalStatement
                                        ? (activePaperQuestionEditorContext
                                              .question.federalStatement ??
                                          activePaperQuestionEditorContext
                                              .question.text)
                                        : activePaperQuestionEditorContext
                                              .question.text,
                                }}
                                onClose={closePaperQuestionEditor}
                                onSave={savePaperQuestionEdit}
                            />
                        </Suspense>
                    )}

                    {activePaperSectionEditorContext && (
                        <SectionEditModal
                            key={activePaperSectionEditorContext.id}
                            section={activePaperSectionEditorContext}
                            onClose={closePaperSectionEditor}
                            onSave={savePaperSectionEdit}
                        />
                    )}

                    {isSavePaperModalOpen && generatedPaper && (
                        <SavePaperModal
                            initial={prefilledSavePaperValues(generatedPaper)}
                            isUpdate={savedPaperId !== null}
                            isSaving={isSavingPaper}
                            error={savePaperError}
                            onSave={savePaperToServer}
                            onCancel={() => {
                                setIsSavePaperModalOpen(false);
                                setSavePaperError(null);
                            }}
                        />
                    )}

                    {isAddSectionModalOpen && (
                        <AddPaperSectionModal
                            medium={chapterMedium}
                            questionTypes={questionSelection.sections}
                            pairings={questionTypePairings}
                            multipartConfig={multipartConfig}
                            chapters={chapters ?? []}
                            sourceOptions={sourceFilters}
                            initialChapterIds={selectedChapterIds}
                            initialTopicIds={selectedTopicIds}
                            initialSources={activeSourceValues}
                            usedQuestionIds={generatedSourceQuestionIds}
                            onSearchQuestions={searchPaperQuestionPool}
                            onClose={closeAddPaperSectionModal}
                            onSubmit={addPaperSection}
                        />
                    )}

                    {isSaveAsTemplateOpen && generatedPaper && (
                        <SaveAsTemplateModal
                            defaultName={
                                savedPaperName ||
                                defaultPaperName() ||
                                'My Template'
                            }
                            isSaving={isSavingTemplate}
                            error={saveTemplateError}
                            onSave={saveAsTemplateToServer}
                            onCancel={() => {
                                setIsSaveAsTemplateOpen(false);
                                setSaveTemplateError(null);
                            }}
                        />
                    )}
                </>
            ) : (
                <>
                    <div className="w-full space-y-6">
                        {recoveryDraft && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 dark:border-brand-500/30 dark:bg-brand-500/10">
                                <div className="flex items-center gap-3">
                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-600 dark:bg-brand-500/20 dark:text-brand-400">
                                        <BookmarkIcon className="size-4" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-brand-900 dark:text-brand-100">
                                            Unsaved draft found
                                        </p>
                                        <p className="mt-0.5 text-xs text-brand-700 dark:text-brand-300">
                                            <RichTextLabel
                                                value={
                                                    recoveryDraft.meta.subject
                                                        .label
                                                }
                                            />{' '}
                                            &middot;{' '}
                                            <RichTextLabel
                                                value={
                                                    recoveryDraft.meta.klass
                                                        .label
                                                }
                                            />{' '}
                                            &middot;{' '}
                                            <ClockIcon className="mb-0.5 inline size-3" />{' '}
                                            {draftTimeAgo(
                                                recoveryDraft.savedAt,
                                            )}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            restoreDraft(recoveryDraft)
                                        }
                                        className="cursor-pointer rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-400"
                                    >
                                        Restore Draft
                                    </button>
                                    <button
                                        type="button"
                                        onClick={dismissRecoveryDraft}
                                        className="cursor-pointer rounded-lg border border-brand-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 dark:border-brand-500/30 dark:bg-transparent dark:text-brand-300 dark:hover:bg-brand-500/10"
                                    >
                                        Dismiss
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                Generate Paper
                            </h1>

                            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                                <StepPill
                                    index={1}
                                    label="Scope"
                                    state={stepStates.scope}
                                />
                                <div className="h-px w-5 bg-slate-200 dark:bg-slate-800" />
                                <StepPill
                                    index={2}
                                    label="Chapters"
                                    state={stepStates.chapters}
                                />
                                <div className="h-px w-5 bg-slate-200 dark:bg-slate-800" />
                                <StepPill
                                    index={3}
                                    label="Questions"
                                    state={stepStates.questions}
                                />
                            </div>
                        </div>

                        {step === 'chapters' && (
                            <>
                                <ScopePicker
                                    pattern={pattern}
                                    klass={klass}
                                    subject={subject}
                                    patternOptions={patternOptions}
                                    classOptions={classOptions}
                                    subjectOptions={subjectOptions}
                                    onPatternChange={handlePatternChange}
                                    onClassChange={handleClassChange}
                                    onSubjectChange={handleSubjectChange}
                                    chapters={chapters}
                                    allChaptersState={allChaptersState}
                                    onToggleAllChapters={toggleAllChapters}
                                    onOpenBubbleSheet={
                                        openStandaloneBubbleSheet
                                    }
                                />

                                {pattern && klass && subject && (
                                    <section className="space-y-4">
                                        {loadingChapters && (
                                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                                {Array.from({ length: 6 }).map(
                                                    (_, index) => (
                                                        <div
                                                            key={index}
                                                            className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60"
                                                        />
                                                    ),
                                                )}
                                            </div>
                                        )}

                                        {!loadingChapters &&
                                            chapterLoadError && (
                                                <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/70 px-4 py-10 text-center dark:border-red-500/30 dark:bg-red-500/10">
                                                    <p className="text-sm font-medium text-red-700 dark:text-red-300">
                                                        {chapterLoadError}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setChapterRequestVersion(
                                                                (version) =>
                                                                    version + 1,
                                                            )
                                                        }
                                                        className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200 dark:hover:bg-red-500/20"
                                                    >
                                                        <RotateCcwIcon className="size-3.5" />
                                                        Retry
                                                    </button>
                                                </div>
                                            )}

                                        {!loadingChapters &&
                                            !chapterLoadError &&
                                            chapters &&
                                            chapters.length === 0 && (
                                                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 py-16 text-center dark:border-slate-700 dark:bg-slate-900/40">
                                                    <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700">
                                                        <SearchXIcon className="size-5" />
                                                    </div>
                                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                        No chapters found
                                                    </p>
                                                </div>
                                            )}

                                        {!loadingChapters &&
                                            chapters &&
                                            chapters.length > 0 && (
                                                <>
                                                    {isUngroupedChapterList ? (
                                                        renderDirectChapterGroup(
                                                            chapterGroups[0],
                                                            0,
                                                        )
                                                    ) : isChapterWiseSubject ? (
                                                        <>
                                                            <div
                                                                className="space-y-4 lg:hidden"
                                                                dir={
                                                                    isUrduChapterMedium
                                                                        ? 'rtl'
                                                                        : 'ltr'
                                                                }
                                                            >
                                                                {chapterGroups.map(
                                                                    renderDirectChapterGroup,
                                                                )}
                                                            </div>
                                                            <div
                                                                className="hidden gap-4 lg:grid lg:grid-cols-2"
                                                                dir={
                                                                    isUrduChapterMedium
                                                                        ? 'rtl'
                                                                        : 'ltr'
                                                                }
                                                            >
                                                                <div className="space-y-4">
                                                                    {directChapterColumns[0].map(
                                                                        renderDirectChapterGroup,
                                                                    )}
                                                                </div>
                                                                <div className="space-y-4">
                                                                    {directChapterColumns[1].map(
                                                                        renderDirectChapterGroup,
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div
                                                            dir={
                                                                isUrduChapterMedium
                                                                    ? 'rtl'
                                                                    : 'ltr'
                                                            }
                                                        >
                                                            <div className="space-y-4 lg:hidden">
                                                                {chapters.map(
                                                                    renderChapterCard,
                                                                )}
                                                            </div>
                                                            <div className="hidden gap-4 lg:grid lg:grid-cols-2">
                                                                <div className="space-y-4">
                                                                    {topicWiseColumns[0].map(
                                                                        renderChapterCard,
                                                                    )}
                                                                </div>
                                                                <div className="space-y-4">
                                                                    {topicWiseColumns[1].map(
                                                                        renderChapterCard,
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                    </section>
                                )}
                            </>
                        )}

                        {step === 'questions' && (
                            <section className="space-y-3">
                                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.02] dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/10">
                                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <div className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                                                    <FileTextIcon className="size-4" />
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                                                        Question Selection
                                                    </h2>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {[
                                                            pattern,
                                                            klass,
                                                            subject,
                                                        ].map(
                                                            (item) =>
                                                                item && (
                                                                    <span
                                                                        key={
                                                                            item.id
                                                                        }
                                                                        className="inline-flex h-7 max-w-full items-center rounded-md bg-brand-50 px-2 text-[11px] font-medium text-brand-700 dark:bg-brand-500/10 dark:text-brand-300"
                                                                    >
                                                                        <span className="truncate">
                                                                            {
                                                                                item.label
                                                                            }
                                                                        </span>
                                                                    </span>
                                                                ),
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-4 flex flex-wrap items-center gap-3">
                                                <MediumSelector
                                                    value={chapterMedium}
                                                    onChange={setChapterMedium}
                                                />
                                                <div className="flex flex-wrap items-center gap-2 md:border-l md:border-slate-200 md:pl-3 dark:md:border-slate-800">
                                                    <SourceCheckbox
                                                        label="Select all"
                                                        checked={sourceFilters.every(
                                                            (source) =>
                                                                sourceChecked(
                                                                    source.value,
                                                                ),
                                                        )}
                                                        onChange={
                                                            updateAllGlobalFilters
                                                        }
                                                    />
                                                    {sourceFilters.map(
                                                        (item) => (
                                                            <SourceCheckbox
                                                                key={item.value}
                                                                label={questionSelectionSourceLabel(
                                                                    item,
                                                                )}
                                                                checked={sourceChecked(
                                                                    item.value,
                                                                )}
                                                                onChange={() =>
                                                                    updateGlobalFilter(
                                                                        item.value,
                                                                    )
                                                                }
                                                            />
                                                        ),
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="min-w-28 rounded-xl bg-brand-600 px-4 py-3 text-white dark:bg-brand-500 dark:text-white">
                                            <p className="text-[11px] font-medium opacity-80">
                                                Total marks
                                            </p>
                                            <p className="mt-1 text-xl leading-none font-semibold">
                                                {questionSelection.totalMarks}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {paperGenerationError && (
                                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                                        {paperGenerationError}
                                    </div>
                                )}

                                <div className="space-y-5">
                                    {loadingQuestionSections && (
                                        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-12 text-sm font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
                                            <Loader2Icon className="size-4 animate-spin" />
                                            Loading question counts
                                        </div>
                                    )}

                                    {!loadingQuestionSections &&
                                        questionSectionError && (
                                            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                                                {questionSectionError}
                                            </div>
                                        )}

                                    {!loadingQuestionSections &&
                                        !questionSectionError &&
                                        !multipartConfig &&
                                        questionSelection.sections.length ===
                                            0 && (
                                            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-14 text-center dark:border-slate-700 dark:bg-slate-950/40">
                                                <SearchXIcon className="mb-3 size-6 text-slate-400" />
                                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                                    No question types found for
                                                    this selection
                                                </p>
                                            </div>
                                        )}

                                    {!loadingQuestionSections &&
                                        !questionSectionError &&
                                        renderQuestionCategory(
                                            'Objective Questions',
                                        )}
                                    {!loadingQuestionSections &&
                                        !questionSectionError &&
                                        renderQuestionCategory(
                                            'Subjective Questions',
                                        )}

                                    {!loadingQuestionSections &&
                                    !questionSectionError &&
                                    multipartConfig &&
                                    questionSelection.multipart?.length ? (
                                        <div className="space-y-5">
                                            {multipartGroups.map(
                                                (group, groupIndex) => (
                                                    <div
                                                        key={group.id}
                                                        className="space-y-2.5"
                                                    >
                                                        <CategoryDivider
                                                            title={
                                                                multipartGroups.length ===
                                                                1
                                                                    ? 'Multipart'
                                                                    : `Multipart ${groupIndex + 1}`
                                                            }
                                                            leadingAction={
                                                                groupIndex ===
                                                                0 ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={
                                                                            addMultipartSection
                                                                        }
                                                                        aria-label="Add multipart section"
                                                                        title="Add multipart section"
                                                                        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-200 bg-white text-brand-700 transition-colors hover:bg-brand-50 dark:border-brand-500/30 dark:bg-slate-900 dark:text-brand-200 dark:hover:bg-slate-500/10"
                                                                    >
                                                                        <PlusIcon className="size-3.5" />
                                                                    </button>
                                                                ) : undefined
                                                            }
                                                            action={
                                                                <div className="flex items-center gap-2">
                                                                    <MultipartChoiceControl
                                                                        value={
                                                                            group.choiceCount
                                                                        }
                                                                        count={
                                                                            group
                                                                                .cards
                                                                                .length
                                                                        }
                                                                        onChange={(
                                                                            value,
                                                                        ) =>
                                                                            handleMultipartChoiceChange(
                                                                                group.id,
                                                                                value,
                                                                            )
                                                                        }
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            addMultipartCard(
                                                                                group.id,
                                                                            )
                                                                        }
                                                                        aria-label="Add another multipart card"
                                                                        title="Add another multipart card"
                                                                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-brand-200 bg-white text-brand-700 transition-colors hover:bg-brand-50 dark:border-brand-500/30 dark:bg-slate-900 dark:text-brand-200 dark:hover:bg-slate-500/10"
                                                                    >
                                                                        <PlusIcon className="size-3.5" />
                                                                    </button>
                                                                    {multipartGroups.length >
                                                                        1 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                deleteMultipartSection(
                                                                                    group.id,
                                                                                )
                                                                            }
                                                                            aria-label={`Delete Multipart ${groupIndex + 1}`}
                                                                            title={`Delete Multipart ${groupIndex + 1}`}
                                                                            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10"
                                                                        >
                                                                            <Trash2Icon className="size-3.5" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            }
                                                        />
                                                        {multipartChoiceMarksMismatch(
                                                            {
                                                                ...questionSelection,
                                                                multipart:
                                                                    group.cards,
                                                            },
                                                        ) && (
                                                            <p className="-mt-1 text-xs text-rose-600 dark:text-rose-400">
                                                                Multipart
                                                                questions must
                                                                have the same
                                                                total marks when
                                                                a choice is
                                                                selected.
                                                            </p>
                                                        )}
                                                        {group.cards.map(
                                                            (multipart) => (
                                                                <MultipartSelectionCard
                                                                    key={
                                                                        multipart.id
                                                                    }
                                                                    medium={
                                                                        chapterMedium
                                                                    }
                                                                    config={
                                                                        multipartConfig
                                                                    }
                                                                    value={
                                                                        multipart
                                                                    }
                                                                    canDeleteCard={
                                                                        group
                                                                            .cards
                                                                            .length >
                                                                        1
                                                                    }
                                                                    onDeleteCard={() =>
                                                                        deleteMultipartCard(
                                                                            multipart.id,
                                                                        )
                                                                    }
                                                                    onChange={(
                                                                        nextMultipart,
                                                                    ) =>
                                                                        setQuestionSelection(
                                                                            (
                                                                                current,
                                                                            ) =>
                                                                                withTotalMarks(
                                                                                    {
                                                                                        ...current,
                                                                                        multipart:
                                                                                            current.multipart?.map(
                                                                                                (
                                                                                                    selection,
                                                                                                ) =>
                                                                                                    selection.id ===
                                                                                                    multipart.id
                                                                                                        ? nextMultipart
                                                                                                        : selection,
                                                                                            ),
                                                                                    },
                                                                                ),
                                                                        )
                                                                    }
                                                                    onAutoPickChange={(
                                                                        enabled,
                                                                    ) =>
                                                                        handleMultipartAutoPickChange(
                                                                            multipart.id,
                                                                            enabled,
                                                                        )
                                                                    }
                                                                    onOpenManualPicker={(
                                                                        rowId,
                                                                    ) =>
                                                                        openManualQuestionPicker(
                                                                            `multipart_${multipart.id}_${rowId}`,
                                                                            rowId,
                                                                        )
                                                                    }
                                                                />
                                                            ),
                                                        )}
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    ) : null}
                                </div>
                            </section>
                        )}

                        {activeManualPickerRow && (
                            <ManualQuestionPickerModal
                                activeRow={activeManualPickerRow}
                                medium={chapterMedium}
                                questions={filteredManualQuestions}
                                loading={loadingManualQuestions}
                                error={manualQuestionError}
                                search={manualSearch}
                                showSelectedOnly={showSelectedManualQuestions}
                                selectedQuestionIds={
                                    activeManualSelectedQuestionIds
                                }
                                allSelectedQuestionIds={
                                    selectedManualQuestionIds
                                }
                                onSearchChange={setManualSearch}
                                onSelectedOnlyChange={() =>
                                    setShowSelectedManualQuestions(
                                        (current) => !current,
                                    )
                                }
                                onToggleQuestion={toggleManualQuestion}
                                onClose={closeManualQuestionPicker}
                            />
                        )}
                    </div>

                    <div
                        ref={footerSentinelRef}
                        className="mt-4 h-px"
                        aria-hidden
                    />
                    <div
                        className={cn(
                            'sticky bottom-0 z-20 -mx-4 px-4 md:-mx-6 md:px-6',
                            isFooterSticky
                                ? 'border-y border-slate-200 bg-white/95 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95'
                                : 'py-2.5',
                        )}
                    >
                        <div className="flex w-full justify-end">
                            {step === 'chapters' ? (
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={reset}
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                    >
                                        <RotateCcwIcon className="size-3.5" />
                                        Reset
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!canContinueToQuestions}
                                        onClick={handleNext}
                                        className={cn(
                                            'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold transition-colors',
                                            !canContinueToQuestions
                                                ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                                                : 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-400',
                                        )}
                                    >
                                        Next
                                        <ArrowRightIcon className="size-4" />
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleBackToChapters}
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                    >
                                        <ArrowLeftIcon className="size-4" />
                                        Back
                                    </button>
                                    <button
                                        type="button"
                                        disabled={generatingPaper}
                                        onClick={handleGeneratePaper}
                                        className={cn(
                                            'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold transition-colors',
                                            generatingPaper
                                                ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                                                : 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-400',
                                        )}
                                    >
                                        {generatingPaper && (
                                            <Loader2Icon className="size-4 animate-spin" />
                                        )}
                                        Generate Paper
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </>
    );
}

function ManualQuestionPickerModal({
    activeRow,
    medium,
    questions,
    loading,
    error,
    search,
    showSelectedOnly,
    selectedQuestionIds,
    allSelectedQuestionIds,
    onSearchChange,
    onSelectedOnlyChange,
    onToggleQuestion,
    onClose,
}: {
    activeRow: ManualPickerRow;
    medium: ContentMedium;
    questions: ManualQuestion[];
    loading: boolean;
    error: string | null;
    search: string;
    showSelectedOnly: boolean;
    selectedQuestionIds: Set<number>;
    allSelectedQuestionIds: Set<number>;
    onSearchChange: (value: string) => void;
    onSelectedOnlyChange: () => void;
    onToggleQuestion: (questionId: number) => void;
    onClose: () => void;
}) {
    const activeSelectedCount = activeRow.selectedQuestionIds.length;
    const isActiveRowComplete = activeSelectedCount === activeRow.target;
    const isBilingual = medium === 'Both';
    const singleMedium = medium === 'Urdu' ? 'Urdu' : 'English';

    useEffect(() => {
        function closeOnEscape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose();
            }
        }

        window.addEventListener('keydown', closeOnEscape);

        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);

    return (
        <div
            role="presentation"
            onMouseDown={(event) => event.stopPropagation()}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 sm:p-6"
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="manual-question-picker-title"
                className="flex max-h-[min(52rem,calc(100vh-1.5rem))] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/15 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/40"
            >
                <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-slate-800">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                            <ListChecksIcon className="size-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2
                                    id="manual-question-picker-title"
                                    className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100"
                                >
                                    Select questions
                                </h2>
                                <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {activeRow.side === 'alternative'
                                        ? 'OR: '
                                        : ''}
                                    <RichTextLabel value={activeRow.title} />
                                </span>
                            </div>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <span className="inline-flex h-9 items-center rounded-lg bg-brand-50 px-3 text-sm font-semibold text-brand-700 tabular-nums dark:bg-brand-500/10 dark:text-brand-300">
                            {activeSelectedCount}/{activeRow.target}
                        </span>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close question picker"
                            title="Close"
                            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                            <XIcon className="size-4" />
                        </button>
                    </div>
                </header>

                <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:px-5 dark:border-slate-800 dark:bg-slate-950/35">
                    <label className="relative min-w-0 flex-1">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            autoComplete="off"
                            type="search"
                            value={search}
                            onChange={(event) =>
                                onSearchChange(event.target.value)
                            }
                            placeholder="Search questions"
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-[13px] font-medium text-slate-900 transition-colors outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-brand-400"
                        />
                    </label>
                    <button
                        type="button"
                        onClick={onSelectedOnlyChange}
                        className={cn(
                            'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none',
                            showSelectedOnly
                                ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800',
                        )}
                    >
                        <CheckIcon className="size-3.5" />
                        Selected only
                    </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/55 p-3 sm:p-4 dark:bg-slate-950/25">
                    {loading && (
                        <div className="flex min-h-40 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white text-sm font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                            <Loader2Icon className="size-4 animate-spin" />
                            Loading questions
                        </div>
                    )}

                    {!loading && error && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                            {error}
                        </div>
                    )}

                    {!loading && !error && questions.length === 0 && (
                        <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center dark:border-slate-700 dark:bg-slate-900">
                            <SearchXIcon className="mb-2 size-5 text-slate-400" />
                            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                No matching questions
                            </p>
                        </div>
                    )}

                    {!loading && !error && questions.length > 0 && (
                        <div className="space-y-2">
                            {questions.map((question) => {
                                const checked = selectedQuestionIds.has(
                                    question.id,
                                );
                                const selectedElsewhere =
                                    !checked &&
                                    allSelectedQuestionIds.has(question.id);
                                const reachedLimit =
                                    !checked &&
                                    activeSelectedCount >= activeRow.target;
                                const disabled =
                                    selectedElsewhere || reachedLimit;
                                const displayMedium = isBilingual
                                    ? 'English'
                                    : singleMedium;

                                return (
                                    <button
                                        key={question.id}
                                        type="button"
                                        disabled={disabled}
                                        onClick={() =>
                                            onToggleQuestion(question.id)
                                        }
                                        className={cn(
                                            'group flex w-full cursor-pointer items-start gap-3 rounded-xl border border-l-4 p-3 text-left transition-[background-color,border-color,box-shadow,opacity] focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none',
                                            questionSourceBackgroundClass(
                                                question.source ??
                                                    question.sourceLabel,
                                                checked,
                                            ),
                                            checked
                                                ? 'border-brand-300 border-l-brand-600 shadow-sm shadow-brand-900/5 dark:border-brand-500/45 dark:border-l-brand-400'
                                                : 'border-slate-200 border-l-slate-200 hover:border-brand-200 hover:shadow-sm dark:border-slate-800 dark:border-l-slate-800 dark:hover:border-brand-500/35',
                                            disabled &&
                                                'cursor-not-allowed opacity-50',
                                        )}
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span
                                                className={cn(
                                                    'grid min-w-0 gap-3',
                                                    isBilingual &&
                                                        'md:grid-cols-2',
                                                )}
                                            >
                                                <span className="min-w-0">
                                                    <span
                                                        dir={
                                                            displayMedium ===
                                                            'Urdu'
                                                                ? 'rtl'
                                                                : 'ltr'
                                                        }
                                                        className={cn(
                                                            'block text-[13px] leading-5 font-medium text-slate-800 dark:text-slate-100',
                                                            displayMedium ===
                                                                'Urdu' &&
                                                                'text-right',
                                                        )}
                                                    >
                                                        <RichTextLabel
                                                            value={manualQuestionDisplayHtmlForMedium(
                                                                question,
                                                                displayMedium,
                                                            )}
                                                        />
                                                    </span>
                                                    <ManualPickerSubjectiveDescription
                                                        question={question}
                                                        medium={displayMedium}
                                                    />
                                                    <ManualPickerObjectiveOptions
                                                        question={question}
                                                        medium={displayMedium}
                                                    />
                                                </span>
                                                {isBilingual && (
                                                    <span
                                                        dir="rtl"
                                                        className="min-w-0 text-right md:border-l md:border-slate-200 md:pl-3 dark:md:border-slate-700"
                                                    >
                                                        <span className="block text-[13px] leading-6 font-medium text-slate-800 dark:text-slate-100">
                                                            <RichTextLabel
                                                                value={manualQuestionDisplayHtmlForMedium(
                                                                    question,
                                                                    'Urdu',
                                                                )}
                                                            />
                                                        </span>
                                                        <ManualPickerSubjectiveDescription
                                                            question={question}
                                                            medium="Urdu"
                                                        />
                                                        <ManualPickerObjectiveOptions
                                                            question={question}
                                                            medium="Urdu"
                                                        />
                                                    </span>
                                                )}
                                            </span>
                                            <span className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                                                    <RichTextLabel
                                                        value={manualQuestionChapterLabel(
                                                            question,
                                                        )}
                                                    />
                                                </span>
                                                {question.topic && (
                                                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                                                        <RichTextLabel
                                                            value={
                                                                question.topic
                                                                    .name
                                                            }
                                                        />
                                                    </span>
                                                )}
                                                <span
                                                    className={cn(
                                                        'rounded-md px-1.5 py-0.5',
                                                        questionSourceBadgeClass(
                                                            question.source ??
                                                                question.sourceLabel,
                                                        ),
                                                    )}
                                                >
                                                    <RichTextLabel
                                                        value={questionSourceItemLabel(
                                                            question.source,
                                                            question.sourceLabel,
                                                        )}
                                                    />
                                                </span>
                                                {selectedElsewhere && (
                                                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                                                        Used elsewhere
                                                    </span>
                                                )}
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <footer className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900">
                    <p
                        aria-live="polite"
                        className="text-xs font-medium text-slate-500 dark:text-slate-400"
                    >
                        {isActiveRowComplete
                            ? 'Selection complete'
                            : `${activeRow.target - activeSelectedCount} more required`}
                    </p>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none active:bg-brand-800 dark:bg-brand-500 dark:hover:bg-brand-400"
                    >
                        Done
                    </button>
                </footer>
            </section>
        </div>
    );
}
type AddSectionTab = 'show' | 'picked' | 'chapters';

function AddPaperSectionModal({
    medium,
    questionTypes,
    pairings,
    multipartConfig,
    chapters,
    sourceOptions,
    initialChapterIds,
    initialTopicIds,
    initialSources,
    usedQuestionIds,
    onSearchQuestions,
    onClose,
    onSubmit,
}: {
    medium: ContentMedium;
    questionTypes: QuestionSelectionSection[];
    pairings: QuestionTypePairing[];
    multipartConfig: MultipartConfig | null;
    chapters: Chapter[];
    sourceOptions: SourceOption[];
    initialChapterIds: number[];
    initialTopicIds: number[];
    initialSources: string[];
    usedQuestionIds: Set<number>;
    onSearchQuestions: (
        questionTypeId: number,
        filters: PaperQuestionPoolFilters,
    ) => Promise<ManualQuestion[]>;
    onClose: () => void;
    onSubmit: (values: AddPaperSectionValues) => Promise<void>;
}) {
    const [sectionKind, setSectionKind] =
        useState<AddPaperSectionKind>('standard');
    const [questionTypeId, setQuestionTypeId] = useState('');
    const [selectedSources, setSelectedSources] = useState<Set<string>>(
        () => new Set(initialSources),
    );
    const [totalQuestions, setTotalQuestions] = useState('');
    const [requiredQuestions, setRequiredQuestions] = useState('');
    const [marksEach, setMarksEach] = useState('');
    const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>(
        [],
    );
    const [resultQuestions, setResultQuestions] = useState<ManualQuestion[]>(
        [],
    );
    const [activeTab, setActiveTab] = useState<AddSectionTab>('show');
    const [hasSearched, setHasSearched] = useState(false);
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [questionLoadError, setQuestionLoadError] = useState<string | null>(
        null,
    );
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [localChapterIds, setLocalChapterIds] = useState<Set<number>>(
        () => new Set(initialChapterIds),
    );
    const [localTopicIds, setLocalTopicIds] = useState<Set<number>>(
        () => new Set(initialTopicIds),
    );
    const standardQuestionTypes = useMemo(() => {
        const multipartTypeIds = new Set(
            multipartConfig?.partTypes.map((type) => type.id) ?? [],
        );

        return questionTypes.filter(
            (type) => !multipartTypeIds.has(type.questionTypeId),
        );
    }, [multipartConfig, questionTypes]);
    const typeOptions = useMemo<ComboboxOptionItem[]>(
        () =>
            standardQuestionTypes.map((type) => ({
                id: type.questionTypeId,
                label: type.title,
                searchLabel: plainQuestionText(type.title),
                displayLabel: (
                    <QuestionContent as="span" inline value={type.title} />
                ),
                hint: type.category,
            })),
        [standardQuestionTypes],
    );
    const availableSources = sourceOptions.length
        ? sourceOptions
        : fallbackSourceOptions;
    const selectedTypeOption = useMemo(
        () =>
            typeOptions.find(
                (option) => String(option.id) === questionTypeId,
            ) ?? null,
        [questionTypeId, typeOptions],
    );
    const selectedType = useMemo(
        () =>
            standardQuestionTypes.find(
                (type) => type.questionTypeId === toNumber(questionTypeId),
            ) ?? null,
        [questionTypeId, standardQuestionTypes],
    );
    const selectedSourceValues = availableSources
        .filter((source) => selectedSources.has(source.value))
        .map((source) => source.value);
    const modalChapterIds = useMemo(
        () =>
            chapters
                .filter((chapter) =>
                    chapter.topics.length === 0
                        ? localChapterIds.has(chapter.id)
                        : chapter.topics.some((topic) =>
                              localTopicIds.has(topic.id),
                          ),
                )
                .map((chapter) => chapter.id),
        [chapters, localChapterIds, localTopicIds],
    );
    const modalTopicIds = useMemo(
        () =>
            chapters.flatMap((chapter) =>
                chapter.topics
                    .filter((topic) => localTopicIds.has(topic.id))
                    .map((topic) => topic.id),
            ),
        [chapters, localTopicIds],
    );
    const filterSignature = `${questionTypeId}|${selectedSourceValues.join(',')}|${modalChapterIds.join(',')}|${modalTopicIds.join(',')}`;
    const unusedQuestions = useMemo(
        () =>
            resultQuestions.filter(
                (question) => !usedQuestionIds.has(question.id),
            ),
        [resultQuestions, usedQuestionIds],
    );
    const filteredQuestions = unusedQuestions;
    const selectedQuestions = useMemo(
        () =>
            selectedQuestionIds
                .map((id) =>
                    resultQuestions.find((question) => question.id === id),
                )
                .filter((question): question is ManualQuestion =>
                    Boolean(question),
                ),
        [resultQuestions, selectedQuestionIds],
    );
    const questionsByChapter = useMemo(() => {
        const groups = new Map<string, ManualQuestion[]>();

        filteredQuestions.forEach((question) => {
            const label = manualQuestionChapterLabel(question);
            groups.set(label, [...(groups.get(label) ?? []), question]);
        });

        return [...groups.entries()];
    }, [filteredQuestions]);
    const availableQuestionLimit = hasSearched
        ? filteredQuestions.length
        : (selectedType?.availableCount ?? 0);
    const totalNumber = toNumber(totalQuestions);
    const requiredNumber = toNumber(requiredQuestions);
    const marksNumber = toNumber(marksEach);
    const canSearch =
        selectedType !== null &&
        selectedSourceValues.length > 0 &&
        modalChapterIds.length > 0 &&
        !loadingQuestions;
    const canSubmit =
        selectedType !== null &&
        totalNumber > 0 &&
        requiredNumber > 0 &&
        marksNumber > 0 &&
        availableQuestionLimit > 0 &&
        totalNumber <= availableQuestionLimit &&
        selectedQuestions.length === totalNumber &&
        !submitting;

    useEffect(() => {
        function closeOnEscape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose();
            }
        }

        window.addEventListener('keydown', closeOnEscape);

        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);

    useEffect(() => {
        setHasSearched(false);
        setResultQuestions([]);
        setSelectedQuestionIds([]);
        setQuestionLoadError(null);
        setSubmitError(null);
    }, [filterSignature]);

    useEffect(() => {
        setSelectedQuestionIds((current) => current.slice(0, totalNumber));
        setRequiredQuestions((current) =>
            boundedQuestionCount(current, Math.max(0, totalNumber)),
        );
    }, [totalNumber]);

    useEffect(() => {
        setTotalQuestions((current) =>
            boundedQuestionCount(current, availableQuestionLimit),
        );
        setSelectedQuestionIds((current) =>
            current.slice(0, availableQuestionLimit),
        );
    }, [availableQuestionLimit]);

    function boundedQuestionCount(value: string, maximum: number): string {
        const digits = onlyDigits(value);

        if (digits === '' || maximum <= 0) {
            return '';
        }

        return String(Math.min(Math.max(1, Number(digits)), maximum));
    }

    function updateTotalQuestions(value: string) {
        const nextTotal = boundedQuestionCount(value, availableQuestionLimit);

        setTotalQuestions(nextTotal);
        setRequiredQuestions((current) =>
            boundedQuestionCount(current, toNumber(nextTotal)),
        );
    }

    function updateRequiredQuestions(value: string) {
        setRequiredQuestions(
            boundedQuestionCount(value, Math.max(0, totalNumber)),
        );
    }

    function toggleChapter(chapter: Chapter) {
        if (!isChapterSelectable(chapter)) {
            return;
        }

        if (chapter.topics.length === 0) {
            setLocalChapterIds((current) => {
                const next = new Set(current);

                if (next.has(chapter.id)) {
                    next.delete(chapter.id);
                } else {
                    next.add(chapter.id);
                }

                return next;
            });

            return;
        }

        const chapterTopicIds = selectableTopicIds(chapter);
        const allSelected = chapterTopicIds.every((id) =>
            localTopicIds.has(id),
        );

        setLocalTopicIds((current) => {
            const next = new Set(current);

            chapterTopicIds.forEach((id) => {
                if (allSelected) {
                    next.delete(id);
                } else {
                    next.add(id);
                }
            });

            return next;
        });
    }

    function toggleTopic(topicId: number) {
        setLocalTopicIds((current) => {
            const next = new Set(current);

            if (next.has(topicId)) {
                next.delete(topicId);
            } else {
                next.add(topicId);
            }

            return next;
        });
    }

    function toggleQuestion(questionId: number) {
        setSelectedQuestionIds((current) => {
            if (current.includes(questionId)) {
                return current.filter((id) => id !== questionId);
            }

            if (current.length >= totalNumber) {
                return current;
            }

            return [...current, questionId];
        });
    }

    async function searchQuestions() {
        if (!selectedType || !canSearch) {
            return [] as ManualQuestion[];
        }

        setLoadingQuestions(true);
        setQuestionLoadError(null);
        setSubmitError(null);

        try {
            const questions = await onSearchQuestions(
                selectedType.questionTypeId,
                {
                    chapterIds: modalChapterIds,
                    topicIds: modalTopicIds,
                    sources: selectedSourceValues,
                },
            );

            setResultQuestions(questions);
            setHasSearched(true);
            setActiveTab('show');

            return questions;
        } catch (error) {
            setQuestionLoadError(
                error instanceof Error
                    ? error.message
                    : 'Unable to load questions.',
            );
            setResultQuestions([]);
            setHasSearched(true);

            return [];
        } finally {
            setLoadingQuestions(false);
        }
    }

    async function selectRandomQuestions() {
        const questions = hasSearched
            ? filteredQuestions
            : await searchQuestions();
        const candidates = questions.filter(
            (question) => !usedQuestionIds.has(question.id),
        );
        const targetCount = Math.min(totalNumber, candidates.length);

        if (targetCount <= 0) {
            setSubmitError(
                'No matching unused questions are available for these filters.',
            );

            return;
        }

        const picked = pickBalancedQuestions(candidates, targetCount);

        setTotalQuestions(String(targetCount));
        setRequiredQuestions((current) =>
            boundedQuestionCount(current, targetCount),
        );
        setSelectedQuestionIds(picked.map((question) => question.id));
        setActiveTab('picked');
        setSubmitError(null);
    }

    async function handleSubmit() {
        if (!selectedType || !canSubmit) {
            return;
        }

        setSubmitting(true);
        setSubmitError(null);

        try {
            await onSubmit({
                kind: 'standard',
                questionTypeId: selectedType.questionTypeId,
                requiredQuestions: requiredNumber,
                totalQuestions: totalNumber,
                marksEach: marksNumber,
                selectedQuestions,
                poolQuestions: resultQuestions,
            });
        } catch (error) {
            setSubmitError(
                error instanceof Error
                    ? error.message
                    : 'Unable to add section.',
            );
        } finally {
            setSubmitting(false);
        }
    }

    if (sectionKind === 'multipart' && multipartConfig) {
        return (
            <AddMultipartPaperSectionModal
                medium={medium}
                onKindChange={setSectionKind}
                questionTypes={questionTypes}
                pairings={pairings}
                multipartConfig={multipartConfig}
                sourceOptions={sourceOptions}
                initialChapterIds={initialChapterIds}
                initialTopicIds={initialTopicIds}
                initialSources={initialSources}
                usedQuestionIds={usedQuestionIds}
                onSearchQuestions={onSearchQuestions}
                onClose={onClose}
                onSubmit={onSubmit}
            />
        );
    }

    if (sectionKind === 'or') {
        return (
            <AddOrPaperSectionModal
                medium={medium}
                onKindChange={setSectionKind}
                questionTypes={standardQuestionTypes}
                pairings={pairings}
                hasMultipart={
                    multipartConfig !== null &&
                    multipartConfig.maxParts >= 2 &&
                    multipartConfig.partTypes.length > 0
                }
                sourceOptions={sourceOptions}
                initialChapterIds={initialChapterIds}
                initialTopicIds={initialTopicIds}
                initialSources={initialSources}
                usedQuestionIds={usedQuestionIds}
                onSearchQuestions={onSearchQuestions}
                onClose={onClose}
                onSubmit={onSubmit}
            />
        );
    }

    return (
        <div
            role="presentation"
            onMouseDown={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3"
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-paper-section-title"
                onMouseDown={(event) => event.stopPropagation()}
                className="flex h-[min(46rem,calc(100vh-1.5rem))] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
                <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h2
                                id="add-paper-section-title"
                                className="text-base font-semibold text-slate-900 dark:text-slate-100"
                            >
                                Add section
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close add section"
                            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                            <XIcon className="size-4" />
                        </button>
                    </div>

                    <AddPaperSectionKindTabs
                        value={sectionKind}
                        onChange={setSectionKind}
                        hasOrGroups={pairings.some(
                            (pairing) =>
                                pairing.questionTypeIds.length >= 2 &&
                                pairing.questionTypeIds.every(
                                    (questionTypeId) =>
                                        standardQuestionTypes.some(
                                            (section) =>
                                                section.questionTypeId ===
                                                questionTypeId,
                                        ),
                                ),
                        )}
                        hasMultipart={
                            multipartConfig !== null &&
                            multipartConfig.maxParts >= 2 &&
                            multipartConfig.partTypes.length > 0
                        }
                    />

                    <div className="mt-4 grid gap-3 xl:grid-cols-[1.55fr_1.25fr_.75fr_.75fr_.75fr_auto]">
                        <FloatingCombobox
                            label="Type"
                            leadingIcon={FileTextIcon}
                            options={typeOptions}
                            value={selectedTypeOption}
                            onChange={(option) =>
                                setQuestionTypeId(
                                    option ? String(option.id) : '',
                                )
                            }
                            disabled={standardQuestionTypes.length === 0}
                            disabledHint="No question types available"
                        />

                        <SourceMultiSelect
                            options={availableSources}
                            selectedValues={selectedSources}
                            onChange={setSelectedSources}
                        />

                        <FloatingField label="Choice">
                            <input
                                autoComplete="off"
                                type="number"
                                min={1}
                                max={availableQuestionLimit || undefined}
                                value={totalQuestions}
                                onChange={(event) =>
                                    updateTotalQuestions(event.target.value)
                                }
                                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 transition-colors outline-none hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-brand-400 dark:focus:ring-brand-400/15"
                            />
                        </FloatingField>

                        <FloatingField label="Required">
                            <input
                                autoComplete="off"
                                type="number"
                                min={1}
                                max={totalNumber || undefined}
                                value={requiredQuestions}
                                onChange={(event) =>
                                    updateRequiredQuestions(event.target.value)
                                }
                                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 transition-colors outline-none hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-brand-400 dark:focus:ring-brand-400/15"
                            />
                        </FloatingField>

                        <FloatingField label="Marks">
                            <input
                                autoComplete="off"
                                type="text"
                                inputMode="decimal"
                                value={marksEach}
                                onChange={(event) =>
                                    setMarksEach(
                                        decimalMarks(event.target.value),
                                    )
                                }
                                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 transition-colors outline-none hover:border-slate-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-brand-400 dark:focus:ring-brand-400/15"
                            />
                        </FloatingField>

                        <button
                            type="button"
                            disabled={!canSearch}
                            onClick={searchQuestions}
                            className={cn(
                                'inline-flex h-12 cursor-pointer items-center justify-center gap-2 self-end rounded-xl px-5 text-sm font-semibold transition-colors',
                                canSearch
                                    ? 'bg-brand-600 text-white hover:bg-brand-700 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-400'
                                    : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
                            )}
                        >
                            {loadingQuestions ? (
                                <Loader2Icon className="size-4 animate-spin" />
                            ) : (
                                <SearchIcon className="size-4" />
                            )}
                            Search
                        </button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <AddSectionTabButton
                            active={activeTab === 'show'}
                            onClick={() => setActiveTab('show')}
                        >
                            Show {hasSearched ? filteredQuestions.length : 0}
                        </AddSectionTabButton>
                        <AddSectionTabButton
                            active={activeTab === 'picked'}
                            onClick={() => setActiveTab('picked')}
                        >
                            Picked Q.{selectedQuestionIds.length}
                        </AddSectionTabButton>
                        <AddSectionTabButton
                            active={activeTab === 'chapters'}
                            onClick={() => setActiveTab('chapters')}
                        >
                            Chapters &amp; topics
                        </AddSectionTabButton>
                        <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 dark:bg-brand-500/10 dark:text-brand-200">
                            Marks ({requiredNumber}=
                            {requiredNumber * marksNumber})
                        </span>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-4 dark:bg-slate-950/30">
                    {activeTab === 'show' && (
                        <QuestionResultPanel
                            hasSearched={hasSearched}
                            loading={loadingQuestions}
                            error={questionLoadError}
                            groups={questionsByChapter}
                            selectedQuestionIds={selectedQuestionIds}
                            selectedLimit={totalNumber}
                            onToggleQuestion={toggleQuestion}
                        />
                    )}

                    {activeTab === 'picked' && (
                        <QuestionPickedPanel
                            questions={selectedQuestions}
                            selectedLimit={totalNumber}
                            onToggleQuestion={toggleQuestion}
                        />
                    )}

                    {activeTab === 'chapters' && (
                        <ChapterTopicFilterPanel
                            chapters={chapters}
                            medium={medium}
                            localChapterIds={localChapterIds}
                            localTopicIds={localTopicIds}
                            onToggleChapter={toggleChapter}
                            onToggleTopic={toggleTopic}
                        />
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-sm font-medium text-red-600 dark:text-red-300">
                        {submitError}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                            Close
                        </button>
                        <button
                            type="button"
                            disabled={!canSearch || totalNumber <= 0}
                            onClick={selectRandomQuestions}
                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
                        >
                            <SparklesIcon className="size-4" />
                            Select randomly
                        </button>
                        <button
                            type="button"
                            disabled={!canSubmit}
                            onClick={handleSubmit}
                            className={cn(
                                'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
                                canSubmit
                                    ? 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-400'
                                    : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
                            )}
                        >
                            {submitting && (
                                <Loader2Icon className="size-4 animate-spin" />
                            )}
                            Add to paper
                        </button>
                    </div>
                </div>
            </section>
        </div>
    );
}

function AddMultipartPaperSectionModal({
    medium,
    onKindChange,
    questionTypes,
    pairings,
    multipartConfig,
    sourceOptions,
    initialChapterIds,
    initialTopicIds,
    initialSources,
    usedQuestionIds,
    onSearchQuestions,
    onClose,
    onSubmit,
}: {
    medium: ContentMedium;
    onKindChange: (kind: AddPaperSectionKind) => void;
    questionTypes: QuestionSelectionSection[];
    pairings: QuestionTypePairing[];
    multipartConfig: MultipartConfig;
    sourceOptions: SourceOption[];
    initialChapterIds: number[];
    initialTopicIds: number[];
    initialSources: string[];
    usedQuestionIds: Set<number>;
    onSearchQuestions: (
        questionTypeId: number,
        filters: PaperQuestionPoolFilters,
    ) => Promise<ManualQuestion[]>;
    onClose: () => void;
    onSubmit: (values: AddPaperSectionValues) => Promise<void>;
}) {
    const availableSources = sourceOptions.length
        ? sourceOptions
        : fallbackSourceOptions;
    const cardSequence = useRef(1);
    const [selectedSources, setSelectedSources] = useState<Set<string>>(
        () => new Set(initialSources),
    );
    const [selections, setSelections] = useState<MultipartSelectionState[]>(
        () => [
            currentMultipartSelection(
                undefined,
                multipartConfig,
                'add_multipart_1',
            ),
        ],
    );
    const [choiceCount, setChoiceCount] = useState<number | null>(null);
    const [manualTarget, setManualTarget] = useState<{
        selectionId: string;
        rowId: string;
    } | null>(null);
    const [questionPools, setQuestionPools] = useState<
        Record<string, ManualQuestion[]>
    >({});
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [questionLoadError, setQuestionLoadError] = useState<string | null>(
        null,
    );
    const [manualSearch, setManualSearch] = useState('');
    const [showSelectedOnly, setShowSelectedOnly] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const selectedSourceValues = availableSources
        .filter((source) => selectedSources.has(source.value))
        .map((source) => source.value);
    const validPairingCount = pairings.filter(
        (pairing) =>
            pairing.questionTypeIds.length >= 2 &&
            pairing.questionTypeIds.every((questionTypeId) =>
                questionTypes.some(
                    (section) => section.questionTypeId === questionTypeId,
                ),
            ),
    ).length;
    const configuredSelections = selections.filter(multipartSelectionHasInput);
    const hasIncompleteCard = configuredSelections.some(
        (selection) =>
            selection.rows.length < 1 ||
            selection.rows.some(
                (row) =>
                    row.questionTypeId === null ||
                    toNumber(row.marksPerQuestion) <= 0,
            ),
    );
    const hasIncompleteManualSelection = configuredSelections.some(
        (selection) =>
            selection.selectionMode === 'manual' &&
            selection.rows.some((row) => row.selectedQuestionIds.length !== 1),
    );
    const configuredMarks = configuredSelections.map((selection) =>
        selection.rows.reduce(
            (total, row) => total + toNumber(row.marksPerQuestion),
            0,
        ),
    );
    const hasChoiceMarksMismatch =
        typeof choiceCount === 'number' &&
        choiceCount < configuredSelections.length &&
        configuredMarks.some((marks) => marks !== configuredMarks[0]);
    const canSubmit =
        configuredSelections.length > 0 &&
        selectedSourceValues.length > 0 &&
        initialChapterIds.length > 0 &&
        !hasIncompleteCard &&
        !hasIncompleteManualSelection &&
        !hasChoiceMarksMismatch &&
        !submitting;
    const manualSelection = manualTarget
        ? selections.find(
              (selection) => selection.id === manualTarget.selectionId,
          )
        : undefined;
    const manualRow = manualTarget
        ? manualSelection?.rows.find((row) => row.id === manualTarget.rowId)
        : undefined;
    const manualType = multipartConfig.partTypes.find(
        (type) => type.id === manualRow?.questionTypeId,
    );
    const manualTargetKey = manualTarget
        ? `${manualTarget.selectionId}_${manualTarget.rowId}`
        : '';
    const activePool = useMemo(
        () => questionPools[manualTargetKey] ?? [],
        [manualTargetKey, questionPools],
    );
    const allSelectedQuestionIds = useMemo(
        () =>
            new Set([
                ...usedQuestionIds,
                ...selections.flatMap((selection) =>
                    selection.rows.flatMap((row) => row.selectedQuestionIds),
                ),
            ]),
        [selections, usedQuestionIds],
    );
    const activeSelectedQuestionIds = useMemo(
        () => new Set(manualRow?.selectedQuestionIds ?? []),
        [manualRow?.selectedQuestionIds],
    );
    const filteredManualQuestions = useMemo(() => {
        const search = manualSearch.trim().toLowerCase();
        const chapterNumbers = parseChapterNumbers(manualRow?.chapterNumbers);

        return activePool.filter((question) => {
            if (!questionMatchesChapterNumbers(question, chapterNumbers)) {
                return false;
            }

            if (
                showSelectedOnly &&
                !activeSelectedQuestionIds.has(question.id)
            ) {
                return false;
            }

            if (search === '') {
                return true;
            }

            return [
                question.summaryText,
                question.summaryTextEn,
                question.summaryTextUr,
                question.chapter.name,
                question.topic?.name,
                question.sourceLabel,
                question.source,
            ].some((value) =>
                plainQuestionText(value ?? '')
                    .toLowerCase()
                    .includes(search),
            );
        });
    }, [
        activePool,
        activeSelectedQuestionIds,
        manualRow?.chapterNumbers,
        manualSearch,
        showSelectedOnly,
    ]);
    const activeManualPickerRow = useMemo<ManualPickerRow | null>(() => {
        if (!manualTarget || !manualSelection || !manualRow || !manualType) {
            return null;
        }

        const cardIndex = selections.findIndex(
            (selection) => selection.id === manualSelection.id,
        );
        const partIndex = manualSelection.rows.findIndex(
            (row) => row.id === manualRow.id,
        );
        const section: QuestionSelectionSection = {
            id: `add_${manualSelection.id}`,
            questionTypeId: manualType.id,
            category: 'Subjective Questions',
            title: manualType.name,
            titleEnglish: manualType.name,
            titleUrdu: manualType.nameUrdu,
            questionTextRtl: manualType.questionTextRtl,
            availableCount: activePool.length,
            columnPerRow: 1,
            rows: [manualRow],
        };

        return {
            multipartSelectionId: manualSelection.id,
            chapterNumbers: manualRow.chapterNumbers,
            section,
            row: manualRow,
            target: 1,
            side: 'primary',
            questionTypeId: manualType.id,
            selectedQuestionIds: manualRow.selectedQuestionIds,
            title: `Multipart ${cardIndex + 1}, Part ${String.fromCharCode(65 + partIndex)}: ${plainQuestionText(manualType.name)}`,
        };
    }, [
        activePool.length,
        manualRow,
        manualSelection,
        manualTarget,
        manualType,
        selections,
    ]);

    function updateSelection(
        selectionId: string,
        nextSelection: MultipartSelectionState,
    ) {
        setSelections((current) =>
            current.map((selection) =>
                selection.id === selectionId ? nextSelection : selection,
            ),
        );
        setSubmitError(null);
    }

    function addCard() {
        cardSequence.current += 1;
        const selectionId = `add_multipart_${Date.now()}_${cardSequence.current}`;

        setSelections((current) => [
            ...current,
            currentMultipartSelection(undefined, multipartConfig, selectionId),
        ]);
        setSubmitError(null);
    }

    function deleteCard(selectionId: string) {
        if (selections.length <= 1) {
            return;
        }

        setSelections((current) =>
            current.length > 1
                ? current.filter((selection) => selection.id !== selectionId)
                : current,
        );
        setChoiceCount((current) =>
            current === null ? null : Math.min(current, selections.length - 1),
        );

        if (manualTarget?.selectionId === selectionId) {
            setManualTarget(null);
        }

        setSubmitError(null);
    }

    function changeSources(nextSources: Set<string>) {
        setSelectedSources(nextSources);
        setSelections((current) =>
            current.map((selection) => ({
                ...selection,
                rows: selection.rows.map((row) => ({
                    ...row,
                    selectedQuestionIds: [],
                })),
            })),
        );
        setQuestionPools({});
        closeManualPicker();
        setSubmitError(null);
    }

    function changeAutoPick(selectionId: string, enabled: boolean) {
        setSelections((current) =>
            current.map((selection) =>
                selection.id === selectionId
                    ? {
                          ...selection,
                          selectionMode: enabled ? 'automatic' : 'manual',
                      }
                    : selection,
            ),
        );

        if (enabled && manualTarget?.selectionId === selectionId) {
            closeManualPicker();
        }
    }

    async function openManualPicker(selectionId: string, rowId: string) {
        const selection = selections.find(
            (candidate) => candidate.id === selectionId,
        );
        const row = selection?.rows.find((candidate) => candidate.id === rowId);

        if (!selection || row?.questionTypeId === null || !row) {
            return;
        }

        const targetKey = `${selectionId}_${rowId}`;
        setManualTarget({ selectionId, rowId });
        setManualSearch('');
        setShowSelectedOnly(false);
        setLoadingQuestions(true);
        setQuestionLoadError(null);

        try {
            const questions = await onSearchQuestions(row.questionTypeId, {
                chapterIds: initialChapterIds,
                topicIds: initialTopicIds,
                sources: selectedSourceValues,
            });
            setQuestionPools((current) => ({
                ...current,
                [targetKey]: questions,
            }));
        } catch (error) {
            setQuestionLoadError(
                error instanceof Error
                    ? error.message
                    : 'Unable to load questions.',
            );
        } finally {
            setLoadingQuestions(false);
        }
    }

    function closeManualPicker() {
        setManualTarget(null);
        setManualSearch('');
        setShowSelectedOnly(false);
        setQuestionLoadError(null);
    }

    function toggleManualQuestion(questionId: number) {
        if (!manualTarget || !manualRow) {
            return;
        }

        const alreadySelected =
            manualRow.selectedQuestionIds.includes(questionId);

        if (!alreadySelected && allSelectedQuestionIds.has(questionId)) {
            return;
        }

        setSelections((current) =>
            current.map((selection) =>
                selection.id !== manualTarget.selectionId
                    ? selection
                    : {
                          ...selection,
                          rows: selection.rows.map((row) =>
                              row.id === manualTarget.rowId
                                  ? {
                                        ...row,
                                        selectedQuestionIds: alreadySelected
                                            ? []
                                            : [questionId],
                                    }
                                  : row,
                          ),
                      },
            ),
        );
        setSubmitError(null);
    }

    async function handleSubmit() {
        if (!canSubmit) {
            return;
        }

        setSubmitting(true);
        setSubmitError(null);

        try {
            const reserved = new Set(usedQuestionIds);
            const balanceState = createBalancedQuestionSelectionState();
            const nextPools = { ...questionPools };
            const cards: AddPaperMultipartCardValues[] = [];

            for (const selection of configuredSelections) {
                const parts: AddPaperMultipartPartValues[] = [];

                for (const [partIndex, row] of selection.rows.entries()) {
                    if (row.questionTypeId === null) {
                        throw new Error(
                            `Select a question type for part ${String.fromCharCode(65 + partIndex)}.`,
                        );
                    }

                    const targetKey = `${selection.id}_${row.id}`;
                    let pool = nextPools[targetKey] ?? [];

                    if (selection.selectionMode === 'automatic') {
                        pool = await onSearchQuestions(row.questionTypeId, {
                            chapterIds: initialChapterIds,
                            topicIds: initialTopicIds,
                            sources: selectedSourceValues,
                        });
                        nextPools[targetKey] = pool;
                    }

                    const chapterNumbers = parseChapterNumbers(
                        row.chapterNumbers,
                    );
                    const available = pool.filter(
                        (question) =>
                            questionMatchesChapterNumbers(
                                question,
                                chapterNumbers,
                            ) && !reserved.has(question.id),
                    );
                    const selectedQuestion =
                        selection.selectionMode === 'manual'
                            ? pool.find(
                                  (question) =>
                                      question.id ===
                                          row.selectedQuestionIds[0] &&
                                      questionMatchesChapterNumbers(
                                          question,
                                          chapterNumbers,
                                      ) &&
                                      !reserved.has(question.id),
                              )
                            : pickBalancedQuestions(
                                  available,
                                  1,
                                  balanceState,
                              )[0];

                    if (!selectedQuestion) {
                        throw new Error(
                            `No unused question is available for multipart ${cards.length + 1}, part ${String.fromCharCode(65 + partIndex)}.`,
                        );
                    }

                    reserved.add(selectedQuestion.id);

                    if (selection.selectionMode === 'manual') {
                        recordBalancedQuestion(balanceState, selectedQuestion);
                    }

                    parts.push({
                        questionTypeId: row.questionTypeId,
                        marksEach: toNumber(row.marksPerQuestion),
                        selectedQuestion,
                        poolQuestions: pool,
                    });
                }

                cards.push({ parts });
            }

            setQuestionPools(nextPools);
            await onSubmit({
                kind: 'multipart',
                choiceCount:
                    typeof choiceCount === 'number'
                        ? Math.min(choiceCount, cards.length)
                        : null,
                cards,
            });
        } catch (error) {
            setSubmitError(
                error instanceof Error
                    ? error.message
                    : 'Unable to add multipart questions.',
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div
            role="presentation"
            onMouseDown={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3"
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-multipart-paper-section-title"
                onMouseDown={(event) => event.stopPropagation()}
                className="flex h-[min(46rem,calc(100vh-1.5rem))] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
                <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h2
                            id="add-multipart-paper-section-title"
                            className="text-base font-semibold text-slate-900 dark:text-slate-100"
                        >
                            Add section
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close add section"
                            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                            <XIcon className="size-4" />
                        </button>
                    </div>

                    <AddPaperSectionKindTabs
                        value="multipart"
                        onChange={onKindChange}
                        hasOrGroups={validPairingCount > 0}
                        hasMultipart
                    />

                    <div className="mt-4">
                        <SourceMultiSelect
                            options={availableSources}
                            selectedValues={selectedSources}
                            onChange={changeSources}
                        />
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-4 dark:bg-slate-950/30">
                    <div className="space-y-3">
                        <CategoryDivider
                            title="Multipart questions"
                            action={
                                <div className="flex items-center gap-2">
                                    <MultipartChoiceControl
                                        value={choiceCount}
                                        count={selections.length}
                                        onChange={(value) =>
                                            setChoiceCount(
                                                value === ''
                                                    ? null
                                                    : Math.max(
                                                          1,
                                                          Number(value),
                                                      ),
                                            )
                                        }
                                    />
                                    <button
                                        type="button"
                                        onClick={addCard}
                                        aria-label="Add another multipart card"
                                        title="Add another multipart card"
                                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-brand-200 bg-white text-brand-700 transition-colors hover:bg-brand-50 dark:border-brand-500/30 dark:bg-slate-900 dark:text-brand-200 dark:hover:bg-brand-500/10"
                                    >
                                        <PlusIcon className="size-3.5" />
                                    </button>
                                </div>
                            }
                        />

                        {hasChoiceMarksMismatch && (
                            <p className="text-xs text-rose-600 dark:text-rose-400">
                                Multipart questions must have the same total
                                marks when a choice is selected.
                            </p>
                        )}

                        {selections.map((selection, index) => (
                            <MultipartSelectionCard
                                key={selection.id}
                                title={`Multipart question ${index + 1}`}
                                medium={medium}
                                config={multipartConfig}
                                value={selection}
                                canDeleteCard={selections.length > 1}
                                onDeleteCard={() => deleteCard(selection.id)}
                                onChange={(nextSelection) =>
                                    updateSelection(selection.id, nextSelection)
                                }
                                onAutoPickChange={(enabled) =>
                                    changeAutoPick(selection.id, enabled)
                                }
                                onOpenManualPicker={(rowId) =>
                                    void openManualPicker(selection.id, rowId)
                                }
                            />
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-sm font-medium text-red-600 dark:text-red-300">
                        {submitError}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                            Close
                        </button>
                        <button
                            type="button"
                            disabled={!canSubmit}
                            onClick={() => void handleSubmit()}
                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:bg-brand-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                        >
                            {submitting && (
                                <Loader2Icon className="size-4 animate-spin" />
                            )}
                            Add to paper
                        </button>
                    </div>
                </div>
            </section>

            {activeManualPickerRow && (
                <ManualQuestionPickerModal
                    activeRow={activeManualPickerRow}
                    medium={medium}
                    questions={filteredManualQuestions}
                    loading={loadingQuestions}
                    error={questionLoadError}
                    search={manualSearch}
                    showSelectedOnly={showSelectedOnly}
                    selectedQuestionIds={activeSelectedQuestionIds}
                    allSelectedQuestionIds={allSelectedQuestionIds}
                    onSearchChange={setManualSearch}
                    onSelectedOnlyChange={() =>
                        setShowSelectedOnly((current) => !current)
                    }
                    onToggleQuestion={toggleManualQuestion}
                    onClose={closeManualPicker}
                />
            )}
        </div>
    );
}

function AddOrPaperSectionModal({
    medium,
    onKindChange,
    questionTypes,
    pairings,
    hasMultipart,
    sourceOptions,
    initialChapterIds,
    initialTopicIds,
    initialSources,
    usedQuestionIds,
    onSearchQuestions,
    onClose,
    onSubmit,
}: {
    medium: ContentMedium;
    onKindChange: (kind: AddPaperSectionKind) => void;
    questionTypes: QuestionSelectionSection[];
    pairings: QuestionTypePairing[];
    hasMultipart: boolean;
    sourceOptions: SourceOption[];
    initialChapterIds: number[];
    initialTopicIds: number[];
    initialSources: string[];
    usedQuestionIds: Set<number>;
    onSearchQuestions: (
        questionTypeId: number,
        filters: PaperQuestionPoolFilters,
    ) => Promise<ManualQuestion[]>;
    onClose: () => void;
    onSubmit: (values: AddPaperSectionValues) => Promise<void>;
}) {
    const availableSources = sourceOptions.length
        ? sourceOptions
        : fallbackSourceOptions;
    const validPairings = useMemo(
        () =>
            pairings.filter(
                (pairing) =>
                    pairing.questionTypeIds.length >= 2 &&
                    pairing.questionTypeIds.every((questionTypeId) =>
                        questionTypes.some(
                            (section) =>
                                section.questionTypeId === questionTypeId,
                        ),
                    ),
            ),
        [pairings, questionTypes],
    );
    const pairingOptions = useMemo<ComboboxOptionItem[]>(
        () =>
            validPairings.map((pairing) => ({
                id: pairing.id,
                label: pairing.questionTypeIds
                    .map((questionTypeId) =>
                        plainQuestionText(
                            questionTypes.find(
                                (section) =>
                                    section.questionTypeId === questionTypeId,
                            )?.title ?? 'Question type',
                        ),
                    )
                    .join(' OR '),
            })),
        [questionTypes, validPairings],
    );
    const [pairingId, setPairingId] = useState('');
    const [selectedSources, setSelectedSources] = useState<Set<string>>(
        () => new Set(initialSources),
    );
    const [totalQuestions, setTotalQuestions] = useState('');
    const [requiredQuestions, setRequiredQuestions] = useState('');
    const [marksEach, setMarksEach] = useState('');
    const [selectionMode, setSelectionMode] =
        useState<SelectionMode>('automatic');
    const [selectedQuestionIds, setSelectedQuestionIds] = useState<
        Record<string, number[]>
    >({});
    const [questionPools, setQuestionPools] = useState<
        Record<string, ManualQuestion[]>
    >({});
    const [manualTypeId, setManualTypeId] = useState<number | null>(null);
    const [manualSearch, setManualSearch] = useState('');
    const [showSelectedOnly, setShowSelectedOnly] = useState(false);
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [questionLoadError, setQuestionLoadError] = useState<string | null>(
        null,
    );
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const selectedPairing = validPairings.find(
        (pairing) => String(pairing.id) === pairingId,
    );
    const selectedPairingOption =
        pairingOptions.find((option) => String(option.id) === pairingId) ??
        null;
    const pairedSections = (selectedPairing?.questionTypeIds ?? [])
        .map((questionTypeId) =>
            questionTypes.find(
                (section) => section.questionTypeId === questionTypeId,
            ),
        )
        .filter(
            (section): section is QuestionSelectionSection =>
                section !== undefined,
        );
    const selectedSourceValues = availableSources
        .filter((source) => selectedSources.has(source.value))
        .map((source) => source.value);
    const totalNumber = toNumber(totalQuestions);
    const requiredNumber = Math.min(toNumber(requiredQuestions), totalNumber);
    const marksNumber = toNumber(marksEach);
    const availableLimit =
        pairedSections.length > 0
            ? Math.min(
                  ...pairedSections.map((section) => section.availableCount),
              )
            : 0;
    const hasScope =
        selectedSourceValues.length > 0 && initialChapterIds.length > 0;
    const manualSelectionComplete = pairedSections.every(
        (section) =>
            (selectedQuestionIds[String(section.questionTypeId)] ?? [])
                .length === totalNumber,
    );
    const canSubmit =
        !submitting &&
        selectedPairing !== undefined &&
        pairedSections.length >= 2 &&
        totalNumber > 0 &&
        totalNumber <= availableLimit &&
        requiredNumber > 0 &&
        marksNumber > 0 &&
        hasScope &&
        (selectionMode === 'automatic' || manualSelectionComplete);
    const activeSection = pairedSections.find(
        (section) => section.questionTypeId === manualTypeId,
    );
    const activePool = useMemo(
        () => (manualTypeId ? (questionPools[String(manualTypeId)] ?? []) : []),
        [manualTypeId, questionPools],
    );
    const activeSelection = useMemo(
        () =>
            new Set(
                manualTypeId
                    ? (selectedQuestionIds[String(manualTypeId)] ?? [])
                    : [],
            ),
        [manualTypeId, selectedQuestionIds],
    );
    const allSelectedIds = useMemo(
        () =>
            new Set([
                ...usedQuestionIds,
                ...Object.values(selectedQuestionIds).flat(),
            ]),
        [selectedQuestionIds, usedQuestionIds],
    );
    const filteredManualQuestions = useMemo(() => {
        const search = manualSearch.trim().toLowerCase();

        return activePool.filter((question) => {
            if (showSelectedOnly && !activeSelection.has(question.id)) {
                return false;
            }

            if (search === '') {
                return true;
            }

            return [
                question.summaryText,
                question.summaryTextEn,
                question.summaryTextUr,
                question.chapter.name,
                question.topic?.name,
                question.sourceLabel,
                question.source,
            ].some((value) =>
                plainQuestionText(value ?? '')
                    .toLowerCase()
                    .includes(search),
            );
        });
    }, [activePool, activeSelection, manualSearch, showSelectedOnly]);
    const activeManualPickerRow = useMemo<ManualPickerRow | null>(() => {
        if (!activeSection || totalNumber <= 0) {
            return null;
        }

        const optionIndex = pairedSections.findIndex(
            (section) =>
                section.questionTypeId === activeSection.questionTypeId,
        );
        const ids =
            selectedQuestionIds[String(activeSection.questionTypeId)] ?? [];
        const row: QuestionSelectionRow = {
            id: `add_or_${activeSection.questionTypeId}`,
            requiredQuestions: String(requiredNumber),
            marksPerQuestion: String(marksNumber),
            choiceQuestions: String(totalNumber),
            selectedQuestionIds: ids,
        };

        return {
            section: activeSection,
            row,
            target: totalNumber,
            side: optionIndex === 0 ? 'primary' : 'alternative',
            alternativeTypeId:
                optionIndex === 0 ? undefined : activeSection.questionTypeId,
            questionTypeId: activeSection.questionTypeId,
            selectedQuestionIds: ids,
            title: `Option ${String.fromCharCode(65 + optionIndex)}: ${plainQuestionText(activeSection.title)}`,
        };
    }, [
        activeSection,
        marksNumber,
        pairedSections,
        requiredNumber,
        selectedQuestionIds,
        totalNumber,
    ]);

    useEffect(() => {
        setSelectedQuestionIds((current) =>
            Object.fromEntries(
                Object.entries(current).map(([typeId, ids]) => [
                    typeId,
                    ids.slice(0, totalNumber),
                ]),
            ),
        );
        setRequiredQuestions((current) => {
            if (current === '' || totalNumber <= 0) {
                return '';
            }

            return String(Math.min(toNumber(current), totalNumber));
        });
    }, [totalNumber]);

    function resetSelections() {
        setSelectedQuestionIds({});
        setQuestionPools({});
        closeManualPicker();
        setSubmitError(null);
    }

    function changePairing(option: ComboboxOptionItem | null) {
        setPairingId(option ? String(option.id) : '');
        setTotalQuestions('');
        setRequiredQuestions('');
        setMarksEach('');
        resetSelections();
    }

    function changeSources(nextSources: Set<string>) {
        setSelectedSources(nextSources);
        resetSelections();
    }

    function updateTotalQuestions(value: string) {
        const digits = onlyDigits(value);
        const nextValue =
            digits === ''
                ? ''
                : String(
                      Math.min(
                          Math.max(1, Number(digits)),
                          Math.max(1, availableLimit),
                      ),
                  );

        setTotalQuestions(nextValue);
        setRequiredQuestions((current) =>
            current === ''
                ? ''
                : String(
                      Math.min(
                          Math.max(1, toNumber(current)),
                          toNumber(nextValue),
                      ),
                  ),
        );
        setSubmitError(null);
    }

    function updateRequiredQuestions(value: string) {
        const digits = onlyDigits(value);

        setRequiredQuestions(
            digits === ''
                ? ''
                : String(
                      Math.min(
                          Math.max(1, Number(digits)),
                          Math.max(1, totalNumber),
                      ),
                  ),
        );
        setSubmitError(null);
    }

    function changeSelectionMode(enabled: boolean) {
        setSelectionMode(enabled ? 'automatic' : 'manual');
        closeManualPicker();
        setSubmitError(null);
    }

    async function openManualPicker(questionTypeId: number) {
        if (totalNumber <= 0 || !hasScope) {
            setSubmitError(
                'Set the questions shown and keep at least one source selected first.',
            );

            return;
        }

        setManualTypeId(questionTypeId);
        setManualSearch('');
        setShowSelectedOnly(false);
        setLoadingQuestions(true);
        setQuestionLoadError(null);
        setSubmitError(null);

        try {
            const questions = await onSearchQuestions(questionTypeId, {
                chapterIds: initialChapterIds,
                topicIds: initialTopicIds,
                sources: selectedSourceValues,
            });
            setQuestionPools((current) => ({
                ...current,
                [String(questionTypeId)]: questions,
            }));
        } catch (error) {
            setQuestionLoadError(
                error instanceof Error
                    ? error.message
                    : 'Unable to load questions.',
            );
        } finally {
            setLoadingQuestions(false);
        }
    }

    function closeManualPicker() {
        setManualTypeId(null);
        setManualSearch('');
        setShowSelectedOnly(false);
        setQuestionLoadError(null);
    }

    function toggleManualQuestion(questionId: number) {
        if (!manualTypeId) {
            return;
        }

        const key = String(manualTypeId);
        const current = selectedQuestionIds[key] ?? [];

        if (current.includes(questionId)) {
            setSelectedQuestionIds((selections) => ({
                ...selections,
                [key]: current.filter((id) => id !== questionId),
            }));

            return;
        }

        if (current.length >= totalNumber || allSelectedIds.has(questionId)) {
            return;
        }

        setSelectedQuestionIds((selections) => ({
            ...selections,
            [key]: [...current, questionId],
        }));
        setSubmitError(null);
    }

    async function handleSubmit() {
        if (!canSubmit || !selectedPairing) {
            return;
        }

        setSubmitting(true);
        setSubmitError(null);

        try {
            const reserved = new Set(usedQuestionIds);
            const balanceState = createBalancedQuestionSelectionState();
            const members: AddPaperOrSectionValues['members'] = [];

            for (const section of pairedSections) {
                let pool = questionPools[String(section.questionTypeId)] ?? [];

                if (selectionMode === 'automatic') {
                    pool = await onSearchQuestions(section.questionTypeId, {
                        chapterIds: initialChapterIds,
                        topicIds: initialTopicIds,
                        sources: selectedSourceValues,
                    });
                }

                const manuallySelected =
                    selectedQuestionIds[String(section.questionTypeId)] ?? [];
                const selected =
                    selectionMode === 'automatic'
                        ? pickBalancedQuestions(
                              pool.filter(
                                  (question) => !reserved.has(question.id),
                              ),
                              totalNumber,
                              balanceState,
                          )
                        : manuallySelected
                              .map((id) =>
                                  pool.find((question) => question.id === id),
                              )
                              .filter(
                                  (question): question is ManualQuestion =>
                                      question !== undefined &&
                                      !reserved.has(question.id),
                              );

                if (selected.length < totalNumber) {
                    throw new Error(
                        `Not enough unused questions are available for ${plainQuestionText(section.title)}.`,
                    );
                }

                selected.forEach((question) => {
                    reserved.add(question.id);

                    if (selectionMode === 'manual') {
                        recordBalancedQuestion(balanceState, question);
                    }
                });
                members.push({
                    questionTypeId: section.questionTypeId,
                    selectedQuestions: selected,
                    poolQuestions: pool,
                });
            }

            await onSubmit({
                kind: 'or',
                pairingId: selectedPairing.id,
                totalQuestions: totalNumber,
                requiredQuestions: requiredNumber,
                marksEach: marksNumber,
                members,
            });
        } catch (error) {
            setSubmitError(
                error instanceof Error
                    ? error.message
                    : 'Unable to add this OR group.',
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div
            role="presentation"
            onMouseDown={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3"
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-or-paper-section-title"
                onMouseDown={(event) => event.stopPropagation()}
                className="flex h-[min(46rem,calc(100vh-1.5rem))] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
                <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h2
                            id="add-or-paper-section-title"
                            className="text-base font-semibold text-slate-900 dark:text-slate-100"
                        >
                            Add section
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close add section"
                            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                            <XIcon className="size-4" />
                        </button>
                    </div>

                    <AddPaperSectionKindTabs
                        value="or"
                        onChange={onKindChange}
                        hasOrGroups={validPairings.length > 0}
                        hasMultipart={hasMultipart}
                    />
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-4 dark:bg-slate-950/30">
                    <div className="space-y-4">
                        <div className="space-y-4">
                            <FloatingCombobox
                                label="OR group"
                                leadingIcon={Link2Icon}
                                options={pairingOptions}
                                value={selectedPairingOption}
                                onChange={changePairing}
                                disabled={pairingOptions.length === 0}
                                disabledHint="No OR groups available"
                            />

                            {selectedPairing && (
                                <div className="grid gap-3 lg:grid-cols-[minmax(0,1.45fr)_.7fr_.7fr_.7fr]">
                                    <SourceMultiSelect
                                        options={availableSources}
                                        selectedValues={selectedSources}
                                        onChange={changeSources}
                                    />
                                    <FloatingField label="Choice">
                                        <input
                                            autoComplete="off"
                                            type="number"
                                            min={1}
                                            max={availableLimit || undefined}
                                            value={totalQuestions}
                                            onChange={(event) =>
                                                updateTotalQuestions(
                                                    event.target.value,
                                                )
                                            }
                                            className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                        />
                                    </FloatingField>
                                    <FloatingField label="Required">
                                        <input
                                            autoComplete="off"
                                            type="number"
                                            min={1}
                                            max={totalNumber || undefined}
                                            value={requiredQuestions}
                                            onChange={(event) =>
                                                updateRequiredQuestions(
                                                    event.target.value,
                                                )
                                            }
                                            className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                        />
                                    </FloatingField>
                                    <FloatingField label="Marks each">
                                        <input
                                            autoComplete="off"
                                            type="text"
                                            inputMode="decimal"
                                            value={marksEach}
                                            onChange={(event) => {
                                                setMarksEach(
                                                    decimalMarks(
                                                        event.target.value,
                                                    ),
                                                );
                                                setSubmitError(null);
                                            }}
                                            className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                        />
                                    </FloatingField>
                                </div>
                            )}
                        </div>

                        {selectedPairing && (
                            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                            Question selection
                                        </h3>
                                        {selectionMode === 'manual' && (
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                Select the required questions
                                                separately for every option
                                                below.
                                            </p>
                                        )}
                                    </div>
                                    <AutoPickSwitch
                                        enabled={selectionMode === 'automatic'}
                                        onChange={changeSelectionMode}
                                    />
                                </div>

                                <div className="space-y-2">
                                    {pairedSections.map((section, index) => {
                                        const ids =
                                            selectedQuestionIds[
                                                String(section.questionTypeId)
                                            ] ?? [];
                                        const complete =
                                            totalNumber > 0 &&
                                            ids.length === totalNumber;

                                        return (
                                            <div
                                                key={section.questionTypeId}
                                                className="contents"
                                            >
                                                {index > 0 && (
                                                    <div className="flex items-center gap-3 py-1">
                                                        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                                                        <span className="inline-flex size-8 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                                                            OR
                                                        </span>
                                                        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                                                    </div>
                                                )}
                                                <div
                                                    className={cn(
                                                        'flex flex-col gap-3 rounded-xl border p-3 transition-colors sm:flex-row sm:items-center sm:justify-between',
                                                        complete
                                                            ? 'border-brand-200 bg-brand-50/45 dark:border-brand-500/30 dark:bg-brand-500/10'
                                                            : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40',
                                                    )}
                                                >
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-sm font-bold text-brand-700 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:text-brand-300 dark:ring-slate-700">
                                                            {String.fromCharCode(
                                                                65 + index,
                                                            )}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                                                                Option{' '}
                                                                {String.fromCharCode(
                                                                    65 + index,
                                                                )}
                                                            </p>
                                                            <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                                <QuestionContent
                                                                    as="span"
                                                                    inline
                                                                    value={
                                                                        section.title
                                                                    }
                                                                />
                                                            </h4>
                                                        </div>
                                                    </div>
                                                    {selectionMode ===
                                                    'automatic' ? (
                                                        <span className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                                                            <SparklesIcon className="size-3.5 text-brand-600 dark:text-brand-300" />
                                                            Auto pick
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={
                                                                totalNumber <=
                                                                    0 ||
                                                                !hasScope
                                                            }
                                                            onClick={() =>
                                                                void openManualPicker(
                                                                    section.questionTypeId,
                                                                )
                                                            }
                                                            className={cn(
                                                                'inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                                                                complete
                                                                    ? 'border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200'
                                                                    : 'border-slate-200 bg-white text-slate-700 hover:border-brand-200 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                                                            )}
                                                        >
                                                            {complete ? (
                                                                <CheckIcon className="size-3.5" />
                                                            ) : (
                                                                <ListChecksIcon className="size-3.5" />
                                                            )}
                                                            {complete
                                                                ? 'Selection complete'
                                                                : `Select questions (${ids.length}/${totalNumber || 0})`}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {!selectedPairing && validPairings.length > 0 && (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
                                <Link2Icon className="mx-auto mb-3 size-6 text-slate-400" />
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    Select an OR group to continue
                                </p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    Its paired question types and shared
                                    settings will appear here.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-sm font-medium text-red-600 dark:text-red-300">
                        {submitError}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                            Close
                        </button>
                        <button
                            type="button"
                            disabled={!canSubmit}
                            onClick={() => void handleSubmit()}
                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:bg-brand-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                        >
                            {submitting && (
                                <Loader2Icon className="size-4 animate-spin" />
                            )}
                            Add OR group
                        </button>
                    </div>
                </div>
            </section>

            {activeManualPickerRow && (
                <ManualQuestionPickerModal
                    activeRow={activeManualPickerRow}
                    medium={medium}
                    questions={filteredManualQuestions}
                    loading={loadingQuestions}
                    error={questionLoadError}
                    search={manualSearch}
                    showSelectedOnly={showSelectedOnly}
                    selectedQuestionIds={activeSelection}
                    allSelectedQuestionIds={allSelectedIds}
                    onSearchChange={setManualSearch}
                    onSelectedOnlyChange={() =>
                        setShowSelectedOnly((current) => !current)
                    }
                    onToggleQuestion={toggleManualQuestion}
                    onClose={closeManualPicker}
                />
            )}
        </div>
    );
}

interface AddMultipartDraftPart {
    id: string;
    questionTypeId: string;
    marksEach: string;
    selectedQuestionIds: number[];
}

// Retained temporarily for backward-compatible draft shapes; new OR and
// multipart additions use the focused modal components above.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function AddSpecialPaperSectionModal({
    kind,
    onKindChange,
    questionTypes,
    pairings,
    multipartConfig,
    chapters,
    sourceOptions,
    initialChapterIds,
    initialTopicIds,
    initialSources,
    usedQuestionIds,
    onSearchQuestions,
    onClose,
    onSubmit,
}: {
    kind: Exclude<AddPaperSectionKind, 'standard'>;
    onKindChange: (kind: AddPaperSectionKind) => void;
    questionTypes: QuestionSelectionSection[];
    pairings: QuestionTypePairing[];
    multipartConfig: MultipartConfig | null;
    chapters: Chapter[];
    sourceOptions: SourceOption[];
    initialChapterIds: number[];
    initialTopicIds: number[];
    initialSources: string[];
    usedQuestionIds: Set<number>;
    onSearchQuestions: (
        questionTypeId: number,
        filters: PaperQuestionPoolFilters,
    ) => Promise<ManualQuestion[]>;
    onClose: () => void;
    onSubmit: (values: AddPaperSectionValues) => Promise<void>;
}) {
    const availableSources = sourceOptions.length
        ? sourceOptions
        : fallbackSourceOptions;
    const [selectedSources, setSelectedSources] = useState<Set<string>>(
        () => new Set(initialSources),
    );
    const [totalQuestions, setTotalQuestions] = useState('');
    const [requiredQuestions, setRequiredQuestions] = useState('');
    const [marksEach, setMarksEach] = useState('');
    const [localChapterIds, setLocalChapterIds] = useState<Set<number>>(
        () => new Set(initialChapterIds),
    );
    const [localTopicIds, setLocalTopicIds] = useState<Set<number>>(
        () => new Set(initialTopicIds),
    );
    const validPairings = useMemo(
        () =>
            pairings.filter(
                (pairing) =>
                    pairing.questionTypeIds.length >= 2 &&
                    pairing.questionTypeIds.every((questionTypeId) =>
                        questionTypes.some(
                            (section) =>
                                section.questionTypeId === questionTypeId,
                        ),
                    ),
            ),
        [pairings, questionTypes],
    );
    const [pairingId, setPairingId] = useState('');
    const [parts, setParts] = useState<AddMultipartDraftPart[]>(() =>
        Array.from({ length: 2 }, (_, index) => ({
            id: `add_multipart_part_${index + 1}`,
            questionTypeId: '',
            marksEach: '',
            selectedQuestionIds: [],
        })),
    );
    const [activeTargetKey, setActiveTargetKey] = useState('');
    const [activeTab, setActiveTab] = useState<AddSectionTab>('show');
    const [resultQuestionsByTarget, setResultQuestionsByTarget] = useState<
        Record<string, ManualQuestion[]>
    >({});
    const [searchedTargets, setSearchedTargets] = useState<Set<string>>(
        () => new Set(),
    );
    const [orSelectedQuestionIds, setOrSelectedQuestionIds] = useState<
        Record<string, number[]>
    >({});
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [questionLoadError, setQuestionLoadError] = useState<string | null>(
        null,
    );
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const selectedSourceValues = availableSources
        .filter((source) => selectedSources.has(source.value))
        .map((source) => source.value);
    const modalChapterIds = useMemo(
        () =>
            chapters
                .filter((chapter) =>
                    chapter.topics.length === 0
                        ? localChapterIds.has(chapter.id)
                        : chapter.topics.some((topic) =>
                              localTopicIds.has(topic.id),
                          ),
                )
                .map((chapter) => chapter.id),
        [chapters, localChapterIds, localTopicIds],
    );
    const modalTopicIds = useMemo(
        () =>
            chapters.flatMap((chapter) =>
                chapter.topics
                    .filter((topic) => localTopicIds.has(topic.id))
                    .map((topic) => topic.id),
            ),
        [chapters, localTopicIds],
    );
    const selectedPairing = validPairings.find(
        (pairing) => String(pairing.id) === pairingId,
    );
    const pairedSections = (selectedPairing?.questionTypeIds ?? [])
        .map((questionTypeId) =>
            questionTypes.find(
                (section) => section.questionTypeId === questionTypeId,
            ),
        )
        .filter(
            (section): section is QuestionSelectionSection =>
                section !== undefined,
        );
    const pairingOptions = useMemo<ComboboxOptionItem[]>(
        () =>
            validPairings.map((pairing) => ({
                id: pairing.id,
                label: pairing.questionTypeIds
                    .map((questionTypeId) =>
                        plainQuestionText(
                            questionTypes.find(
                                (section) =>
                                    section.questionTypeId === questionTypeId,
                            )?.title ?? 'Question type',
                        ),
                    )
                    .join(' OR '),
            })),
        [questionTypes, validPairings],
    );
    const selectedPairingOption =
        pairingOptions.find((option) => String(option.id) === pairingId) ??
        null;
    const multipartTypeOptions = useMemo<ComboboxOptionItem[]>(
        () =>
            (multipartConfig?.partTypes ?? []).map((type) => ({
                id: type.id,
                label: type.name,
                searchLabel: plainQuestionText(type.name),
                displayLabel: (
                    <QuestionContent as="span" inline value={type.name} />
                ),
            })),
        [multipartConfig],
    );
    const totalNumber = toNumber(totalQuestions);
    const requiredNumber = Math.min(toNumber(requiredQuestions), totalNumber);
    const activePart = parts.find((part) => part.id === activeTargetKey);
    const activeOrTypeId = activeTargetKey.startsWith('or_')
        ? toNumber(activeTargetKey.slice(3))
        : 0;
    const activeQuestionTypeId =
        kind === 'or'
            ? activeOrTypeId || null
            : activePart && toNumber(activePart.questionTypeId) > 0
              ? toNumber(activePart.questionTypeId)
              : null;
    const activeSelectedQuestionIds =
        kind === 'or'
            ? (orSelectedQuestionIds[String(activeQuestionTypeId)] ?? [])
            : (activePart?.selectedQuestionIds ?? []);
    const activeTargetLimit = kind === 'or' ? totalNumber : 1;
    const resultQuestions = resultQuestionsByTarget[activeTargetKey] ?? [];
    const selectedElsewhereIds = new Set(
        kind === 'or'
            ? Object.entries(orSelectedQuestionIds)
                  .filter(([typeId]) => typeId !== String(activeQuestionTypeId))
                  .flatMap(([, ids]) => ids)
            : parts
                  .filter((part) => part.id !== activeTargetKey)
                  .flatMap((part) => part.selectedQuestionIds),
    );
    const filteredQuestions = resultQuestions.filter(
        (question) =>
            !usedQuestionIds.has(question.id) &&
            !selectedElsewhereIds.has(question.id),
    );
    const selectedQuestions = activeSelectedQuestionIds
        .map((id) => resultQuestions.find((question) => question.id === id))
        .filter(
            (question): question is ManualQuestion => question !== undefined,
        );
    const questionsByChapter = useMemo(() => {
        const groups = new Map<string, ManualQuestion[]>();

        filteredQuestions.forEach((question) => {
            const label = manualQuestionChapterLabel(question);
            groups.set(label, [...(groups.get(label) ?? []), question]);
        });

        return [...groups.entries()];
    }, [filteredQuestions]);
    const hasScope =
        selectedSourceValues.length > 0 && modalChapterIds.length > 0;
    const canSearch =
        activeQuestionTypeId !== null && hasScope && !loadingQuestions;
    const multipartReady =
        multipartConfig !== null &&
        parts.length >= 1 &&
        parts.every(
            (part) =>
                toNumber(part.questionTypeId) > 0 &&
                toNumber(part.marksEach) > 0 &&
                part.selectedQuestionIds.length === 1,
        );
    const orReady =
        selectedPairing !== undefined &&
        totalNumber > 0 &&
        requiredNumber > 0 &&
        toNumber(marksEach) > 0 &&
        pairedSections.every(
            (section) =>
                (orSelectedQuestionIds[String(section.questionTypeId)] ?? [])
                    .length === totalNumber,
        );
    const canSubmit =
        !submitting && hasScope && (kind === 'or' ? orReady : multipartReady);
    const filterSignature = `${selectedSourceValues.join(',')}|${modalChapterIds.join(',')}|${modalTopicIds.join(',')}`;

    useEffect(() => {
        function closeOnEscape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose();
            }
        }

        window.addEventListener('keydown', closeOnEscape);

        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);

    useEffect(() => {
        setResultQuestionsByTarget({});
        setSearchedTargets(new Set());
        setOrSelectedQuestionIds({});
        setParts((current) =>
            current.map((part) => ({
                ...part,
                selectedQuestionIds: [],
            })),
        );
        setQuestionLoadError(null);
        setSubmitError(null);
    }, [filterSignature]);

    useEffect(() => {
        if (kind === 'or') {
            const firstTypeId = pairedSections[0]?.questionTypeId;
            setActiveTargetKey(firstTypeId ? `or_${firstTypeId}` : '');
            setOrSelectedQuestionIds({});
            setResultQuestionsByTarget({});
            setSearchedTargets(new Set());
        } else if (!parts.some((part) => part.id === activeTargetKey)) {
            setActiveTargetKey(parts[0]?.id ?? '');
        }
        // pairedSections is intentionally represented by the selected pairing id.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kind, pairingId]);

    useEffect(() => {
        setOrSelectedQuestionIds((current) =>
            Object.fromEntries(
                Object.entries(current).map(([typeId, ids]) => [
                    typeId,
                    ids.slice(0, totalNumber),
                ]),
            ),
        );
        setRequiredQuestions((current) => {
            if (current === '' || totalNumber <= 0) {
                return '';
            }

            return String(Math.min(toNumber(current), totalNumber));
        });
    }, [totalNumber]);

    function toggleChapter(chapter: Chapter) {
        if (chapter.topics.length === 0) {
            setLocalChapterIds((current) => {
                const next = new Set(current);

                if (next.has(chapter.id)) {
                    next.delete(chapter.id);
                } else {
                    next.add(chapter.id);
                }

                return next;
            });

            return;
        }

        const topicIds = chapter.topics.map((topic) => topic.id);
        const allSelected = topicIds.every((id) => localTopicIds.has(id));

        setLocalTopicIds((current) => {
            const next = new Set(current);
            topicIds.forEach((id) =>
                allSelected ? next.delete(id) : next.add(id),
            );

            return next;
        });
    }

    function toggleTopic(topicId: number) {
        setLocalTopicIds((current) => {
            const next = new Set(current);

            if (next.has(topicId)) {
                next.delete(topicId);
            } else {
                next.add(topicId);
            }

            return next;
        });
    }

    function updatePart(id: string, patch: Partial<AddMultipartDraftPart>) {
        setParts((current) =>
            current.map((part) =>
                part.id === id ? { ...part, ...patch } : part,
            ),
        );
    }

    function addPart() {
        if (!multipartConfig || parts.length >= 10) {
            return;
        }

        const nextIndex = parts.length;
        const id = `add_multipart_part_${Date.now()}_${nextIndex + 1}`;

        setParts((current) => [
            ...current,
            {
                id,
                questionTypeId: '',
                marksEach: '',
                selectedQuestionIds: [],
            },
        ]);
        setActiveTargetKey(id);
    }

    function clearTargetResults(targetKey: string) {
        setResultQuestionsByTarget((current) => {
            const next = { ...current };
            delete next[targetKey];

            return next;
        });
        setSearchedTargets((current) => {
            const next = new Set(current);
            next.delete(targetKey);

            return next;
        });
    }

    function setTargetSelection(targetKey: string, ids: number[]) {
        if (kind === 'or') {
            const typeId = targetKey.startsWith('or_')
                ? targetKey.slice(3)
                : '';
            setOrSelectedQuestionIds((current) => ({
                ...current,
                [typeId]: ids,
            }));

            return;
        }

        setParts((current) =>
            current.map((part) =>
                part.id === targetKey
                    ? { ...part, selectedQuestionIds: ids }
                    : part,
            ),
        );
    }

    function toggleQuestion(questionId: number) {
        const current = activeSelectedQuestionIds;

        if (current.includes(questionId)) {
            setTargetSelection(
                activeTargetKey,
                current.filter((id) => id !== questionId),
            );

            return;
        }

        if (current.length < activeTargetLimit) {
            setTargetSelection(activeTargetKey, [...current, questionId]);
        }
    }

    async function searchQuestions() {
        if (!canSearch || activeQuestionTypeId === null || !activeTargetKey) {
            return [] as ManualQuestion[];
        }

        setLoadingQuestions(true);
        setQuestionLoadError(null);
        setSubmitError(null);

        try {
            const questions = await onSearchQuestions(activeQuestionTypeId, {
                chapterIds: modalChapterIds,
                topicIds: modalTopicIds,
                sources: selectedSourceValues,
            });
            setResultQuestionsByTarget((current) => ({
                ...current,
                [activeTargetKey]: questions,
            }));
            setSearchedTargets((current) =>
                new Set(current).add(activeTargetKey),
            );
            setTargetSelection(activeTargetKey, []);
            setActiveTab('show');

            return questions;
        } catch (error) {
            setQuestionLoadError(
                error instanceof Error
                    ? error.message
                    : 'Unable to load questions.',
            );

            return [];
        } finally {
            setLoadingQuestions(false);
        }
    }

    async function selectRandomQuestions() {
        if (!hasScope) {
            return;
        }

        const targets =
            kind === 'or'
                ? pairedSections.map((section) => ({
                      key: `or_${section.questionTypeId}`,
                      questionTypeId: section.questionTypeId,
                      count: totalNumber,
                      label: plainQuestionText(section.title),
                  }))
                : parts
                      .filter((part) => toNumber(part.questionTypeId) > 0)
                      .map((part, index) => ({
                          key: part.id,
                          questionTypeId: toNumber(part.questionTypeId),
                          count: 1,
                          label: `multipart part ${String.fromCharCode(65 + index)}`,
                      }));

        if (
            targets.length === 0 ||
            targets.some((target) => target.count <= 0)
        ) {
            setSubmitError('Complete the section fields first.');

            return;
        }

        setLoadingQuestions(true);
        setQuestionLoadError(null);
        setSubmitError(null);

        try {
            const reserved = new Set(usedQuestionIds);
            const balanceState = createBalancedQuestionSelectionState();
            const nextResults = { ...resultQuestionsByTarget };
            const nextOrSelections = { ...orSelectedQuestionIds };
            const nextPartSelections = new Map<string, number[]>();

            for (const target of targets) {
                const questions = await onSearchQuestions(
                    target.questionTypeId,
                    {
                        chapterIds: modalChapterIds,
                        topicIds: modalTopicIds,
                        sources: selectedSourceValues,
                    },
                );
                const picked = pickBalancedQuestions(
                    questions.filter((question) => !reserved.has(question.id)),
                    target.count,
                    balanceState,
                );

                if (picked.length < target.count) {
                    throw new Error(
                        `Not enough unused questions found for ${target.label}.`,
                    );
                }

                picked.forEach((question) => reserved.add(question.id));
                nextResults[target.key] = questions;

                if (kind === 'or') {
                    nextOrSelections[String(target.questionTypeId)] =
                        picked.map((question) => question.id);
                } else {
                    nextPartSelections.set(
                        target.key,
                        picked.map((question) => question.id),
                    );
                }
            }

            setResultQuestionsByTarget(nextResults);
            setSearchedTargets(
                new Set([
                    ...searchedTargets,
                    ...targets.map((target) => target.key),
                ]),
            );

            if (kind === 'or') {
                setOrSelectedQuestionIds(nextOrSelections);
            } else {
                setParts((current) =>
                    current.map((part) => ({
                        ...part,
                        selectedQuestionIds:
                            nextPartSelections.get(part.id) ??
                            part.selectedQuestionIds,
                    })),
                );
            }

            setActiveTab('picked');
        } catch (error) {
            setSubmitError(
                error instanceof Error
                    ? error.message
                    : 'Unable to select questions.',
            );
        } finally {
            setLoadingQuestions(false);
        }
    }

    async function handleSubmit() {
        if (!canSubmit) {
            return;
        }

        setSubmitting(true);
        setSubmitError(null);

        try {
            if (kind === 'or' && selectedPairing) {
                await onSubmit({
                    kind: 'or',
                    pairingId: selectedPairing.id,
                    totalQuestions: totalNumber,
                    requiredQuestions: requiredNumber,
                    marksEach: toNumber(marksEach),
                    members: pairedSections.map((section) => {
                        const pool =
                            resultQuestionsByTarget[
                                `or_${section.questionTypeId}`
                            ] ?? [];
                        const selectedIds =
                            orSelectedQuestionIds[
                                String(section.questionTypeId)
                            ] ?? [];

                        return {
                            questionTypeId: section.questionTypeId,
                            poolQuestions: pool,
                            selectedQuestions: selectedIds
                                .map((id) =>
                                    pool.find((question) => question.id === id),
                                )
                                .filter(
                                    (question): question is ManualQuestion =>
                                        question !== undefined,
                                ),
                        };
                    }),
                });
            } else if (kind === 'multipart') {
                await onSubmit({
                    kind: 'multipart',
                    choiceCount: null,
                    cards: [
                        {
                            parts: parts.map((part) => {
                                const pool =
                                    resultQuestionsByTarget[part.id] ?? [];
                                const selectedQuestion = pool.find(
                                    (question) =>
                                        question.id ===
                                        part.selectedQuestionIds[0],
                                );

                                if (!selectedQuestion) {
                                    throw new Error(
                                        'Select one question for every multipart part.',
                                    );
                                }

                                return {
                                    questionTypeId: toNumber(
                                        part.questionTypeId,
                                    ),
                                    marksEach: toNumber(part.marksEach),
                                    selectedQuestion,
                                    poolQuestions: pool,
                                };
                            }),
                        },
                    ],
                });
            }
        } catch (error) {
            setSubmitError(
                error instanceof Error
                    ? error.message
                    : 'Unable to add this paper section.',
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div
            role="presentation"
            onMouseDown={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3"
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-special-paper-section-title"
                onMouseDown={(event) => event.stopPropagation()}
                className="flex h-[min(46rem,calc(100vh-1.5rem))] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
                <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h2
                            id="add-special-paper-section-title"
                            className="text-base font-semibold text-slate-900 dark:text-slate-100"
                        >
                            Add section
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close add section"
                            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                            <XIcon className="size-4" />
                        </button>
                    </div>

                    <AddPaperSectionKindTabs
                        value={kind}
                        onChange={onKindChange}
                        hasOrGroups={validPairings.length > 0}
                        hasMultipart={
                            multipartConfig !== null &&
                            multipartConfig.maxParts >= 2 &&
                            multipartConfig.partTypes.length > 0
                        }
                    />

                    <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_.65fr_.65fr_.65fr_auto]">
                        {kind === 'or' && (
                            <>
                                <FloatingCombobox
                                    label="OR group"
                                    leadingIcon={Link2Icon}
                                    options={pairingOptions}
                                    value={selectedPairingOption}
                                    onChange={(option) =>
                                        setPairingId(
                                            option ? String(option.id) : '',
                                        )
                                    }
                                    disabled={pairingOptions.length === 0}
                                    disabledHint="No OR groups available"
                                />
                                <SourceMultiSelect
                                    options={availableSources}
                                    selectedValues={selectedSources}
                                    onChange={setSelectedSources}
                                />
                                <FloatingField label="Choice">
                                    <input
                                        autoComplete="off"
                                        type="number"
                                        min={1}
                                        value={totalQuestions}
                                        onChange={(event) => {
                                            const value = onlyDigits(
                                                event.target.value,
                                            );
                                            setTotalQuestions(value);
                                        }}
                                        className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                    />
                                </FloatingField>
                                <FloatingField label="Required">
                                    <input
                                        autoComplete="off"
                                        type="number"
                                        min={1}
                                        max={totalNumber}
                                        value={requiredQuestions}
                                        onChange={(event) => {
                                            const value = onlyDigits(
                                                event.target.value,
                                            );
                                            setRequiredQuestions(
                                                value === ''
                                                    ? ''
                                                    : String(
                                                          Math.min(
                                                              Math.max(
                                                                  1,
                                                                  toNumber(
                                                                      value,
                                                                  ),
                                                              ),
                                                              totalNumber,
                                                          ),
                                                      ),
                                            );
                                        }}
                                        className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                    />
                                </FloatingField>
                                <FloatingField label="Marks">
                                    <input
                                        autoComplete="off"
                                        type="text"
                                        inputMode="decimal"
                                        value={marksEach}
                                        onChange={(event) =>
                                            setMarksEach(
                                                decimalMarks(
                                                    event.target.value,
                                                ),
                                            )
                                        }
                                        className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                    />
                                </FloatingField>
                            </>
                        )}

                        {kind === 'multipart' && (
                            <div className="lg:col-span-5">
                                <SourceMultiSelect
                                    options={availableSources}
                                    selectedValues={selectedSources}
                                    onChange={setSelectedSources}
                                />
                            </div>
                        )}

                        <button
                            type="button"
                            disabled={!canSearch}
                            onClick={searchQuestions}
                            className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:bg-brand-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                        >
                            {loadingQuestions ? (
                                <Loader2Icon className="size-4 animate-spin" />
                            ) : (
                                <SearchIcon className="size-4" />
                            )}
                            Search
                        </button>
                    </div>

                    {kind === 'multipart' && (
                        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    Multipart parts
                                </h3>
                                <button
                                    type="button"
                                    onClick={addPart}
                                    disabled={
                                        !multipartConfig || parts.length >= 10
                                    }
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 text-xs font-semibold text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
                                >
                                    <PlusIcon className="size-3.5" />
                                    Add part
                                </button>
                            </div>
                            <div className="space-y-3">
                                {parts.map((part, index) => (
                                    <div
                                        key={part.id}
                                        className="grid gap-3 border-t border-slate-100 pt-3 first:border-0 first:pt-0 md:grid-cols-[auto_minmax(0,1.5fr)_minmax(0,.7fr)_auto_auto] md:items-end dark:border-slate-800"
                                    >
                                        <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                            {String.fromCharCode(65 + index)}
                                        </span>
                                        <FloatingCombobox
                                            label="Question type"
                                            options={multipartTypeOptions}
                                            value={
                                                multipartTypeOptions.find(
                                                    (option) =>
                                                        String(option.id) ===
                                                        part.questionTypeId,
                                                ) ?? null
                                            }
                                            onChange={(option) => {
                                                updatePart(part.id, {
                                                    questionTypeId: option
                                                        ? String(option.id)
                                                        : '',
                                                    selectedQuestionIds: [],
                                                });
                                                clearTargetResults(part.id);
                                                setActiveTargetKey(part.id);
                                            }}
                                        />
                                        <NumberField
                                            label="Marks"
                                            decimal
                                            value={part.marksEach}
                                            placeholder="0"
                                            onChange={(value) =>
                                                updatePart(part.id, {
                                                    marksEach: value,
                                                })
                                            }
                                        />
                                        <button
                                            type="button"
                                            disabled={
                                                toNumber(
                                                    part.questionTypeId,
                                                ) === 0
                                            }
                                            onClick={() => {
                                                setActiveTargetKey(part.id);
                                                setActiveTab('show');
                                            }}
                                            className={cn(
                                                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40',
                                                part.selectedQuestionIds
                                                    .length === 1
                                                    ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200'
                                                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
                                            )}
                                        >
                                            <ListChecksIcon className="size-3.5" />
                                            {part.selectedQuestionIds.length}/1
                                            selected
                                        </button>
                                        <button
                                            type="button"
                                            disabled={parts.length <= 1}
                                            onClick={() =>
                                                setParts((current) => {
                                                    const next = current.filter(
                                                        (candidate) =>
                                                            candidate.id !==
                                                            part.id,
                                                    );
                                                    setActiveTargetKey(
                                                        next[0]?.id ?? '',
                                                    );

                                                    return next;
                                                })
                                            }
                                            aria-label={`Delete multipart part ${index + 1}`}
                                            className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900"
                                        >
                                            <Trash2Icon className="size-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {kind === 'or' && pairedSections.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {pairedSections.map((section, index) => {
                                const targetKey = `or_${section.questionTypeId}`;
                                const selectedCount =
                                    orSelectedQuestionIds[
                                        String(section.questionTypeId)
                                    ]?.length ?? 0;

                                return (
                                    <button
                                        key={section.questionTypeId}
                                        type="button"
                                        onClick={() =>
                                            setActiveTargetKey(targetKey)
                                        }
                                        className={cn(
                                            'inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold',
                                            activeTargetKey === targetKey
                                                ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-500 dark:bg-brand-500'
                                                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                                        )}
                                    >
                                        {index === 0 ? 'Main' : 'OR'}:{' '}
                                        {plainQuestionText(section.title)}
                                        <span>
                                            {selectedCount}/{totalNumber || 0}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <AddSectionTabButton
                            active={activeTab === 'show'}
                            onClick={() => setActiveTab('show')}
                        >
                            Questions{' '}
                            {searchedTargets.has(activeTargetKey)
                                ? filteredQuestions.length
                                : 0}
                        </AddSectionTabButton>
                        <AddSectionTabButton
                            active={activeTab === 'picked'}
                            onClick={() => setActiveTab('picked')}
                        >
                            Picked Q.{activeSelectedQuestionIds.length}
                        </AddSectionTabButton>
                        <AddSectionTabButton
                            active={activeTab === 'chapters'}
                            onClick={() => setActiveTab('chapters')}
                        >
                            Chapters &amp; topics
                        </AddSectionTabButton>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-4 dark:bg-slate-950/30">
                    {activeTab === 'show' && (
                        <QuestionResultPanel
                            hasSearched={searchedTargets.has(activeTargetKey)}
                            loading={loadingQuestions}
                            error={questionLoadError}
                            groups={questionsByChapter}
                            selectedQuestionIds={activeSelectedQuestionIds}
                            selectedLimit={activeTargetLimit}
                            onToggleQuestion={toggleQuestion}
                        />
                    )}

                    {activeTab === 'picked' && (
                        <QuestionPickedPanel
                            questions={selectedQuestions}
                            selectedLimit={activeTargetLimit}
                            onToggleQuestion={toggleQuestion}
                        />
                    )}

                    {activeTab === 'chapters' && (
                        <ChapterTopicFilterPanel
                            chapters={chapters}
                            localChapterIds={localChapterIds}
                            localTopicIds={localTopicIds}
                            onToggleChapter={toggleChapter}
                            onToggleTopic={toggleTopic}
                        />
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-sm font-medium text-red-600 dark:text-red-300">
                        {submitError}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                            Close
                        </button>
                        <button
                            type="button"
                            disabled={!hasScope || loadingQuestions}
                            onClick={selectRandomQuestions}
                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
                        >
                            <SparklesIcon className="size-4" />
                            Select randomly
                        </button>
                        <button
                            type="button"
                            disabled={!canSubmit}
                            onClick={handleSubmit}
                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:bg-brand-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                        >
                            {submitting && (
                                <Loader2Icon className="size-4 animate-spin" />
                            )}
                            Add to paper
                        </button>
                    </div>
                </div>
            </section>
        </div>
    );
}

function SourceMultiSelect({
    options,
    selectedValues,
    onChange,
}: {
    options: SourceOption[];
    selectedValues: Set<string>;
    onChange: (values: Set<string>) => void;
}) {
    const selectedOptions = options.filter((option) =>
        selectedValues.has(option.value),
    );
    const allSelected =
        options.length > 0 && selectedOptions.length === options.length;
    const label =
        selectedOptions.length === 0
            ? 'Select sources'
            : allSelected
              ? 'All sources'
              : selectedOptions.length === 1
                ? selectedOptions[0].label
                : `${selectedOptions.length} sources`;

    function toggle(value: string) {
        const next = new Set(selectedValues);

        if (next.has(value)) {
            next.delete(value);
        } else {
            next.add(value);
        }

        onChange(next);
    }

    return (
        <details className="group/source relative min-w-0">
            <summary className="relative flex h-12 cursor-pointer list-none items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 pt-2 text-sm font-medium text-slate-900 transition-colors group-open/source:border-brand-500 group-open/source:ring-4 group-open/source:ring-brand-500/15 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 [&::-webkit-details-marker]:hidden">
                <span className="pointer-events-none absolute -top-2 left-3 z-10 bg-white px-1 text-[11px] font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    Sources
                </span>
                <LayersIcon className="size-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                <ChevronDownIcon className="size-4 shrink-0 text-slate-400 transition-transform group-open/source:rotate-180" />
            </summary>
            <div className="absolute top-full left-0 z-40 mt-1.5 w-full min-w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">
                    <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() =>
                            onChange(
                                allSelected
                                    ? new Set()
                                    : new Set(
                                          options.map((option) => option.value),
                                      ),
                            )
                        }
                        className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-800"
                    />
                    All sources
                </label>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                {options.map((option) => (
                    <label
                        key={option.value}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <input
                            type="checkbox"
                            checked={selectedValues.has(option.value)}
                            onChange={() => toggle(option.value)}
                            className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-800"
                        />
                        <span className="min-w-0 flex-1 truncate">
                            {option.label}
                        </span>
                    </label>
                ))}
            </div>
        </details>
    );
}

function AddPaperSectionKindTabs({
    value,
    onChange,
    hasOrGroups,
    hasMultipart,
}: {
    value: AddPaperSectionKind;
    onChange: (kind: AddPaperSectionKind) => void;
    hasOrGroups: boolean;
    hasMultipart: boolean;
}) {
    const options: Array<{
        value: AddPaperSectionKind;
        label: string;
        icon: LucideIcon;
        disabled: boolean;
    }> = [
        {
            value: 'standard',
            label: 'Single type',
            icon: FileTextIcon,
            disabled: false,
        },
        {
            value: 'or',
            label: 'OR group',
            icon: Link2Icon,
            disabled: !hasOrGroups,
        },
        {
            value: 'multipart',
            label: 'Multipart',
            icon: LayersIcon,
            disabled: !hasMultipart,
        },
    ];

    return (
        <div className="grid grid-cols-3 gap-2">
            {options.map((option) => {
                const Icon = option.icon;

                return (
                    <button
                        key={option.value}
                        type="button"
                        disabled={option.disabled}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                            value === option.value
                                ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-500 dark:bg-brand-500'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                        )}
                    >
                        <Icon className="size-4" />
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

function FloatingField({
    children,
    label,
}: {
    children: ReactNode;
    label: string;
}) {
    return (
        <label className="group/field relative block">
            <span className="pointer-events-none absolute -top-2 left-3 z-10 bg-white px-1 text-[11px] font-medium text-slate-600 transition-colors group-focus-within/field:text-brand-600 dark:bg-slate-900 dark:text-slate-300 dark:group-focus-within/field:text-brand-400">
                {label}
            </span>
            {children}
        </label>
    );
}

function AddSectionTabButton({
    active,
    children,
    onClick,
}: {
    active: boolean;
    children: ReactNode;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'relative inline-flex h-10 cursor-pointer items-center justify-center rounded-lg border px-4 text-sm font-semibold transition-colors',
                active
                    ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-500 dark:bg-brand-500 dark:text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
        >
            {children}
        </button>
    );
}

function QuestionResultPanel({
    hasSearched,
    loading,
    error,
    groups,
    selectedQuestionIds,
    selectedLimit,
    onToggleQuestion,
}: {
    hasSearched: boolean;
    loading: boolean;
    error: string | null;
    groups: Array<[string, ManualQuestion[]]>;
    selectedQuestionIds: number[];
    selectedLimit: number;
    onToggleQuestion: (questionId: number) => void;
}) {
    if (loading) {
        return (
            <EmptyQuestionState
                icon={<Loader2Icon className="size-8 animate-spin" />}
                title="Loading questions"
            />
        );
    }

    if (error) {
        return (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
            </div>
        );
    }

    if (!hasSearched) {
        return (
            <EmptyQuestionState
                icon={<SearchIcon className="size-8" />}
                title="Adjust filters and search to see records."
            />
        );
    }

    if (groups.length === 0) {
        return (
            <EmptyQuestionState
                icon={<SearchXIcon className="size-8" />}
                title="No questions found for these filters."
            />
        );
    }

    return (
        <div className="space-y-4">
            {groups.map(([chapterLabel, questions]) => (
                <section
                    key={chapterLabel}
                    className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="mb-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/60">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            <RichTextLabel value={chapterLabel} />
                        </h3>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {questions.map((question) => (
                            <QuestionSearchRow
                                key={question.id}
                                question={question}
                                checked={selectedQuestionIds.includes(
                                    question.id,
                                )}
                                disabled={
                                    !selectedQuestionIds.includes(
                                        question.id,
                                    ) &&
                                    selectedQuestionIds.length >= selectedLimit
                                }
                                onToggle={() => onToggleQuestion(question.id)}
                            />
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

function QuestionPickedPanel({
    questions,
    selectedLimit,
    onToggleQuestion,
}: {
    questions: ManualQuestion[];
    selectedLimit: number;
    onToggleQuestion: (questionId: number) => void;
}) {
    if (questions.length === 0) {
        return (
            <EmptyQuestionState
                icon={<ListChecksIcon className="size-8" />}
                title={`Pick ${selectedLimit || 0} questions to add this section.`}
            />
        );
    }

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200">
                <h3 className="text-sm font-semibold">Picked questions</h3>
                <span className="text-sm font-bold">
                    {questions.length}/{selectedLimit}
                </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {questions.map((question) => (
                    <QuestionSearchRow
                        key={question.id}
                        question={question}
                        checked
                        disabled={false}
                        onToggle={() => onToggleQuestion(question.id)}
                    />
                ))}
            </div>
        </div>
    );
}

function QuestionSearchRow({
    checked,
    disabled,
    question,
    onToggle,
}: {
    checked: boolean;
    disabled: boolean;
    question: ManualQuestion;
    onToggle: () => void;
}) {
    const options = paperOptionsFromManual(question);

    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onToggle}
            className={cn(
                'block w-full cursor-pointer px-4 py-3 text-left transition-[background-color,box-shadow,opacity]',
                questionSourceBackgroundClass(
                    question.source ?? question.sourceLabel,
                    checked,
                ),
                checked
                    ? 'ring-1 ring-brand-300 ring-inset dark:ring-brand-500/50'
                    : '',
                disabled && 'cursor-not-allowed opacity-50',
            )}
        >
            <div className="flex items-start gap-3">
                <span
                    className={cn(
                        'mt-1 flex size-4 shrink-0 items-center justify-center rounded-[5px] border',
                        checked
                            ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
                    )}
                >
                    {checked && (
                        <CheckIcon className="size-3" strokeWidth={3} />
                    )}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <RichTextLabel
                            value={manualQuestionDisplayHtml(question)}
                        />
                    </span>
                    {options.length > 0 && (
                        <span className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-2 xl:grid-cols-4 dark:text-slate-300">
                            {options.map((option) => (
                                <span key={option.id}>
                                    <RichTextLabel value={option.text} />
                                </span>
                            ))}
                        </span>
                    )}
                    <span className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {question.topic && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                                <RichTextLabel value={question.topic.name} />
                            </span>
                        )}
                        <span
                            className={cn(
                                'rounded-md px-1.5 py-0.5',
                                questionSourceBadgeClass(
                                    question.source ?? question.sourceLabel,
                                ),
                            )}
                        >
                            <RichTextLabel
                                value={questionSourceItemLabel(
                                    question.source,
                                    question.sourceLabel,
                                )}
                            />
                        </span>
                    </span>
                </span>
            </div>
        </button>
    );
}

function ChapterTopicFilterPanel({
    chapters,
    medium = 'Both',
    localChapterIds,
    localTopicIds,
    onToggleChapter,
    onToggleTopic,
}: {
    chapters: Chapter[];
    medium?: ContentMedium;
    localChapterIds: Set<number>;
    localTopicIds: Set<number>;
    onToggleChapter: (chapter: Chapter) => void;
    onToggleTopic: (topicId: number) => void;
}) {
    if (chapters.length === 0) {
        return (
            <EmptyQuestionState
                icon={<SearchXIcon className="size-8" />}
                title="No chapters available."
            />
        );
    }

    return (
        <div className="grid gap-3 lg:grid-cols-2">
            {chapters.map((chapter) => {
                const chapterLocked = !isChapterSelectable(chapter);
                const chapterTopicIds = selectableTopicIds(chapter);
                const checked =
                    chapter.topics.length === 0
                        ? localChapterIds.has(chapter.id)
                        : chapterTopicIds.length > 0 &&
                          chapterTopicIds.every((id) => localTopicIds.has(id));
                const partial =
                    chapter.topics.length > 0 &&
                    !checked &&
                    chapterTopicIds.some((id) => localTopicIds.has(id));

                return (
                    <section
                        key={chapter.id}
                        className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                    >
                        <button
                            type="button"
                            onClick={() => onToggleChapter(chapter)}
                            disabled={chapterLocked}
                            className="flex w-full cursor-pointer items-center gap-3 text-left disabled:cursor-not-allowed"
                        >
                            <span
                                className={cn(
                                    'flex size-4 shrink-0 items-center justify-center rounded-[5px] border',
                                    checked || partial
                                        ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                                        : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
                                )}
                            >
                                {(checked || partial) && (
                                    <CheckIcon
                                        className="size-3"
                                        strokeWidth={3}
                                    />
                                )}
                            </span>
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    <BilingualPickerName
                                        english={
                                            chapter.name_eng ?? chapter.name
                                        }
                                        urdu={chapter.name_ur}
                                        medium={medium}
                                        struckThrough={chapter.smart_excluded}
                                    />
                                </span>
                                {chapter.smart_excluded && (
                                    <span className="block text-xs text-slate-500">
                                        Out of syllabus
                                    </span>
                                )}
                                {chapter.topics.length > 0 && (
                                    <span className="mt-0.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                                        {
                                            chapter.topics.filter(
                                                (topic) =>
                                                    !topic.locked &&
                                                    localTopicIds.has(topic.id),
                                            ).length
                                        }{' '}
                                        selected
                                    </span>
                                )}
                            </span>
                        </button>

                        {chapter.topics.length > 0 && (
                            <div className="mt-3 grid gap-2 pl-7">
                                {chapter.topics.map((topic) => {
                                    const topicChecked = localTopicIds.has(
                                        topic.id,
                                    );
                                    const topicLocked = chapterLocked || !!topic.locked;

                                    return (
                                        <button
                                            key={topic.id}
                                            type="button"
                                            onClick={() =>
                                                onToggleTopic(topic.id)
                                            }
                                            disabled={topicLocked}
                                            className="flex cursor-pointer items-center gap-2 text-left text-sm text-slate-700 transition-colors hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-400 dark:text-slate-300 dark:hover:text-brand-300"
                                        >
                                            <span
                                                className={cn(
                                                    'flex size-4 shrink-0 items-center justify-center rounded-[5px] border',
                                                    topicChecked
                                                        ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                                                        : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
                                                )}
                                            >
                                                {topicChecked && (
                                                    <CheckIcon
                                                        className="size-3"
                                                        strokeWidth={3}
                                                    />
                                                )}
                                            </span>
                                            <BilingualPickerName
                                                english={
                                                    topic.name_eng ?? topic.name
                                                }
                                                urdu={topic.name_ur}
                                                medium={medium}
                                                struckThrough={topic.smart_excluded}
                                            />
                                            {topic.smart_excluded && (
                                                <span className="text-xs text-slate-500">
                                                    Out of syllabus
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                );
            })}
        </div>
    );
}

function EmptyQuestionState({
    icon,
    title,
}: {
    icon: ReactNode;
    title: string;
}) {
    return (
        <div className="flex min-h-[22rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-center text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
            <div className="mb-3">{icon}</div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {title}
            </p>
        </div>
    );
}

function OrGroupDivider({
    label,
    settings,
    orientation = 'horizontal',
}: {
    label: string;
    settings: PaperSettings;
    orientation?: 'horizontal' | 'vertical';
}) {
    const showLine = settings.orGroupDividerStyle === 'line';
    const showBadge = settings.orGroupDividerStyle === 'badge';
    const marker = (
        <span
            className={cn(
                'shrink-0 font-bold',
                showBadge && 'rounded-full border px-1.5 py-0.5',
                !showBadge && 'px-1',
            )}
            style={showBadge ? { borderColor: settings.textColor } : undefined}
        >
            {label}
        </span>
    );
    const sharedStyle = {
        color: settings.textColor,
        fontSize: String(settings.headingSize) + 'px',
        lineHeight: settings.headingLineHeight,
    };

    if (orientation === 'vertical') {
        return (
            <div
                role="separator"
                aria-label="OR alternative"
                className="flex min-h-[2rem] items-stretch justify-center self-stretch"
                style={sharedStyle}
            >
                <div className="flex flex-col items-center justify-center">
                    {showLine && (
                        <span
                            className="w-px flex-1"
                            style={{ backgroundColor: settings.textColor }}
                        />
                    )}
                    {marker}
                    {showLine && (
                        <span
                            className="w-px flex-1"
                            style={{ backgroundColor: settings.textColor }}
                        />
                    )}
                </div>
            </div>
        );
    }

    return (
        <div
            role="separator"
            aria-label="OR alternative"
            className="flex items-center justify-center gap-2 py-0.5"
            style={sharedStyle}
        >
            {showLine && (
                <span
                    className="h-px flex-1"
                    style={{ backgroundColor: settings.textColor }}
                />
            )}
            {marker}
            {showLine && (
                <span
                    className="h-px flex-1"
                    style={{ backgroundColor: settings.textColor }}
                />
            )}
        </div>
    );
}

const URDU_SECTION_IDENTIFIERS = [
    'الف',
    'ب',
    'ج',
    'د',
    'ہ',
    'و',
    'ز',
    'ح',
    'ط',
    'ی',
    'ک',
    'ل',
    'م',
    'ن',
    'س',
    'ع',
    'ف',
    'ص',
    'ق',
    'ر',
    'ش',
    'ت',
    'ث',
    'خ',
    'ذ',
    'ض',
    'ظ',
    'غ',
] as const;

function englishSectionIdentifier(index: number): string {
    let value = Math.max(0, index);
    let label = '';

    do {
        label = String.fromCharCode(65 + (value % 26)) + label;
        value = Math.floor(value / 26) - 1;
    } while (value >= 0);

    return label;
}

function urduSectionIdentifier(index: number): string {
    return URDU_SECTION_IDENTIFIERS[index] ?? englishSectionIdentifier(index);
}

function PaperSectionHeading({
    index,
    medium,
    settings,
    labelEnglish,
    labelUrdu,
    totalMarks,
    questionCount,
    marksEach,
    federal = false,
}: {
    index: number;
    medium: 'English' | 'Urdu' | 'Both';
    settings: PaperSettings;
    labelEnglish?: string | null;
    labelUrdu?: string | null;
    totalMarks?: number;
    questionCount?: number;
    marksEach?: number;
    federal?: boolean;
}) {
    const english = labelEnglish?.trim() || `${federal ? 'SECTION –' : 'Section'} ${englishSectionIdentifier(index)}`;
    const urdu = labelUrdu?.trim() || `حصہ ${urduSectionIdentifier(index)}`;
    const openingBracket =
        !federal && settings.sectionHeadingBrackets ? '(' : '';
    const closingBracket =
        !federal && settings.sectionHeadingBrackets ? ')' : '';
    const marksFormula =
        typeof totalMarks === 'number' && totalMarks > 0
            ? typeof questionCount === 'number' && typeof marksEach === 'number'
                ? `${questionCount}x${marksEach} = ${totalMarks} Marks`
                : `${totalMarks} Marks`
            : '';

    return (
        <div
            data-paper-section-heading
            data-paper-federal-section-heading={federal ? true : undefined}
            className="break-after-avoid text-center font-bold"
            style={{
                color: settings.textColor,
                fontSize: `${settings.sectionHeadingSize}px`,
                lineHeight: settings.sectionHeadingLineHeight,
                borderColor: settings.textColor,
                borderStyle: settings.sectionHeadingBorderStyle,
                borderWidth: settings.sectionHeadingBorderWidth,
                padding: '2px 6px',
            }}
        >
            {openingBracket}
            {medium === 'Urdu' ? (
                <span
                    dir="rtl"
                    data-paper-urdu-content
                    style={{ fontFamily: 'var(--paper-urdu-font)' }}
                >
                    {urdu}
                </span>
            ) : medium === 'Both' ? (
                <>
                    <span dir="ltr">{english}</span>
                    <span aria-hidden="true"> / </span>
                    <span
                        dir="rtl"
                        data-paper-urdu-content
                        style={{ fontFamily: 'var(--paper-urdu-font)' }}
                    >
                        {urdu}
                    </span>
                </>
            ) : (
                english
            )}
            {closingBracket}
            {marksFormula && (
                <span className="ml-1" dir="ltr">
                    ({marksFormula})
                </span>
            )}
        </div>
    );
}

export function GeneratedPaperView({
    paper,
    rawPaper,
    eSheetScope,
    defaultHeaderTemplate,
    fallbackChapterNumbers = '',
    activeSetIndex,
    numSets,
    viewMode,
    onActiveSetChange,
    onNumSetsChange,
    onViewModeChange,
    printAllSets,
    onPrintAllSets,
    isDownloadingPdf,
    onDownloadPdf,
    totalMarks,
    defaultWatermarkLogoUrl,
    schoolAddress,
    showSchoolAddress,
    canViewSubjectiveAnswers,
    canEditWatermark,
    enableArabicFont = false,
    pickerTarget,
    pickerQuestions,
    pickerSearch,
    usedQuestionIds,
    savedPaperId,
    isDraft,
    isDirty,
    isSavingPaper,
    isSavingDraft,
    onOpenSavePaperModal,
    onQuickSavePaper,
    onOpenSaveAsTemplate,
    onSaveDraft,
    onGoBack,
    onSaveDraftAndBack,
    onDiscardAndBack,
    onHeaderChange,
    onChapterNumbersChange,
    settings,
    onSettingsChange,
    onBubbleSheetMediumChange,
    onAddSection,
    onEditSection,
    onDeleteSection,
    onMoveSection,
    onShuffleQuestions,
    onEditQuestion,
    onQuestionImageSizeChange,
    onQuestionImageChange,
    onQuestionAnswerLinesChange,
    onQuestionAnswerLineSpacingChange,
    onQuestionAnswerLineStyleChange,
    onRandomQuestion,
    onPickQuestion,
    onAddRandomQuestion,
    onAddCustomQuestion,
    onRemoveQuestion,
    onColumnsChange,
    onPickerSearchChange,
    onPickerSelect,
    onPickerClose,
    previewOnly = false,
    combinedPrint,
    showSettingsDrawer = true,
    toolbarExtras,
    footerActions,
}: {
    paper: GeneratedPaper;
    rawPaper: GeneratedPaper;
    eSheetScope?: { patternId: number; classId: number; subjectId: number };
    defaultHeaderTemplate?: PaperHeaderTemplate;
    fallbackChapterNumbers?: string;
    activeSetIndex: number;
    numSets: number;
    viewMode: PaperViewMode;
    onActiveSetChange: (index: number) => void;
    onNumSetsChange: (count: number) => void;
    onViewModeChange: (mode: PaperViewMode) => void;
    printAllSets: boolean;
    onPrintAllSets: () => void;
    isDownloadingPdf: boolean;
    onDownloadPdf: () => void;
    totalMarks: number;
    defaultWatermarkLogoUrl: string;
    schoolAddress: string;
    showSchoolAddress: boolean;
    canViewSubjectiveAnswers: boolean;
    canEditWatermark: boolean;
    enableArabicFont?: boolean;
    pickerTarget: {
        section: GeneratedPaperSection;
        question: GeneratedPaperQuestion;
    } | null;
    pickerQuestions: ManualQuestion[];
    pickerSearch: string;
    usedQuestionIds: Set<number>;
    savedPaperId: number | null;
    isDraft: boolean;
    isDirty: boolean;
    isSavingPaper: boolean;
    isSavingDraft: boolean;
    onOpenSavePaperModal: () => void;
    onQuickSavePaper?: () => void;
    onOpenSaveAsTemplate: () => void;
    onSaveDraft: () => void;
    onGoBack: () => void;
    onSaveDraftAndBack: () => void;
    onDiscardAndBack: () => void;
    onHeaderChange: (field: keyof GeneratedPaperHeader, value: string) => void;
    onChapterNumbersChange?: (value: string) => void;
    settings: PaperSettings;
    onSettingsChange: (patch: Partial<PaperSettings>) => void;
    onBubbleSheetMediumChange: (medium: ContentMedium) => void;
    onAddSection: () => void;
    onEditSection: (sectionId: string) => void;
    onDeleteSection: (sectionId: string) => void;
    onMoveSection: (sectionId: string, direction: -1 | 1) => void;
    onShuffleQuestions: (sectionId: string) => void;
    onEditQuestion: (sectionId: string, questionId: string) => void;
    onQuestionImageSizeChange: (
        sectionId: string,
        questionId: string,
        imageSize: PaperImageSize,
    ) => void;
    onQuestionImageChange?: (
        sectionId: string,
        questionId: string,
        change: PaperImageChange,
    ) => void;
    onQuestionAnswerLinesChange: (
        sectionId: string,
        questionId: string,
        value: number,
    ) => void;
    onQuestionAnswerLineSpacingChange: (
        sectionId: string,
        questionId: string,
        value: number,
    ) => void;
    onQuestionAnswerLineStyleChange: (
        sectionId: string,
        questionId: string,
        value: PaperAnswerLineStyle,
    ) => void;
    onRandomQuestion: (sectionId: string, questionId: string) => void;
    onPickQuestion: (sectionId: string, questionId: string) => void;
    onAddRandomQuestion: (sectionId: string) => void;
    onAddCustomQuestion: (sectionId: string) => void;
    onRemoveQuestion: (sectionId: string, questionId: string) => void;
    onColumnsChange: (sectionId: string, value: number) => void;
    onPickerSearchChange: (value: string) => void;
    onPickerSelect: (question: ManualQuestion) => void;
    onPickerClose: () => void;
    previewOnly?: boolean;
    combinedPrint?: 'full-header' | 'compact-header';
    showSettingsDrawer?: boolean;
    toolbarExtras?: ReactNode;
    footerActions?: ReactNode;
}) {
    const [isConfirmingBack, setIsConfirmingBack] = useState(false);
    const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
    const [showESheet, setShowESheet] = useState(false);
    const [isSetsMenuOpen, setIsSetsMenuOpen] = useState(false);
    const [isBubbleSheetMenuOpen, setIsBubbleSheetMenuOpen] = useState(false);
    const [isBubbleSheetHeadingEditorOpen, setIsBubbleSheetHeadingEditorOpen] =
        useState(false);
    const [imageTarget, setImageTarget] = useState<PaperImageTarget | null>(null);
    const imageSelectionSerial = useRef(0);
    const setsMenuRef = useRef<HTMLDivElement>(null);
    const bubbleSheetMenuRef = useRef<HTMLDivElement>(null);
    const activeViewMode: PaperViewMode =
        viewMode === 'subjective_answers' && !canViewSubjectiveAnswers
            ? 'paper'
            : viewMode;
    const answersTitle =
        activeViewMode === 'answer_key'
            ? 'Answer Key'
            : activeViewMode === 'subjective_answers'
              ? 'Subjective Answers'
              : null;
    const showsPaper =
        activeViewMode === 'paper' || activeViewMode === 'answers_on_paper';
    const isStandaloneBubbleSheet = paper.documentKind === 'bubble-sheet';
    const bubbleSheetVisible =
        isStandaloneBubbleSheet || settings.bubbleSheetEnabled;
    const bubbleSheetOnly =
        isStandaloneBubbleSheet ||
        (settings.bubbleSheetEnabled && settings.bubbleSheetMode === 'only');
    const bubbleSheetMedium = paper.sectioning?.medium ?? 'English';
    const effectiveSchoolAddress =
        rawPaper.header.schoolAddress ??
        (showSchoolAddress ? schoolAddress : '');
    const logicalPaperSections = paper.sections.filter(
        (section) => section.orRole !== 'alternative',
    );
    const missingFederalAlternatives =
        settings.paperLayout === 'federal-board' &&
        showsPaper &&
        !bubbleSheetOnly
            ? logicalPaperSections.reduce((total, section) => {
                  if (!section.federalOrFallback) {
                      return total;
                  }

                  const alternative = section.orGroupId
                      ? paper.sections.find(
                            (candidate) =>
                                candidate.orGroupId === section.orGroupId &&
                                candidate.orRole === 'alternative',
                        )
                      : undefined;

                  return (
                      total +
                      Math.max(
                          0,
                          section.questions.length -
                              (alternative?.questions.length ?? 0),
                      )
                  );
              }, 0)
            : 0;
    const separateCategoryPages =
        settings.separateObjectiveSubjectivePages &&
        showsPaper &&
        !bubbleSheetOnly &&
        logicalPaperSections.some(
            (section, index) =>
                index > 0 &&
                (section.category === 'Objective Questions') !==
                    (logicalPaperSections[index - 1].category ===
                        'Objective Questions'),
        );
    const printJobs = Array.from({ length: numSets }).flatMap((_, setIndex) =>
        Array.from(
            { length: isDownloadingPdf ? 1 : settings.printCopies },
            (_, copyIndex) => ({
                setIndex,
                copyIndex,
            }),
        ),
    );

    useEffect(() => {
        if (!isSetsMenuOpen) {
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (!setsMenuRef.current?.contains(event.target as Node)) {
                setIsSetsMenuOpen(false);
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);

        return () =>
            document.removeEventListener('pointerdown', handlePointerDown);
    }, [isSetsMenuOpen]);

    useEffect(() => {
        if (!isBubbleSheetMenuOpen) {
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (!bubbleSheetMenuRef.current?.contains(event.target as Node)) {
                setIsBubbleSheetMenuOpen(false);
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);

        return () =>
            document.removeEventListener('pointerdown', handlePointerDown);
    }, [isBubbleSheetMenuOpen]);

    // Compose a per-character font-family cascade — Latin glyphs get the
    // English font, Urdu glyphs fall through to the Urdu font automatically.
    const englishStack: Record<string, string> = {
        'times-new-roman': '"Times New Roman", Times, serif',
        'jameel-noori':
            '"Jameel Noori Nastaleeq", "Urdu Typesetting", "Noto Nastaliq Urdu", serif',
        sans: '"Montserrat", system-ui, -apple-system, sans-serif',
        serif: 'Cambria, Georgia, "Times New Roman", serif',
        mono: 'ui-monospace, "Cascadia Code", Consolas, "Liberation Mono", monospace',
    };
    const urduStack: Record<string, string> = {
        'jameel-noori':
            '"Jameel Noori Nastaleeq", "Urdu Typesetting", "Noto Nastaliq Urdu", serif',
        'noto-nastaliq':
            '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Urdu Typesetting", serif',
        'mehr-nastaliq':
            '"Mehr Nastaliq Web", "Arabic Typesetting", "Urdu Typesetting", serif',
        'noto-naskh-arabic':
            '"Noto Naskh Arabic", "Jameel Noori Nastaleeq", serif',
        amiri: '"Amiri", "Noto Naskh Arabic", serif',
        'noto-sans-arabic':
            '"Noto Sans Arabic", "Noto Naskh Arabic", sans-serif',
        'noto-kufi-arabic':
            '"Noto Kufi Arabic", "Noto Naskh Arabic", sans-serif',
    };
    const pageDims = getPageDimensions(
        settings.paperSize,
        settings.orientation,
    );
    const urduMetrics = PAPER_URDU_FONT_METRICS[settings.urduFont];
    const paperShellStyle = {
        fontFamily: `${englishStack[settings.englishFont]}, ${urduStack[settings.urduFont]}`,
        color: settings.textColor,
        width: `${pageDims.width}mm`,
        minHeight: `${pageDims.height}mm`,
        paddingTop: `${settings.marginTop}mm`,
        paddingRight: `${settings.marginRight}mm`,
        paddingBottom: `${settings.marginBottom}mm`,
        '--paper-header-padding-x': String(settings.headerPaddingX) + 'px',
        '--paper-urdu-font': urduStack[settings.urduFont],
        '--paper-urdu-vertical-offset': `${urduMetrics.verticalOffsetEm}em`,
        '--paper-urdu-header-size': `${settings.headerSize * urduMetrics.sizeScale}px`,
        '--paper-urdu-header-line-height':
            settings.headerLineHeight * urduMetrics.lineHeightScale,
        '--paper-urdu-heading-size': `${settings.headingSize * urduMetrics.sizeScale}px`,
        '--paper-urdu-heading-line-height':
            settings.headingLineHeight * urduMetrics.lineHeightScale,
        '--paper-urdu-question-size': `${settings.questionSize * urduMetrics.sizeScale}px`,
        '--paper-urdu-question-line-height':
            settings.questionLineHeight * urduMetrics.lineHeightScale,
        '--paper-header-padding-y': String(settings.headerPaddingY) + 'px',
        paddingLeft: `${settings.marginLeft}mm`,
        '--paper-header-size': `${settings.headerSize}px`,
        '--paper-header-line-height': settings.headerLineHeight,
        '--paper-heading-size': `${settings.headingSize}px`,
        '--paper-heading-line-height': settings.headingLineHeight,
        '--paper-question-size': `${settings.questionSize}px`,
        '--paper-question-line-height': settings.questionLineHeight,
        '--paper-header-border-width': `${settings.headerBorderWidth}px`,
        '--paper-header-border-style': settings.headerBorderStyle,
        '--paper-heading-border-width': `${settings.headingBorderWidth}px`,
        '--paper-heading-border-style': settings.headingBorderStyle,
        '--paper-question-border-width': `${settings.questionBorderWidth}px`,
        '--paper-question-border-style': settings.questionBorderStyle,
    } as React.CSSProperties;

    // ── Print-time @page rules ────────────────────────────────────────────
    // React 19 hoists this <style> to <head>, so it wins over the print
    // fallback in app.css whenever a paper is on screen.
    const pageNumberContent = (() => {
        if (!settings.pageNumbersEnabled) {
            return null;
        }

        if (settings.pageNumberFormat === 'n-of-m') {
            return '"" counter(page) " of " counter(pages)';
        }

        if (settings.pageNumberFormat === 'page-n') {
            return '"Page " counter(page)';
        }

        return 'counter(page)';
    })();
    const pageNumberSlot = (() => {
        if (settings.pageNumberPosition === 'header-right') {
            return '@top-right';
        }

        if (settings.pageNumberPosition === 'footer-right') {
            return '@bottom-right';
        }

        return '@bottom-center';
    })();
    const pageRule = [
        '@page {',
        printAllSets && settings.sideBySideCopiesEnabled
            ? `size: ${settings.orientation};`
            : `size: ${pageDims.width}mm ${pageDims.height}mm; margin: ${settings.marginTop}mm ${settings.marginRight}mm ${settings.marginBottom}mm ${settings.marginLeft}mm;`,
        pageNumberContent
            ? `${pageNumberSlot} { content: ${pageNumberContent}; font-size: 10pt; }`
            : '',
        '}',
    ].join(' ');

    const watermarkOpacity =
        Math.max(0, Math.min(100, settings.watermarkOpacity)) / 100;
    const activeWatermarkLogoUrl =
        settings.watermarkLogoUrl.trim() || defaultWatermarkLogoUrl;

    function renderPaperSection(
        targetPaper: GeneratedPaper,
        section: GeneratedPaperSection,
        sectionIndex: number,
        interactive: boolean,
        canMoveUp: boolean,
        canMoveDown: boolean,
    ): ReactNode {
        const useFederalStructure =
            settings.paperLayout === 'federal-board' &&
            !targetPaper.sectioning?.custom;

        if (section.multipart) {
            const multipart = section.multipart;
            const firstMultipartIndex = targetPaper.sections.findIndex(
                (candidate) =>
                    candidate.multipart !== null &&
                    candidate.multipart !== undefined &&
                    candidate.multipart.groupId === multipart.groupId,
            );

            return (
                <MultipartSection
                    section={section}
                    headingNumber={sectionHeadingNumber(
                        targetPaper.sections,
                        sectionIndex,
                    )}
                    showHeading={sectionIndex === firstMultipartIndex}
                    showChoiceMarks={
                        multipart.marksEach > 0 &&
                        targetPaper.sections.every(
                            (candidate) =>
                                !candidate.multipart ||
                                candidate.multipart.groupId !==
                                    multipart.groupId ||
                                candidate.multipart.marksEach ===
                                    multipart.marksEach,
                        )
                    }
                    interactive={interactive}
                    onEditQuestion={onEditQuestion}
                    onRandomQuestion={onRandomQuestion}
                    onPickQuestion={onPickQuestion}
                    onAnswerLinesChange={onQuestionAnswerLinesChange}
                    onAnswerLineSpacingChange={
                        onQuestionAnswerLineSpacingChange
                    }
                    onAnswerLineStyleChange={onQuestionAnswerLineStyleChange}
                />
            );
        }

        const Template = pickSectionTemplate(
            settings.questionLayout,
            section.category,
            useFederalStructure && settings.objectiveLayout === 'standard'
                ? 'board-table'
                : settings.objectiveLayout,
        );
        const sharedNumber = sharedNumberPresentation(
            targetPaper.sections,
            sectionIndex,
        );
        const questionNumberOffset =
            section.category === 'Objective Questions'
                ? targetPaper.sections
                      .slice(0, sectionIndex)
                      .filter(
                          (candidate) =>
                              candidate.category === 'Objective Questions' &&
                              candidate.orRole !== 'alternative',
                      )
                      .reduce(
                          (total, candidate) =>
                              total + objectiveSectionQuestionCount(candidate),
                          0,
                      )
                : 0;

        return (
            <Template
                section={section}
                index={sectionIndex}
                headingNumber={sectionHeadingNumber(
                    targetPaper.sections,
                    sectionIndex,
                )}
                showHeadingNumber={sharedNumber.showNumber}
                partLabelEnglish={sharedNumber.englishPart}
                partLabelUrdu={sharedNumber.urduPart}
                questionNumberOffset={questionNumberOffset}
                numberingFormat={settings.questionNumberingFormat}
                hideHeadingMarks={useFederalStructure}
                showObjectiveBubbles={settings.objectiveBubblesEnabled}
                showOptionBubbles={settings.objectiveOptionBubblesEnabled}
                showCorrectAnswers={
                    activeViewMode === 'answers_on_paper' &&
                    section.category === 'Objective Questions'
                }
                canMoveUp={interactive && canMoveUp}
                canMoveDown={interactive && canMoveDown}
                onEditSection={interactive ? onEditSection : () => {}}
                onDeleteSection={interactive ? onDeleteSection : () => {}}
                onMoveUp={
                    interactive
                        ? (sectionId) => onMoveSection(sectionId, -1)
                        : () => {}
                }
                onMoveDown={
                    interactive
                        ? (sectionId) => onMoveSection(sectionId, 1)
                        : () => {}
                }
                onShuffleQuestions={interactive ? onShuffleQuestions : () => {}}
                onAddRandomQuestion={
                    interactive ? onAddRandomQuestion : () => {}
                }
                onAddCustomQuestion={
                    interactive ? onAddCustomQuestion : () => {}
                }
                onEditQuestion={interactive ? onEditQuestion : () => {}}
                onRandomQuestion={interactive ? onRandomQuestion : () => {}}
                onPickQuestion={interactive ? onPickQuestion : () => {}}
                onRemoveQuestion={interactive ? onRemoveQuestion : () => {}}
                onAnswerLinesChange={
                    interactive ? onQuestionAnswerLinesChange : () => {}
                }
                onAnswerLineSpacingChange={
                    interactive ? onQuestionAnswerLineSpacingChange : () => {}
                }
                onAnswerLineStyleChange={
                    interactive ? onQuestionAnswerLineStyleChange : () => {}
                }
                onQuestionImageSizeChange={
                    interactive ? onQuestionImageSizeChange : () => {}
                }
                onColumnsChange={interactive ? onColumnsChange : () => {}}
            />
        );
    }

    function createSectionTemplateProps(
        targetPaper: GeneratedPaper,
        section: GeneratedPaperSection,
        interactive: boolean,
        canMoveUp: boolean,
        canMoveDown: boolean,
    ): SectionTemplateProps {
        const sectionIndex = targetPaper.sections.findIndex(
            (candidate) => candidate.id === section.id,
        );
        const sharedNumber = sharedNumberPresentation(
            targetPaper.sections,
            sectionIndex,
        );

        return {
            section,
            index: sectionIndex,
            headingNumber: sectionHeadingNumber(
                targetPaper.sections,
                sectionIndex,
            ),
            showHeadingNumber: sharedNumber.showNumber,
            partLabelEnglish: sharedNumber.englishPart,
            partLabelUrdu: sharedNumber.urduPart,
            questionNumberOffset: 0,
            numberingFormat: 'numeric',
            hideHeadingMarks: true,
            showCorrectAnswers: false,
            canMoveUp: interactive && canMoveUp,
            canMoveDown: interactive && canMoveDown,
            onEditSection: interactive ? onEditSection : () => {},
            onDeleteSection: interactive ? onDeleteSection : () => {},
            onMoveUp: interactive
                ? (sectionId) => onMoveSection(sectionId, -1)
                : () => {},
            onMoveDown: interactive
                ? (sectionId) => onMoveSection(sectionId, 1)
                : () => {},
            onShuffleQuestions: interactive ? onShuffleQuestions : () => {},
            onAddRandomQuestion: interactive ? onAddRandomQuestion : () => {},
            onAddCustomQuestion: interactive ? onAddCustomQuestion : () => {},
            onEditQuestion: interactive ? onEditQuestion : () => {},
            onRandomQuestion: interactive ? onRandomQuestion : () => {},
            onPickQuestion: interactive ? onPickQuestion : () => {},
            onRemoveQuestion: interactive ? onRemoveQuestion : () => {},
            onAnswerLinesChange: interactive
                ? onQuestionAnswerLinesChange
                : () => {},
            onAnswerLineSpacingChange: interactive
                ? onQuestionAnswerLineSpacingChange
                : () => {},
            onAnswerLineStyleChange: interactive
                ? onQuestionAnswerLineStyleChange
                : () => {},
            onQuestionImageSizeChange: interactive
                ? onQuestionImageSizeChange
                : () => {},
            onColumnsChange: interactive ? onColumnsChange : () => {},
        };
    }

    function sectionPageBreak(
        targetPaper: GeneratedPaper,
        logicalSections: GeneratedPaperSection[],
        logicalIndex: number,
    ): ReactNode {
        const previous = logicalSections[logicalIndex - 1];
        const current = logicalSections[logicalIndex];

        if (
            !settings.separateObjectiveSubjectivePages ||
            !previous ||
            !current ||
            (previous.category === 'Objective Questions') ===
                (current.category === 'Objective Questions')
        ) {
            return null;
        }

        return (
            <>
                <div
                    data-paper-section-page-break
                    aria-hidden="true"
                    className="h-0 shrink-0"
                    style={{ marginBottom: `-${settings.sectionSpacing}mm` }}
                />
                <div
                    data-paper-continuation-header
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-y border-black px-1 py-1 leading-snug break-inside-avoid"
                    style={{ fontSize: `${Math.min(settings.headerSize, 12)}px` }}
                >
                    <span className="min-w-0">
                        <strong>Class: </strong>
                        <QuestionContent
                            as="span"
                            inline
                            value={targetPaper.header.className}
                        />
                    </span>
                    <span className="min-w-0 break-words">
                        <strong>Subject: </strong>
                        <QuestionContent
                            as="span"
                            inline
                            value={targetPaper.header.subject}
                        />
                    </span>
                    <span>
                        <strong>Marks: </strong>
                        {paperTotalMarks(targetPaper) || null}
                    </span>
                    <span>
                        <strong>Time: </strong>
                        {targetPaper.header.duration}
                    </span>
                    <span className="inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap">
                        <strong>Date: </strong>
                        <span className="inline-block min-w-[30mm] border-b border-black text-center">
                            {formatPaperHeaderDate(targetPaper.header.date) ||
                                '\u00a0'}
                        </span>
                    </span>
                </div>
            </>
        );
    }

    function renderFederalPaperSections(
        targetPaper: GeneratedPaper,
        interactive: boolean,
    ): ReactNode[] {
        const logicalSections = targetPaper.sections.filter(
            (section) => section.orRole !== 'alternative',
        );
        const sectionKey = (section: GeneratedPaperSection): string => {
            if (section.category === 'Objective Questions') {
                return OBJECTIVE_PAPER_SECTION_KEY;
            }

            if (section.multipart) {
                return `multipart:${section.multipart.groupId ?? section.id}`;
            }

            return `subjective:${section.questionTypeId ?? section.id}`;
        };
        const encounteredKeys = [
            ...new Set(logicalSections.map((section) => sectionKey(section))),
        ];
        const orderedKeys = encounteredKeys.includes(
            OBJECTIVE_PAPER_SECTION_KEY,
        )
            ? [
                  OBJECTIVE_PAPER_SECTION_KEY,
                  ...encounteredKeys.filter(
                      (key) => key !== OBJECTIVE_PAPER_SECTION_KEY,
                  ),
              ]
            : encounteredKeys;
        const headingIndexByKey = new Map(
            orderedKeys.map((key, index) => [key, index]),
        );

        return targetPaper.sections.map((section, sectionIndex) => {
            if (section.orRole === 'alternative') {
                return null;
            }

            const logicalIndex = logicalSections.findIndex(
                (candidate) => candidate.id === section.id,
            );
            const key = sectionKey(section);
            const previous = logicalSections[logicalIndex - 1];
            const groupedSections = logicalSections.filter(
                (candidate) => sectionKey(candidate) === key,
            );
            const showHeading = !previous || sectionKey(previous) !== key;
            const totalMarks = paperTotalMarks({
                ...targetPaper,
                sections: groupedSections,
            });
            const formulaMarks =
                !section.multipart &&
                groupedSections.every(
                    (candidate) => candidate.marksEach === section.marksEach,
                )
                    ? section.marksEach
                    : undefined;
            const questionCount =
                formulaMarks === undefined
                    ? undefined
                    : groupedSections.reduce(
                          (total, candidate) =>
                              total + candidate.requiredQuestions,
                          0,
                      );
            const heading = showHeading ? (
                <PaperSectionHeading
                    index={headingIndexByKey.get(key) ?? 0}
                    medium={targetPaper.sectioning?.medium ?? 'English'}
                    settings={settings}
                    totalMarks={totalMarks}
                    questionCount={questionCount}
                    marksEach={formulaMarks}
                    federal
                />
            ) : null;
            const canMoveUp = logicalIndex > 0;
            const canMoveDown = logicalIndex < logicalSections.length - 1;
            const pageBreak = sectionPageBreak(
                targetPaper,
                logicalSections,
                logicalIndex,
            );

            if (
                section.category === 'Objective Questions' ||
                section.multipart
            ) {
                return (
                    <div key={section.id} className="contents">
                        {pageBreak}
                        {heading}
                        {renderPaperSection(
                            targetPaper,
                            section,
                            sectionIndex,
                            interactive,
                            canMoveUp,
                            canMoveDown,
                        )}
                    </div>
                );
            }

            const alternative = section.orGroupId
                ? targetPaper.sections.find(
                      (candidate) =>
                          candidate.orGroupId === section.orGroupId &&
                          candidate.orRole === 'alternative',
                  )
                : undefined;

            if (
                !alternative &&
                !section.federalSingleQuestion &&
                !section.federalOrFallback
            ) {
                return (
                    <div key={section.id} className="contents">
                        {pageBreak}
                        {heading}
                        {renderPaperSection(
                            targetPaper,
                            section,
                            sectionIndex,
                            interactive,
                            canMoveUp,
                            canMoveDown,
                        )}
                    </div>
                );
            }

            return (
                <div key={section.orGroupId ?? section.id} className="contents">
                    {pageBreak}
                    {heading}
                    <FederalSubjectiveOrSection
                        primary={createSectionTemplateProps(
                            targetPaper,
                            section,
                            interactive,
                            canMoveUp,
                            canMoveDown,
                        )}
                        alternative={
                            alternative &&
                            (!section.federalOrFallback ||
                                alternative.questions.length > 0)
                                ? createSectionTemplateProps(
                                      targetPaper,
                                      alternative,
                                      interactive,
                                      false,
                                      false,
                                  )
                                : undefined
                        }
                    />
                </div>
            );
        });
    }

    function renderPaperSections(
        targetPaper: GeneratedPaper,
        interactive: boolean,
    ): ReactNode[] {
        if (
            settings.paperLayout === 'federal-board' &&
            !targetPaper.sectioning?.custom
        ) {
            return renderFederalPaperSections(targetPaper, interactive);
        }

        const logicalSections = targetPaper.sections.filter(
            (section) => section.orRole !== 'alternative',
        );
        const showObjectiveSection =
            targetPaper.sectioning?.showObjectiveSection !== false;
        const subjectiveHeadingIndexByKey = new Map<string, number>();

        for (const logicalSection of logicalSections) {
            const key = logicalSection.paperSectionKey;

            if (
                key &&
                key !== OBJECTIVE_PAPER_SECTION_KEY &&
                !subjectiveHeadingIndexByKey.has(key)
            ) {
                subjectiveHeadingIndexByKey.set(
                    key,
                    subjectiveHeadingIndexByKey.size +
                        (showObjectiveSection ? 1 : 0),
                );
            }
        }

        return targetPaper.sections.map((section, sectionIndex) => {
            if (section.orRole === 'alternative') {
                return null;
            }

            const logicalIndex = logicalSections.findIndex(
                (candidate) => candidate.id === section.id,
            );
            const previousLogicalSection = logicalSections[logicalIndex - 1];
            const pageBreak = sectionPageBreak(
                targetPaper,
                logicalSections,
                logicalIndex,
            );
            const showPaperSectionHeading = Boolean(
                targetPaper.sectioning?.active &&
                settings.showSections &&
                section.paperSectionKey &&
                (showObjectiveSection ||
                    section.paperSectionKey !== OBJECTIVE_PAPER_SECTION_KEY) &&
                section.paperSectionKey !==
                    previousLogicalSection?.paperSectionKey,
            );
            const paperSectionHeadingIndex =
                section.paperSectionKey === OBJECTIVE_PAPER_SECTION_KEY
                    ? 0
                    : subjectiveHeadingIndexByKey.get(
                          section.paperSectionKey ?? '',
                      );
            const paperSectionHeading =
                showPaperSectionHeading &&
                paperSectionHeadingIndex !== undefined ? (
                    <PaperSectionHeading
                        index={paperSectionHeadingIndex}
                        medium={targetPaper.sectioning?.medium ?? 'English'}
                        settings={settings}
                        labelEnglish={
                            section.paperSectionKey ===
                            OBJECTIVE_PAPER_SECTION_KEY
                                ? targetPaper.sectioning?.objectiveLabelEnglish
                                : targetPaper.sectioning?.groups.find(
                                      (group) =>
                                          `configured:${group.id}` ===
                                          section.paperSectionKey,
                                  )?.labelEnglish
                        }
                        labelUrdu={
                            section.paperSectionKey ===
                            OBJECTIVE_PAPER_SECTION_KEY
                                ? targetPaper.sectioning?.objectiveLabelUrdu
                                : targetPaper.sectioning?.groups.find(
                                      (group) =>
                                          `configured:${group.id}` ===
                                          section.paperSectionKey,
                                  )?.labelUrdu
                        }
                    />
                ) : null;
            const primary = renderPaperSection(
                targetPaper,
                section,
                sectionIndex,
                interactive,
                logicalIndex > 0,
                logicalIndex >= 0 && logicalIndex < logicalSections.length - 1,
            );
            const groupSections =
                section.orRole === 'primary' && section.orGroupId
                    ? targetPaper.sections.filter(
                          (candidate) =>
                              candidate.orGroupId === section.orGroupId,
                      )
                    : [];

            if (groupSections.length < 2) {
                return (
                    <div key={section.id} className="contents">
                        {pageBreak}
                        {paperSectionHeading}
                        {primary}
                    </div>
                );
            }

            const renderedGroupSections = groupSections.map((groupSection) =>
                groupSection.id === section.id
                    ? primary
                    : renderPaperSection(
                          targetPaper,
                          groupSection,
                          targetPaper.sections.findIndex(
                              (candidate) => candidate.id === groupSection.id,
                          ),
                          interactive,
                          false,
                          false,
                      ),
            );
            const label = resolveOrGroupLabel(settings, section.orLabel);
            const sideBySide = settings.orGroupLayout === 'side-by-side';
            const groupChildren = renderedGroupSections.flatMap(
                (renderedSection, index) =>
                    index === renderedGroupSections.length - 1
                        ? [
                              <div
                                  key={`or-member-${index}`}
                                  className="min-w-0"
                              >
                                  {renderedSection}
                              </div>,
                          ]
                        : [
                              <div
                                  key={`or-member-${index}`}
                                  className="min-w-0"
                              >
                                  {renderedSection}
                              </div>,
                              <OrGroupDivider
                                  key={`or-divider-${index}`}
                                  label={label}
                                  settings={settings}
                                  orientation={
                                      sideBySide ? 'vertical' : 'horizontal'
                                  }
                              />,
                          ],
            );

            return (
                <div key={section.orGroupId ?? section.id} className="contents">
                    {pageBreak}
                    {paperSectionHeading}
                    <div
                        data-or-group
                        data-or-layout={settings.orGroupLayout}
                        className={cn(
                            sideBySide ? 'grid items-stretch' : 'flex flex-col',
                        )}
                        style={
                            sideBySide
                                ? {
                                      gridTemplateColumns: renderedGroupSections
                                          .map((_, index) =>
                                              index ===
                                              renderedGroupSections.length - 1
                                                  ? 'minmax(0, 1fr)'
                                                  : 'minmax(0, 1fr) auto',
                                          )
                                          .join(' '),
                                      columnGap: `${settings.orGroupGap}mm`,
                                  }
                                : { rowGap: `${settings.orGroupGap}mm` }
                        }
                    >
                        {groupChildren}
                    </div>
                </div>
            );
        });
    }
    function renderActivePaper() {
        const PaperElement = combinedPrint ? 'article' : 'main';
        const chapterNumbers =
            paper.chapterNumbersText ??
            (paper.selectedChapterNumbers === undefined
                ? fallbackChapterNumbers
                : paperChapterNumbers(paper));
        const header = (
            <PaperHeader
                template={settings.headerTemplate}
                chapterNumbers={chapterNumbers}
                header={{
                    ...paper.header,
                    marks: totalMarks || null,
                    type: answersTitle
                        ? `${answersTitle}${numSets > 1 ? ` — Set ${setLabelFor(activeSetIndex)}` : ''}`
                        : paper.header.type,
                }}
                logoUrl={defaultWatermarkLogoUrl}
                address={effectiveSchoolAddress}
                showAddress={effectiveSchoolAddress.trim() !== ''}
                schoolNameSize={settings.schoolNameSize}
                addressSize={settings.addressSize}
                onChange={answersTitle ? () => {} : onHeaderChange}
                onChapterNumbersChange={
                    !answersTitle &&
                    !previewOnly &&
                    onChapterNumbersChange &&
                    (paper.chapterNumbersText !== undefined ||
                        (paper.selectedChapterNumbers?.length ??
                            0) > 0 ||
                        fallbackChapterNumbers !== '')
                        ? onChapterNumbersChange
                        : undefined
                }
                paddingX={settings.headerPaddingX}
                paddingY={settings.headerPaddingY}
            />
        );

        return (
            <PaperElement
                data-print-paper
                data-combined-paper={combinedPrint ? '' : undefined}
                onDoubleClick={(event) => {
                    if (previewOnly || !onQuestionImageChange) {
                        return;
                    }

                    const target = event.target;

                    if (
                        !(target instanceof HTMLImageElement) ||
                        target.closest('.katex')
                    ) {
                        return;
                    }

                    const question = target.closest<HTMLElement>(
                        '[data-paper-section-id][data-paper-question-id]',
                    );

                    if (
                        !question?.dataset.paperSectionId ||
                        !question.dataset.paperQuestionId
                    ) {
                        return;
                    }

                    event.preventDefault();
                    setImageTarget({
                        selectionId: ++imageSelectionSerial.current,
                        image: target,
                        sectionId: question.dataset.paperSectionId,
                        questionId: question.dataset.paperQuestionId,
                    });
                }}
                data-repeat-table-headers={
                    settings.repeatTableHeaders ? 'true' : undefined
                }
                data-paper-set-index={activeSetIndex}
                data-paper-copy-index={0}
                data-paper-forced-page-break={
                    separateCategoryPages ||
                    (bubbleSheetVisible &&
                        !bubbleSheetOnly &&
                        settings.bubbleSheetMode === 'separate-page')
                        ? 'true'
                        : undefined
                }
                style={
                    combinedPrint
                        ? {
                              ...paperShellStyle,
                              width: '100%',
                              minHeight: 0,
                              padding: 0,
                          }
                        : paperShellStyle
                }
                className={
                    combinedPrint
                        ? 'relative'
                        : 'relative mx-auto overflow-hidden bg-white shadow-sm shadow-slate-900/10 print:overflow-visible print:shadow-none'
                }
            >
                {!combinedPrint && (
                    <PaperWatermark
                        type={settings.watermarkType}
                        schoolName={paper.header.schoolName}
                        logoUrl={activeWatermarkLogoUrl}
                        textSize={settings.watermarkTextSize}
                        logoSize={settings.watermarkLogoSize}
                        opacity={watermarkOpacity}
                        pageHeightMm={pageDims.height}
                        marginTopMm={settings.marginTop}
                        marginBottomMm={settings.marginBottom}
                    />
                )}
                <div className="relative z-10">
                    {combinedPrint === 'compact-header' ? (
                        <CompactPrintHeader
                            header={{
                                ...paper.header,
                                marks: totalMarks || paper.header.marks,
                            }}
                            chapterNumbers={chapterNumbers}
                        />
                    ) : combinedPrint ? (
                        <div data-combined-paper-header inert>
                            {header}
                        </div>
                    ) : (
                        header
                    )}
                    <div
                        className="flex flex-col"
                        style={{
                            marginTop: `${settings.sectionSpacing}mm`,
                            gap: `${settings.sectionSpacing}mm`,
                        }}
                    >
                        {showsPaper && bubbleSheetVisible && (
                            <BubbleSheet
                                count={settings.bubbleSheetQuestionCount}
                                medium={bubbleSheetMedium}
                                settings={settings}
                                onEditHeading={
                                    combinedPrint
                                        ? undefined
                                        : () => setIsBubbleSheetHeadingEditorOpen(true)
                                }
                                pageBreakAfter={
                                    !bubbleSheetOnly &&
                                    settings.bubbleSheetMode ===
                                        'separate-page' &&
                                    paper.sections.length > 0
                                }
                            />
                        )}
                        {bubbleSheetOnly ? null : activeViewMode ===
                          'answer_key' ? (
                            <AnswerKeySheet
                                paper={paper}
                                setIndex={activeSetIndex}
                                showSetLabel={numSets > 1}
                                settings={settings}
                                style={{}}
                            />
                        ) : activeViewMode === 'subjective_answers' ? (
                            <SubjectiveAnswerSheet
                                paper={paper}
                                setIndex={activeSetIndex}
                                showSetLabel={numSets > 1}
                                settings={settings}
                                style={{}}
                            />
                        ) : (
                            renderPaperSections(paper, !combinedPrint)
                        )}
                    </div>
                </div>
            </PaperElement>
        );
    }

    function handleBackClick() {
        if (isStandaloneBubbleSheet) {
            onGoBack();

            return;
        }

        if (savedPaperId !== null && !isDirty) {
            onGoBack();
        } else {
            setIsConfirmingBack(true);
        }
    }

    if (combinedPrint) {
        return (
            <ArabicQuestionFontProvider enabled={enableArabicFont}>
                {combinedPrint === 'full-header' && <style>{pageRule}</style>}
                {renderActivePaper()}
            </ArabicQuestionFontProvider>
        );
    }

    if (showESheet && !isStandaloneBubbleSheet) {
        return (
            <Suspense
                fallback={
                    <div className="py-12 text-center text-sm text-slate-500">
                        Loading E-Sheet…
                    </div>
                }
            >
                <ESheetView
                    paper={paper}
                    setIndex={activeSetIndex}
                    scope={paper.scope ?? eSheetScope}
                    settings={settings}
                    schoolLogoUrl={defaultWatermarkLogoUrl}
                    onBack={() => setShowESheet(false)}
                />
            </Suspense>
        );
    }

    return (
        <ArabicQuestionFontProvider enabled={enableArabicFont}>
            <div
                data-paper-shell
                data-paper-preview-only={previewOnly ? '' : undefined}
                className="w-full space-y-3"
            >
                <div className={paperToolbarClass}>
                    <div className={previewOnly ? 'hidden' : 'contents'}>
                        {!isStandaloneBubbleSheet && (
                            <>
                                {!previewOnly && (
                                    <button
                                        type="button"
                                        onClick={onAddSection}
                                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                                    >
                                        <PlusIcon className="size-3.5" />
                                        Add Section
                                    </button>
                                )}
                                {!previewOnly && (
                                    <button
                                        type="button"
                                        onClick={() => setShowESheet(true)}
                                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                                    >
                                        <FileTextIcon className="size-3.5" />
                                        E-Sheet
                                    </button>
                                )}
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={
                                        activeViewMode === 'answer_key'
                                    }
                                    onClick={() =>
                                        onViewModeChange(
                                            activeViewMode === 'answer_key'
                                                ? 'paper'
                                                : 'answer_key',
                                        )
                                    }
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <KeyRoundIcon className="size-3.5 text-slate-400" />
                                    <span>Answer Key</span>
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                            activeViewMode === 'answer_key'
                                                ? 'bg-brand-600'
                                                : 'bg-slate-200 dark:bg-slate-700',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                                activeViewMode === 'answer_key'
                                                    ? 'translate-x-3.5'
                                                    : 'translate-x-0',
                                            )}
                                        />
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={
                                        activeViewMode === 'answers_on_paper'
                                    }
                                    onClick={() =>
                                        onViewModeChange(
                                            activeViewMode ===
                                                'answers_on_paper'
                                                ? 'paper'
                                                : 'answers_on_paper',
                                        )
                                    }
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <CheckIcon className="size-3.5 text-slate-400" />
                                    <span>Answers on Paper</span>
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                            activeViewMode ===
                                                'answers_on_paper'
                                                ? 'bg-brand-600'
                                                : 'bg-slate-200 dark:bg-slate-700',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                                activeViewMode ===
                                                    'answers_on_paper'
                                                    ? 'translate-x-3.5'
                                                    : 'translate-x-0',
                                            )}
                                        />
                                    </span>
                                </button>
                                {canViewSubjectiveAnswers && (
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={
                                            activeViewMode ===
                                            'subjective_answers'
                                        }
                                        onClick={() =>
                                            onViewModeChange(
                                                activeViewMode ===
                                                    'subjective_answers'
                                                    ? 'paper'
                                                    : 'subjective_answers',
                                            )
                                        }
                                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        <BookOpenIcon className="size-3.5 text-slate-400" />
                                        <span>Subjective Answers</span>
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                                activeViewMode ===
                                                    'subjective_answers'
                                                    ? 'bg-brand-600'
                                                    : 'bg-slate-200 dark:bg-slate-700',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                                    activeViewMode ===
                                                        'subjective_answers'
                                                        ? 'translate-x-3.5'
                                                        : 'translate-x-0',
                                                )}
                                            />
                                        </span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={
                                        settings.objectiveOptionBubblesEnabled
                                    }
                                    onClick={() =>
                                        onSettingsChange({
                                            objectiveOptionBubblesEnabled:
                                                !settings.objectiveOptionBubblesEnabled,
                                        })
                                    }
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <CircleDotIcon className="size-3.5 text-slate-400" />
                                    <span>Circular Labels</span>
                                    <span className="font-bold">
                                        {settings.objectiveOptionBubblesEnabled
                                            ? 'On'
                                            : 'Off'}
                                    </span>
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                            settings.objectiveOptionBubblesEnabled
                                                ? 'bg-brand-600'
                                                : 'bg-slate-200 dark:bg-slate-700',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                                settings.objectiveOptionBubblesEnabled
                                                    ? 'translate-x-3.5'
                                                    : 'translate-x-0',
                                            )}
                                        />
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    role="switch"
                                    title="Print objective and subjective questions on separate pages"
                                    aria-checked={
                                        settings.separateObjectiveSubjectivePages
                                    }
                                    onClick={() =>
                                        onSettingsChange({
                                            separateObjectiveSubjectivePages:
                                                !settings.separateObjectiveSubjectivePages,
                                        })
                                    }
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <span>Separate pages</span>
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                            settings.separateObjectiveSubjectivePages
                                                ? 'bg-brand-600'
                                                : 'bg-slate-200 dark:bg-slate-700',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                                settings.separateObjectiveSubjectivePages
                                                    ? 'translate-x-3.5'
                                                    : 'translate-x-0',
                                            )}
                                        />
                                    </span>
                                </button>
                            </>
                        )}
                        <div ref={bubbleSheetMenuRef} className="relative">
                            <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={isBubbleSheetMenuOpen}
                                onClick={() => {
                                    setIsSetsMenuOpen(false);
                                    setIsBubbleSheetMenuOpen((open) => !open);
                                }}
                                className={cn(
                                    'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                                    bubbleSheetVisible
                                        ? 'border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20'
                                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
                                )}
                            >
                                <CircleDotIcon className="size-3.5" />
                                <span>Bubbles</span>
                                <span className="font-bold tabular-nums">
                                    {bubbleSheetVisible
                                        ? settings.bubbleSheetQuestionCount
                                        : 'Off'}
                                </span>
                                <ChevronDownIcon
                                    className={cn(
                                        'size-3 opacity-60 transition-transform',
                                        isBubbleSheetMenuOpen && 'rotate-180',
                                    )}
                                />
                            </button>
                            {isBubbleSheetMenuOpen && (
                                <div
                                    role="menu"
                                    className="absolute top-full left-0 z-30 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900"
                                >
                                    {!isStandaloneBubbleSheet && (
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={
                                                settings.bubbleSheetEnabled
                                            }
                                            onClick={() =>
                                                onSettingsChange({
                                                    bubbleSheetEnabled:
                                                        !settings.bubbleSheetEnabled,
                                                })
                                            }
                                            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                        >
                                            <span>Show bubble sheet</span>
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                                    settings.bubbleSheetEnabled
                                                        ? 'bg-brand-600'
                                                        : 'bg-slate-200 dark:bg-slate-700',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                                        settings.bubbleSheetEnabled
                                                            ? 'translate-x-3.5'
                                                            : 'translate-x-0',
                                                    )}
                                                />
                                            </span>
                                        </button>
                                    )}

                                    <div
                                        className={cn(
                                            'mt-2 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800',
                                            !bubbleSheetVisible &&
                                                'pointer-events-none opacity-45',
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                Questions
                                            </span>
                                            <div className="flex h-7 items-center overflow-hidden rounded-md border border-slate-200 dark:border-slate-700">
                                                <button
                                                    type="button"
                                                    aria-label="Decrease bubble questions"
                                                    onClick={() =>
                                                        onSettingsChange({
                                                            bubbleSheetQuestionCount:
                                                                Math.max(
                                                                    1,
                                                                    settings.bubbleSheetQuestionCount -
                                                                        1,
                                                                ),
                                                        })
                                                    }
                                                    className="flex h-full w-7 cursor-pointer items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                >
                                                    <MinusIcon className="size-3" />
                                                </button>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={200}
                                                    value={
                                                        settings.bubbleSheetQuestionCount
                                                    }
                                                    aria-label="Bubble questions"
                                                    onChange={(event) =>
                                                        onSettingsChange({
                                                            bubbleSheetQuestionCount:
                                                                Math.max(
                                                                    1,
                                                                    Math.min(
                                                                        200,
                                                                        Number(
                                                                            event
                                                                                .target
                                                                                .value,
                                                                        ) || 1,
                                                                    ),
                                                                ),
                                                        })
                                                    }
                                                    className="h-full w-10 [appearance:textfield] border-x border-slate-200 bg-white text-center text-xs font-semibold text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                                />
                                                <button
                                                    type="button"
                                                    aria-label="Increase bubble questions"
                                                    onClick={() =>
                                                        onSettingsChange({
                                                            bubbleSheetQuestionCount:
                                                                Math.min(
                                                                    200,
                                                                    settings.bubbleSheetQuestionCount +
                                                                        1,
                                                                ),
                                                        })
                                                    }
                                                    className="flex h-full w-7 cursor-pointer items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                >
                                                    <PlusIcon className="size-3" />
                                                </button>
                                            </div>
                                        </div>

                                        {isStandaloneBubbleSheet ? (
                                            <label className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                    Medium
                                                </span>
                                                <select
                                                    value={bubbleSheetMedium}
                                                    onChange={(event) =>
                                                        onBubbleSheetMediumChange(
                                                            event.target
                                                                .value as ContentMedium,
                                                        )
                                                    }
                                                    className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                                >
                                                    <option value="English">
                                                        English
                                                    </option>
                                                    <option value="Urdu">
                                                        Urdu
                                                    </option>
                                                    <option value="Both">
                                                        Both
                                                    </option>
                                                </select>
                                            </label>
                                        ) : (
                                            <label className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                    Print
                                                </span>
                                                <select
                                                    value={
                                                        settings.bubbleSheetMode
                                                    }
                                                    onChange={(event) => {
                                                        onViewModeChange(
                                                            'paper',
                                                        );
                                                        onSettingsChange({
                                                            bubbleSheetEnabled: true,
                                                            bubbleSheetMode:
                                                                event.target
                                                                    .value as PaperSettings['bubbleSheetMode'],
                                                        });
                                                    }}
                                                    className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                                >
                                                    <option value="inline">
                                                        Same page
                                                    </option>
                                                    <option value="separate-page">
                                                        Questions next page
                                                    </option>
                                                    <option value="only">
                                                        Only sheet
                                                    </option>
                                                </select>
                                            </label>
                                        )}

                                        <div className="grid grid-cols-3 gap-1.5">
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={
                                                    settings.bubbleSheetHeadingEnabled
                                                }
                                                onClick={() =>
                                                    onSettingsChange({
                                                        bubbleSheetHeadingEnabled:
                                                            !settings.bubbleSheetHeadingEnabled,
                                                    })
                                                }
                                                className={cn(
                                                    'h-7 cursor-pointer rounded-md px-2 text-[11px] font-semibold transition-colors',
                                                    settings.bubbleSheetHeadingEnabled
                                                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                                                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                                                )}
                                            >
                                                Heading
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsBubbleSheetMenuOpen(
                                                        false,
                                                    );
                                                    setIsBubbleSheetHeadingEditorOpen(
                                                        true,
                                                    );
                                                }}
                                                aria-label="Edit bubble sheet heading"
                                                title="Edit bubble sheet heading"
                                                className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-md bg-slate-100 px-2 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                            >
                                                <PencilIcon className="size-3" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onSettingsChange({
                                                        bubbleSheetNumberFormat:
                                                            settings.bubbleSheetNumberFormat ===
                                                            'number'
                                                                ? 'question'
                                                                : 'number',
                                                    })
                                                }
                                                className="h-7 cursor-pointer rounded-md bg-slate-100 px-2 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                            >
                                                {settings.bubbleSheetNumberFormat ===
                                                'number'
                                                    ? '1, 2, 3'
                                                    : 'Q.1, Q.2'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                        {!isStandaloneBubbleSheet && (
                            <div ref={setsMenuRef} className="relative">
                                <button
                                    type="button"
                                    aria-haspopup="menu"
                                    aria-expanded={isSetsMenuOpen}
                                    onClick={() => {
                                        setIsBubbleSheetMenuOpen(false);
                                        setIsSetsMenuOpen((open) => !open);
                                    }}
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <ShuffleIcon className="size-3.5 text-slate-400" />
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Sets
                                    </span>
                                    <span>{numSets}</span>
                                    <ChevronDownIcon
                                        className={cn(
                                            'size-3 text-slate-400 transition-transform',
                                            isSetsMenuOpen && 'rotate-180',
                                        )}
                                    />
                                </button>
                                {isSetsMenuOpen && (
                                    <div
                                        role="menu"
                                        className="absolute top-full left-0 z-30 mt-1.5 min-w-36 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900"
                                    >
                                        <div className="space-y-0.5">
                                            {[1, 2, 3].map((n) => (
                                                <button
                                                    key={n}
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                        onNumSetsChange(n);

                                                        if (
                                                            activeSetIndex >= n
                                                        ) {
                                                            onActiveSetChange(
                                                                n - 1,
                                                            );
                                                        }
                                                    }}
                                                    className={cn(
                                                        'flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs font-semibold transition-colors',
                                                        numSets === n
                                                            ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                                                            : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800',
                                                    )}
                                                >
                                                    <span>{n}</span>
                                                </button>
                                            ))}
                                        </div>
                                        {numSets > 1 && (
                                            <>
                                                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                                                <div className="flex items-center gap-1">
                                                    {SET_LABELS.slice(
                                                        0,
                                                        numSets,
                                                    ).map((label, index) => (
                                                        <button
                                                            key={label}
                                                            type="button"
                                                            role="menuitem"
                                                            onClick={() =>
                                                                onActiveSetChange(
                                                                    index,
                                                                )
                                                            }
                                                            className={cn(
                                                                'flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-xs font-semibold transition-colors',
                                                                activeSetIndex ===
                                                                    index
                                                                    ? 'bg-brand-600 text-white'
                                                                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800',
                                                            )}
                                                        >
                                                            <span>{label}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                        <Select
                            value={String(settings.printCopies)}
                            onValueChange={(value) =>
                                onSettingsChange({ printCopies: Number(value) })
                            }
                        >
                            <SelectTrigger
                                aria-label="Copies per set"
                                className="h-9 w-auto min-w-0 gap-1.5 rounded-lg border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                            >
                                <CopyIcon className="size-3.5 text-slate-400" />
                                <span className="text-slate-500 dark:text-slate-400">Copies</span>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent align="start">
                                {[1, 2, 3, 4].map((count) => (
                                    <SelectItem key={count} value={String(count)}>
                                        {count}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={settings.sideBySideCopiesEnabled}
                            onClick={() =>
                                onSettingsChange({
                                    sideBySideCopiesEnabled:
                                        !settings.sideBySideCopiesEnabled,
                                })
                            }
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <span>Side by side</span>
                            <span
                                aria-hidden="true"
                                className={cn(
                                    'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                                    settings.sideBySideCopiesEnabled
                                        ? 'bg-brand-600'
                                        : 'bg-slate-200 dark:bg-slate-700',
                                )}
                            >
                                <span
                                    className={cn(
                                        'size-3.5 rounded-full bg-white shadow-sm transition-transform',
                                        settings.sideBySideCopiesEnabled
                                            ? 'translate-x-3.5'
                                            : 'translate-x-0',
                                    )}
                                />
                            </span>
                        </button>
                        <Select
                            value={settings.orientation}
                            onValueChange={(value) =>
                                onSettingsChange({
                                    orientation:
                                        value === 'landscape' ? 'landscape' : 'portrait',
                                })
                            }
                        >
                            <SelectTrigger
                                aria-label="Paper orientation"
                                className="h-9 w-auto min-w-0 gap-1.5 rounded-lg border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                            >
                                {settings.orientation === 'portrait' ? (
                                    <RectangleVerticalIcon className="size-3.5 text-slate-400" />
                                ) : (
                                    <RectangleHorizontalIcon className="size-3.5 text-slate-400" />
                                )}
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent align="end">
                                <SelectItem value="portrait">Portrait</SelectItem>
                                <SelectItem value="landscape">Landscape</SelectItem>
                            </SelectContent>
                        </Select>
                        {!isStandaloneBubbleSheet &&
                            isDraft &&
                            savedPaperId !== null && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                                    <span className="size-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                                    Draft
                                </span>
                            )}
                    </div>
                    <div className="contents">
                        {toolbarExtras}
                        {!isStandaloneBubbleSheet && !previewOnly && (
                            <>
                                <button
                                    type="button"
                                    onClick={onSaveDraft}
                                    disabled={isSavingDraft || isSavingPaper}
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                                >
                                    {isSavingDraft ? (
                                        <>
                                            <Loader2Icon className="size-4 animate-spin" />
                                            Saving…
                                        </>
                                    ) : (
                                        <>
                                            <BookmarkIcon className="size-3.5" />
                                            Save as Draft
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={onOpenSavePaperModal}
                                    disabled={isSavingPaper || isSavingDraft}
                                    className={cn(
                                        'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                                        savedPaperId !== null && !isDirty
                                            ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-400'
                                            : savedPaperId !== null && isDirty
                                              ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400'
                                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
                                    )}
                                >
                                    {isSavingPaper ? (
                                        <>
                                            <Loader2Icon className="size-4 animate-spin" />
                                            Saving…
                                        </>
                                    ) : savedPaperId !== null && !isDirty ? (
                                        <>
                                            <CheckIcon className="size-3.5" />
                                            Saved
                                        </>
                                    ) : savedPaperId !== null && isDirty ? (
                                        <>
                                            <SaveIcon className="size-3.5" />
                                            Save Paper
                                            <span className="size-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                                        </>
                                    ) : (
                                        <>
                                            <SaveIcon className="size-3.5" />
                                            Save Paper
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={onQuickSavePaper}
                                    disabled={isSavingPaper || isSavingDraft}
                                    title="Save with the prefilled paper details"
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-400 dark:hover:bg-brand-500/20"
                                >
                                    <SaveIcon className="size-3.5" />
                                    Auto Save Paper
                                </button>
                                <button
                                    type="button"
                                    onClick={onOpenSaveAsTemplate}
                                    title="Save as template"
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    <LayoutTemplateIcon className="size-3.5" />
                                    Save as Template
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={onDownloadPdf}
                            disabled={isDownloadingPdf}
                            title="Direct PDF download with the full paper layout"
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
                        >
                            {isDownloadingPdf ? (
                                <Loader2Icon className="size-3.5 animate-spin" />
                            ) : (
                                <DownloadIcon className="size-3.5" />
                            )}
                            {isDownloadingPdf
                                ? 'Downloading PDF…'
                                : 'Download PDF'}
                        </button>
                        <button
                            type="button"
                            onClick={onPrintAllSets}
                            title={
                                settings.sideBySideCopiesEnabled
                                    ? 'Adjust Scale in the print dialog'
                                    : 'Print now, or choose Save as PDF in the browser dialog'
                            }
                            className={paperToolbarPrintClass}
                        >
                            <PrinterIcon className="size-3.5" />
                            {printJobs.length > 1
                                ? `Print ${printJobs.length} Papers`
                                : 'Print / Save PDF'}
                        </button>
                    </div>
                </div>

                {missingFederalAlternatives > 0 && (
                    <p
                        role="status"
                        className="text-center text-sm text-slate-600 dark:text-slate-300 print:hidden"
                    >
                        {missingFederalAlternatives === 1
                            ? '1 question will print without an OR alternative.'
                            : `${missingFederalAlternatives} questions will print without OR alternatives.`}
                    </p>
                )}
                <style>{pageRule}</style>
                {renderActivePaper()}

                {imageTarget && onQuestionImageChange && (
                    <PaperImageEditor
                        key={imageTarget.selectionId}
                        target={imageTarget}
                        onSave={onQuestionImageChange}
                        onClose={() => setImageTarget(null)}
                    />
                )}

                {printAllSets && printJobs.length > 1 && (
                    <div data-print-set-list className="hidden print:block">
                        {printJobs.map(({ setIndex, copyIndex }) => {
                            if (setIndex === activeSetIndex && copyIndex === 0) {
                                return null;
                            }

                            const variantPaper = variantForSet(rawPaper, setIndex);

                            return (
                                <main
                                    key={`variant-${setIndex}-${copyIndex}`}
                                    data-print-paper
                                    data-repeat-table-headers={
                                        settings.repeatTableHeaders
                                            ? 'true'
                                            : undefined
                                    }
                                    data-paper-set-index={setIndex}
                                    data-paper-copy-index={copyIndex}
                                    data-paper-forced-page-break={
                                        separateCategoryPages ||
                                        (bubbleSheetVisible &&
                                            !bubbleSheetOnly &&
                                            settings.bubbleSheetMode ===
                                                'separate-page')
                                            ? 'true'
                                            : undefined
                                    }
                                    style={paperShellStyle}
                                    className="relative mx-auto overflow-hidden bg-white print:overflow-visible print:shadow-none"
                                >
                                    <PaperWatermark
                                        type={settings.watermarkType}
                                        schoolName={
                                            variantPaper.header.schoolName
                                        }
                                        logoUrl={activeWatermarkLogoUrl}
                                        textSize={settings.watermarkTextSize}
                                        logoSize={settings.watermarkLogoSize}
                                        opacity={watermarkOpacity}
                                        pageHeightMm={pageDims.height}
                                        marginTopMm={settings.marginTop}
                                        marginBottomMm={settings.marginBottom}
                                    />
                                    <div className="relative z-10">
                                        <PaperHeader
                                            template={settings.headerTemplate}
                                            chapterNumbers={
                                                variantPaper.chapterNumbersText ??
                                                (variantPaper.selectedChapterNumbers ===
                                                undefined
                                                    ? fallbackChapterNumbers
                                                    : paperChapterNumbers(
                                                          variantPaper,
                                                      ))
                                            }
                                            header={{
                                                ...variantPaper.header,
                                                marks: totalMarks || null,
                                                type: numSets === 1
                                                    ? (answersTitle ?? variantPaper.header.type)
                                                    : answersTitle
                                                    ? `${answersTitle} — Set ${setLabelFor(setIndex)}`
                                                    : variantPaper.header.type
                                                      ? `Set ${setLabelFor(setIndex)} · ${variantPaper.header.type}`
                                                      : `Set ${setLabelFor(setIndex)}`,
                                            }}
                                            logoUrl={defaultWatermarkLogoUrl}
                                            address={effectiveSchoolAddress}
                                            showAddress={effectiveSchoolAddress.trim() !== ''}
                                            schoolNameSize={settings.schoolNameSize}
                                            addressSize={settings.addressSize}
                                            onChange={() => {}}
                                            paddingX={settings.headerPaddingX}
                                            paddingY={settings.headerPaddingY}
                                        />
                                        <div
                                            className="flex flex-col"
                                            style={{
                                                marginTop: `${settings.sectionSpacing}mm`,
                                                gap: `${settings.sectionSpacing}mm`,
                                            }}
                                        >
                                            {showsPaper &&
                                                bubbleSheetVisible && (
                                                    <BubbleSheet
                                                        count={
                                                            settings.bubbleSheetQuestionCount
                                                        }
                                                        medium={
                                                            variantPaper
                                                                .sectioning
                                                                ?.medium ??
                                                            'English'
                                                        }
                                                        settings={settings}
                                                        pageBreakAfter={
                                                            !bubbleSheetOnly &&
                                                            settings.bubbleSheetMode ===
                                                                'separate-page' &&
                                                            variantPaper
                                                                .sections
                                                                .length > 0
                                                        }
                                                    />
                                                )}
                                            {bubbleSheetOnly ? null : activeViewMode ===
                                              'answer_key' ? (
                                                <AnswerKeySheet
                                                    paper={variantPaper}
                                                    setIndex={setIndex}
                                                    showSetLabel={numSets > 1}
                                                    settings={settings}
                                                    style={{}}
                                                />
                                            ) : activeViewMode ===
                                              'subjective_answers' ? (
                                                <SubjectiveAnswerSheet
                                                    paper={variantPaper}
                                                    setIndex={setIndex}
                                                    showSetLabel={numSets > 1}
                                                    settings={settings}
                                                    style={{}}
                                                />
                                            ) : (
                                                renderPaperSections(
                                                    variantPaper,
                                                    false,
                                                )
                                            )}
                                        </div>
                                    </div>
                                </main>
                            );
                        })}
                    </div>
                )}

                {(!previewOnly || footerActions) && (
                    <div className="sticky bottom-0 z-20 -mx-4 border-y border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur md:-mx-6 md:px-6 dark:border-slate-800 dark:bg-slate-900/95 print:hidden">
                        <div className="flex w-full justify-end">
                            {footerActions ?? (
                                <button
                                    type="button"
                                    onClick={handleBackClick}
                                    disabled={isSavingDraft}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                >
                                    {isSavingDraft ? (
                                        <Loader2Icon className="size-4 animate-spin" />
                                    ) : (
                                        <ArrowLeftIcon className="size-4" />
                                    )}
                                    {isSavingDraft ? 'Saving Draft…' : 'Back'}
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {isConfirmingBack && (
                    <GoBackDialog
                        onSaveDraft={() => {
                            setIsConfirmingBack(false);
                            onSaveDraftAndBack();
                        }}
                        onDiscard={() => {
                            setIsConfirmingBack(false);
                            onDiscardAndBack();
                        }}
                        onCancel={() => setIsConfirmingBack(false)}
                    />
                )}
            </div>

            {pickerTarget && (
                <PaperQuestionPickerModal
                    target={pickerTarget}
                    questions={pickerQuestions}
                    search={pickerSearch}
                    usedQuestionIds={usedQuestionIds}
                    onSearchChange={onPickerSearchChange}
                    onSelect={onPickerSelect}
                    onClose={onPickerClose}
                />
            )}

            {isBubbleSheetHeadingEditorOpen && (
                <Suspense fallback={null}>
                    <QuestionEditModal
                        question={{
                            text:
                                settings.bubbleSheetHeading ||
                                defaultBubbleSheetHeading(bubbleSheetMedium),
                        }}
                        title="Edit Bubble Sheet Heading"
                        saveLabel="Update Heading"
                        onClose={() => setIsBubbleSheetHeadingEditorOpen(false)}
                        onSave={(value) => {
                            onSettingsChange({
                                bubbleSheetHeading: value,
                                bubbleSheetHeadingEnabled: true,
                            });
                            setIsBubbleSheetHeadingEditorOpen(false);
                        }}
                    />
                </Suspense>
            )}

            {/* Floating right-edge gear → opens the live paper settings drawer. */}
            {showSettingsDrawer && !isStandaloneBubbleSheet && (
                <>
                    <button
                        type="button"
                        onClick={() => setIsSettingsDrawerOpen(true)}
                        aria-label="Open paper settings"
                        title="Paper settings"
                        className="fixed top-1/2 right-3 z-30 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg shadow-slate-900/10 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/10 dark:hover:text-brand-300 print:hidden"
                    >
                        <SettingsIcon className="size-5" />
                    </button>

                    <PaperSettingsDrawer
                        open={isSettingsDrawerOpen}
                        settings={settings}
                        defaultHeaderTemplate={defaultHeaderTemplate}
                        sectioningAvailable={
                            settings.paperLayout === 'federal-board' ||
                            Boolean(rawPaper.sectioning?.active)
                        }
                        defaultWatermarkLogoUrl={defaultWatermarkLogoUrl}
                        watermarkSchoolName={paper.header.schoolName}
                        canEditWatermark={canEditWatermark}
                        onChange={onSettingsChange}
                        onClose={() => setIsSettingsDrawerOpen(false)}
                    />
                </>
            )}
        </ArabicQuestionFontProvider>
    );
}

function PaperQuestionPickerModal({
    target,
    questions,
    search,
    usedQuestionIds,
    onSearchChange,
    onSelect,
    onClose,
}: {
    target: {
        section: GeneratedPaperSection;
        question: GeneratedPaperQuestion;
    };
    questions: ManualQuestion[];
    search: string;
    usedQuestionIds: Set<number>;
    onSearchChange: (value: string) => void;
    onSelect: (question: ManualQuestion) => void;
    onClose: () => void;
}) {
    const [pendingReplacement, setPendingReplacement] =
        useState<ManualQuestion | null>(null);

    useEffect(() => {
        function closeOnEscape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose();
            }
        }

        window.addEventListener('keydown', closeOnEscape);

        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);

    return (
        <div
            role="presentation"
            onMouseDown={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="paper-question-picker-title"
                onMouseDown={(event) => event.stopPropagation()}
                className="flex max-h-[min(46rem,calc(100vh-2rem))] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
                    <div className="min-w-0">
                        <h2
                            id="paper-question-picker-title"
                            className="text-base font-semibold text-slate-900 dark:text-slate-100"
                        >
                            Pick replacement question
                        </h2>
                        <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">
                            <RichTextLabel value={target.section.title} />
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close picker"
                        title="Close"
                        className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                        <XIcon className="size-4" />
                    </button>
                </div>

                <div className="border-b border-slate-100 p-4 dark:border-slate-800">
                    <label className="relative block">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            autoComplete="off"
                            type="search"
                            value={search}
                            onChange={(event) =>
                                onSearchChange(event.target.value)
                            }
                            placeholder="Search questions"
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 transition-colors outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-400"
                        />
                    </label>
                </div>

                {pendingReplacement && (
                    <ConfirmDialog
                        variant="warning"
                        title="Replace Question"
                        message="Are you sure you want to replace this question with the selected one?"
                        confirmLabel="Replace"
                        onConfirm={() => {
                            onSelect(pendingReplacement);
                            setPendingReplacement(null);
                        }}
                        onCancel={() => setPendingReplacement(null)}
                    />
                )}

                <div className="flex-1 space-y-2 overflow-y-auto p-4">
                    {questions.length === 0 && (
                        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 py-12 text-center dark:border-slate-700">
                            <SearchXIcon className="mb-2 size-5 text-slate-400" />
                            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                No matching questions
                            </p>
                        </div>
                    )}

                    {questions.map((question) => {
                        const isCurrent =
                            target.question.sourceQuestionId === question.id;
                        const isUsed =
                            !isCurrent && usedQuestionIds.has(question.id);

                        return (
                            <button
                                key={question.id}
                                type="button"
                                disabled={isUsed || isCurrent}
                                onClick={() => setPendingReplacement(question)}
                                className={cn(
                                    'flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 text-left transition-[background-color,border-color,opacity]',
                                    questionSourceBackgroundClass(
                                        question.source ?? question.sourceLabel,
                                        isCurrent,
                                    ),
                                    isCurrent
                                        ? 'border-brand-300 dark:border-brand-500/40'
                                        : 'border-slate-200 hover:border-brand-200 dark:border-slate-800 dark:hover:border-brand-500/30',
                                    isUsed && 'cursor-not-allowed opacity-50',
                                )}
                            >
                                <span
                                    className={cn(
                                        'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] border',
                                        isCurrent
                                            ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-white'
                                            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
                                    )}
                                >
                                    {isCurrent && (
                                        <CheckIcon
                                            className="size-3"
                                            strokeWidth={3}
                                        />
                                    )}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                                        <RichTextLabel
                                            value={manualQuestionDisplayHtml(
                                                question,
                                            )}
                                        />
                                    </span>
                                    <span className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                        <span
                                            className={cn(
                                                'rounded-md px-1.5 py-0.5',
                                                questionSourceBadgeClass(
                                                    question.source ??
                                                        question.sourceLabel,
                                                ),
                                            )}
                                        >
                                            <RichTextLabel
                                                value={questionSourceItemLabel(
                                                    question.source,
                                                    question.sourceLabel,
                                                )}
                                            />
                                        </span>
                                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                                            <RichTextLabel
                                                value={manualQuestionChapterLabel(
                                                    question,
                                                )}
                                            />
                                        </span>
                                        {question.topic && (
                                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                                                <RichTextLabel
                                                    value={question.topic.name}
                                                />
                                            </span>
                                        )}
                                        {isUsed && (
                                            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                                                Already in paper
                                            </span>
                                        )}
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>
        </div>
    );
}

function manualQuestionChapterLabel(question: ManualQuestion): string {
    return question.chapter.chapterNumber === null
        ? question.chapter.name
        : `CH ${String(question.chapter.chapterNumber).padStart(2, '0')} ${question.chapter.name}`;
}

function BilingualPickerName({
    english,
    urdu,
    medium,
    className,
    struckThrough = false,
}: {
    english?: string | null;
    urdu?: string | null;
    medium: ContentMedium;
    className?: string;
    struckThrough?: boolean;
}) {
    const englishName = (english ?? '').trim();
    const urduName = (urdu ?? '').trim();
    const englishValue = englishName || urduName;
    const urduValue = urduName || englishName;

    if (medium === 'Both' && englishName && urduName) {
        return (
            <span
                className={cn(
                    'flex min-w-0 flex-1 items-center justify-between gap-6',
                    className,
                )}
            >
                <span
                    className={cn(
                        'min-w-0 flex-1 truncate',
                        struckThrough && 'line-through',
                    )}
                    title={plainQuestionText(englishName)}
                >
                    <RichTextLabel value={englishName} />
                </span>
                <span
                    dir="rtl"
                    className={cn(
                        'min-w-0 flex-1 truncate text-right text-base',
                        struckThrough && 'line-through',
                    )}
                    title={plainQuestionText(urduName)}
                >
                    <RichTextLabel value={urduName} />
                </span>
            </span>
        );
    }

    if (medium === 'Urdu') {
        return (
            <span
                dir="rtl"
                className={cn(
                    'min-w-0 flex-1 truncate text-right text-base',
                    className,
                    struckThrough && 'line-through',
                )}
                title={plainQuestionText(urduValue)}
            >
                <RichTextLabel value={urduValue} />
            </span>
        );
    }

    return (
        <span
            className={cn(
                'min-w-0 flex-1 truncate',
                className,
                struckThrough && 'line-through',
            )}
            title={plainQuestionText(englishValue)}
        >
            <RichTextLabel value={englishValue} />
        </span>
    );
}
function DirectChapterGroup({
    group,
    medium,
    state,
    selected,
    onToggleGroup,
    onToggleChapter,
}: {
    group: ChapterGroup;
    medium: ContentMedium;
    state: 'unchecked' | 'checked' | 'indeterminate';
    selected: Record<number, Set<number>>;
    onToggleGroup: () => void;
    onToggleChapter: (chapter: Chapter) => void;
}) {
    const isActive = state !== 'unchecked';
    const heading = group.heading;
    const isUrdu = medium === 'Urdu';

    if (heading === null) {
        return (
            <ul
                className="grid gap-3 sm:grid-cols-2 lg:col-span-2"
                dir={isUrdu ? 'rtl' : 'ltr'}
            >
                {group.items.map((chapter) => (
                    <DirectChapterRow
                        key={chapter.id}
                        chapter={chapter}
                        medium={medium}
                        checked={
                            selected[chapter.id]?.has(CHAPTER_ONLY_SELECTION) ??
                            false
                        }
                        onToggleChapter={onToggleChapter}
                        standalone
                    />
                ))}
            </ul>
        );
    }

    return (
        <div
            dir={isUrdu ? 'rtl' : 'ltr'}
            className={cn(
                'overflow-hidden rounded-xl border bg-white shadow-sm shadow-slate-900/[0.02] transition-all dark:bg-slate-900 dark:shadow-black/10',
                isActive
                    ? 'border-brand-300 ring-1 ring-brand-500/10 dark:border-brand-500/40 dark:ring-brand-400/10'
                    : 'border-slate-200 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/[0.04] dark:border-slate-800 dark:hover:border-slate-700 dark:hover:shadow-black/20',
            )}
        >
            <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3 transition-colors dark:border-slate-800 dark:bg-slate-950/30">
                <TriCheckbox
                    state={state}
                    onChange={onToggleGroup}
                    label={`Toggle all chapters in ${heading}`}
                    disabled={!group.items.some(isChapterSelectable)}
                />
                <h3
                    className={cn(
                        'min-w-0 flex-1 truncate text-xs font-semibold tracking-widest text-slate-500 uppercase dark:text-slate-400',
                        isUrdu ? 'text-right' : 'text-left',
                    )}
                >
                    {heading}
                </h3>
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.items.map((chapter) => (
                    <DirectChapterRow
                        key={chapter.id}
                        chapter={chapter}
                        medium={medium}
                        checked={
                            selected[chapter.id]?.has(CHAPTER_ONLY_SELECTION) ??
                            false
                        }
                        onToggleChapter={onToggleChapter}
                    />
                ))}
            </ul>
        </div>
    );
}

function DirectChapterRow({
    chapter,
    medium,
    checked,
    onToggleChapter,
    standalone = false,
}: {
    chapter: Chapter;
    medium: ContentMedium;
    checked: boolean;
    onToggleChapter: (chapter: Chapter) => void;
    standalone?: boolean;
}) {
    const isUrdu = medium === 'Urdu';
    const locked = !isChapterSelectable(chapter);

    return (
        <li
            dir={isUrdu ? 'rtl' : 'ltr'}
            className={cn(
                'flex min-h-11 items-center gap-3 bg-white px-4 py-2.5 transition-colors dark:bg-slate-900',
                standalone &&
                    'rounded-xl border shadow-sm shadow-slate-900/[0.02] transition-all dark:border-slate-800 dark:shadow-black/10',
                standalone &&
                    (checked
                        ? 'border-brand-300 ring-1 ring-brand-500/10 dark:border-brand-500/40 dark:ring-brand-400/10'
                        : 'border-slate-200'),
                checked
                    ? 'bg-brand-50/70 hover:bg-brand-100/70 dark:bg-brand-500/10 dark:hover:bg-brand-500/15'
                    : locked
                      ? 'bg-slate-50/50 dark:bg-slate-900/70'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50',
            )}
        >
            <TriCheckbox
                state={checked ? 'checked' : 'unchecked'}
                onChange={() => onToggleChapter(chapter)}
                label={`Toggle ${plainQuestionText(chapter.name)}`}
                size="sm"
                disabled={locked}
            />
            <button
                type="button"
                onClick={() => onToggleChapter(chapter)}
                disabled={locked}
                className={cn(
                    'flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm transition-colors disabled:cursor-not-allowed',
                    isUrdu ? 'text-right' : 'text-left',
                    checked
                        ? 'text-brand-700 dark:text-brand-300'
                        : locked
                          ? 'text-slate-400 dark:text-slate-500'
                        : 'text-slate-700 hover:text-brand-700 dark:text-slate-300 dark:hover:text-brand-300',
                )}
            >
                <BilingualPickerName
                    english={chapter.name_eng ?? chapter.name}
                    urdu={chapter.name_ur}
                    medium={medium}
                    struckThrough={chapter.smart_excluded}
                />
            </button>
            {chapter.smart_excluded ? (
                <span className="shrink-0 text-[11px] font-medium text-slate-500">
                    Out of syllabus
                </span>
            ) : locked && (
                <span
                    className="inline-flex shrink-0 items-center text-slate-500 dark:text-slate-400"
                    aria-label="Locked"
                >
                    <LockKeyholeIcon className="size-3.5" aria-hidden="true" />
                </span>
            )}
        </li>
    );
}

function ChapterCard({
    chapter,
    medium,
    state,
    selectedTopics,
    onToggleChapter,
    onToggleTopic,
}: {
    chapter: Chapter;
    medium: ContentMedium;
    state: 'unchecked' | 'checked' | 'indeterminate';
    selectedTopics: Set<number>;
    onToggleChapter: () => void;
    onToggleTopic: (topicId: number) => void;
}) {
    const isActive = state !== 'unchecked';
    const isUrdu = medium === 'Urdu';
    const locked = !isChapterSelectable(chapter);

    return (
        <div
            dir={isUrdu ? 'rtl' : 'ltr'}
            className={cn(
                'overflow-hidden rounded-xl border bg-white shadow-sm shadow-slate-900/[0.02] transition-all dark:shadow-black/10',
                isActive
                    ? 'border-brand-300 ring-1 ring-brand-500/10 dark:border-brand-500/40 dark:ring-brand-400/10'
                    : locked
                      ? 'border-slate-200 dark:border-slate-800'
                    : 'border-slate-200 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/[0.04] dark:border-slate-800 dark:hover:border-slate-700 dark:hover:shadow-black/20',
                'dark:bg-slate-900',
            )}
        >
            <div className="flex items-start gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/30">
                <TriCheckbox
                    state={state}
                    onChange={onToggleChapter}
                    label={`Toggle all topics in ${plainQuestionText(chapter.name)}`}
                    disabled={locked}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <h3
                            className={cn(
                                'flex min-w-0 flex-1 text-sm font-semibold',
                                locked
                                    ? 'text-slate-500 dark:text-slate-400'
                                    : 'text-slate-900 dark:text-slate-100',
                            )}
                        >
                            <BilingualPickerName
                                english={chapter.name_eng ?? chapter.name}
                                urdu={chapter.name_ur}
                                medium={medium}
                                struckThrough={chapter.smart_excluded}
                            />
                        </h3>
                        {chapter.smart_excluded ? (
                            <span className="text-[11px] font-medium text-slate-500">
                                Out of syllabus
                            </span>
                        ) : locked && (
                            <span
                                className="inline-flex shrink-0 items-center text-slate-500 dark:text-slate-400"
                                aria-label="Locked"
                            >
                                <LockKeyholeIcon
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {chapter.topics.length > 0 ? (
                <ul className="divide-y divide-slate-100 px-2 py-1 dark:divide-slate-800">
                    {chapter.topics.map((topic) => {
                        const checked = selectedTopics.has(topic.id);
                        const topicLocked = locked || !!topic.locked;

                        return (
                            <li
                                key={topic.id}
                                className={cn(
                                    'flex min-h-10 items-center gap-2.5 rounded-lg px-2 transition-colors',
                                    checked
                                        ? 'bg-brand-50/70 text-brand-700 hover:bg-brand-100/70 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/15'
                                        : topicLocked
                                          ? 'text-slate-400 dark:text-slate-500'
                                        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/50',
                                )}
                            >
                                <TriCheckbox
                                    state={checked ? 'checked' : 'unchecked'}
                                    onChange={() => onToggleTopic(topic.id)}
                                    label={plainQuestionText(topic.name)}
                                    size="sm"
                                    disabled={topicLocked}
                                />
                                <button
                                    type="button"
                                    onClick={() => onToggleTopic(topic.id)}
                                    disabled={topicLocked}
                                    className={cn(
                                        'flex min-w-0 flex-1 cursor-pointer items-center text-[13px] disabled:cursor-not-allowed',
                                        isUrdu ? 'text-right' : 'text-left',
                                    )}
                                >
                                    <BilingualPickerName
                                        english={topic.name_eng ?? topic.name}
                                        urdu={topic.name_ur}
                                        medium={medium}
                                        struckThrough={topic.smart_excluded}
                                    />
                                </button>
                                {topic.smart_excluded ? (
                                    <span className="shrink-0 text-[10px] font-medium text-slate-500">
                                        Out of syllabus
                                    </span>
                                ) : topicLocked && (
                                    <LockKeyholeIcon
                                        className="size-3.5 shrink-0"
                                        aria-label="Locked"
                                    />
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </div>
    );
}

function OrGroupSelect({
    options,
    selectedTypeIds,
    onChange,
}: {
    options: OrTypeOption[];
    selectedTypeIds: number[];
    onChange: (typeIds: number[]) => void;
}) {
    const selected = new Set(selectedTypeIds);
    const selectedOption = options.find(
        (option) =>
            option.questionTypeIds.length === selected.size &&
            option.questionTypeIds.every((typeId) => selected.has(typeId)),
    );
    const comboboxOptions: ComboboxOptionItem[] = options.map((option) => ({
        id: option.id,
        label: option.label,
    }));
    const value = selectedOption
        ? (comboboxOptions.find((option) => option.id === selectedOption.id) ??
          null)
        : null;

    return (
        <div className="min-w-[15rem] flex-1 sm:w-72 sm:flex-none">
            <FloatingCombobox
                label="OR group"
                leadingIcon={Link2Icon}
                options={comboboxOptions}
                value={value}
                compact
                placeholder="Select OR group"
                onChange={(option) => {
                    const group = options.find(
                        (candidate) => candidate.id === option?.id,
                    );

                    onChange(group?.questionTypeIds ?? []);
                }}
            />
        </div>
    );
}
function MultipartSelectionCard({
    title = 'Multi Part Questions',
    medium,
    config,
    value,
    canDeleteCard,
    onDeleteCard,
    onChange,
    onAutoPickChange,
    onOpenManualPicker,
}: {
    title?: string;
    medium: ContentMedium;
    config: MultipartConfig;
    value: MultipartSelectionState;
    canDeleteCard: boolean;
    onDeleteCard: () => void;
    onChange: (value: MultipartSelectionState) => void;
    onAutoPickChange: (enabled: boolean) => void;
    onOpenManualPicker: (rowId: string) => void;
}) {
    const typeOptions = config.partTypes.map((type) => ({
        id: type.id,
        label: medium === 'Urdu' ? type.nameUrdu || type.name : type.name,
    }));
    const canAddPart = value.rows.length < config.maxParts;
    const canDeletePart = value.rows.length > 1;

    const updateRows = (rows: MultipartPartRow[]) => {
        const configuredRows = rows.filter(
            (row) => typeof row.questionTypeId === 'number',
        );
        const firstConfiguredRow = configuredRows[0];

        onChange({
            ...value,
            rows,
            partTypeIds: configuredRows.map(
                (row) => row.questionTypeId as number,
            ),
            questionCount: '1',
            choiceCount: '1',
            marksPerPart: firstConfiguredRow?.marksPerQuestion ?? '',
        });
    };

    const updateRow = (rowId: string, patch: Partial<MultipartPartRow>) => {
        updateRows(
            value.rows.map((row) =>
                row.id === rowId ? { ...row, ...patch } : row,
            ),
        );
    };

    const addPart = () => {
        if (!canAddPart) {
            return;
        }

        const nextIndex =
            Math.max(
                0,
                ...value.rows.map((row) =>
                    Number(row.id.match(/^multipart_part_(\d+)$/)?.[1] ?? 0),
                ),
            ) + 1;
        updateRows([
            ...value.rows,
            createMultipartPartRow(`multipart_part_${nextIndex}`, null),
        ]);
    };

    const deletePart = (rowId: string) => {
        if (!canDeletePart) {
            return;
        }

        updateRows(value.rows.filter((row) => row.id !== rowId));
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 transition-colors hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/[0.04] dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700 dark:hover:shadow-black/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-brand-500 dark:bg-slate-800 dark:text-brand-300">
                        <LayersIcon className="size-4" />
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {title}
                    </h4>
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                    <AutoPickSwitch
                        enabled={value.selectionMode === 'automatic'}
                        onChange={onAutoPickChange}
                    />
                    <button
                        type="button"
                        onClick={addPart}
                        disabled={!canAddPart}
                        aria-label="Add multipart part"
                        title={
                            canAddPart ? 'Add part' : 'Maximum parts reached'
                        }
                        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-200 bg-white text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-brand-500/30 dark:bg-slate-900 dark:text-brand-200 dark:hover:bg-brand-500/10"
                    >
                        <PlusIcon className="size-4" />
                    </button>
                    <button
                        type="button"
                        onClick={onDeleteCard}
                        disabled={!canDeleteCard}
                        aria-label="Delete multipart card"
                        title={
                            canDeleteCard
                                ? 'Delete multipart card'
                                : 'At least one card is required'
                        }
                        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10"
                    >
                        <Trash2Icon className="size-4" />
                    </button>
                </div>
            </div>

            <div className="mt-4 space-y-4">
                {value.rows.map((row, index) => (
                    <div
                        key={row.id}
                        className="grid gap-2.5 border-t border-slate-100 pt-4 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end dark:border-slate-800"
                    >
                        <div className="min-w-0">
                            <FloatingCombobox
                                label="Question Type"
                                value={
                                    typeOptions.find(
                                        (option) =>
                                            Number(option.id) ===
                                            row.questionTypeId,
                                    ) ?? null
                                }
                                options={typeOptions}
                                compact
                                onChange={(option) =>
                                    updateRow(row.id, {
                                        questionTypeId: option
                                            ? Number(option.id)
                                            : null,
                                        selectedQuestionIds: [],
                                    })
                                }
                                placeholder="Select type"
                            />
                        </div>
                        <ChapterNumbersField
                            value={row.chapterNumbers}
                            onChange={(chapterNumbers) =>
                                updateRow(row.id, {
                                    chapterNumbers,
                                    selectedQuestionIds: [],
                                })
                            }
                        />
                        <NumberField
                            label="Marks"
                            decimal
                            value={row.marksPerQuestion}
                            placeholder="0"
                            onChange={(value) =>
                                updateRow(row.id, { marksPerQuestion: value })
                            }
                        />
                        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                            {value.selectionMode === 'manual' && (
                                <button
                                    type="button"
                                    disabled={row.questionTypeId === null}
                                    onClick={() => onOpenManualPicker(row.id)}
                                    title={
                                        rowTarget(row) === 0
                                            ? 'Select a question manually'
                                            : 'Select questions manually'
                                    }
                                    className={cn(
                                        'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors',
                                        row.selectedQuestionIds.length ===
                                            rowTarget(row) && rowTarget(row) > 0
                                            ? 'border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200'
                                            : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
                                    )}
                                >
                                    <ListChecksIcon className="size-3.5" />
                                    {row.selectedQuestionIds.length}/
                                    {rowTarget(row)} selected
                                </button>
                            )}
                            <span className="inline-flex h-9 min-w-20 items-center justify-center rounded-lg bg-slate-100 px-3 text-sm font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                                {lineTotal({
                                    id: row.id,
                                    requiredQuestions: row.requiredQuestions,
                                    marksPerQuestion: row.marksPerQuestion,
                                    choiceQuestions: row.choiceQuestions,
                                    selectedQuestionIds: [],
                                })}{' '}
                                marks
                            </span>
                            <button
                                type="button"
                                disabled={!canDeletePart}
                                onClick={() => deletePart(row.id)}
                                aria-label={`Delete multipart part ${index + 1}`}
                                title={
                                    canDeletePart
                                        ? 'Delete part'
                                        : 'At least one part is required'
                                }
                                className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10"
                            >
                                <Trash2Icon className="size-4" />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
function QuestionSelectionCard({
    section,
    medium,
    alternativeSections,
    orTypeOptions,
    selectedOrTypeIds,
    autoPick,
    onChapterFieldVisibilityChange,
    onChapterNumbersChange,
    onAutoPickChange,
    onOrGroupTypesChange,
    onChange,
    onDeleteRow,
    onAddRow,
    onOpenManualPicker,
    isDragging,
    isDragTarget,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
}: {
    section: QuestionSelectionSection;
    medium: ContentMedium;
    alternativeSections: QuestionSelectionSection[];
    orTypeOptions: OrTypeOption[];
    selectedOrTypeIds: number[];
    autoPick: boolean;
    onChapterFieldVisibilityChange: (
        sectionId: string,
        enabled: boolean,
    ) => void;
    onChapterNumbersChange: (
        sectionId: string,
        rowId: string,
        chapterNumbers: string,
    ) => void;
    onAutoPickChange: (sectionId: string, enabled: boolean) => void;
    onOrGroupTypesChange: (sectionId: string, typeIds: number[]) => void;
    onChange: (
        sectionId: string,
        rowId: string,
        field: QuestionSectionField,
        value: string,
    ) => void;
    onDeleteRow: (sectionId: string, rowId: string) => void;
    onAddRow: (sectionId: string) => void;
    onOpenManualPicker: (
        sectionId: string,
        rowId: string,
        side?: ManualPickerSide,
        alternativeTypeId?: number,
    ) => void;
    isDragging: boolean;
    isDragTarget: boolean;
    onDragStart: (event: DragEvent<HTMLDivElement>, sectionId: string) => void;
    onDragOver: (
        event: DragEvent<HTMLDivElement>,
        section: QuestionSelectionSection,
    ) => void;
    onDrop: (
        event: DragEvent<HTMLDivElement>,
        section: QuestionSelectionSection,
    ) => void;
    onDragEnd: () => void;
}) {
    const canDeleteRow = section.rows.length > 1;
    const typeHeading = questionTypeTitleForMedium(section, medium);
    const hasAlternatives = alternativeSections.length > 0;
    const effectiveAvailableCount = hasAlternatives
        ? Math.min(
              section.availableCount,
              ...alternativeSections.map(
                  (alternative) => alternative.availableCount,
              ),
          )
        : section.availableCount;
    const availabilitySection =
        effectiveAvailableCount === section.availableCount
            ? section
            : { ...section, availableCount: effectiveAvailableCount };

    return (
        <div
            onDragOver={(event) => onDragOver(event, section)}
            onDrop={(event) => onDrop(event, section)}
            className={cn(
                'rounded-xl border bg-white px-5 py-4 transition-colors dark:bg-slate-950/40',
                isDragging
                    ? 'border-slate-300 opacity-55 dark:border-slate-700'
                    : isDragTarget
                      ? 'border-brand-400 bg-brand-50/40 ring-2 ring-brand-500/10 dark:border-brand-500/60 dark:bg-brand-500/5'
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/[0.04] dark:border-slate-800 dark:hover:border-slate-700 dark:hover:shadow-black/20',
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <div
                        draggable
                        role="button"
                        tabIndex={0}
                        onDragStart={(event) => onDragStart(event, section.id)}
                        onDragEnd={onDragEnd}
                        aria-label={`Drag to reorder ${plainQuestionText(typeHeading)}`}
                        title={`Drag to reorder ${plainQuestionText(typeHeading)}`}
                        className="flex size-8 shrink-0 cursor-grab items-center justify-center rounded-lg bg-slate-50 text-brand-500 transition-colors hover:bg-brand-50 hover:text-brand-700 active:cursor-grabbing dark:bg-slate-800 dark:text-brand-300 dark:hover:bg-brand-500/10 dark:hover:text-brand-200"
                    >
                        <GripVerticalIcon className="size-4" />
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <RichTextLabel value={typeHeading} />
                    </h4>
                    <span className="rounded-full bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
                        {effectiveAvailableCount} available
                        {hasAlternatives ? ' per type' : ''}
                    </span>
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                    {section.category === 'Subjective Questions' &&
                        orTypeOptions.length > 0 && (
                            <OrGroupSelect
                                options={orTypeOptions}
                                selectedTypeIds={selectedOrTypeIds}
                                onChange={(typeIds) =>
                                    onOrGroupTypesChange(section.id, typeIds)
                                }
                            />
                        )}
                    <ChapterFieldSwitch
                        enabled={section.showChapterField ?? false}
                        onChange={(enabled) =>
                            onChapterFieldVisibilityChange(section.id, enabled)
                        }
                    />
                    <AutoPickSwitch
                        enabled={autoPick}
                        onChange={(enabled) =>
                            onAutoPickChange(section.id, enabled)
                        }
                    />
                    <button
                        type="button"
                        onClick={() => onAddRow(section.id)}
                        aria-label={
                            'Add another ' +
                            plainQuestionText(typeHeading) +
                            ' row'
                        }
                        title={
                            'Add another ' +
                            plainQuestionText(typeHeading) +
                            ' row'
                        }
                        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-200 bg-white text-brand-700 transition-colors hover:bg-brand-50 dark:border-brand-500/30 dark:bg-slate-900 dark:text-brand-200 dark:hover:bg-brand-500/10"
                    >
                        <PlusIcon className="size-4" />
                    </button>
                </div>
            </div>

            <div className="mt-4 space-y-4">
                {section.rows.map((row, index) => (
                    <div
                        key={row.id}
                        className={cn(
                            'grid gap-2.5 border-t border-slate-100 pt-4 first:border-t-0 first:pt-0 lg:items-end dark:border-slate-800',
                            section.showChapterField
                                ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]'
                                : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]',
                        )}
                    >
                        <NumberField
                            label="Choose Questions"
                            value={row.choiceQuestions}
                            placeholder="0"
                            max={availableForQuestionRow(
                                availabilitySection,
                                row.id,
                            )}
                            onChange={(value) =>
                                onChange(
                                    section.id,
                                    row.id,
                                    'choiceQuestions',
                                    value,
                                )
                            }
                        />
                        <NumberField
                            label="Solve"
                            value={row.requiredQuestions}
                            placeholder="0"
                            max={toNumber(row.choiceQuestions)}
                            disabled={toNumber(row.choiceQuestions) === 0}
                            onChange={(value) =>
                                onChange(
                                    section.id,
                                    row.id,
                                    'requiredQuestions',
                                    value,
                                )
                            }
                        />
                        {section.showChapterField && (
                            <ChapterNumbersField
                                value={row.chapterNumbers ?? ''}
                                onChange={(chapterNumbers) =>
                                    onChapterNumbersChange(
                                        section.id,
                                        row.id,
                                        chapterNumbers,
                                    )
                                }
                            />
                        )}
                        <NumberField
                            label="Marks"
                            decimal
                            value={row.marksPerQuestion}
                            placeholder="0"
                            disabled={rowTarget(row) === 0}
                            onChange={(value) =>
                                onChange(
                                    section.id,
                                    row.id,
                                    'marksPerQuestion',
                                    value,
                                )
                            }
                        />
                        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                            {!autoPick && (
                                <button
                                    type="button"
                                    disabled={rowTarget(row) === 0}
                                    onClick={() =>
                                        onOpenManualPicker(section.id, row.id)
                                    }
                                    title={
                                        rowTarget(row) === 0
                                            ? 'Enter a total or required count first'
                                            : `Select questions for row ${index + 1}`
                                    }
                                    className={cn(
                                        'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors',
                                        row.selectedQuestionIds.length ===
                                            rowTarget(row) && rowTarget(row) > 0
                                            ? 'border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200 dark:hover:bg-brand-500/20'
                                            : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-500/30 dark:hover:text-brand-300',
                                    )}
                                >
                                    <ListChecksIcon className="size-3.5" />
                                    {hasAlternatives && 'Main '}
                                    {row.selectedQuestionIds.length}/
                                    {rowTarget(row)} selected
                                </button>
                            )}
                            {!autoPick &&
                                alternativeSections.map((alternative) => {
                                    const selectedIds =
                                        rowOrSelectedQuestionIds(
                                            row,
                                            alternative.questionTypeId,
                                        );
                                    const alternativeTitle = plainQuestionText(
                                        questionTypeTitleForMedium(
                                            alternative,
                                            medium,
                                        ),
                                    );

                                    return (
                                        <button
                                            key={alternative.questionTypeId}
                                            type="button"
                                            disabled={rowTarget(row) === 0}
                                            onClick={() =>
                                                onOpenManualPicker(
                                                    section.id,
                                                    row.id,
                                                    'alternative',
                                                    alternative.questionTypeId,
                                                )
                                            }
                                            title={
                                                rowTarget(row) === 0
                                                    ? 'Enter a total or required count first'
                                                    : `Select ${alternativeTitle} questions for row ${index + 1}`
                                            }
                                            className={cn(
                                                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors',
                                                selectedIds.length ===
                                                    rowTarget(row) &&
                                                    rowTarget(row) > 0
                                                    ? 'border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200'
                                                    : 'border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-violet-500/30 dark:hover:text-violet-300',
                                            )}
                                        >
                                            <Link2Icon className="size-3.5" />
                                            OR {alternativeTitle}{' '}
                                            {selectedIds.length}/
                                            {rowTarget(row)}
                                        </button>
                                    );
                                })}
                            <span className="inline-flex h-9 min-w-20 items-center justify-center rounded-lg bg-slate-100 px-3 text-sm font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                                {lineTotal(row)} marks
                            </span>
                            <button
                                type="button"
                                disabled={!canDeleteRow}
                                onClick={() => onDeleteRow(section.id, row.id)}
                                aria-label={`Delete row ${index + 1} from ${plainQuestionText(typeHeading)}`}
                                title={
                                    canDeleteRow
                                        ? `Delete row ${index + 1}`
                                        : 'At least one row is required'
                                }
                                className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:hover:text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-300 dark:disabled:hover:border-slate-800 dark:disabled:hover:bg-slate-900 dark:disabled:hover:text-slate-400"
                            >
                                <Trash2Icon className="size-4" />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
