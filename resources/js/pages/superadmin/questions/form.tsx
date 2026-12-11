import { Link } from '@inertiajs/react';
import type { InertiaFormProps } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    CheckCircle2Icon,
    CirclePlusIcon,
    PencilIcon,
    Trash2Icon,
} from 'lucide-react';
import {
    createContext,
    lazy,
    Suspense,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import type { ComponentProps, ReactNode } from 'react';
import {
    Badge as TmBadge,
    Button as TmButton,
    Input as TmInput,
} from '@/components/tm';
import { Badge as LegacyBadge } from '@/components/ui/badge';
import { Button as LegacyButton } from '@/components/ui/button';
import { FloatingCombobox } from '@/components/ui/floating-combobox';
import { Input as LegacyInput } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { QuestionContent } from '@/pages/customer/papers/paper-layouts/questions/question-content';
import { QuestionPathBreadcrumbs } from './path-breadcrumbs';
import type { QuestionBreadcrumb } from './path-breadcrumbs';
import { QuestionFormSelect } from './question-form-select';
import { fetchQuestionJson } from './use-question-options';

const QuestionFormUiContext = createContext({
    modern: false,
    imageUploadUrl: '/superadmin/questions/images',
    preserveImageUrls: false,
});

function Input(props: ComponentProps<typeof LegacyInput>) {
    return useContext(QuestionFormUiContext).modern ? (
        <TmInput {...props} />
    ) : (
        <LegacyInput {...props} />
    );
}

function Button({
    variant,
    size,
    ...props
}: ComponentProps<typeof LegacyButton>) {
    const modern = useContext(QuestionFormUiContext).modern;

    if (!modern) {
        return <LegacyButton variant={variant} size={size} {...props} />;
    }

    return (
        <TmButton
            variant={variant === 'ghost' ? 'ghost' : 'secondary'}
            size={size === 'icon' ? 'icon-sm' : size === 'sm' ? 'sm' : 'md'}
            {...props}
        />
    );
}

function Badge({ variant, ...props }: ComponentProps<typeof LegacyBadge>) {
    return useContext(QuestionFormUiContext).modern ? (
        <TmBadge tone="neutral" {...props} />
    ) : (
        <LegacyBadge variant={variant} {...props} />
    );
}

const QuestionEditModal = lazy(() =>
    import('@/pages/customer/papers/paper-layouts/questions/question-edit-modal').then(
        (module) => ({
            default: module.QuestionEditModal,
        }),
    ),
);

export interface QuestionSchemaOption {
    key: string;
    kind: 'objective' | 'subjective';
    label: string;
    description: string;
    settings: {
        supports_answer_toggle: boolean;
        supports_single_toggle: boolean;
        supports_options_only: boolean;
    };
}

export interface QuestionTypeOption {
    id: number;
    name: string;
    heading_en: string;
    is_objective: boolean;
    options_only: boolean;
    is_single: boolean;
    have_answer: boolean;
    supports_simple_import: boolean;
    verse_layout: boolean;
    schema_key: string;
    schema: QuestionSchemaOption;
    scope_rules: {
        pattern_id: number;
        class_id: number | null;
        subject_id: number | null;
        schema_key: string;
        supports_simple_import: boolean;
        schema: QuestionSchemaOption;
    }[];
    status: number;
}

export interface TopicOption {
    id: number;
    name: string;
    name_ur: string | null;
    status: number;
}

export interface ChapterOption {
    id: number;
    name: string;
    name_ur: string | null;
    chapter_number: number | null;
    group_name: string | null;
    group_heading: string | null;
    status: number;
    subject: {
        id: number;
        name_eng: string;
        name_ur: string | null;
        subject_type: 'chapter-wise' | 'topic-wise';
        status: number;
    };
    class: {
        id: number;
        name: string;
    };
    pattern: {
        id: number;
        name: string;
        short_name: string | null;
    };
    topics: TopicOption[];
}

export interface QuestionOptionFormData {
    text_en: string;
    text_ur: string;
    is_correct: boolean;
}

export interface QuestionItemFormData {
    prompt_en: string;
    prompt_ur: string;
    answer_en: string;
    answer_ur: string;
    options: QuestionOptionFormData[];
}

export interface QuestionPairFormData {
    left_en: string;
    left_ur: string;
    right_en: string;
    right_ur: string;
}

export interface QuestionContentFormData {
    verse_layout_override?: string;
    prompt_en: string;
    prompt_ur: string;
    shared_en: string;
    shared_ur: string;
    guidance_en: string;
    guidance_ur: string;
    answer_en: string;
    answer_ur: string;
    passage_en: string;
    passage_ur: string;
    intro_en: string;
    intro_ur: string;
    correct_boolean: string;
    options: QuestionOptionFormData[];
    items: QuestionItemFormData[];
    pairs: QuestionPairFormData[];
}

export interface SourceOption {
    value: string;
    label: string;
}

export interface MediumOption {
    id: number;
    name: string;
}

export interface QuestionFormData {
    question_type_id: string;
    medium_id: string;
    chapter_id: string;
    topic_id: string;
    source: string;
    status: string;
    is_past_qat_paper?: boolean;
    marks?: string;
    content: QuestionContentFormData;
    [key: string]: QuestionContentFormData | string | boolean | undefined;
}

interface QuestionFormProps {
    title: string;
    submitLabel: string;
    backHref: string;
    form: InertiaFormProps<QuestionFormData>;
    questionTypes: QuestionTypeOption[];
    chapters: ChapterOption[];
    chapterOptionsUrl?: string;
    sourceOptions: SourceOption[];
    mediumOptions: MediumOption[];
    onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
    secondarySubmitLabel?: string;
    lockedChapterId?: number | null;
    lockedTopicId?: number | null;
    breadcrumbs?: QuestionBreadcrumb[];
    embedded?: boolean;
    onCancel?: () => void;
    submitting?: boolean;
    hideActions?: boolean;
    formId?: string;
    imageUploadUrl?: string;
    submissionMode?: 'customer' | 'review';
}

const textareaClassName =
    'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex w-full rounded-xl border bg-transparent px-3 py-2 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:ring-[3px] resize-none overflow-hidden';

function AutoTextarea({
    value,
    onChange,
    dir,
}: {
    value: string;
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
    dir?: string;
}) {
    const ref = useRef<HTMLTextAreaElement>(null);
    const modern = useContext(QuestionFormUiContext).modern;

    useEffect(() => {
        const el = ref.current;

        if (!el) {
            return;
        }

        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
    }, [value]);

    return (
        <textarea
            ref={ref}
            rows={1}
            value={value}
            onChange={onChange}
            dir={dir}
            className={
                modern
                    ? 'min-h-9 w-full resize-none overflow-hidden rounded-lg border border-slate-200 bg-white px-3 py-2 pr-11 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                    : `${textareaClassName} pr-11`
            }
        />
    );
}

function RichContentControl({
    value,
    onChange,
    dir,
    multiline = false,
}: {
    value: string;
    onChange: (value: string) => void;
    dir?: string;
    multiline?: boolean;
}) {
    const [editing, setEditing] = useState(false);
    const { modern, imageUploadUrl, preserveImageUrls } = useContext(
        QuestionFormUiContext,
    );
    const hasMarkup = /<\/?[a-z][^>]*>/i.test(value);

    return (
        <div className="relative">
            {hasMarkup ? (
                <QuestionContent
                    value={value}
                    className={
                        modern
                            ? 'min-h-9 rounded-lg border border-slate-200 px-3 py-2 pr-11 text-sm dark:border-slate-700'
                            : 'min-h-9 rounded-xl border border-input px-3 py-2 pr-11 text-sm'
                    }
                />
            ) : multiline ? (
                <AutoTextarea
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    dir={dir}
                />
            ) : (
                <Input
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    dir={dir}
                    className="pr-11"
                />
            )}
            <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label="Open content editor"
                title="Open content editor"
                className={
                    modern
                        ? 'absolute right-1 top-1 inline-flex size-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-brand-600 focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:bg-slate-800'
                        : 'absolute right-1 top-1 inline-flex size-7 items-center justify-center rounded-md bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary'
                }
            >
                <PencilIcon className="size-4" />
            </button>
            {editing && (
                <Suspense
                    fallback={
                        <div
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Loading editor…
                        </div>
                    }
                >
                    <QuestionEditModal
                        question={{ text: value }}
                        title="Edit question content"
                        saveLabel="Use content"
                        imageUploadUrl={imageUploadUrl}
                        preserveImageUrls={preserveImageUrls}
                        onClose={() => setEditing(false)}
                        onSave={(html) => {
                            onChange(html);
                            setEditing(false);
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
}

function createEmptyOption(): QuestionOptionFormData {
    return {
        text_en: '',
        text_ur: '',
        is_correct: false,
    };
}

function createDefaultOptions(): QuestionOptionFormData[] {
    return Array.from({ length: 4 }, () => createEmptyOption());
}

function createEmptyItem(): QuestionItemFormData {
    return {
        prompt_en: '',
        prompt_ur: '',
        answer_en: '',
        answer_ur: '',
        options: createDefaultOptions(),
    };
}

function createEmptyPair(): QuestionPairFormData {
    return {
        left_en: '',
        left_ur: '',
        right_en: '',
        right_ur: '',
    };
}

export function createEmptyQuestionContent(
    schemaKey = 'subjective_standard',
): QuestionContentFormData {
    return {
        verse_layout_override: 'default',
        prompt_en: '',
        prompt_ur: '',
        shared_en: '',
        shared_ur: '',
        guidance_en: '',
        guidance_ur: '',
        answer_en: '',
        answer_ur: '',
        passage_en: '',
        passage_ur: '',
        intro_en: '',
        intro_ur: '',
        correct_boolean: '',
        options:
            schemaKey === 'objective_true_false' ? [] : createDefaultOptions(),
        items:
            schemaKey === 'objective_passage_mcq' ||
            schemaKey === 'subjective_grouped'
                ? [createEmptyItem()]
                : [],
        pairs: schemaKey === 'subjective_pairs' ? [createEmptyPair()] : [],
    };
}

function Field({
    label,
    required,
    error,
    hidden,
    children,
}: {
    label: string;
    required?: boolean;
    error?: string;
    hidden?: boolean;
    children: ReactNode;
}) {
    const modern = useContext(QuestionFormUiContext).modern;

    if (hidden) {
        return null;
    }

    return (
        <div className="min-w-0 space-y-1.5">
            {modern ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {label}
                    {required && <span className="text-rose-600">*</span>}
                </span>
            ) : (
                <Label className="flex items-center gap-1">
                    {label}
                    {required ? (
                        <span className="text-xs text-destructive">*</span>
                    ) : null}
                </Label>
            )}
            {children}
            {error ? (
                <p
                    role="alert"
                    className={
                        modern
                            ? 'text-xs text-rose-600'
                            : 'text-xs text-destructive'
                    }
                >
                    {error}
                </p>
            ) : null}
        </div>
    );
}

function chapterTitle(chapter: ChapterOption) {
    const title = chapter.chapter_number
        ? `Chapter ${chapter.chapter_number}`
        : chapter.name;

    return chapter.group_name ? `${chapter.group_name} / ${title}` : title;
}

export function QuestionForm({
    title,
    submitLabel,
    backHref,
    form,
    questionTypes,
    chapters,
    chapterOptionsUrl,
    sourceOptions,
    mediumOptions,
    onSubmit,
    secondarySubmitLabel,
    lockedChapterId,
    lockedTopicId,
    breadcrumbs,
    embedded = false,
    onCancel,
    submitting = false,
    hideActions = false,
    formId,
    imageUploadUrl = '/superadmin/questions/images',
    submissionMode,
}: QuestionFormProps) {
    const [chapterOptions, setChapterOptions] = useState(chapters);
    const [allChaptersLoaded, setAllChaptersLoaded] = useState(false);
    const [loadingChapters, setLoadingChapters] = useState(false);
    const [chapterLoadError, setChapterLoadError] = useState('');
    const loadChapters = async () => {
        if (!chapterOptionsUrl || allChaptersLoaded || loadingChapters) {
            return;
        }

        setLoadingChapters(true);
        setChapterLoadError('');

        try {
            const result = await fetchQuestionJson<{
                chapters: ChapterOption[];
            }>(chapterOptionsUrl);
            setChapterOptions(result.chapters);
            setAllChaptersLoaded(true);
        } catch {
            setChapterLoadError(
                'Could not load chapters. Open the list to retry.',
            );
        } finally {
            setLoadingChapters(false);
        }
    };
    const isChapterLocked =
        lockedChapterId !== null && lockedChapterId !== undefined;
    const isTopicLocked = lockedTopicId !== null && lockedTopicId !== undefined;
    const selectedChapter = useMemo(
        () =>
            chapterOptions.find(
                (item) => String(item.id) === form.data.chapter_id,
            ) ?? null,
        [chapterOptions, form.data.chapter_id],
    );

    const selectedType = useMemo(() => {
        const baseType =
            questionTypes.find(
                (item) => String(item.id) === form.data.question_type_id,
            ) ?? null;

        if (!baseType || !selectedChapter) {
            return baseType;
        }

        const scopedRule = baseType.scope_rules
            .filter(
                (rule) =>
                    rule.pattern_id === selectedChapter.pattern.id &&
                    (rule.class_id === null ||
                        rule.class_id === selectedChapter.class.id) &&
                    (rule.subject_id === null ||
                        rule.subject_id === selectedChapter.subject.id),
            )
            .sort(
                (left, right) =>
                    Number(left.class_id !== null) -
                        Number(right.class_id !== null) ||
                    Number(left.subject_id !== null) -
                        Number(right.subject_id !== null),
            )
            .at(-1);

        return scopedRule
            ? {
                  ...baseType,
                  schema_key: scopedRule.schema_key,
                  schema: scopedRule.schema,
              }
            : baseType;
    }, [form.data.question_type_id, questionTypes, selectedChapter]);
    const selectedSchema = selectedType?.schema ?? null;
    const questionTypeOptions = useMemo(
        () =>
            questionTypes.map((item) => ({
                id: item.id,
                label: item.name,
            })),
        [questionTypes],
    );

    const [lastSchemaKey, setLastSchemaKey] = useState(
        selectedType?.schema_key ?? '',
    );

    const usesTopicSelection =
        selectedChapter?.subject.subject_type === 'topic-wise';
    const availableTopics = usesTopicSelection
        ? (selectedChapter?.topics ?? [])
        : [];

    useEffect(() => {
        if (!selectedType?.schema_key) {
            return;
        }

        if (selectedType.schema_key === lastSchemaKey) {
            return;
        }

        form.setData(
            'content',
            createEmptyQuestionContent(selectedType.schema_key),
        );
        setLastSchemaKey(selectedType.schema_key);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedType?.schema_key]);

    useEffect(() => {
        if (
            form.data.topic_id &&
            (!usesTopicSelection ||
                !availableTopics.some(
                    (topic) => String(topic.id) === form.data.topic_id,
                ))
        ) {
            form.setData('topic_id', '');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [availableTopics, form.data.chapter_id, usesTopicSelection]);

    const errorFor = (path: string) =>
        form.errors[path as keyof typeof form.errors] as string | undefined;

    const setContentValue = (
        key: keyof QuestionContentFormData,
        value: unknown,
    ) =>
        form.setData('content', {
            ...form.data.content,
            [key]: value,
        });

    const setOptionValue = (
        index: number,
        key: keyof QuestionOptionFormData,
        value: boolean | string,
    ) => {
        setContentValue(
            'options',
            form.data.content.options.map((option, optionIndex) =>
                optionIndex === index ? { ...option, [key]: value } : option,
            ),
        );
    };

    const toggleOptionCorrect = (index: number) => {
        setContentValue(
            'options',
            form.data.content.options.map((option, optionIndex) => ({
                ...option,
                is_correct: optionIndex === index,
            })),
        );
    };

    const addOption = () =>
        setContentValue('options', [
            ...form.data.content.options,
            createEmptyOption(),
        ]);

    const removeOption = (index: number) => {
        if (form.data.content.options.length <= 2) {
            return;
        }

        setContentValue(
            'options',
            form.data.content.options.filter(
                (_, optionIndex) => optionIndex !== index,
            ),
        );
    };

    const updateItem = (
        index: number,
        value: Partial<QuestionItemFormData>,
    ) => {
        setContentValue(
            'items',
            form.data.content.items.map((item, itemIndex) =>
                itemIndex === index ? { ...item, ...value } : item,
            ),
        );
    };

    const addItem = () =>
        setContentValue('items', [
            ...form.data.content.items,
            createEmptyItem(),
        ]);

    const removeItem = (index: number) => {
        if (form.data.content.items.length <= 1) {
            return;
        }

        setContentValue(
            'items',
            form.data.content.items.filter(
                (_, itemIndex) => itemIndex !== index,
            ),
        );
    };

    const setItemOptionValue = (
        itemIndex: number,
        optionIndex: number,
        key: keyof QuestionOptionFormData,
        value: boolean | string,
    ) => {
        updateItem(itemIndex, {
            options: form.data.content.items[itemIndex].options.map(
                (option, currentIndex) =>
                    currentIndex === optionIndex
                        ? { ...option, [key]: value }
                        : option,
            ),
        });
    };

    const toggleItemOptionCorrect = (
        itemIndex: number,
        optionIndex: number,
    ) => {
        updateItem(itemIndex, {
            options: form.data.content.items[itemIndex].options.map(
                (option, currentIndex) => ({
                    ...option,
                    is_correct: currentIndex === optionIndex,
                }),
            ),
        });
    };

    const addItemOption = (itemIndex: number) =>
        updateItem(itemIndex, {
            options: [
                ...form.data.content.items[itemIndex].options,
                createEmptyOption(),
            ],
        });

    const removeItemOption = (itemIndex: number, optionIndex: number) => {
        if (form.data.content.items[itemIndex].options.length <= 2) {
            return;
        }

        updateItem(itemIndex, {
            options: form.data.content.items[itemIndex].options.filter(
                (_, index) => index !== optionIndex,
            ),
        });
    };

    const updatePair = (
        index: number,
        value: Partial<QuestionPairFormData>,
    ) => {
        setContentValue(
            'pairs',
            form.data.content.pairs.map((pair, pairIndex) =>
                pairIndex === index ? { ...pair, ...value } : pair,
            ),
        );
    };

    const addPair = () =>
        setContentValue('pairs', [
            ...form.data.content.pairs,
            createEmptyPair(),
        ]);

    const removePair = (index: number) => {
        if (form.data.content.pairs.length <= 1) {
            return;
        }

        setContentValue(
            'pairs',
            form.data.content.pairs.filter(
                (_, pairIndex) => pairIndex !== index,
            ),
        );
    };

    const renderLocalizedEditor = (
        englishKey: keyof QuestionContentFormData,
        urduKey: keyof QuestionContentFormData,
        fieldLabel: string,
        required = false,
        control: 'textarea' | 'input' = 'textarea',
    ) => (
        <div className="grid gap-3 sm:grid-cols-2">
            <Field
                label={`${fieldLabel} (English)`}
                required={required}
                error={errorFor(`content.${String(englishKey)}`)}
            >
                <RichContentControl
                    value={String(form.data.content[englishKey] ?? '')}
                    onChange={(value) => setContentValue(englishKey, value)}
                    multiline={control !== 'input'}
                />
            </Field>

            <Field
                label={`${fieldLabel} (Urdu)`}
                error={errorFor(`content.${String(urduKey)}`)}
            >
                <RichContentControl
                    dir="rtl"
                    value={String(form.data.content[urduKey] ?? '')}
                    onChange={(value) => setContentValue(urduKey, value)}
                    multiline={control !== 'input'}
                />
            </Field>
        </div>
    );

    const renderOptionsEditor = (
        options: QuestionOptionFormData[],
        onOptionValue: (
            index: number,
            key: keyof QuestionOptionFormData,
            value: boolean | string,
        ) => void,
        onToggleCorrect: (index: number) => void,
        onAdd: () => void,
        onRemove: (index: number) => void,
        prefix = 'content.options',
    ) => (
        <div className="space-y-2">
            <div className="flex justify-end">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onAdd}
                >
                    <CirclePlusIcon className="size-3.5" />
                    Add option
                </Button>
            </div>
            <div
                className={
                    embedded
                        ? 'overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700'
                        : 'overflow-hidden rounded-xl border'
                }
            >
                {/* Header */}
                <div
                    className={
                        embedded
                            ? 'grid items-center border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40'
                            : 'grid items-center border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground'
                    }
                    style={{ gridTemplateColumns: '2rem 1fr 1fr 4.5rem 2rem' }}
                >
                    <span>#</span>
                    <span>Option (English)</span>
                    <span>Option (Urdu)</span>
                    <span className="text-center">Correct</span>
                    <span />
                </div>

                {/* Rows */}
                {options.map((option, index) => (
                    <div
                        key={`${prefix}-${index}`}
                        className={`grid items-start gap-2 px-3 py-2${index !== 0 ? (embedded ? 'border-t border-slate-100 dark:border-slate-800' : 'border-t') : ''}`}
                        style={{
                            gridTemplateColumns: '2rem 1fr 1fr 4.5rem 2rem',
                        }}
                    >
                        <span
                            className={
                                embedded
                                    ? 'pt-2 text-xs font-semibold text-slate-500'
                                    : 'pt-2 text-xs font-semibold text-muted-foreground'
                            }
                        >
                            {String.fromCharCode(65 + index)}
                        </span>

                        <div className="min-w-0">
                            <RichContentControl
                                value={option.text_en}
                                onChange={(value) =>
                                    onOptionValue(index, 'text_en', value)
                                }
                            />
                            {errorFor(`${prefix}.${index}.text_en`) && (
                                <p
                                    className={
                                        embedded
                                            ? 'mt-1 text-xs text-rose-600'
                                            : 'mt-1 text-xs text-destructive'
                                    }
                                >
                                    {errorFor(`${prefix}.${index}.text_en`)}
                                </p>
                            )}
                        </div>

                        <div className="min-w-0">
                            <RichContentControl
                                dir="rtl"
                                value={option.text_ur}
                                onChange={(value) =>
                                    onOptionValue(index, 'text_ur', value)
                                }
                            />
                            {errorFor(`${prefix}.${index}.text_ur`) && (
                                <p
                                    className={
                                        embedded
                                            ? 'mt-1 text-xs text-rose-600'
                                            : 'mt-1 text-xs text-destructive'
                                    }
                                >
                                    {errorFor(`${prefix}.${index}.text_ur`)}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center justify-center pt-2.5">
                            <input
                                type="radio"
                                name={prefix}
                                checked={option.is_correct}
                                onChange={() => onToggleCorrect(index)}
                                className={
                                    embedded
                                        ? 'size-4 cursor-pointer accent-brand-600'
                                        : 'size-4 cursor-pointer accent-primary'
                                }
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() => onRemove(index)}
                            className={
                                embedded
                                    ? 'mt-1.5 rounded p-1 text-slate-400 transition-colors hover:text-rose-600'
                                    : 'mt-1.5 rounded p-1 text-muted-foreground transition-colors hover:text-destructive'
                            }
                        >
                            <Trash2Icon className="size-3.5" />
                        </button>
                    </div>
                ))}
            </div>

            {errorFor(prefix) && (
                <p
                    className={
                        embedded
                            ? 'text-xs text-rose-600'
                            : 'text-xs text-destructive'
                    }
                >
                    {errorFor(prefix)}
                </p>
            )}
        </div>
    );

    const renderPassageItems = () => (
        <div className="space-y-3">
            <div className="flex justify-end">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addItem}
                >
                    <CirclePlusIcon className="size-3.5" />
                    Add sub-question
                </Button>
            </div>
            <div className="space-y-3">
                {form.data.content.items.map((item, itemIndex) => (
                    <div
                        key={`passage-item-${itemIndex}`}
                        className={
                            embedded
                                ? 'space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-700 dark:bg-slate-800/30'
                                : 'space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3'
                        }
                    >
                        <div className="flex items-center justify-between gap-3">
                            <Badge variant="outline">
                                Sub-question {itemIndex + 1}
                            </Badge>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removeItem(itemIndex)}
                            >
                                <Trash2Icon className="size-4" />
                            </Button>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                                label="Question (English)"
                                required
                                error={errorFor(
                                    `content.items.${itemIndex}.prompt_en`,
                                )}
                            >
                                <RichContentControl
                                    multiline
                                    value={item.prompt_en}
                                    onChange={(value) =>
                                        updateItem(itemIndex, {
                                            prompt_en: value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label="Question (Urdu)"
                                error={errorFor(
                                    `content.items.${itemIndex}.prompt_ur`,
                                )}
                            >
                                <RichContentControl
                                    multiline
                                    dir="rtl"
                                    value={item.prompt_ur}
                                    onChange={(value) =>
                                        updateItem(itemIndex, {
                                            prompt_ur: value,
                                        })
                                    }
                                />
                            </Field>
                        </div>

                        {renderOptionsEditor(
                            item.options,
                            (optionIndex, key, value) =>
                                setItemOptionValue(
                                    itemIndex,
                                    optionIndex,
                                    key,
                                    value,
                                ),
                            (optionIndex) =>
                                toggleItemOptionCorrect(itemIndex, optionIndex),
                            () => addItemOption(itemIndex),
                            (optionIndex) =>
                                removeItemOption(itemIndex, optionIndex),
                            `content.items.${itemIndex}.options`,
                        )}
                    </div>
                ))}
                {errorFor('content.items') ? (
                    <p className="text-xs text-destructive">
                        {errorFor('content.items')}
                    </p>
                ) : null}
            </div>
        </div>
    );

    const renderGroupedItems = () => (
        <div className="space-y-3">
            <div className="flex justify-end">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addItem}
                >
                    <CirclePlusIcon className="size-3.5" />
                    Add item
                </Button>
            </div>
            <div className="space-y-3">
                {form.data.content.items.map((item, itemIndex) => (
                    <div
                        key={`group-item-${itemIndex}`}
                        className={
                            embedded
                                ? 'space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-700 dark:bg-slate-800/30'
                                : 'space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3'
                        }
                    >
                        <div className="flex items-center justify-between gap-3">
                            <Badge variant="outline">
                                Item {itemIndex + 1}
                            </Badge>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removeItem(itemIndex)}
                            >
                                <Trash2Icon className="size-4" />
                            </Button>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                                label="Question (English)"
                                required
                                error={errorFor(
                                    `content.items.${itemIndex}.prompt_en`,
                                )}
                            >
                                <RichContentControl
                                    multiline
                                    value={item.prompt_en}
                                    onChange={(value) =>
                                        updateItem(itemIndex, {
                                            prompt_en: value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label="Question (Urdu)"
                                error={errorFor(
                                    `content.items.${itemIndex}.prompt_ur`,
                                )}
                            >
                                <RichContentControl
                                    multiline
                                    dir="rtl"
                                    value={item.prompt_ur}
                                    onChange={(value) =>
                                        updateItem(itemIndex, {
                                            prompt_ur: value,
                                        })
                                    }
                                />
                            </Field>
                        </div>

                        {selectedType?.have_answer ? (
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field
                                    label="Answer (English)"
                                    error={errorFor(
                                        `content.items.${itemIndex}.answer_en`,
                                    )}
                                >
                                    <RichContentControl
                                        value={item.answer_en}
                                        onChange={(value) =>
                                            updateItem(itemIndex, {
                                                answer_en: value,
                                            })
                                        }
                                    />
                                </Field>
                                <Field
                                    label="Answer (Urdu)"
                                    error={errorFor(
                                        `content.items.${itemIndex}.answer_ur`,
                                    )}
                                >
                                    <RichContentControl
                                        dir="rtl"
                                        value={item.answer_ur}
                                        onChange={(value) =>
                                            updateItem(itemIndex, {
                                                answer_ur: value,
                                            })
                                        }
                                    />
                                </Field>
                            </div>
                        ) : null}
                    </div>
                ))}
                {errorFor('content.items') ? (
                    <p className="text-xs text-destructive">
                        {errorFor('content.items')}
                    </p>
                ) : null}
            </div>
        </div>
    );

    const renderPairs = () => (
        <div className="space-y-3">
            <div className="flex justify-end">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addPair}
                >
                    <CirclePlusIcon className="size-3.5" />
                    Add pair
                </Button>
            </div>
            <div className="space-y-3">
                {form.data.content.pairs.map((pair, pairIndex) => (
                    <div
                        key={`pair-${pairIndex}`}
                        className={
                            embedded
                                ? 'space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-700 dark:bg-slate-800/30'
                                : 'space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3'
                        }
                    >
                        <div className="flex items-center justify-between gap-3">
                            <Badge variant="outline">
                                Pair {pairIndex + 1}
                            </Badge>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removePair(pairIndex)}
                            >
                                <Trash2Icon className="size-4" />
                            </Button>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                                label="Left column entry (English)"
                                error={errorFor(
                                    `content.pairs.${pairIndex}.left_en`,
                                )}
                            >
                                <RichContentControl
                                    value={pair.left_en}
                                    onChange={(value) =>
                                        updatePair(pairIndex, {
                                            left_en: value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label="Left column entry (Urdu)"
                                error={errorFor(
                                    `content.pairs.${pairIndex}.left_ur`,
                                )}
                            >
                                <RichContentControl
                                    dir="rtl"
                                    value={pair.left_ur}
                                    onChange={(value) =>
                                        updatePair(pairIndex, {
                                            left_ur: value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label="Matching entry (English)"
                                error={errorFor(
                                    `content.pairs.${pairIndex}.right_en`,
                                )}
                            >
                                <RichContentControl
                                    value={pair.right_en}
                                    onChange={(value) =>
                                        updatePair(pairIndex, {
                                            right_en: value,
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                label="Matching entry (Urdu)"
                                error={errorFor(
                                    `content.pairs.${pairIndex}.right_ur`,
                                )}
                            >
                                <RichContentControl
                                    dir="rtl"
                                    value={pair.right_ur}
                                    onChange={(value) =>
                                        updatePair(pairIndex, {
                                            right_ur: value,
                                        })
                                    }
                                />
                            </Field>
                        </div>
                    </div>
                ))}
                {errorFor('content.pairs') ? (
                    <p className="text-xs text-destructive">
                        {errorFor('content.pairs')}
                    </p>
                ) : null}
            </div>
        </div>
    );

    const renderSchemaBuilder = () => {
        if (!selectedSchema) {
            return null;
        }

        switch (selectedSchema.key) {
            case 'objective_mcq':
            case 'objective_blank_choice':
                return (
                    <div className="space-y-4">
                        {selectedType?.options_only
                            ? null
                            : renderLocalizedEditor(
                                  'prompt_en',
                                  'prompt_ur',
                                  selectedSchema.key ===
                                      'objective_blank_choice'
                                      ? 'Sentence with blank'
                                      : 'Multiple-choice question',
                                  true,
                              )}
                        {renderOptionsEditor(
                            form.data.content.options,
                            setOptionValue,
                            toggleOptionCorrect,
                            addOption,
                            removeOption,
                        )}
                    </div>
                );
            case 'objective_true_false':
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'prompt_en',
                            'prompt_ur',
                            'True or false statement',
                            true,
                        )}
                        <Field
                            label="Correct Answer"
                            required
                            error={errorFor('content.correct_boolean')}
                        >
                            {embedded ? (
                                <div className="sm:max-w-48">
                                    <QuestionFormSelect
                                        placeholder="Select answer"
                                        options={[
                                            {
                                                value: '',
                                                label: 'Select answer',
                                            },
                                            { value: 'true', label: 'True' },
                                            { value: 'false', label: 'False' },
                                        ]}
                                        value={
                                            form.data.content.correct_boolean
                                        }
                                        onValueChange={(value) =>
                                            setContentValue(
                                                'correct_boolean',
                                                value,
                                            )
                                        }
                                    />
                                </div>
                            ) : (
                                <Select
                                    value={
                                        form.data.content.correct_boolean ||
                                        'none'
                                    }
                                    onValueChange={(value) =>
                                        setContentValue(
                                            'correct_boolean',
                                            value === 'none' ? '' : value,
                                        )
                                    }
                                >
                                    <SelectTrigger className="w-full sm:w-48">
                                        <SelectValue placeholder="Select answer" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Select answer
                                        </SelectItem>
                                        <SelectItem value="true">
                                            True
                                        </SelectItem>
                                        <SelectItem value="false">
                                            False
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        </Field>
                    </div>
                );
            case 'objective_blank_open':
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'prompt_en',
                            'prompt_ur',
                            'Sentence with blank',
                            true,
                        )}
                        {renderLocalizedEditor(
                            'answer_en',
                            'answer_ur',
                            'Correct answer',
                            true,
                            'input',
                        )}
                    </div>
                );
            case 'objective_passage_mcq':
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'passage_en',
                            'passage_ur',
                            'Reading passage',
                            true,
                        )}
                        {renderPassageItems()}
                    </div>
                );
            case 'subjective_same_statement':
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'prompt_en',
                            'prompt_ur',
                            'Question statement',
                            true,
                        )}
                        {renderLocalizedEditor(
                            'shared_en',
                            'shared_ur',
                            'Shared statement or expression',
                            true,
                        )}
                        {selectedType?.have_answer
                            ? renderLocalizedEditor(
                                  'answer_en',
                                  'answer_ur',
                                  'Answer',
                                  false,
                                  'input',
                              )
                            : null}
                    </div>
                );
            case 'subjective_grouped':
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'intro_en',
                            'intro_ur',
                            'Instructions for this group',
                        )}
                        {renderGroupedItems()}
                    </div>
                );
            case 'subjective_pairs':
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'prompt_en',
                            'prompt_ur',
                            'Instructions for matching',
                        )}
                        {renderPairs()}
                    </div>
                );
            default:
                return (
                    <div className="space-y-4">
                        {renderLocalizedEditor(
                            'prompt_en',
                            'prompt_ur',
                            'Question statement',
                            true,
                        )}
                        {selectedType?.have_answer
                            ? renderLocalizedEditor(
                                  'answer_en',
                                  'answer_ur',
                                  'Answer',
                              )
                            : null}
                    </div>
                );
        }
    };

    return (
        <QuestionFormUiContext.Provider
            value={{
                modern: embedded,
                imageUploadUrl,
                preserveImageUrls: Boolean(submissionMode),
            }}
        >
            <div
                className={
                    embedded
                        ? 'w-full min-w-0 space-y-4'
                        : 'w-full min-w-0 space-y-6 p-4 md:p-6'
                }
            >
                {!embedded && breadcrumbs && (
                    <QuestionPathBreadcrumbs items={breadcrumbs} />
                )}
                {!embedded && (
                    <div className="flex min-w-0 items-center gap-4">
                        <Link
                            href={backHref}
                            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-input transition-colors hover:bg-accent"
                        >
                            <ArrowLeftIcon className="size-4" />
                        </Link>
                        <h1 className="h1-semibold">{title}</h1>
                    </div>
                )}

                <form
                    id={formId}
                    onSubmit={onSubmit}
                    className="w-full min-w-0 space-y-4"
                >
                    <section
                        className={
                            embedded
                                ? 'w-full min-w-0 space-y-4'
                                : 'w-full min-w-0 space-y-4 rounded-2xl border border-primary/10 bg-card p-4 shadow-sm'
                        }
                    >
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <Field
                                label="Question Type"
                                required
                                error={form.errors.question_type_id}
                            >
                                {embedded ? (
                                    <QuestionFormSelect
                                        searchable
                                        searchPlaceholder="Search types"
                                        placeholder="Select type"
                                        options={questionTypeOptions.map(
                                            (option) => ({
                                                value: String(option.id),
                                                label: option.label,
                                            }),
                                        )}
                                        value={form.data.question_type_id}
                                        onValueChange={(value) =>
                                            form.setData(
                                                'question_type_id',
                                                value,
                                            )
                                        }
                                    />
                                ) : (
                                    <FloatingCombobox
                                        label="Question Type"
                                        hideLabel
                                        compact
                                        maxVisibleOptions={50}
                                        placeholder="Select type"
                                        options={questionTypeOptions}
                                        value={
                                            questionTypeOptions.find(
                                                (option) =>
                                                    String(option.id) ===
                                                    form.data.question_type_id,
                                            ) ?? null
                                        }
                                        onChange={(option) =>
                                            form.setData(
                                                'question_type_id',
                                                option ? String(option.id) : '',
                                            )
                                        }
                                    />
                                )}
                            </Field>

                            {!isChapterLocked && (
                                <Field
                                    label="Chapter"
                                    required
                                    error={form.errors.chapter_id}
                                >
                                    {embedded ? (
                                        <QuestionFormSelect
                                            searchable
                                            searchPlaceholder="Search chapters"
                                            placeholder="Select chapter"
                                            disabled={
                                                chapterOptions.length === 0
                                            }
                                            onOpen={() => void loadChapters()}
                                            options={chapterOptions.map(
                                                (chapter) => ({
                                                    value: String(chapter.id),
                                                    label: submissionMode
                                                        ? chapter.name
                                                        : `${chapter.subject.name_eng} — ${chapterTitle(chapter)} · ${chapter.class.name}`,
                                                }),
                                            )}
                                            value={form.data.chapter_id}
                                            onValueChange={(value) => {
                                                form.setData(
                                                    'chapter_id',
                                                    value,
                                                );
                                                form.setData('topic_id', '');
                                            }}
                                        />
                                    ) : (
                                        <Select
                                            value={
                                                form.data.chapter_id || 'none'
                                            }
                                            disabled={
                                                chapterOptions.length === 0
                                            }
                                            onOpenChange={(open) => {
                                                if (open) {
                                                    void loadChapters();
                                                }
                                            }}
                                            onValueChange={(value) => {
                                                form.setData(
                                                    'chapter_id',
                                                    value === 'none'
                                                        ? ''
                                                        : value,
                                                );
                                                form.setData('topic_id', '');
                                            }}
                                        >
                                            <SelectTrigger className="w-full">
                                                <SelectValue
                                                    placeholder={
                                                        chapterOptions.length ===
                                                        0
                                                            ? 'No chapters'
                                                            : 'Select chapter'
                                                    }
                                                />
                                            </SelectTrigger>
                                            <SelectContent className="max-h-80">
                                                <SelectItem value="none">
                                                    Select chapter
                                                </SelectItem>
                                                {loadingChapters && (
                                                    <SelectItem
                                                        value="loading"
                                                        disabled
                                                    >
                                                        Loading chapters…
                                                    </SelectItem>
                                                )}
                                                {chapterOptions.map(
                                                    (chapter) => (
                                                        <SelectItem
                                                            key={chapter.id}
                                                            value={String(
                                                                chapter.id,
                                                            )}
                                                        >
                                                            {
                                                                chapter.subject
                                                                    .name_eng
                                                            }{' '}
                                                            —{' '}
                                                            {chapterTitle(
                                                                chapter,
                                                            )}{' '}
                                                            ·{' '}
                                                            {chapter.class.name}
                                                        </SelectItem>
                                                    ),
                                                )}
                                            </SelectContent>
                                        </Select>
                                    )}
                                    {chapterLoadError && (
                                        <p
                                            role="alert"
                                            className={
                                                embedded
                                                    ? 'text-xs text-rose-600'
                                                    : 'text-xs text-destructive'
                                            }
                                        >
                                            {chapterLoadError}
                                        </p>
                                    )}
                                </Field>
                            )}

                            {usesTopicSelection && !isTopicLocked && (
                                <Field
                                    label="Topic"
                                    error={form.errors.topic_id}
                                >
                                    {embedded ? (
                                        <QuestionFormSelect
                                            searchable={Boolean(submissionMode)}
                                            searchPlaceholder="Search topics"
                                            placeholder={
                                                availableTopics.length === 0
                                                    ? 'No topics'
                                                    : 'Select topic'
                                            }
                                            disabled={
                                                availableTopics.length === 0
                                            }
                                            options={[
                                                { value: '', label: 'None' },
                                                ...availableTopics.map(
                                                    (topic) => ({
                                                        value: String(topic.id),
                                                        label: topic.name,
                                                    }),
                                                ),
                                            ]}
                                            value={form.data.topic_id}
                                            onValueChange={(value) =>
                                                form.setData('topic_id', value)
                                            }
                                        />
                                    ) : (
                                        <Select
                                            value={form.data.topic_id || 'none'}
                                            disabled={
                                                availableTopics.length === 0
                                            }
                                            onValueChange={(value) =>
                                                form.setData(
                                                    'topic_id',
                                                    value === 'none'
                                                        ? ''
                                                        : value,
                                                )
                                            }
                                        >
                                            <SelectTrigger className="w-full">
                                                <SelectValue
                                                    placeholder={
                                                        availableTopics.length ===
                                                        0
                                                            ? 'No topics'
                                                            : 'Select topic'
                                                    }
                                                />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">
                                                    None
                                                </SelectItem>
                                                {availableTopics.map(
                                                    (topic) => (
                                                        <SelectItem
                                                            key={topic.id}
                                                            value={String(
                                                                topic.id,
                                                            )}
                                                        >
                                                            {topic.name}
                                                        </SelectItem>
                                                    ),
                                                )}
                                            </SelectContent>
                                        </Select>
                                    )}
                                </Field>
                            )}

                            <Field label="Source" error={form.errors.source}>
                                {embedded ? (
                                    <QuestionFormSelect
                                        searchable={Boolean(submissionMode)}
                                        searchPlaceholder="Search sources"
                                        placeholder="Select source"
                                        options={[
                                            {
                                                value: '',
                                                label: 'Select source',
                                            },
                                            ...sourceOptions.map((source) => ({
                                                value: source.value,
                                                label: source.label,
                                            })),
                                        ]}
                                        value={form.data.source}
                                        onValueChange={(value) =>
                                            form.setData('source', value)
                                        }
                                    />
                                ) : (
                                    <Select
                                        value={form.data.source || 'none'}
                                        onValueChange={(value) =>
                                            form.setData(
                                                'source',
                                                value === 'none' ? '' : value,
                                            )
                                        }
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue placeholder="Select source" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">
                                                Select source
                                            </SelectItem>
                                            {sourceOptions.map((source) => (
                                                <SelectItem
                                                    key={source.value}
                                                    value={source.value}
                                                >
                                                    {source.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </Field>

                            <Field
                                label="Medium"
                                required
                                error={form.errors.medium_id}
                            >
                                {embedded ? (
                                    <QuestionFormSelect
                                        searchable={Boolean(submissionMode)}
                                        searchPlaceholder="Search mediums"
                                        placeholder="Select medium"
                                        options={mediumOptions.map(
                                            (medium) => ({
                                                value: String(medium.id),
                                                label: medium.name,
                                            }),
                                        )}
                                        value={form.data.medium_id}
                                        onValueChange={(value) =>
                                            form.setData('medium_id', value)
                                        }
                                    />
                                ) : (
                                    <Select
                                        value={form.data.medium_id || 'none'}
                                        onValueChange={(value) =>
                                            form.setData(
                                                'medium_id',
                                                value === 'none' ? '' : value,
                                            )
                                        }
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue placeholder="Select medium" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">
                                                Select medium
                                            </SelectItem>
                                            {mediumOptions.map((medium) => (
                                                <SelectItem
                                                    key={medium.id}
                                                    value={String(medium.id)}
                                                >
                                                    {medium.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </Field>

                            <Field
                                hidden={submissionMode === 'customer'}
                                required
                                label="Status"
                                error={form.errors.status}
                            >
                                {embedded ? (
                                    <QuestionFormSelect
                                        searchable={Boolean(submissionMode)}
                                        searchPlaceholder="Search statuses"
                                        placeholder="Select status"
                                        options={[
                                            { value: '1', label: 'Active' },
                                            {
                                                value: '0',
                                                label: 'Inactive',
                                            },
                                        ]}
                                        value={form.data.status}
                                        onValueChange={(value) =>
                                            form.setData('status', value)
                                        }
                                    />
                                ) : (
                                    <Select
                                        value={form.data.status}
                                        onValueChange={(value) =>
                                            form.setData('status', value)
                                        }
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="1">
                                                Active
                                            </SelectItem>
                                            <SelectItem value="0">
                                                Inactive
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            </Field>
                            <Field
                                hidden={Boolean(submissionMode)}
                                label="QAT source"
                                error={form.errors.is_past_qat_paper}
                            >
                                <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={
                                            form.data.is_past_qat_paper ?? false
                                        }
                                        onChange={(event) =>
                                            form.setData(
                                                'is_past_qat_paper',
                                                event.target.checked,
                                            )
                                        }
                                        className="size-4 rounded border-slate-300 accent-brand-600"
                                    />
                                    Past QAT paper question
                                </label>
                            </Field>
                            {form.data.marks !== undefined && (
                                <Field label="Marks" error={form.errors.marks}>
                                    <Input
                                        aria-label="Marks"
                                        type="number"
                                        min={0.01}
                                        max={9999.99}
                                        step={0.01}
                                        value={form.data.marks}
                                        onChange={(event) =>
                                            form.setData(
                                                'marks',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </Field>
                            )}
                            {selectedType && !selectedType.is_objective && (
                                <Field label="Verse layout">
                                    {submissionMode ? (
                                        <QuestionFormSelect
                                            searchable
                                            searchPlaceholder="Search verse layouts"
                                            placeholder="Select verse layout"
                                            options={[
                                                {
                                                    value: 'default',
                                                    label: `Question type default (${selectedType.verse_layout ? 'on' : 'off'})`,
                                                },
                                                { value: 'on', label: 'On' },
                                                { value: 'off', label: 'Off' },
                                            ]}
                                            value={
                                                form.data.content
                                                    .verse_layout_override ??
                                                'default'
                                            }
                                            onValueChange={(value) =>
                                                setContentValue(
                                                    'verse_layout_override',
                                                    value,
                                                )
                                            }
                                        />
                                    ) : (
                                        <Select
                                            value={
                                                form.data.content
                                                    .verse_layout_override ??
                                                'default'
                                            }
                                            onValueChange={(value) =>
                                                setContentValue(
                                                    'verse_layout_override',
                                                    value,
                                                )
                                            }
                                        >
                                            <SelectTrigger className="w-full">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="default">
                                                    Question type default (
                                                    {selectedType.verse_layout
                                                        ? 'on'
                                                        : 'off'}
                                                    )
                                                </SelectItem>
                                                <SelectItem value="on">
                                                    On
                                                </SelectItem>
                                                <SelectItem value="off">
                                                    Off
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                    )}
                                </Field>
                            )}
                        </div>

                        {selectedType && (
                            <>
                                {embedded ? (
                                    <div className="border-t border-slate-100 dark:border-slate-800" />
                                ) : (
                                    <Separator />
                                )}
                                {renderSchemaBuilder()}
                            </>
                        )}
                    </section>

                    {!hideActions && (
                        <div className="flex flex-col gap-3 pb-2 sm:flex-row sm:justify-end">
                            {embedded ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={onCancel}
                                    disabled={form.processing || submitting}
                                >
                                    Cancel
                                </Button>
                            ) : (
                                <Button asChild variant="outline">
                                    <Link href={backHref}>Cancel</Link>
                                </Button>
                            )}
                            <Button
                                type="submit"
                                variant="outline"
                                disabled={form.processing || submitting}
                            >
                                <CheckCircle2Icon className="size-4" />
                                {form.processing || submitting
                                    ? 'Saving...'
                                    : submitLabel}
                            </Button>
                            {secondarySubmitLabel ? (
                                <Button
                                    type="submit"
                                    name="save_and_add_new"
                                    value="save-and-add-new"
                                    disabled={form.processing || submitting}
                                >
                                    <CirclePlusIcon className="size-4" />
                                    {secondarySubmitLabel}
                                </Button>
                            ) : null}
                        </div>
                    )}
                </form>
            </div>
        </QuestionFormUiContext.Provider>
    );
}
