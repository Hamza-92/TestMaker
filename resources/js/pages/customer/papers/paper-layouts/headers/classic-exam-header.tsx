import { useState } from 'react';
import { RichTextField } from '../questions/rich-text-field';
import type { GeneratedPaperHeader } from '../types';
import { DEFAULT_HEADER_LOGO_SIZE, HeaderLogo } from './header-logo';
import {
    formatPaperHeaderDate,
    normalizePaperHeaderDateInput,
} from './paper-header-date';

interface ClassicExamHeaderProps {
    header: GeneratedPaperHeader;
    chapterNumbers: string;
    logoUrl?: string;
    address: string;
    showAddress: boolean;
    schoolNameSize: number;
    addressSize: number;
    paddingX: number;
    paddingY: number;
    onChange: (field: keyof GeneratedPaperHeader, value: string) => void;
    onChapterNumbersChange?: (value: string) => void;
}

const leftFields: Array<[keyof GeneratedPaperHeader, string]> = [
    ['exam', 'Exam'],
    ['className', 'Class'],
    ['section', 'Section'],
    ['subject', 'Subject'],
    ['studentName', 'Name'],
];

const rightFields: Array<[keyof GeneratedPaperHeader, string]> = [
    ['paperCode', 'Paper Code'],
    ['date', 'Date'],
    ['duration', 'Duration'],
    ['marks', 'Marks'],
    ['rollNo', 'Roll No'],
];

export function ClassicExamHeader({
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
}: ClassicExamHeaderProps) {
    const [logoSize, setLogoSize] = useState(DEFAULT_HEADER_LOGO_SIZE);

    return (
        <div
            data-paper-header-frame
            data-paper-header-table-frame
            data-paper-header
            data-paper-header-padding-x={paddingX}
            data-paper-header-padding-y={paddingY}
        >
            <div className="mb-1.5 text-center" dir="auto">
                <div
                    className="font-bold leading-tight"
                    style={{ fontSize: schoolNameSize }}
                >
                    {header.schoolName}
                </div>
                {showAddress && address.trim() && (
                    <div
                        className="mt-0.5 whitespace-pre-line leading-tight"
                        style={{ fontSize: addressSize }}
                    >
                        ({address})
                    </div>
                )}
            </div>
            <table data-paper-header-table>
                <colgroup>
                    <col style={{ width: logoSize + 2 * paddingX + 12 }} />
                    <col className="w-28" />
                    <col />
                    <col className="w-28" />
                    <col />
                </colgroup>
                <tbody>
                    {leftFields.map(([leftField, leftLabel], index) => {
                        const [rightField, rightLabel] = rightFields[index];

                        return (
                            <tr key={leftField}>
                                {index === 0 && (
                                    <td
                                        rowSpan={
                                            leftFields.length +
                                            (chapterNumbers ||
                                            onChapterNumbersChange
                                                ? 1
                                                : 0)
                                        }
                                        data-paper-header-cell
                                        className="p-3 align-middle"
                                    >
                                        <div className="flex items-center justify-center">
                                            {/* Initials circle keeps its own decorative 2px outline so
                                                it doesn't disappear when the user sets header border to 0. */}
                                            <HeaderLogo
                                                logoUrl={logoUrl}
                                                schoolName={header.schoolName}
                                                size={logoSize}
                                                onSizeChange={setLogoSize}
                                                imageClassName=""
                                                fallbackClassName="flex size-28 items-center justify-center rounded-full border-2 border-current text-center text-3xl leading-none font-bold"
                                            />
                                        </div>
                                    </td>
                                )}

                                <th
                                    scope="row"
                                    data-paper-header-label-cell
                                    className="bg-slate-100 px-2 py-1 text-left text-sm font-bold uppercase"
                                >
                                    {leftLabel}
                                </th>
                                <HeaderValueCell
                                    field={leftField}
                                    label={leftLabel}
                                    header={header}
                                    onChange={onChange}
                                />

                                <th
                                    scope="row"
                                    data-paper-header-label-cell
                                    className="bg-slate-100 px-2 py-1 text-left text-sm font-bold uppercase"
                                >
                                    {rightLabel}
                                </th>
                                <HeaderValueCell
                                    field={rightField}
                                    label={rightLabel}
                                    header={header}
                                    onChange={onChange}
                                />
                            </tr>
                        );
                    })}
                    {(chapterNumbers || onChapterNumbersChange) && (
                        <tr>
                            <th
                                scope="row"
                                data-paper-header-label-cell
                                className="bg-slate-100 px-2 py-1 text-left text-sm font-bold uppercase"
                            >
                                Chapters
                            </th>
                            <td
                                colSpan={3}
                                className="break-words px-2 py-1 text-sm font-normal"
                            >
                                <RichTextField
                                    value={chapterNumbers}
                                    onChange={
                                        onChapterNumbersChange ?? (() => {})
                                    }
                                    ariaLabel="Chapters"
                                    readOnly={!onChapterNumbersChange}
                                />
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}

function HeaderValueCell({
    field,
    label,
    header,
    onChange,
}: {
    field: keyof GeneratedPaperHeader;
    label: string;
    header: GeneratedPaperHeader;
    onChange: (field: keyof GeneratedPaperHeader, value: string) => void;
}) {
    const readOnly =
        field !== 'date' && field !== 'duration' && field !== 'exam';

    return (
        <td className="p-0 align-middle">
            {field === 'className' || field === 'subject' ? (
                <RichTextField
                    value={String(header[field] ?? '')}
                    onChange={(value) => onChange(field, value)}
                    ariaLabel={label}
                    readOnly={readOnly}
                    className="h-full min-w-0 px-2 py-1 text-sm font-normal"
                />
            ) : (
                <input
                    autoComplete="off"
                    value={
                        field === 'date'
                            ? formatPaperHeaderDate(String(header[field] ?? ''))
                            : String(header[field] ?? '')
                    }
                    onChange={(event) =>
                        onChange(
                            field,
                            field === 'date'
                                ? normalizePaperHeaderDateInput(
                                      event.target.value,
                                  )
                                : event.target.value,
                        )
                    }
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    className={`h-full w-full min-w-0 bg-transparent px-2 py-1 text-sm outline-none ${field === 'paperCode' ? 'font-bold' : 'font-normal'}`}
                />
            )}
        </td>
    );
}
