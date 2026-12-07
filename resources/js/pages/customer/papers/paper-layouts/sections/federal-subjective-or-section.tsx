import { splitBilingualParts } from '../questions/bilingual-question-row';
import { PassageQuestionContent } from '../questions/passage-question-content';
import { QuestionContent } from '../questions/question-content';
import { QuestionTypeHeading } from '../questions/question-type-heading';
import type { SectionTemplateProps } from '../templates/template-props';
import type { GeneratedPaperQuestion } from '../types';
import { BilingualTableContent } from './board-objective-table-section';
import { QuestionHoverActions, SectionControls } from './section-actions';

interface FederalSubjectiveOrSectionProps {
    primary: SectionTemplateProps;
    alternative?: SectionTemplateProps;
}

export function FederalSubjectiveOrSection({
    primary,
    alternative,
}: FederalSubjectiveOrSectionProps) {
    const section = primary.section;
    const showMarks = section.marksEach > 0;
    const showAlternativeMarks =
        alternative && alternative.section.marksEach > 0;
    const standaloneColSpan = showAlternativeMarks ? 4 : 3;

    return (
        <section className="paper-section" data-federal-subjective-section>
            <QuestionTypeHeading
                index={primary.index}
                headingNumber={null}
                title={section.title}
                titleEnglish={section.titleEnglish}
                titleUrdu={section.titleUrdu}
                requiredQuestions={section.requiredQuestions}
                choiceQuestions={section.totalQuestions}
                marksEach={section.marksEach}
                hideMarks
            />

            <table data-paper-federal-or-table>
                <colgroup>
                    <col style={{ width: '6%' }} />
                    <col />
                    {showMarks && (
                        <col style={{ width: alternative ? '6%' : '7%' }} />
                    )}
                    {alternative && (
                        <>
                            <col style={{ width: '7%' }} />
                            <col />
                            {showAlternativeMarks && (
                                <col style={{ width: '7%' }} />
                            )}
                        </>
                    )}
                </colgroup>
                <thead>
                    <tr>
                        <th className="px-1 py-1 text-center font-bold">Q#</th>
                        <th className="px-2 py-1 text-left font-bold">
                            Question
                        </th>
                        {showMarks && (
                            <th className="px-1 py-1 text-center font-bold">
                                Marks
                            </th>
                        )}
                        {alternative && (
                            <>
                                <th className="px-1 py-1 text-center font-bold">
                                    OR
                                </th>
                                <th className="px-2 py-1 text-center font-bold">
                                    Question
                                </th>
                                {showAlternativeMarks && (
                                    <th className="px-1 py-1 text-center font-bold">
                                        Marks
                                    </th>
                                )}
                            </>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {section.questions.map((question, index) => {
                        const alternativeQuestion =
                            alternative?.section.questions[index];
                        const standalone = Boolean(
                            alternative &&
                            section.federalOrFallback &&
                            !alternativeQuestion,
                        );

                        return (
                            <tr key={question.id} data-paper-question>
                                <td className="px-1 py-1 text-center align-middle font-bold">
                                    {index + 1}.
                                </td>
                                <FederalQuestionCell
                                    question={question}
                                    props={primary}
                                    colSpan={
                                        standalone
                                            ? standaloneColSpan
                                            : undefined
                                    }
                                />
                                {showMarks && (
                                    <td className="px-1 py-1 text-center align-middle font-normal tabular-nums">
                                        {section.marksEach}
                                    </td>
                                )}
                                {alternative && !standalone && (
                                    <>
                                        <td className="px-1 py-1 text-center align-middle font-bold">
                                            OR
                                        </td>
                                        {alternativeQuestion ? (
                                            <FederalQuestionCell
                                                question={alternativeQuestion}
                                                props={alternative}
                                            />
                                        ) : (
                                            <td className="px-2 py-1" />
                                        )}
                                        {showAlternativeMarks && (
                                            <td className="px-1 py-1 text-center align-middle font-normal tabular-nums">
                                                {alternative.section.marksEach}
                                            </td>
                                        )}
                                    </>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            <SectionControls
                canMoveUp={primary.canMoveUp}
                canMoveDown={primary.canMoveDown}
                canAddRandom={section.questionTypeId !== null}
                columns={1}
                onMoveUp={() => primary.onMoveUp(section.id)}
                onMoveDown={() => primary.onMoveDown(section.id)}
                onShuffleQuestions={() =>
                    primary.onShuffleQuestions(section.id)
                }
                onAddRandom={() => primary.onAddRandomQuestion(section.id)}
                onAddCustom={() => primary.onAddCustomQuestion(section.id)}
                onEdit={() => primary.onEditSection(section.id)}
                onDelete={() => primary.onDeleteSection(section.id)}
                onColumnsChange={() => {}}
                showBlockSettings={false}
            />
        </section>
    );
}

function FederalQuestionCell({
    question,
    props,
    colSpan,
}: {
    question: GeneratedPaperQuestion;
    props: SectionTemplateProps;
    colSpan?: number;
}) {
    const section = props.section;
    const urduOnly = Boolean(section.titleUrdu && !section.titleEnglish);
    const isRtl = urduOnly || section.questionTextRtl === true;
    const sameStatement = question.sameStatement ?? '';
    const displayText = question.federalStatement || question.text;
    const singleMediumStatement =
        sameStatement !== '' && splitBilingualParts(displayText) === null;
    const questionContent = (
        <BilingualTableContent
            value={displayText}
            verseLayout={question.verseLayout}
            urduOnly={urduOnly}
            forceRtl={section.questionTextRtl}
        />
    );

    return (
        <td
            colSpan={colSpan}
            data-paper-section-id={section.id}
            data-paper-question-id={question.id}
            className="group/question relative px-2 py-1 align-top font-normal"
        >
            {singleMediumStatement ? (
                <div
                    dir="ltr"
                    className="grid min-w-0 grid-cols-3 items-start gap-x-2"
                >
                    {isRtl ? <span /> : questionContent}
                    <div
                        dir="auto"
                        data-paper-urdu-content={isRtl ? true : undefined}
                        className="min-w-0 text-center"
                    >
                        <QuestionContent value={sameStatement} inline />
                    </div>
                    {isRtl ? questionContent : <span />}
                </div>
            ) : (
                questionContent
            )}
            {question.sameStatement && !singleMediumStatement && (
                <div
                    dir="auto"
                    data-paper-urdu-content={isRtl ? true : undefined}
                    className="mt-0.5 text-center"
                >
                    <QuestionContent value={question.sameStatement} inline />
                </div>
            )}
            {question.description && (
                <div className="mt-1">
                    <BilingualTableContent
                        value={question.description}
                        urduOnly={urduOnly}
                        forceRtl={section.questionTextRtl}
                    />
                </div>
            )}
            {question.imageUrl && (
                <img
                    src={question.imageUrl}
                    alt=""
                    style={
                        question.imageWidth && question.imageHeight
                            ? {
                                  width: question.imageWidth,
                                  height: question.imageHeight,
                                  maxWidth: '100%',
                              }
                            : undefined
                    }
                    className={
                        question.imageWidth
                            ? 'mx-auto mt-1 object-contain'
                            : question.imageSize === 'sm'
                              ? 'mx-auto mt-1 max-h-24 object-contain'
                              : question.imageSize === 'lg'
                                ? 'mx-auto mt-1 max-h-64 object-contain'
                                : 'mx-auto mt-1 max-h-40 object-contain'
                    }
                />
            )}
            {question.passageQuestions && (
                <PassageQuestionContent
                    questions={question.passageQuestions}
                    rtl={section.questionTextRtl}
                />
            )}
            {question.answerLines > 0 && (
                <div className="mt-2 flex flex-col">
                    {Array.from({ length: question.answerLines }).map(
                        (_, lineIndex) => (
                            <div
                                key={lineIndex}
                                style={{
                                    height: `${question.answerLineSpacing ?? 20}px`,
                                }}
                                className="border-b border-dotted border-slate-400"
                            />
                        ),
                    )}
                </div>
            )}
            <QuestionHoverActions
                canSwap={section.questionTypeId !== null}
                showAnswerLines
                answerLines={question.answerLines}
                answerLineSpacing={question.answerLineSpacing ?? 20}
                onRandom={() => props.onRandomQuestion(section.id, question.id)}
                onPick={() => props.onPickQuestion(section.id, question.id)}
                onEdit={() => props.onEditQuestion(section.id, question.id)}
                onDelete={() => props.onRemoveQuestion(section.id, question.id)}
                onAnswerLinesChange={(value) =>
                    props.onAnswerLinesChange(section.id, question.id, value)
                }
                onAnswerLineSpacingChange={(value) =>
                    props.onAnswerLineSpacingChange(
                        section.id,
                        question.id,
                        value,
                    )
                }
            />
        </td>
    );
}
