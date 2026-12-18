import { RichTextField } from '../questions/rich-text-field';
import type { GeneratedPaperHeader } from '../types';
import { HeaderLogo } from './header-logo';
import {
    formatPaperHeaderDate,
    normalizePaperHeaderDateInput,
} from './paper-header-date';

interface FormalExamHeaderProps {
    header: GeneratedPaperHeader;
    logoUrl?: string;
    address: string;
    showAddress: boolean;
    schoolNameSize: number;
    addressSize: number;
    paddingX: number;
    paddingY: number;
    onChange: (field: keyof GeneratedPaperHeader, value: string) => void;
}

export function FormalExamHeader({
    header,
    logoUrl,
    address,
    showAddress,
    schoolNameSize,
    addressSize,
    paddingX,
    paddingY,
    onChange,
}: FormalExamHeaderProps) {
    return (
        <div
            data-paper-header-frame
            data-paper-header
            data-paper-header-padding-x={paddingX}
            data-paper-header-padding-y={paddingY}
        >
            {/* Top row: initials | school name (large centered) | marks box */}
            <div
                data-paper-header-divider="b"
                className="grid grid-cols-[9rem_1fr_9rem]"
            >
                <div
                    data-paper-header-cell
                    data-paper-header-divider="r"
                    className="flex items-center justify-center p-3"
                >
                    <HeaderLogo
                        logoUrl={logoUrl}
                        schoolName={header.schoolName}
                        imageClassName=""
                        fallbackClassName="flex size-20 items-center justify-center rounded-full border-2 border-current text-center text-2xl leading-none font-bold"
                    />
                </div>

                <div className="flex flex-col items-center justify-center px-4 py-2 text-center">
                    <input
                        autoComplete="off"
                        value={header.schoolName}
                        onChange={(e) => onChange('schoolName', e.target.value)}
                        readOnly
                        tabIndex={-1}
                        style={{ fontSize: schoolNameSize }}
                        className="w-full bg-transparent text-center text-2xl font-extrabold uppercase outline-none"
                        placeholder="School Name"
                    />
                    {showAddress && address.trim() && (
                        <p
                            className="whitespace-pre-line leading-tight"
                            dir="auto"
                            style={{ fontSize: addressSize }}
                        >
                            {address}
                        </p>
                    )}
                    <div className="mt-0.5 flex items-center gap-4">
                        <RichTextField
                            value={header.subject}
                            onChange={(value) => onChange('subject', value)}
                            readOnly
                            className="text-center font-normal"
                            placeholder="Subject"
                        />
                        <span className="text-slate-400">|</span>
                        <input
                            autoComplete="off"
                            value={header.exam}
                            onChange={(e) => onChange('exam', e.target.value)}
                            className="bg-transparent text-center font-normal outline-none"
                            placeholder="Exam / Year"
                        />
                    </div>
                </div>

                <div
                    data-paper-header-divider="r"
                    className="flex flex-col items-center justify-center gap-0.5 p-2 text-center"
                    style={{ direction: 'ltr' }}
                >
                    <span className="text-xs font-bold uppercase text-slate-500">
                        Marks
                    </span>
                    <input
                        autoComplete="off"
                        value={String(header.marks ?? '')}
                        onChange={(e) => onChange('marks', e.target.value)}
                        readOnly
                        tabIndex={-1}
                        className="w-full bg-transparent text-center text-xl font-normal outline-none"
                    />
                </div>
            </div>

            {/* Row 2: Subject | Class | Type | Duration */}
            <div data-paper-header-divider="b" className="grid grid-cols-4">
                <LabeledCell
                    label="Class"
                    field="className"
                    header={header}
                    onChange={onChange}
                    divider
                />
                <LabeledCell
                    label="Section"
                    field="section"
                    header={header}
                    onChange={onChange}
                    divider
                />
                <LabeledCell
                    label="Paper Code"
                    field="paperCode"
                    header={header}
                    onChange={onChange}
                    divider
                />
                <LabeledCell
                    label="Duration"
                    field="duration"
                    header={header}
                    onChange={onChange}
                />
            </div>

            {/* Row 3: Name | Roll No | Date */}
            <div className="grid grid-cols-[2fr_1fr_1fr]">
                <LabeledCell
                    label="Student Name"
                    field="studentName"
                    header={header}
                    onChange={onChange}
                    divider
                />
                <LabeledCell
                    label="Roll No"
                    field="rollNo"
                    header={header}
                    onChange={onChange}
                    divider
                />
                <LabeledCell
                    label="Date"
                    field="date"
                    header={header}
                    onChange={onChange}
                />
            </div>
        </div>
    );
}

function LabeledCell({
    label,
    field,
    header,
    onChange,
    divider = false,
}: {
    label: string;
    field: keyof GeneratedPaperHeader;
    header: GeneratedPaperHeader;
    onChange: (field: keyof GeneratedPaperHeader, value: string) => void;
    divider?: boolean;
}) {
    const readOnly =
        field !== 'date' && field !== 'duration' && field !== 'exam';

    return (
        <div
            data-paper-header-divider={divider ? 'r' : undefined}
            className="grid grid-cols-[auto_1fr]"
        >
            <div
                data-paper-header-label-cell
                className="bg-slate-100 px-2 py-1 text-xs font-bold uppercase"
            >
                {label}
            </div>
            {field === 'className' || field === 'subject' ? (
                <RichTextField
                    value={String(header[field] ?? '')}
                    onChange={(value) => onChange(field, value)}
                    ariaLabel={label}
                    readOnly={readOnly}
                    className="h-full min-w-0 px-2 py-1 font-normal"
                />
            ) : (
                <input
                    autoComplete="off"
                    value={
                        field === 'date'
                            ? formatPaperHeaderDate(String(header[field] ?? ''))
                            : String(header[field] ?? '')
                    }
                    onChange={(e) =>
                        onChange(
                            field,
                            field === 'date'
                                ? normalizePaperHeaderDateInput(e.target.value)
                                : e.target.value,
                        )
                    }
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    className={`h-full min-w-0 bg-transparent px-2 py-1 outline-none ${field === 'paperCode' ? 'font-bold' : 'font-normal'}`}
                />
            )}
        </div>
    );
}
