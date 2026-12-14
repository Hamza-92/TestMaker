<?php

use App\Enums\AccountType;
use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Models\Chapter;
use App\Models\Paper;
use App\Models\Pattern;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TrialSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

function printPreviewCustomer(): User
{
    TrialSetting::current()->update(['access_scope' => null, 'allow_subjective_answers' => false]);

    return User::factory()->create([
        'user_type' => UserType::Customer->value,
        'status' => UserStatus::Active->value,
        'account_type' => AccountType::Trial->value,
    ]);
}

function paperForPrintPreview(User $owner, string $subject, bool $draft = false): Paper
{
    return Paper::create([
        'user_id' => $owner->id,
        'name' => $subject.' Paper',
        'subject' => $subject,
        'is_draft' => $draft,
        'paper_data' => [
            'paper' => [
                'header' => ['subject' => $subject],
                'sections' => [[
                    'category' => 'Subjective Questions',
                    'questions' => [['text' => 'Define speed.', 'answerText' => 'Restricted answer']],
                ]],
            ],
        ],
    ]);
}

test('the print preview receives only the requested papers in their requested order with restricted answers removed', function () {
    $customer = printPreviewCustomer();
    $physics = paperForPrintPreview($customer, 'Physics');
    $urdu = paperForPrintPreview($customer, 'اردو');
    paperForPrintPreview($customer, 'Math');

    $this->actingAs($customer)
        ->get(route('customer.papers.print-preview', ['ids' => [$urdu->id, $physics->id]]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('customer/papers/print-preview')
            ->has('papers', 2)
            ->where('papers.0.id', $urdu->id)
            ->where('papers.0.paper.header.subject', 'اردو')
            ->where('papers.0.printSet', ['numSets' => 1, 'activeSetIndex' => 0])
            ->where('papers.1.id', $physics->id)
            ->where('papers.1.paper.sections.0.questions.0.answerText', null)
            ->missing('questionPoolsByType'));
});

test('the print preview keeps each saved set without applying its saved answer mode', function () {
    $customer = printPreviewCustomer();
    $keyPaper = paperForPrintPreview($customer, 'Physics');
    $subjectivePaper = paperForPrintPreview($customer, 'Urdu');
    $keyData = $keyPaper->paper_data;
    $keyData['paper']['sections'][] = [
        'category' => 'Objective Questions',
        'questions' => [['options' => [['text' => 'Correct objective answer', 'isCorrect' => true]]]],
    ];
    $keyPaper->update([
        'paper_data' => [
            ...$keyData,
            'pdfState' => ['viewMode' => 'answer_key', 'numSets' => 3, 'activeSetIndex' => 1],
        ],
    ]);
    $subjectivePaper->update([
        'paper_data' => [
            ...$subjectivePaper->paper_data,
            'pdfState' => ['viewMode' => 'subjective_answers', 'numSets' => 2, 'activeSetIndex' => 2],
        ],
    ]);

    $this->actingAs($customer)
        ->get(route('customer.papers.print-preview', ['ids' => [$keyPaper->id, $subjectivePaper->id]]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('papers.0.printSet', ['numSets' => 3, 'activeSetIndex' => 1])
            ->missing('papers.0.objectiveAnswerKey')
            ->missing('papers.0.viewMode')
            ->where('papers.0.paper.sections.1.questions.0.options.0.isCorrect', true)
            ->where('papers.0.paper.sections.0.questions.0.answerText', null)
            ->where('papers.1.printSet', ['numSets' => 2, 'activeSetIndex' => 1])
            ->missing('papers.1.viewMode')
            ->where('papers.1.paper.sections.0.questions.0.answerText', null));
});

test('view-only teachers can print school papers but the entire selection is denied if it includes an inaccessible paper', function () {
    $school = printPreviewCustomer();
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher->value,
        'status' => UserStatus::Active->value,
        'school_id' => $school->id,
        'teacher_permissions' => ['view_school_papers'],
    ]);
    $physics = paperForPrintPreview($school, 'Physics');
    $math = paperForPrintPreview($school, 'Math');
    $privatePaper = paperForPrintPreview(printPreviewCustomer(), 'English');

    $this->actingAs($teacher)
        ->get(route('customer.papers.print-preview', ['ids' => [$math->id, $physics->id]]))
        ->assertOk();

    $this->get(route('customer.papers.print-preview', ['ids' => [$math->id, $privatePaper->id]]))
        ->assertForbidden();
});

test('the print preview restores chapter numbers for older papers from their saved scope', function () {
    $customer = printPreviewCustomer();
    $paper = paperForPrintPreview($customer, 'Physics');
    $legacyPaper = paperForPrintPreview($customer, 'Math');
    $pattern = Pattern::create(['name' => 'Print Pattern', 'status' => 1, 'icon' => 'atom', 'color' => '#4f46e5']);
    $class = SchoolClass::create(['name' => 'Class 7', 'status' => 1, 'color' => '#059669']);
    $subject = Subject::create(['name_eng' => 'Math', 'subject_type' => 'chapter-wise', 'status' => 1, 'color' => '#0284c7']);
    $chapter = Chapter::create([
        'name' => 'Fractions',
        'chapter_number' => 4,
        'pattern_id' => $pattern->id,
        'class_id' => $class->id,
        'subject_id' => $subject->id,
    ]);
    $legacyPaper->update([
        'class_name' => $class->name,
        'paper_data' => [
            ...$legacyPaper->paper_data,
            'chapterSelection' => [$chapter->id => [0]],
            'meta' => [
                'pattern' => ['id' => $pattern->id],
                'klass' => ['id' => $class->id],
                'subject' => ['id' => $subject->id],
            ],
        ],
    ]);

    $this->actingAs($customer)
        ->get(route('customer.papers.print-preview', ['ids' => [$paper->id, $legacyPaper->id]]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('papers.1.className', 'Class 7')
            ->where('papers.1.paper.selectedChapterNumbers', [4]));
});

test('the print preview rejects drafts and repeated or incomplete selections', function () {
    $customer = printPreviewCustomer();
    $paper = paperForPrintPreview($customer, 'Physics');
    $draft = paperForPrintPreview($customer, 'Math', draft: true);

    $this->actingAs($customer)
        ->get(route('customer.papers.print-preview', ['ids' => [$paper->id, $draft->id]]))
        ->assertUnprocessable();

    $this->getJson(route('customer.papers.print-preview', ['ids' => [$paper->id]]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('ids');

    $this->getJson(route('customer.papers.print-preview', ['ids' => [$paper->id, $paper->id]]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('ids.0');
});
