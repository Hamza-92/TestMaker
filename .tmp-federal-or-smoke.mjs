import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import vm from 'node:vm';
import ts from 'typescript';
import react from '@vitejs/plugin-react';
import { createServer } from 'vite';

const base = 'resources/js/pages/customer/papers/';
function compiledFunctions(file, names) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    return ts.transpileModule(
        source.statements.filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name.text))
            .map((node) => node.getText().replace(/^export /, '')).join('\n'),
        { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None } },
    ).outputText;
}

const makeSections = vm.runInNewContext(
    compiledFunctions(base + 'balanced-question-picker.ts', [
        'createBalancedQuestionSelectionState', 'topicKey', 'recordBalancedQuestion', 'randomItem', 'pickBalancedQuestions',
    ]) + compiledFunctions(base + 'generate.tsx', ['questionMatchesChapterNumbers', 'federalizeGeneratedSections']) +
    '\nfederalizeGeneratedSections',
    { paperQuestionFromManual: (question) => ({ sourceQuestionId: question.id }), plainQuestionText: (title) => title },
);
const entry = (id, chapterNumber = 1) => ({ id, chapter: { id: chapterNumber, chapterNumber }, topic: null });
const sample = (ids, pool, optional = true, more = {}) => {
    let generatedIds = 0;
    return makeSections(
        [{ id: 'main', category: 'Subjective Questions', title: 'Sample', questionTypeId: 1, questions: ids.map((id) => ({ sourceQuestionId: id })) }],
        { 1: pool }, () => 'section-' + ++generatedIds, () => 'question-' + ++generatedIds,
        { optionalOrQuestionTypeIds: optional ? [1] : [], ...more },
    );
};
const single = sample([1], [entry(1)]);
assert.equal(single.error, null);
assert.equal(single.sections[0].federalOrFallback, true);
assert.equal(single.sections.length, 1);
const mixed = sample([1, 2], [entry(1), entry(2), entry(3)]);
assert.equal(mixed.sections[0].questions.length, 2);
assert.equal(mixed.sections[1].questions.length, 1);
assert.equal(mixed.sections[1].questions[0].sourceQuestionId, 3);
const full = sample([1, 2], [entry(1), entry(2), entry(3), entry(4)]);
assert.equal(full.sections[0].federalOrFallback, undefined);
assert.equal(full.sections[1].questions.length, 2);
assert.match(sample([1], [entry(1)], false).error, /1 more unused question/);
assert.equal(sample([1], [entry(1), entry(2, 2)], true, { chapterNumbersBySection: { main: [1] } }).sections.length, 1);
assert.equal(sample([1], [entry(1), entry(2)], true, { usedQuestionIds: new Set([2]) }).sections.length, 1);
assert.equal(sample([1], [entry(1), entry(2)], false, { singleQuestionTypeIds: [1] }).sections[0].federalSingleQuestion, true);
console.log('Selection passed for zero, partial, and full alternatives, mandatory pairs, always single, and eligibility.');

const pdfDir = mkdtempSync(join(tmpdir(), 'testmaker-federal-paper-'));
const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { FederalSubjectiveOrSection } from '/${base}paper-layouts/sections/federal-subjective-or-section';
import { downloadPaperPdf } from '/${base}paper-layouts/download-paper-pdf';
import { DEFAULT_PAPER_SETTINGS } from '/${base}paper-layouts/types';
import '/resources/css/app.css';
const noop = () => {};
const imageUrl = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="32"><rect width="96" height="32" fill="navy"/></svg>');
const question = (id, text, image = false) => ({
    id, text, options: [], answerLines: 0, ...(image ? { imageUrl, imageWidth: 96, imageHeight: 32 } : {}),
});
const urdu = 'درج ذیل سوال کا جواب لکھیں۔';
const bilingual = '<div>Explain your answer.</div><div dir="rtl">' + urdu + '</div>';
const props = (id, questions, medium, fallback) => ({
    section: {
        id, questions, federalOrFallback: fallback, questionTypeId: 1, requiredQuestions: questions.length,
        totalQuestions: questions.length, marksEach: 5,
        titleEnglish: medium === 'Urdu' ? null : 'Subjective questions',
        titleUrdu: medium === 'English' ? null : 'تفصیلی سوالات',
    },
    index: 0, canMoveUp: false, canMoveDown: false,
    onMoveUp: noop, onMoveDown: noop, onShuffleQuestions: noop, onAddRandomQuestion: noop,
    onAddCustomQuestion: noop, onEditSection: noop, onDeleteSection: noop,
});
const primary = (medium, index) => props(medium + index, [
    question('main-1', medium === 'Urdu' ? urdu : 'State the first rule.'),
    question('main-2', medium === 'English' ? 'Explain the diagram.' : medium === 'Urdu' ? urdu : bilingual, index === 0),
], medium, true);
const alternative = (medium, index) => props('alternative-' + medium + index, [
    question('alt-1', medium === 'Urdu' ? urdu : medium === 'Both' ? bilingual : 'Give a worked example.'),
], medium);
createRoot(document.getElementById('app')).render(
    <main data-print-paper style={{ margin: 'auto', width: '700px', '--paper-font-family': '"Times New Roman", "Jameel Noori Nastaleeq", serif', fontFamily: '"Times New Roman", "Jameel Noori Nastaleeq", serif' }}>
        {Array.from({ length: 12 }, (_, index) => ['English', 'Urdu', 'Both'].map((medium) => (
            <FederalSubjectiveOrSection key={medium + index} primary={primary(medium, index)} alternative={alternative(medium, index)} />
        )))}
        <FederalSubjectiveOrSection primary={props('single', [question('q', 'Standalone question')], 'English', true)} />
    </main>
);
window.exportFederalPdf = async () => {
    let missingImages = 0;
    const pdf = await downloadPaperPdf({
        papers: [document.querySelector('main')], settings: { ...DEFAULT_PAPER_SETTINGS, repeatTableHeaders: true },
        name: 'Federal OR check', onMissingImages: (count) => { missingImages = count; },
        fastPdf: true, save: false,
    });
    return { pages: pdf.getNumberOfPages(), missingImages, pdf: pdf.output('datauristring').split(',')[1] };
};
`;
const server = await createServer({
    configFile: false,
    cacheDir: join(pdfDir, 'vite'),
    server: { host: '127.0.0.1', watch: null },
    resolve: { alias: { '@': resolve('resources/js') } },
    plugins: [{
        name: 'federal-or-check',
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                if (req.url !== '/federal-or-test') return next();
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.end('<!doctype html><html><body><div id="app"></div><script type="module" src="/federal-or-fixture.jsx"></script></body></html>');
            });
        },
        resolveId(id) { if (id === '/federal-or-fixture.jsx') return id; },
        load(id) { if (id === '/federal-or-fixture.jsx') return fixture; },
    }, react()],
});
let browser;
let socket;
try {
    await server.listen();
    const url = server.resolvedUrls.local[0] + 'federal-or-test';
    browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
        '--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
        '--remote-debugging-port=0', '--user-data-dir=' + join(pdfDir, 'chrome'), url,
    ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const remote = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Chrome DevTools did not start')), 15000);
        browser.on('error', reject);
        browser.stderr.on('data', (chunk) => {
            const match = chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
            if (match) { clearTimeout(timer); resolve('http://127.0.0.1:' + match[1]); }
        });
    });
    const [target] = await (await fetch(remote + '/json/list')).json();
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve);
        socket.addEventListener('error', reject);
    });
    let sequence = 0;
    const call = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++sequence;
        const handle = ({ data }) => {
            const reply = JSON.parse(data);
            if (reply.id !== id) return;
            socket.removeEventListener('message', handle);
            if (reply.error) reject(new Error(reply.error.message));
            else resolve(reply.result);
        };
        socket.addEventListener('message', handle);
        socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
        const reply = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? 'Browser evaluation error');
        return reply.result.value;
    };
    for (let index = 0; index < 60; index++) {
        if (await evaluate('Boolean(document.querySelector("[data-paper-federal-or-table]"))')) break;
        await sleep(500);
    }
    const rendered = await evaluate(`(async () => {
        const tables = [...document.querySelectorAll('table[data-paper-federal-or-table]')];
        const first = tables.slice(0, 3);
        await document.fonts.load('16px "Jameel Noori Nastaleeq"', 'درج ذیل');
        await Promise.all([...document.images].map((image) => image.decode()));
        return {
            rows: first.map((table) => [...table.tBodies[0].rows].map((row) => ({
                cells: [...row.cells].map((cell) => cell.colSpan),
                or: [...row.cells].some((cell) => cell.textContent === 'OR'),
            }))),
            standalone: !tables.at(-1).tHead.textContent.includes('OR'),
            rtl: first.map((table) => Boolean(table.querySelector('[dir="rtl"]'))),
            images: [...document.images].filter((image) => image.naturalWidth === 96).length,
            fonts: [...document.fonts].some((font) => font.family.includes('Jameel') && font.status === 'loaded'),
        };
    })()`);
    assert.deepEqual(rendered.rows, Array.from({ length: 3 }, () => [
        { cells: [1, 1, 1, 1, 1, 1], or: true },
        { cells: [1, 4, 1], or: false },
    ]));
    assert.equal(rendered.standalone, true);
    assert.deepEqual(rendered.rtl, [false, true, true]);
    assert.equal(rendered.images, 3);
    assert.equal(rendered.fonts, true);
    const printed = await call('Page.printToPDF', { printBackground: true });
    writeFileSync(join(pdfDir, 'print.pdf'), Buffer.from(printed.data, 'base64'));
    const direct = await evaluate('window.exportFederalPdf()');
    assert.ok(direct.pages > 1);
    assert.equal(direct.missingImages, 0);
    writeFileSync(join(pdfDir, 'direct.pdf'), Buffer.from(direct.pdf, 'base64'));
    console.log('Chromium passed English, Urdu, and bilingual rows, font and image loading, print, and direct PDF (' + direct.pages + ' pages).');
    console.log('QA output:', pdfDir);
} finally {
    socket?.close();
    browser?.kill();
    await server.close();
}
