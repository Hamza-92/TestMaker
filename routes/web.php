<?php

use App\Http\Controllers\Auth\RegisteredUserController;
use App\Http\Controllers\Customer\ActivityController;
use App\Http\Controllers\Customer\AnnouncementController as CustomerAnnouncementController;
use App\Http\Controllers\Customer\GeneratePaperController;
use App\Http\Controllers\Customer\MockTestAssignmentController;
use App\Http\Controllers\Customer\MockTestAttemptController;
use App\Http\Controllers\Customer\MockTestPickerController;
use App\Http\Controllers\Customer\MockTestPortalController;
use App\Http\Controllers\Customer\MockTestStudentController;
use App\Http\Controllers\Customer\OnlineTestAttemptController;
use App\Http\Controllers\Customer\OnlineTestController;
use App\Http\Controllers\Customer\PaperController;
use App\Http\Controllers\Customer\PaperDefaultsController;
use App\Http\Controllers\Customer\PaperFolderController;
use App\Http\Controllers\Customer\PaperTemplateController;
use App\Http\Controllers\Customer\ProfileController;
use App\Http\Controllers\Customer\QatCatalogueController as CustomerQatCatalogueController;
use App\Http\Controllers\Customer\QatPaperController as CustomerQatPaperController;
use App\Http\Controllers\Customer\QuestionUsageHistoryController;
use App\Http\Controllers\Customer\TeacherController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\MockTestStudentSessionController;
use App\Http\Controllers\PublicOnlineTestController;
use App\Http\Controllers\PublicPricingController;
use App\Http\Controllers\PublicQatController;
use App\Http\Controllers\PublicSiteMediaController;
use App\Http\Controllers\PublicSitePageController;
use App\Http\Controllers\QuestionImageController;
use App\Http\Controllers\QuestionSubmissionController;
use App\Http\Controllers\QuestionSubmissionImageController;
use App\Http\Controllers\SiteSwitchController;
use App\Http\Controllers\Superadmin\AnnouncementController;
use App\Http\Controllers\Superadmin\AnnualReportController;
use App\Http\Controllers\Superadmin\ArabicSubjectController;
use App\Http\Controllers\Superadmin\ChapterController;
use App\Http\Controllers\Superadmin\CircularLabelController;
use App\Http\Controllers\Superadmin\ClassController;
use App\Http\Controllers\Superadmin\CustomerController;
use App\Http\Controllers\Superadmin\CustomerSubscriptionController;
use App\Http\Controllers\Superadmin\CustomPaperLayoutController;
use App\Http\Controllers\Superadmin\DataTransferController;
use App\Http\Controllers\Superadmin\ESheetAnswerSpaceController;
use App\Http\Controllers\Superadmin\ExpenseController;
use App\Http\Controllers\Superadmin\LegacyExportController;
use App\Http\Controllers\Superadmin\MultipartQuestionSettingController;
use App\Http\Controllers\Superadmin\ObjectiveLayoutController;
use App\Http\Controllers\Superadmin\PaperLayoutController;
use App\Http\Controllers\Superadmin\PaperQuestionSectionController;
use App\Http\Controllers\Superadmin\PatternController;
use App\Http\Controllers\Superadmin\PaymentLedgerController;
use App\Http\Controllers\Superadmin\PaymentsController;
use App\Http\Controllers\Superadmin\QatCatalogueController as SuperadminQatCatalogueController;
use App\Http\Controllers\Superadmin\QatDataController as SuperadminQatDataController;
use App\Http\Controllers\Superadmin\QatMonthlyDataController;
use App\Http\Controllers\Superadmin\QatPaperSectionController;
use App\Http\Controllers\Superadmin\QatPaperTemplateController as SuperadminQatPaperTemplateController;
use App\Http\Controllers\Superadmin\QatQuestionHeadingController;
use App\Http\Controllers\Superadmin\QatQuestionTypeController;
use App\Http\Controllers\Superadmin\QuestionBrowseController;
use App\Http\Controllers\Superadmin\QuestionController;
use App\Http\Controllers\Superadmin\QuestionTypeController;
use App\Http\Controllers\Superadmin\QuestionTypePairingController;
use App\Http\Controllers\Superadmin\RejectedPaymentController;
use App\Http\Controllers\Superadmin\ShareholderController;
use App\Http\Controllers\Superadmin\SiteMediaController;
use App\Http\Controllers\Superadmin\SiteNavigationController;
use App\Http\Controllers\Superadmin\SitePageController;
use App\Http\Controllers\Superadmin\SitePricingController;
use App\Http\Controllers\Superadmin\SmartSyllabusController;
use App\Http\Controllers\Superadmin\SubjectController;
use App\Http\Controllers\Superadmin\SubjectiveColumnSettingController;
use App\Http\Controllers\Superadmin\SuperadminUserController;
use App\Http\Controllers\Superadmin\TopicController;
use App\Http\Controllers\Superadmin\TrialSettingController;
use App\Http\Controllers\Superadmin\UserPermissionController;
use App\Http\Controllers\Superadmin\UserTransferController;
use App\Http\Middleware\EnforceQatTrial;
use App\Http\Middleware\EnsureCustomerPaymentCurrent;
use App\Http\Middleware\EnsureMockTestStudent;
use App\Http\Middleware\EnsureQuestionSubmissionAccess;
use App\Http\Middleware\EnsureTeacherNotExpired;
use App\Http\Middleware\RedirectQatOnlyCustomers;
use App\Support\PricingPageContent;
use App\Support\SiteNavigation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Laravel\Fortify\Features;

Route::get('/', function (Request $request) {
    if ($request->user()) {
        return redirect()->route('dashboard');
    }

    return Inertia::render('welcome', [
        'canRegister' => Features::enabled(Features::registration()),
        'pricingContent' => PricingPageContent::published(),
        'siteNavigation' => SiteNavigation::published(),
    ]);
})->name('home');

Route::get('/pricing', [PublicPricingController::class, 'index'])->name('pricing');
Route::get('/qat', [PublicQatController::class, 'index'])->name('qat');
Route::get('/register/qat', [RegisteredUserController::class, 'createQat'])
    ->middleware('guest:'.config('fortify.guard'))
    ->name('register.qat');
Route::get('/site-media/{media}', [PublicSiteMediaController::class, 'show'])->name('site.media.show');

Route::prefix('student')->name('student.')
    ->withoutMiddleware([EnsureCustomerPaymentCurrent::class, EnsureTeacherNotExpired::class])
    ->group(function () {
        Route::get('login', [MockTestStudentSessionController::class, 'create'])->name('login');
        Route::post('login', [MockTestStudentSessionController::class, 'store'])->middleware('throttle:student-login')->name('login.store');
        Route::post('logout', [MockTestStudentSessionController::class, 'destroy'])->name('logout');
        Route::middleware(EnsureMockTestStudent::class)->group(function () {
            Route::get('tests', [MockTestStudentSessionController::class, 'index'])->name('tests.index');
            Route::get('tests/{attempt}', [MockTestAttemptController::class, 'show'])->whereUuid('attempt')->name('tests.show');
            Route::post('tests/{attempt}', [MockTestAttemptController::class, 'start'])->whereUuid('attempt')->name('tests.start');
            Route::put('tests/{attempt}/answers/{number}', [MockTestAttemptController::class, 'answer'])->whereUuid('attempt')->whereNumber('number')->name('tests.answer');
            Route::post('tests/{attempt}/submit', [MockTestAttemptController::class, 'submit'])->whereUuid('attempt')->name('tests.submit');
        });
    });

Route::get('question-images/{image}', [QuestionImageController::class, 'show'])
    ->whereUuid('image')->name('question-images.show');
Route::get('question-submission-images/{image}', [QuestionSubmissionImageController::class, 'show'])
    ->middleware(['auth', 'verified'])->whereUuid('image')->name('question-submission-images.show');

Route::get('site-switch/from-old', [SiteSwitchController::class, 'fromOld'])
    ->name('site-switch.new.complete');
Route::get('site-switch/prepare-from-old', [SiteSwitchController::class, 'prepareFromOld'])
    ->name('site-switch.new.prepare');

Route::middleware(['auth', 'verified', EnforceQatTrial::class])->group(function () {
    Route::get('site-switch/to-old', [SiteSwitchController::class, 'toOld'])
        ->name('site-switch.old.start');

    Route::post('impersonation/stop', [CustomerController::class, 'stopImpersonation'])->name('impersonation.stop');
    Route::post('superadmin-impersonation/stop', [SuperadminUserController::class, 'stopImpersonation'])
        ->name('superadmin.users.impersonation.stop');
    Route::post('teacher-impersonation/stop', [TeacherController::class, 'stopTeacherImpersonation'])
        ->name('customer.teachers.impersonation.stop');

    // â”€â”€â”€ Shared smart dashboard (renders based on user type) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

    Route::middleware(['app.user', 'school.owner', RedirectQatOnlyCustomers::class, EnsureQuestionSubmissionAccess::class])->group(function () {
        Route::get('my-questions', [QuestionSubmissionController::class, 'index'])->name('customer.my-questions.index');
        Route::get('my-questions/add', [QuestionSubmissionController::class, 'create'])->name('customer.my-questions.create');
        Route::post('my-questions', [QuestionSubmissionController::class, 'store'])->name('customer.my-questions.store');
        Route::post('my-questions/images', [QuestionSubmissionImageController::class, 'store'])->middleware('throttle:30,1')->name('customer.my-questions.images');
        Route::get('my-questions/{submission}', [QuestionSubmissionController::class, 'show'])->name('customer.my-questions.show');
        Route::put('my-questions/{submission}', [QuestionSubmissionController::class, 'update'])->name('customer.my-questions.update');
        Route::delete('my-questions/{submission}', [QuestionSubmissionController::class, 'destroy'])->name('customer.my-questions.destroy');
    });

    Route::middleware(['app.user', 'school.owner', RedirectQatOnlyCustomers::class])->group(function () {
        Route::get('customer/settings', [PaperDefaultsController::class, 'edit'])->name('customer.settings');
        Route::put('customer/settings', [PaperDefaultsController::class, 'update'])->name('customer.settings.update');
        Route::delete('customer/settings', [PaperDefaultsController::class, 'destroy'])->name('customer.settings.reset');
    });

    Route::get('customer/activity', [ActivityController::class, 'index'])
        ->middleware(['app.user', RedirectQatOnlyCustomers::class])
        ->name('customer.activity');
    Route::get('customer/question-usage', QuestionUsageHistoryController::class)
        ->middleware('app.user')->name('customer.question-usage');
    Route::get('announcements', [CustomerAnnouncementController::class, 'index'])
        ->middleware(['app.user', RedirectQatOnlyCustomers::class])->name('customer.announcements');
    Route::get('announcements/{announcement}', [CustomerAnnouncementController::class, 'show'])
        ->middleware(['app.user', RedirectQatOnlyCustomers::class])->name('customer.announcements.show');
    Route::post('announcements/{announcement}/dismiss', [CustomerAnnouncementController::class, 'dismiss'])
        ->middleware(['app.user', RedirectQatOnlyCustomers::class])
        ->name('customer.announcements.dismiss');
    Route::get('customer/profile', [ProfileController::class, 'edit'])->middleware('app.user')->name('customer.profile');
    Route::patch('customer/profile', [ProfileController::class, 'update'])->middleware('app.user')->name('customer.profile.update');

    // â”€â”€â”€ Customer / Teacher app â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    Route::middleware('app.user')->group(function () {

        Route::redirect('qat-tests', '/qa-tests');
        Route::get('qa-tests', [CustomerQatCatalogueController::class, 'index'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->name('customer.qat.index');
        Route::get('qa-tests/upgrade', [CustomerQatCatalogueController::class, 'upgrade'])
            ->middleware('school.feature:allow_qat_tests')
            ->block(10, 10)
            ->name('customer.qat.upgrade');
        Route::get('qa-tests/papers', [CustomerQatCatalogueController::class, 'papers'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->name('customer.qat.papers.index');
        Route::get('qa-tests/create/{mode}', [CustomerQatCatalogueController::class, 'create'])
            ->whereIn('mode', ['auto', 'manual'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->name('customer.qat.create');
        Route::post('qa-tests/questions', [CustomerQatPaperController::class, 'questions'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->name('customer.qat.questions');
        Route::post('qa-tests/papers', [CustomerQatPaperController::class, 'store'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->block(10, 10)
            ->name('customer.qat.papers.store');
        Route::get('qa-tests/previews/{preview}', [CustomerQatPaperController::class, 'preview'])
            ->whereUuid('preview')
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->block(10, 10)
            ->name('customer.qat.previews.show');
        Route::post('qa-tests/previews/{preview}/save', [CustomerQatPaperController::class, 'savePreview'])
            ->whereUuid('preview')
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->block(10, 10)
            ->name('customer.qat.previews.save');
        Route::get('qa-tests/papers/{qatPaper}', [CustomerQatPaperController::class, 'show'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->name('customer.qat.papers.show');
        Route::delete('qa-tests/papers/{qatPaper}', [CustomerQatPaperController::class, 'destroy'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:manage_own_papers'])
            ->name('customer.qat.papers.destroy');
        Route::get('qat-tests/subjects/{qatSubject}', [CustomerQatCatalogueController::class, 'show'])
            ->middleware(['school.feature:allow_qat_tests', 'teacher.feature:generate_papers'])
            ->name('customer.qat.subjects.show');
    });

    Route::middleware(['app.user', RedirectQatOnlyCustomers::class])->group(function () {
        Route::middleware('teacher.feature:generate_papers')->group(function () {
            Route::get('papers/generate', [GeneratePaperController::class, 'index'])->name('customer.papers.generate');
            Route::get('papers/generate/chapters', [GeneratePaperController::class, 'chapters'])->name('customer.papers.generate.chapters');
            Route::get('papers/generate/question-types', [GeneratePaperController::class, 'questionTypes'])->name('customer.papers.generate.question-types');
            Route::get('papers/generate/e-sheet-answer-spaces', [GeneratePaperController::class, 'eSheetAnswerSpaces'])->name('customer.papers.generate.e-sheet-answer-spaces');
            Route::get('papers/generate/questions', [GeneratePaperController::class, 'questions'])->name('customer.papers.generate.questions');
            Route::post('papers/generate/charge', [GeneratePaperController::class, 'chargeQuestions'])->name('customer.papers.generate.charge');
            Route::post('papers', [PaperController::class, 'store'])->name('customer.papers.store');
        });

        Route::middleware('teacher.feature:generate_papers,manage_own_papers')->group(function () {
            Route::post('papers/images', [QuestionImageController::class, 'storeForPaper'])->name('customer.papers.images');
            Route::put('papers/{paper}', [PaperController::class, 'update'])->name('customer.papers.update');
        });

        Route::middleware('teacher.feature:manage_own_papers,view_school_papers')->group(function () {
            Route::get('papers', [PaperController::class, 'index'])->name('customer.papers.index');
            Route::get('papers/print-preview', [PaperController::class, 'printPreview'])->name('customer.papers.print-preview');
            Route::get('papers/{paper}/pdf', [PaperController::class, 'downloadSavedPdf'])->name('customer.papers.pdf.saved');
        });

        Route::middleware('teacher.feature:manage_own_papers')->group(function () {
            // Registered before the papers/{paper}/... routes on purpose:
            // first match wins, so `papers/bulk/duplicate` would otherwise be
            // swallowed by `papers/{paper}/duplicate` with {paper} = "bulk".
            Route::post('papers/bulk/delete', [PaperController::class, 'bulkDestroy'])->name('customer.papers.bulk.delete');
            Route::post('papers/bulk/move', [PaperController::class, 'bulkMove'])->name('customer.papers.bulk.move');
            Route::post('papers/bulk/duplicate', [PaperController::class, 'bulkDuplicate'])->name('customer.papers.bulk.duplicate');

            Route::get('papers/{paper}/edit', [PaperController::class, 'edit'])->name('customer.papers.edit');
            Route::delete('papers/{paper}', [PaperController::class, 'destroy'])->name('customer.papers.destroy');
            Route::post('papers/{paper}/duplicate', [PaperController::class, 'duplicate'])->name('customer.papers.duplicate');
            Route::patch('papers/{paper}/folder', [PaperController::class, 'move'])->name('customer.papers.move');

            Route::post('paper-folders', [PaperFolderController::class, 'store'])->name('customer.paper-folders.store');
            Route::put('paper-folders/{folder}', [PaperFolderController::class, 'update'])->name('customer.paper-folders.update');
            Route::delete('paper-folders/{folder}', [PaperFolderController::class, 'destroy'])->name('customer.paper-folders.destroy');

            Route::get('templates', [PaperTemplateController::class, 'index'])->name('customer.templates.index');
            Route::post('templates', [PaperTemplateController::class, 'store'])->name('customer.templates.store');
            // Before templates/{template}/... for the same reason as papers:
            // first match wins, so a literal path must not sit behind a
            // wildcard that could swallow it.
            Route::post('templates/bulk/delete', [PaperTemplateController::class, 'bulkDestroy'])->name('customer.templates.bulk.delete');
            Route::post('templates/{template}/duplicate', [PaperTemplateController::class, 'duplicate'])->name('customer.templates.duplicate');
            Route::put('templates/{template}', [PaperTemplateController::class, 'update'])->name('customer.templates.update');
            Route::delete('templates/{template}', [PaperTemplateController::class, 'destroy'])->name('customer.templates.destroy');
        });

        Route::prefix('mock-tests')->name('customer.mock-tests.')
            ->middleware(['school.feature:allow_mock_tests', 'teacher.feature:use_mock_tests,manage_mock_test_students'])
            ->group(function () {
                Route::get('/', [MockTestPortalController::class, 'index'])->name('index');
                Route::get('portal/{portal}', [MockTestPortalController::class, 'show'])->whereIn('portal', ['parent', 'school'])->name('portal.show');
            });

        Route::prefix('mock-tests/students')->name('customer.mock-tests.students.')
            ->middleware(['school.feature:allow_mock_tests', 'teacher.feature:manage_mock_test_students'])
            ->group(function () {
                Route::get('/', [MockTestStudentController::class, 'index'])->name('index');
                Route::get('template', [MockTestStudentController::class, 'template'])->name('template');
                Route::post('import', [MockTestStudentController::class, 'import'])->name('import');
                Route::post('/', [MockTestStudentController::class, 'store'])->name('store');
                Route::put('{student}', [MockTestStudentController::class, 'update'])->whereNumber('student')->name('update');
                Route::delete('{student}', [MockTestStudentController::class, 'destroy'])->whereNumber('student')->name('destroy');
                Route::post('{student}/share-login', [MockTestStudentController::class, 'shareLogin'])
                    ->whereNumber('student')->middleware('throttle:15,1,student-share')->name('share-login');
                Route::put('{student}/status', [MockTestStudentController::class, 'status'])->whereNumber('student')->name('status');
                Route::put('{student}/password', [MockTestStudentController::class, 'resetPassword'])->whereNumber('student')->name('password.update');
            });

        Route::prefix('mock-tests')->name('customer.mock-tests.')->middleware('teacher.feature:use_mock_tests')->group(function () {
            Route::get('attempts/{attempt}', [MockTestAttemptController::class, 'show'])->whereUuid('attempt')->name('attempts.show');

            Route::middleware('school.feature:allow_mock_tests')->group(function () {
                Route::get('tests', MockTestPickerController::class)->name('tests.index');
                Route::get('tests/create', [MockTestAssignmentController::class, 'create'])->name('tests.create');
                Route::get('tests/chapters', [MockTestAssignmentController::class, 'chapters'])->name('tests.chapters');
                Route::post('tests', [MockTestAssignmentController::class, 'store'])->name('tests.store');
                Route::post('attempts/{attempt}/reattempt', [MockTestAttemptController::class, 'reattempt'])->whereUuid('attempt')->name('attempts.reattempt');
                Route::post('chapters/{chapter}/attempts', [MockTestAttemptController::class, 'store'])->whereNumber('chapter')->name('attempts.store');
                Route::put('attempts/{attempt}/answers/{number}', [MockTestAttemptController::class, 'answer'])->whereUuid('attempt')->whereNumber('number')->name('attempts.answer');
                Route::post('attempts/{attempt}/submit', [MockTestAttemptController::class, 'submit'])->whereUuid('attempt')->name('attempts.submit');
            });
        });

        Route::middleware(['school.feature:allow_online_mcq_tests', 'teacher.feature:manage_online_tests'])->group(function () {
            Route::get('online-tests', [OnlineTestController::class, 'index'])->name('customer.online-tests.index');
            Route::get('online-tests/create', [OnlineTestController::class, 'create'])->name('customer.online-tests.create');
            Route::post('online-tests', [OnlineTestController::class, 'store'])->name('customer.online-tests.store');
            Route::get('online-tests/catalog/chapters', [OnlineTestController::class, 'chapters'])->name('customer.online-tests.chapters');
            Route::get('online-tests/catalog/questions', [OnlineTestController::class, 'questions'])->name('customer.online-tests.questions');
            Route::get('online-tests/attempts/{attempt}', [OnlineTestAttemptController::class, 'show'])->name('customer.online-tests.attempts.show');
            Route::post('online-tests/{onlineTest}/publish', [OnlineTestController::class, 'publish'])->name('customer.online-tests.publish');
            Route::post('online-tests/{onlineTest}/unpublish', [OnlineTestController::class, 'unpublish'])->name('customer.online-tests.unpublish');
            Route::post('online-tests/{onlineTest}/close', [OnlineTestController::class, 'close'])->name('customer.online-tests.close');
            Route::post('online-tests/{onlineTest}/regenerate-link', [OnlineTestController::class, 'regenerateLink'])->name('customer.online-tests.regenerate-link');
            Route::get('online-tests/{onlineTest}/edit', [OnlineTestController::class, 'edit'])->name('customer.online-tests.edit');
            Route::put('online-tests/{onlineTest}', [OnlineTestController::class, 'update'])->name('customer.online-tests.update');
            Route::get('online-tests/{onlineTest}', [OnlineTestController::class, 'show'])->name('customer.online-tests.show');
        });

        // â”€â”€â”€ Teachers (school owner only) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::middleware('school.owner')->group(function () {
            Route::get('teachers', [TeacherController::class, 'index'])->name('customer.teachers.index');
            Route::get('teachers/add', [TeacherController::class, 'create'])->name('customer.teachers.add');
            Route::post('teachers', [TeacherController::class, 'store'])->name('customer.teachers.store');
            Route::get('teachers/{teacher}/edit', [TeacherController::class, 'edit'])->name('customer.teachers.edit');
            Route::put('teachers/{teacher}', [TeacherController::class, 'update'])->name('customer.teachers.update');
            Route::delete('teachers/{teacher}', [TeacherController::class, 'destroy'])->name('customer.teachers.destroy');
            Route::get('teachers/{teacher}/permissions', [TeacherController::class, 'permissions'])->name('customer.teachers.permissions');
            Route::put('teachers/{teacher}/permissions', [TeacherController::class, 'updatePermissions'])->name('customer.teachers.permissions.update');
            Route::post('teachers/{teacher}/login', [TeacherController::class, 'loginAsTeacher'])->name('customer.teachers.login');
        });
    });

    // â”€â”€â”€ Superadmin â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    Route::middleware('superadmin')->group(function () {

        Route::patch('superadmin/rejected-payments/{paymentLog}/resubmit', [RejectedPaymentController::class, 'resubmit'])
            ->name('superadmin.rejected-payments.resubmit');

        Route::middleware('master.superadmin')->group(function () {
            Route::get('superadmin/payments', [PaymentsController::class, 'index'])
                ->name('superadmin.payments');
            // Temporary payment reset page. Remove both routes and its Blade view after use.
            Route::get('superadmin/payments/reset', function () {
                $exitCode = Artisan::call('payments:reset-customer-history');

                return response()->view('superadmin.maintenance.reset-customer-payments', [
                    'applied' => false,
                    'exitCode' => $exitCode,
                    'output' => Artisan::output(),
                ])->header('Cache-Control', 'no-store');
            })->name('superadmin.payments.reset');
            Route::post('superadmin/payments/reset', function (Request $request) {
                $request->validate([
                    'backup_confirmed' => ['accepted'],
                    'confirmation' => ['required', 'in:CLEAR PAYMENTS'],
                ]);

                $exitCode = Artisan::call('payments:reset-customer-history', [
                    '--execute' => true,
                    '--backup-confirmed' => true,
                ]);

                return response()->view('superadmin.maintenance.reset-customer-payments', [
                    'applied' => true,
                    'exitCode' => $exitCode,
                    'output' => Artisan::output(),
                ])->header('Cache-Control', 'no-store');
            })->name('superadmin.payments.reset.apply');
            Route::get('superadmin/payments/ledger', [PaymentLedgerController::class, 'index'])
                ->name('superadmin.payments.ledger');
            Route::get('superadmin/payments/annual-report', [AnnualReportController::class, 'index'])
                ->name('superadmin.payments.annual-report');
            Route::get('superadmin/payments/expenses', [ExpenseController::class, 'index'])
                ->name('superadmin.payments.expenses');
            Route::post('superadmin/payments/expenses', [ExpenseController::class, 'store'])
                ->name('superadmin.payments.expenses.store');
            Route::get('superadmin/payments/shareholder', [ShareholderController::class, 'index'])
                ->name('superadmin.payments.shareholder');
            Route::post('superadmin/payments/shareholder/spends', [ShareholderController::class, 'store'])
                ->name('superadmin.payments.shareholder.spends.store');
            Route::put('superadmin/payments/shareholder/spends/{spend}', [ShareholderController::class, 'update'])
                ->name('superadmin.payments.shareholder.spends.update');
            Route::delete('superadmin/payments/shareholder/spends/{spend}', [ShareholderController::class, 'destroy'])
                ->name('superadmin.payments.shareholder.spends.destroy');
            Route::get('superadmin/payments/requests/{paymentLog}', [PaymentsController::class, 'show'])
                ->name('superadmin.payments.requests.show');
        });

        Route::get('superadmin/site/pages', [SitePageController::class, 'index'])->name('superadmin.site.pages')->middleware('permission:site_pages.view');
        Route::post('superadmin/site/pages', [SitePageController::class, 'store'])->name('superadmin.site.pages.store')->middleware('permission:site_pages.edit');
        Route::get('superadmin/site/pages/{page}/edit', [SitePageController::class, 'edit'])->name('superadmin.site.pages.edit')->middleware('permission:site_pages.view');
        Route::get('superadmin/site/pages/{page}/preview', [SitePageController::class, 'preview'])->name('superadmin.site.pages.preview')->middleware('permission:site_pages.view');
        Route::put('superadmin/site/pages/{page}', [SitePageController::class, 'update'])->name('superadmin.site.pages.update')->middleware('permission:site_pages.edit');
        Route::post('superadmin/site/pages/{page}/revisions/{revision}/restore', [SitePageController::class, 'restoreRevision'])->name('superadmin.site.pages.revisions.restore')->middleware('permission:site_pages.edit');
        Route::post('superadmin/site/pages/{page}/unpublish', [SitePageController::class, 'unpublish'])->name('superadmin.site.pages.unpublish')->middleware('permission:site_pages.edit');
        Route::delete('superadmin/site/pages/{page}', [SitePageController::class, 'archive'])->name('superadmin.site.pages.archive')->middleware('permission:site_pages.edit');
        Route::post('superadmin/site/pages/{id}/restore', [SitePageController::class, 'restoreArchived'])->name('superadmin.site.pages.restore')->middleware('permission:site_pages.edit');
        Route::get('superadmin/site/navigation', [SiteNavigationController::class, 'edit'])->name('superadmin.site.navigation')->middleware('permission:site_pages.view');
        Route::put('superadmin/site/navigation/{key}', [SiteNavigationController::class, 'update'])->name('superadmin.site.navigation.update')->middleware('permission:site_pages.edit');
        Route::get('superadmin/site/media', [SiteMediaController::class, 'index'])->name('superadmin.site.media')->middleware('permission:site_pages.view');
        Route::post('superadmin/site/media', [SiteMediaController::class, 'store'])->name('superadmin.site.media.store')->middleware('permission:site_pages.edit');
        Route::post('superadmin/site/media/editor', [SiteMediaController::class, 'storeForEditor'])->name('superadmin.site.media.editor')->middleware('permission:site_pages.edit');
        Route::put('superadmin/site/media/{media}', [SiteMediaController::class, 'update'])->name('superadmin.site.media.update')->middleware('permission:site_pages.edit');
        Route::delete('superadmin/site/media/{media}', [SiteMediaController::class, 'destroy'])->name('superadmin.site.media.destroy')->middleware('permission:site_pages.edit');

        Route::get('superadmin/site/pricing', [SitePricingController::class, 'edit'])->name('superadmin.site.pricing')->middleware('permission:site_pages.view');
        Route::get('superadmin/site/pricing/preview', [SitePricingController::class, 'preview'])->name('superadmin.site.pricing.preview')->middleware('permission:site_pages.view');
        Route::put('superadmin/site/pricing', [SitePricingController::class, 'update'])->name('superadmin.site.pricing.update')->middleware('permission:site_pages.edit');
        Route::post('superadmin/site/pricing/revisions/{revision}/restore', [SitePricingController::class, 'restore'])->name('superadmin.site.pricing.restore')->middleware('permission:site_pages.edit');

        // â”€â”€â”€ Customers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/customers', [CustomerController::class, 'index'])->name('superadmin.customers')->middleware('permission:customers.view|customers.paid.view|customers.trial.view');
        Route::get('superadmin/customers/paid', [CustomerController::class, 'paid'])->name('superadmin.customers.paid')->middleware('permission:customers.view|customers.paid.view');
        Route::get('superadmin/customers/trial', [CustomerController::class, 'trial'])->name('superadmin.customers.trial')->middleware('permission:customers.view|customers.trial.view');
        Route::get('superadmin/customers/add', [CustomerController::class, 'create'])->name('superadmin.customers.add')->middleware('permission:customers.create,customers.view|customers.paid.view|customers.trial.view');
        Route::post('superadmin/customers', [CustomerController::class, 'store'])->name('superadmin.customers.store')->middleware('permission:customers.create,customers.view|customers.paid.view|customers.trial.view');
        Route::get('superadmin/customers/{customer}/edit', [CustomerController::class, 'edit'])->name('superadmin.customers.edit')->middleware('permission:customers.edit');
        Route::put('superadmin/customers/{customer}', [CustomerController::class, 'update'])->name('superadmin.customers.update')->middleware('permission:customers.edit');
        Route::post('superadmin/customers/{customer}/reset-password', [CustomerController::class, 'resetPassword'])->name('superadmin.customers.reset-password')->middleware('permission:customers.reset_password');
        Route::post('superadmin/customers/{customer}/login', [CustomerController::class, 'loginAsCustomer'])->name('superadmin.customers.login')->middleware('permission:customers.impersonate');
        Route::get('superadmin/customers/{customer}/logs/{log}', [CustomerController::class, 'showLog'])->name('superadmin.customers.logs.show')->middleware('permission:customers.view|customers.paid.view|customers.trial.view');
        Route::get('superadmin/customers/{customer}', [CustomerController::class, 'show'])->name('superadmin.customers.show')->middleware('permission:customers.view|customers.paid.view|customers.trial.view');

        // Data Transfer
        Route::prefix('superadmin/qat-catalogue')->middleware('permission:data_transfer.manage')->group(function () {
            Route::get('/', [QatMonthlyDataController::class, 'years'])->name('superadmin.qat-catalogue');
            Route::get('years/{catalogue}', [QatMonthlyDataController::class, 'months'])->whereNumber('catalogue')
                ->name('superadmin.qat-catalogue.years.show');
            Route::get('years/{catalogue}/months/{month}', [QatMonthlyDataController::class, 'show'])
                ->whereNumber(['catalogue', 'month'])->name('superadmin.qat-catalogue.months.show');
            Route::patch('years/{catalogue}/months/{month}/subjects/{subject}/description', [QatMonthlyDataController::class, 'updateDescription'])
                ->whereNumber(['catalogue', 'month', 'subject'])->name('superadmin.qat-catalogue.months.description.update');
            Route::post('years/{catalogue}/months/{month}/chapters/{chapter}/questions/bulk', [QatMonthlyDataController::class, 'bulkQuestions'])
                ->whereNumber(['catalogue', 'month', 'chapter'])->name('superadmin.qat-catalogue.months.questions.bulk');
            Route::patch('years/{catalogue}/months/{month}/records/{kind}/{record}', [QatMonthlyDataController::class, 'update'])
                ->whereNumber(['catalogue', 'month', 'record'])->whereIn('kind', ['class', 'subject', 'chapter', 'topic'])
                ->name('superadmin.qat-catalogue.months.records.update');
            Route::delete('years/{catalogue}/months/{month}/records/{kind}/{record}', [QatMonthlyDataController::class, 'destroy'])
                ->whereNumber(['catalogue', 'month', 'record'])->whereIn('kind', ['class', 'subject', 'chapter', 'topic', 'question'])
                ->name('superadmin.qat-catalogue.months.records.destroy');
        });
        Route::get('superadmin/qat-templates', [SuperadminQatPaperTemplateController::class, 'index'])->name('superadmin.qat-templates.index')->middleware('permission:data_transfer.manage');
        Route::post('superadmin/qat-templates', [SuperadminQatPaperTemplateController::class, 'store'])->name('superadmin.qat-templates.store')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-templates/{template}', [SuperadminQatPaperTemplateController::class, 'update'])->name('superadmin.qat-templates.update')->middleware('permission:data_transfer.manage');
        Route::delete('superadmin/qat-templates/{template}', [SuperadminQatPaperTemplateController::class, 'destroy'])->whereNumber('template')->name('superadmin.qat-templates.destroy')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-question-types', [QatQuestionTypeController::class, 'index'])->name('superadmin.qat-question-types.index')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-question-type-order', [QatQuestionTypeController::class, 'order'])->name('superadmin.qat-question-types.order')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-question-types/{subject}', [QatQuestionTypeController::class, 'update'])->whereNumber('subject')->name('superadmin.qat-question-types.update')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-question-types/{subject}/or-groups', [QatQuestionTypeController::class, 'updateGroups'])->whereNumber('subject')->name('superadmin.qat-question-types.groups.update')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-question-types/{subject}/order', [QatQuestionTypeController::class, 'updateOrder'])->whereNumber('subject')->name('superadmin.qat-question-types.order.update')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-paper-sections', [QatPaperSectionController::class, 'index'])->name('superadmin.qat-paper-sections.index')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-answer-lines', [QatQuestionTypeController::class, 'answerLines'])->name('superadmin.qat-answer-lines.index')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-answer-lines/{subject}', [QatQuestionTypeController::class, 'updateAnswerLines'])->whereNumber('subject')->name('superadmin.qat-answer-lines.update')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-paper-sections/{subject}', [QatPaperSectionController::class, 'update'])->whereNumber('subject')->name('superadmin.qat-paper-sections.update')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-question-headings', [QatQuestionHeadingController::class, 'index'])->name('superadmin.qat-question-headings.index')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-question-headings/{subject}', [QatQuestionHeadingController::class, 'update'])->whereNumber('subject')->name('superadmin.qat-question-headings.update')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-question-heading-text', [QatQuestionHeadingController::class, 'editText'])->name('superadmin.qat-question-heading-text.index')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-question-heading-text/{subject}', [QatQuestionHeadingController::class, 'updateText'])->whereNumber('subject')->name('superadmin.qat-question-heading-text.update')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-catalogue/classes/{qatClass}', [SuperadminQatDataController::class, 'showClass'])->name('superadmin.qat-catalogue.classes.show')->middleware('permission:data_transfer.manage');
        Route::patch('superadmin/qat-catalogue/classes/{qatClass}', [SuperadminQatDataController::class, 'updateClass'])->name('superadmin.qat-catalogue.classes.update')->middleware('permission:data_transfer.manage');
        Route::delete('superadmin/qat-catalogue/classes/{qatClass}', [SuperadminQatDataController::class, 'destroyClass'])->name('superadmin.qat-catalogue.classes.destroy')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}', [SuperadminQatDataController::class, 'showSubject'])->name('superadmin.qat-catalogue.subjects.show')->middleware('permission:data_transfer.manage');
        Route::patch('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}', [SuperadminQatDataController::class, 'updateSubject'])->name('superadmin.qat-catalogue.subjects.update')->middleware('permission:data_transfer.manage');
        Route::delete('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}', [SuperadminQatDataController::class, 'destroySubject'])->name('superadmin.qat-catalogue.subjects.destroy')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}', [SuperadminQatDataController::class, 'showChapter'])->name('superadmin.qat-catalogue.chapters.show')->middleware('permission:data_transfer.manage');
        Route::patch('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}', [SuperadminQatDataController::class, 'updateChapter'])->name('superadmin.qat-catalogue.chapters.update')->middleware('permission:data_transfer.manage');
        Route::delete('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}', [SuperadminQatDataController::class, 'destroyChapter'])->name('superadmin.qat-catalogue.chapters.destroy')->middleware('permission:data_transfer.manage');
        Route::patch('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}/topics/{qatTopic}', [SuperadminQatDataController::class, 'updateTopic'])->name('superadmin.qat-catalogue.topics.update')->middleware('permission:data_transfer.manage');
        Route::delete('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}/topics/{qatTopic}', [SuperadminQatDataController::class, 'destroyTopic'])->name('superadmin.qat-catalogue.topics.destroy')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}/questions', [SuperadminQatDataController::class, 'questions'])->name('superadmin.qat-catalogue.questions.index')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}/questions/{qatQuestion}/edit', [SuperadminQatDataController::class, 'editQuestion'])->name('superadmin.qat-catalogue.questions.edit')->middleware('permission:data_transfer.manage');
        Route::put('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}/questions/{qatQuestion}', [SuperadminQatDataController::class, 'updateQuestion'])->name('superadmin.qat-catalogue.questions.update')->middleware('permission:data_transfer.manage');
        Route::delete('superadmin/qat-catalogue/classes/{qatClass}/subjects/{qatSubject}/chapters/{qatChapter}/questions/{qatQuestion}', [SuperadminQatDataController::class, 'destroyQuestion'])->name('superadmin.qat-catalogue.questions.destroy')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-transfer', [SuperadminQatCatalogueController::class, 'transfer'])->name('superadmin.qat-transfer')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-transfer/chapters', [SuperadminQatCatalogueController::class, 'chapters'])->name('superadmin.qat-transfer.chapters')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/qat-transfer/syllabus-description', [SuperadminQatCatalogueController::class, 'syllabusDescription'])->name('superadmin.qat-transfer.syllabus-description')->middleware('permission:data_transfer.manage');
        Route::post('superadmin/qat-transfer', [SuperadminQatCatalogueController::class, 'store'])->name('superadmin.qat-transfer.store')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/data-transfer', [DataTransferController::class, 'index'])->name('superadmin.data-transfer')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/data-transfer/catalog', [DataTransferController::class, 'catalog'])->name('superadmin.data-transfer.catalog')->middleware('permission:data_transfer.manage');
        Route::post('superadmin/data-transfer', [DataTransferController::class, 'store'])->name('superadmin.data-transfer.store')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/legacy-export', [LegacyExportController::class, 'index'])->name('superadmin.legacy-export')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/legacy-export/catalog', [LegacyExportController::class, 'catalog'])->name('superadmin.legacy-export.catalog')->middleware('permission:data_transfer.manage');
        Route::post('superadmin/legacy-export/preview', [LegacyExportController::class, 'preview'])->name('superadmin.legacy-export.preview')->middleware('permission:data_transfer.manage');
        Route::post('superadmin/legacy-export', [LegacyExportController::class, 'store'])->name('superadmin.legacy-export.store')->middleware('permission:data_transfer.manage');
        Route::get('superadmin/user-transfer', [UserTransferController::class, 'index'])->name('superadmin.user-transfer')->middleware('permission:user_transfer.manage');
        Route::get('superadmin/user-transfer/{sourceUserId}', [UserTransferController::class, 'show'])->name('superadmin.user-transfer.show')->middleware('permission:user_transfer.manage');
        Route::post('superadmin/user-transfer/{sourceUserId}', [UserTransferController::class, 'store'])->name('superadmin.user-transfer.store')->middleware('permission:user_transfer.manage');

        // â”€â”€â”€ Subscriptions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/customers/{customer}/subscriptions/mock-chapters', [CustomerSubscriptionController::class, 'mockChapters'])->name('superadmin.customers.subscriptions.mock-chapters')->middleware('permission:subscriptions.create|subscriptions.edit');
        Route::get('superadmin/customers/{customer}/subscriptions/add', [CustomerSubscriptionController::class, 'create'])->name('superadmin.customers.subscriptions.add')->middleware('permission:subscriptions.create');
        Route::post('superadmin/customers/{customer}/subscriptions', [CustomerSubscriptionController::class, 'store'])->name('superadmin.customers.subscriptions.store')->middleware('permission:subscriptions.create');
        Route::get('superadmin/customers/{customer}/subscriptions/{subscription}', [CustomerSubscriptionController::class, 'show'])->name('superadmin.customers.subscriptions.show')->middleware('permission:subscriptions.view');
        Route::get('superadmin/customers/{customer}/subscriptions/{subscription}/edit', [CustomerSubscriptionController::class, 'edit'])->name('superadmin.customers.subscriptions.edit')->middleware('permission:subscriptions.edit');
        Route::put('superadmin/customers/{customer}/subscriptions/{subscription}', [CustomerSubscriptionController::class, 'update'])->name('superadmin.customers.subscriptions.update')->middleware('permission:subscriptions.edit');
        Route::post('superadmin/customers/{customer}/subscriptions/{subscription}/payment-logs', [CustomerSubscriptionController::class, 'storePaymentLog'])->name('superadmin.customers.subscriptions.payment-logs.store')->middleware('permission:subscriptions.create|subscriptions.edit|subscriptions.manage_payments');
        Route::put('superadmin/customers/{customer}/subscriptions/{subscription}/payment-logs/{paymentLog}', [CustomerSubscriptionController::class, 'updatePaymentLog'])->name('superadmin.customers.subscriptions.payment-logs.update')->middleware('permission:subscriptions.manage_payments');
        Route::patch('superadmin/customers/{customer}/subscriptions/{subscription}/payment-logs/{paymentLog}/review', [CustomerSubscriptionController::class, 'reviewPaymentLog'])->name('superadmin.customers.subscriptions.payment-logs.review')->middleware('permission:subscriptions.manage_payments');

        // â”€â”€â”€ Patterns â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/patterns', [PatternController::class, 'index'])->name('superadmin.patterns')->middleware('permission:patterns.view');
        Route::get('superadmin/patterns/add', [PatternController::class, 'create'])->name('superadmin.patterns.add')->middleware('permission:patterns.create');
        Route::post('superadmin/patterns', [PatternController::class, 'store'])->name('superadmin.patterns.store')->middleware('permission:patterns.create');
        Route::post('superadmin/patterns/reorder', [PatternController::class, 'reorder'])->name('superadmin.patterns.reorder')->middleware('permission:patterns.edit');
        Route::get('superadmin/patterns/{pattern}/edit', [PatternController::class, 'edit'])->name('superadmin.patterns.edit')->middleware('permission:patterns.edit');
        Route::put('superadmin/patterns/{pattern}', [PatternController::class, 'update'])->name('superadmin.patterns.update')->middleware('permission:patterns.edit');
        Route::delete('superadmin/patterns/{pattern}', [PatternController::class, 'destroy'])->name('superadmin.patterns.destroy')->middleware('permission:patterns.delete');
        Route::get('superadmin/patterns/{pattern}/classes/{class}', [PatternController::class, 'showClass'])->name('superadmin.patterns.classes.show')->middleware('permission:patterns.view');
        Route::get('superadmin/patterns/{pattern}', [PatternController::class, 'show'])->name('superadmin.patterns.show')->middleware('permission:patterns.view');

        // Paper Layouts
        Route::get('superadmin/paper-layouts', [PaperLayoutController::class, 'index'])->name('superadmin.paper-layouts')->middleware('permission:patterns.view');
        Route::put('superadmin/paper-layouts/assignments', [PaperLayoutController::class, 'updateAssignments'])->name('superadmin.paper-layouts.assignments')->middleware('permission:patterns.edit');
        Route::get('superadmin/paper-layouts/federal-or', [PaperLayoutController::class, 'federalOrIndex'])->name('superadmin.paper-layouts.federal-or.index')->middleware('permission:patterns.view');
        Route::put('superadmin/paper-layouts/federal-or/{classSubject}', [PaperLayoutController::class, 'updateFederalOr'])->name('superadmin.paper-layouts.federal-or')->middleware('permission:patterns.edit');
        Route::get('superadmin/objective-layouts', [ObjectiveLayoutController::class, 'index'])->name('superadmin.objective-layouts')->middleware('permission:patterns.view');
        Route::put('superadmin/objective-layouts', [ObjectiveLayoutController::class, 'update'])->name('superadmin.objective-layouts.update')->middleware('permission:patterns.edit');
        Route::get('superadmin/circular-labels', [CircularLabelController::class, 'index'])->name('superadmin.circular-labels')->middleware('permission:patterns.view');
        Route::put('superadmin/circular-labels', [CircularLabelController::class, 'update'])->name('superadmin.circular-labels.update')->middleware('permission:patterns.edit');

        // â”€â”€â”€ Classes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/classes', [ClassController::class, 'index'])->name('superadmin.classes')->middleware('permission:classes.view');
        Route::get('superadmin/classes/add', [ClassController::class, 'create'])->name('superadmin.classes.add')->middleware('permission:classes.create');
        Route::post('superadmin/classes', [ClassController::class, 'store'])->name('superadmin.classes.store')->middleware('permission:classes.create');
        Route::post('superadmin/classes/reorder', [ClassController::class, 'reorder'])->name('superadmin.classes.reorder')->middleware('permission:classes.edit');
        Route::get('superadmin/classes/{class}/edit', [ClassController::class, 'edit'])->name('superadmin.classes.edit')->middleware('permission:classes.edit');
        Route::put('superadmin/classes/{class}', [ClassController::class, 'update'])->name('superadmin.classes.update')->middleware('permission:classes.edit');
        Route::delete('superadmin/classes/{class}', [ClassController::class, 'destroy'])->name('superadmin.classes.destroy')->middleware('permission:classes.delete');
        Route::get('superadmin/classes/{class}', [ClassController::class, 'show'])->name('superadmin.classes.show')->middleware('permission:classes.view');

        // â”€â”€â”€ Subjects â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/subjects', [SubjectController::class, 'index'])->name('superadmin.subjects')->middleware('permission:subjects.view');
        Route::get('superadmin/arabic-subjects', [ArabicSubjectController::class, 'index'])->name('superadmin.arabic-subjects')->middleware('permission:arabic_subjects.view');
        Route::put('superadmin/arabic-subjects', [ArabicSubjectController::class, 'update'])->name('superadmin.arabic-subjects.update')->middleware('permission:arabic_subjects.edit');
        Route::get('superadmin/subjects/add', [SubjectController::class, 'create'])->name('superadmin.subjects.add')->middleware('permission:subjects.create');
        Route::post('superadmin/subjects', [SubjectController::class, 'store'])->name('superadmin.subjects.store')->middleware('permission:subjects.create');
        Route::get('superadmin/subjects/{subject}/edit', [SubjectController::class, 'edit'])->name('superadmin.subjects.edit')->middleware('permission:subjects.edit');
        Route::put('superadmin/subjects/{subject}', [SubjectController::class, 'update'])->name('superadmin.subjects.update')->middleware('permission:subjects.edit');
        Route::delete('superadmin/subjects/{subject}', [SubjectController::class, 'destroy'])->name('superadmin.subjects.destroy')->middleware('permission:subjects.delete');
        Route::get('superadmin/subjects/{subject}', [SubjectController::class, 'show'])->name('superadmin.subjects.show')->middleware('permission:subjects.view');

        // â”€â”€â”€ Chapters â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::post('superadmin/subjects/{subject}/chapters', [ChapterController::class, 'store'])->name('superadmin.subjects.chapters.store')->middleware('permission:subjects.create');
        Route::put('superadmin/subjects/{subject}/chapters/{chapter}', [ChapterController::class, 'update'])->name('superadmin.subjects.chapters.update')->middleware('permission:subjects.edit');
        Route::delete('superadmin/subjects/{subject}/chapters/{chapter}', [ChapterController::class, 'destroy'])->name('superadmin.subjects.chapters.destroy')->middleware('permission:subjects.delete');

        // â”€â”€â”€ Topics â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::post('superadmin/subjects/{subject}/chapters/{chapter}/topics', [TopicController::class, 'store'])->name('superadmin.subjects.chapters.topics.store')->middleware('permission:subjects.create');
        Route::put('superadmin/subjects/{subject}/chapters/{chapter}/topics/{topic}', [TopicController::class, 'update'])->name('superadmin.subjects.chapters.topics.update')->middleware('permission:subjects.edit');
        Route::delete('superadmin/subjects/{subject}/chapters/{chapter}/topics/{topic}', [TopicController::class, 'destroy'])->name('superadmin.subjects.chapters.topics.destroy')->middleware('permission:subjects.delete');

        // â”€â”€â”€ Questions (subject-scoped) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/subjects/{subject}/chapters/{chapter}/questions', [QuestionController::class, 'chapterIndex'])->name('superadmin.subjects.chapters.questions')->middleware('permission:questions.view');
        Route::get('superadmin/subjects/{subject}/chapters/{chapter}/questions/add', [QuestionController::class, 'createForChapter'])->name('superadmin.subjects.chapters.questions.add')->middleware('permission:questions.create');
        Route::get('superadmin/subjects/{subject}/chapters/{chapter}/questions/import', [QuestionController::class, 'importForChapter'])->name('superadmin.subjects.chapters.questions.import')->middleware('permission:questions.import');
        Route::get('superadmin/subjects/{subject}/chapters/{chapter}/topics/{topic}/questions', [QuestionController::class, 'topicIndex'])->name('superadmin.subjects.chapters.topics.questions')->middleware('permission:questions.view');
        Route::get('superadmin/subjects/{subject}/chapters/{chapter}/topics/{topic}/questions/add', [QuestionController::class, 'createForTopic'])->name('superadmin.subjects.chapters.topics.questions.add')->middleware('permission:questions.create');

        // â”€â”€â”€ Question Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/question-types', [QuestionTypeController::class, 'index'])->name('superadmin.question-types')->middleware('permission:question_types.view');
        Route::get('superadmin/question-types/headings', [QuestionTypeController::class, 'headings'])->name('superadmin.question-types.headings')->middleware('permission:question_types.view');
        Route::get('superadmin/question-types/change', [QuestionTypeController::class, 'changeTypes'])->name('superadmin.question-types.change')->middleware('permission:questions.view');
        Route::patch('superadmin/question-types/change', [QuestionTypeController::class, 'replaceScopedType'])->name('superadmin.question-types.change.update')->middleware('permission:questions.edit');
        Route::get('superadmin/question-types/{questionType}/headings', [QuestionTypeController::class, 'headingRules'])->name('superadmin.question-types.heading-rules')->middleware('permission:question_types.view');
        Route::put('superadmin/question-types/{questionType}/headings', [QuestionTypeController::class, 'saveHeadingRule'])->name('superadmin.question-types.heading-rules.update')->middleware('permission:question_types.edit');
        Route::delete('superadmin/question-types/{questionType}/headings/{headingRule}', [QuestionTypeController::class, 'destroyHeadingRule'])->name('superadmin.question-types.heading-rules.destroy')->middleware('permission:question_types.edit');
        Route::get('superadmin/question-type-pairings', [QuestionTypePairingController::class, 'index'])->name('superadmin.question-type-pairings')->middleware('permission:question_types.view');
        Route::post('superadmin/question-type-pairings', [QuestionTypePairingController::class, 'store'])->name('superadmin.question-type-pairings.store')->middleware('permission:question_types.edit');
        Route::patch('superadmin/question-type-pairings/{group}', [QuestionTypePairingController::class, 'update'])->name('superadmin.question-type-pairings.update')->middleware('permission:question_types.edit');
        Route::delete('superadmin/question-type-pairings/{group}', [QuestionTypePairingController::class, 'destroy'])->name('superadmin.question-type-pairings.destroy')->middleware('permission:question_types.edit');
        Route::get('superadmin/paper-question-sections', [PaperQuestionSectionController::class, 'index'])->name('superadmin.paper-question-sections')->middleware('permission:question_types.view');
        Route::post('superadmin/paper-question-sections', [PaperQuestionSectionController::class, 'store'])->name('superadmin.paper-question-sections.store')->middleware('permission:question_types.edit');
        Route::patch('superadmin/paper-question-sections/scope', [PaperQuestionSectionController::class, 'updateScope'])->name('superadmin.paper-question-sections.scope')->middleware('permission:question_types.edit');
        Route::patch('superadmin/paper-question-sections/{section}', [PaperQuestionSectionController::class, 'update'])->name('superadmin.paper-question-sections.update')->middleware('permission:question_types.edit');
        Route::delete('superadmin/paper-question-sections/{section}', [PaperQuestionSectionController::class, 'destroy'])->name('superadmin.paper-question-sections.destroy')->middleware('permission:question_types.edit');
        Route::get('superadmin/custom-paper-layouts', [CustomPaperLayoutController::class, 'index'])->name('superadmin.custom-paper-layouts')->middleware('permission:question_types.view');
        Route::put('superadmin/custom-paper-layouts', [CustomPaperLayoutController::class, 'save'])->name('superadmin.custom-paper-layouts.save')->middleware('permission:question_types.edit');
        Route::get('superadmin/multipart-question-settings', [MultipartQuestionSettingController::class, 'index'])->name('superadmin.multipart-question-settings')->middleware('permission:question_types.view');
        Route::get('superadmin/subjective-column-settings', [SubjectiveColumnSettingController::class, 'index'])->name('superadmin.subjective-column-settings')->middleware('permission:question_types.view');
        Route::put('superadmin/subjective-column-settings', [SubjectiveColumnSettingController::class, 'update'])->name('superadmin.subjective-column-settings.update')->middleware('permission:question_types.edit');
        Route::get('superadmin/e-sheet-answer-spaces', [ESheetAnswerSpaceController::class, 'index'])->name('superadmin.e-sheet-answer-spaces')->middleware('permission:question_types.view');
        Route::put('superadmin/e-sheet-answer-spaces', [ESheetAnswerSpaceController::class, 'update'])->name('superadmin.e-sheet-answer-spaces.update')->middleware('permission:question_types.edit');
        Route::get('superadmin/smart-syllabus', [SmartSyllabusController::class, 'index'])->name('superadmin.smart-syllabus')->middleware('permission:patterns.view');
        Route::get('superadmin/smart-syllabus/chapters', [SmartSyllabusController::class, 'chapters'])->name('superadmin.smart-syllabus.chapters')->middleware('permission:patterns.view');
        Route::put('superadmin/smart-syllabus', [SmartSyllabusController::class, 'update'])->name('superadmin.smart-syllabus.update')->middleware('permission:patterns.edit');
        Route::post('superadmin/multipart-question-settings', [MultipartQuestionSettingController::class, 'store'])->name('superadmin.multipart-question-settings.store')->middleware('permission:question_types.edit');
        Route::patch('superadmin/multipart-question-settings/{setting}', [MultipartQuestionSettingController::class, 'update'])->name('superadmin.multipart-question-settings.update')->middleware('permission:question_types.edit');
        Route::delete('superadmin/multipart-question-settings/{setting}', [MultipartQuestionSettingController::class, 'destroy'])->name('superadmin.multipart-question-settings.destroy')->middleware('permission:question_types.edit');
        Route::get('superadmin/question-types/add', [QuestionTypeController::class, 'create'])->name('superadmin.question-types.add')->middleware('permission:question_types.create');
        Route::get('superadmin/question-types/objective', [QuestionTypeController::class, 'objectiveIndex'])->name('superadmin.question-types.objective')->middleware('permission:question_types.view');
        Route::get('superadmin/question-types/objective/add', [QuestionTypeController::class, 'createObjective'])->name('superadmin.question-types.objective.add')->middleware('permission:question_types.create');
        Route::get('superadmin/question-types/subjective', [QuestionTypeController::class, 'subjectiveIndex'])->name('superadmin.question-types.subjective')->middleware('permission:question_types.view');
        Route::get('superadmin/question-types/subjective/add', [QuestionTypeController::class, 'createSubjective'])->name('superadmin.question-types.subjective.add')->middleware('permission:question_types.create');
        Route::post('superadmin/question-types/{kind}/reorder', [QuestionTypeController::class, 'reorder'])->name('superadmin.question-types.reorder')->middleware('permission:question_types.edit');
        Route::get('superadmin/question-types/objective/{questionType}/edit', [QuestionTypeController::class, 'editFromObjective'])->name('superadmin.question-types.objective.edit')->middleware('permission:question_types.edit');
        Route::get('superadmin/question-types/subjective/{questionType}/edit', [QuestionTypeController::class, 'editFromSubjective'])->name('superadmin.question-types.subjective.edit')->middleware('permission:question_types.edit');
        Route::get('superadmin/question-types/objective/{questionType}', [QuestionTypeController::class, 'showFromObjective'])->name('superadmin.question-types.objective.show')->middleware('permission:question_types.view');
        Route::get('superadmin/question-types/subjective/{questionType}', [QuestionTypeController::class, 'showFromSubjective'])->name('superadmin.question-types.subjective.show')->middleware('permission:question_types.view');
        Route::post('superadmin/question-types', [QuestionTypeController::class, 'store'])->name('superadmin.question-types.store')->middleware('permission:question_types.create');
        Route::get('superadmin/question-types/{questionType}/edit', [QuestionTypeController::class, 'edit'])->name('superadmin.question-types.edit')->middleware('permission:question_types.edit');
        Route::put('superadmin/question-types/{questionType}', [QuestionTypeController::class, 'update'])->name('superadmin.question-types.update')->middleware('permission:question_types.edit');
        Route::delete('superadmin/question-types/{questionType}', [QuestionTypeController::class, 'destroy'])->name('superadmin.question-types.destroy')->middleware('permission:question_types.delete');
        Route::get('superadmin/question-types/{questionType}', [QuestionTypeController::class, 'show'])->name('superadmin.question-types.show')->middleware('permission:question_types.view');

        // â”€â”€â”€ Questions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/questions', [QuestionBrowseController::class, 'index'])->name('superadmin.questions')->middleware('permission:questions.view');
        Route::middleware('permission:questions.view')->prefix('superadmin/review-questions')->name('superadmin.review-questions.')->group(function () {
            Route::get('/', [QuestionSubmissionController::class, 'index'])->name('index');
            Route::get('{submission}', [QuestionSubmissionController::class, 'show'])->name('show');
            Route::post('{submission}/approve', [QuestionSubmissionController::class, 'approve'])->middleware('permission:questions.edit,questions.create')->name('approve');
            Route::post('{submission}/reject', [QuestionSubmissionController::class, 'reject'])->middleware('permission:questions.edit')->name('reject');
            Route::post('{submission}/images', [QuestionSubmissionImageController::class, 'store'])->middleware(['permission:questions.edit,questions.create', 'throttle:30,1'])->name('images');
        });
        Route::get('superadmin/questions/duplicates', [QuestionBrowseController::class, 'duplicates'])->name('superadmin.questions.duplicates')->middleware('permission:questions.view');
        Route::get('superadmin/questions/patterns/{pattern}', [QuestionBrowseController::class, 'classes'])->name('superadmin.questions.browse.classes')->middleware('permission:questions.view');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}', [QuestionBrowseController::class, 'subjects'])->name('superadmin.questions.browse.subjects')->middleware('permission:questions.view');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}', [QuestionBrowseController::class, 'chapters'])->name('superadmin.questions.browse.chapters')->middleware('permission:questions.view');
        Route::post('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters', [ChapterController::class, 'storeInQuestionScope'])->name('superadmin.questions.browse.chapters.store')->middleware('permission:questions.view,subjects.create');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}', [QuestionBrowseController::class, 'chapter'])->name('superadmin.questions.browse.chapter')->middleware('permission:questions.view');
        Route::post('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}/topics', [TopicController::class, 'storeInQuestionScope'])->name('superadmin.questions.browse.topics.store')->middleware('permission:questions.view,subjects.create');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}/topics/{topic}', [QuestionBrowseController::class, 'topic'])->name('superadmin.questions.browse.topic')->middleware('permission:questions.view');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}/unassigned', [QuestionBrowseController::class, 'unassigned'])->name('superadmin.questions.browse.unassigned')->middleware('permission:questions.view');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}/add', [QuestionController::class, 'createForChapterPath'])->name('superadmin.questions.browse.chapter.add')->middleware('permission:questions.create');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}/form-options', [QuestionController::class, 'createOptionsForChapterPath'])->name('superadmin.questions.browse.chapter.form-options')->middleware('permission:questions.view,questions.create');
        Route::get('superadmin/questions/patterns/{pattern}/classes/{schoolClass}/subjects/{subject}/chapters/{chapter}/topics/{topic}/add', [QuestionController::class, 'createForTopicPath'])->name('superadmin.questions.browse.topic.add')->middleware('permission:questions.create');
        Route::get('superadmin/questions/selection-ids', [QuestionBrowseController::class, 'selectionIds'])->name('superadmin.questions.selection-ids')->middleware('permission:questions.view');
        Route::get('superadmin/questions/sort-rows', [QuestionBrowseController::class, 'sortRows'])->name('superadmin.questions.sort-rows')->middleware('permission:questions.edit');
        Route::get('superadmin/questions/form-chapters', [QuestionController::class, 'formChapters'])->name('superadmin.questions.form-chapters')->middleware('permission:questions.create|questions.edit');
        Route::get('superadmin/questions/filter-options', [QuestionController::class, 'filterOptions'])->name('superadmin.questions.filter-options')->middleware('permission:questions.view');
        Route::get('superadmin/questions/list-data', [QuestionController::class, 'listData'])->name('superadmin.questions.list-data')->middleware('permission:questions.view');
        Route::get('superadmin/questions/list-types', [QuestionController::class, 'listTypes'])->name('superadmin.questions.list-types')->middleware('permission:questions.edit');
        Route::get('superadmin/questions/add', [QuestionController::class, 'create'])->name('superadmin.questions.add')->middleware('permission:questions.create');
        Route::get('superadmin/questions/import', [QuestionController::class, 'import'])->name('superadmin.questions.import')->middleware('permission:questions.import');
        Route::post('superadmin/questions/import/preview', [QuestionController::class, 'previewImport'])->name('superadmin.questions.import.preview')->middleware('permission:questions.import');
        Route::get('superadmin/questions/import/preview-rows', [QuestionController::class, 'previewImportRows'])->name('superadmin.questions.import.preview-rows')->middleware('permission:questions.import');
        Route::post('superadmin/questions/import', [QuestionController::class, 'storeImport'])->name('superadmin.questions.import.store')->middleware('permission:questions.import');
        Route::get('superadmin/questions/import/template', [QuestionController::class, 'downloadImportTemplate'])->name('superadmin.questions.import.template')->middleware('permission:questions.import');
        Route::post('superadmin/questions/images', [QuestionController::class, 'uploadImage'])->name('superadmin.questions.images')->middleware('permission:questions.create|questions.edit');
        Route::patch('superadmin/questions/type', [QuestionController::class, 'bulkUpdateType'])->name('superadmin.questions.type.update')->middleware('permission:questions.edit');
        Route::post('superadmin/questions/reorder', [QuestionController::class, 'reorder'])->name('superadmin.questions.reorder')->middleware('permission:questions.edit');
        Route::get('superadmin/questions/chapters/{chapter}/add', [QuestionController::class, 'createForChapterClean'])->name('superadmin.questions.chapters.add')->middleware('permission:questions.create');
        Route::get('superadmin/questions/chapters/{chapter}/topics/{topic}/add', [QuestionController::class, 'createForTopicClean'])->name('superadmin.questions.chapters.topics.add')->middleware('permission:questions.create');
        Route::get('superadmin/questions/chapters/{chapter}/topics/{topic}', [QuestionController::class, 'topicFilter'])->name('superadmin.questions.topic')->middleware('permission:questions.view');
        Route::get('superadmin/questions/chapters/{chapter}', [QuestionController::class, 'chapterFilter'])->name('superadmin.questions.chapter')->middleware('permission:questions.view');
        Route::post('superadmin/questions', [QuestionController::class, 'store'])->name('superadmin.questions.store')->middleware('permission:questions.create');
        Route::get('superadmin/questions/{question}/edit', [QuestionController::class, 'edit'])->name('superadmin.questions.edit')->middleware('permission:questions.edit');
        Route::put('superadmin/questions/{question}', [QuestionController::class, 'update'])->name('superadmin.questions.update')->middleware('permission:questions.edit');
        Route::patch('superadmin/questions/{question}/status', [QuestionController::class, 'updateStatus'])->name('superadmin.questions.status')->middleware('permission:questions.edit');
        Route::delete('superadmin/questions/{question}', [QuestionController::class, 'destroy'])->name('superadmin.questions.destroy')->middleware('permission:questions.delete');
        Route::get('superadmin/questions/{question}', [QuestionController::class, 'show'])->name('superadmin.questions.show')->middleware('permission:questions.view');

        // â”€â”€â”€ Trial Settings â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/trial-settings', [TrialSettingController::class, 'index'])->name('superadmin.trial-settings')->middleware('permission:trial_settings.edit');
        Route::get('superadmin/trial-settings/chapters', [TrialSettingController::class, 'chapters'])->name('superadmin.trial-settings.chapters')->middleware('permission:trial_settings.edit');
        Route::put('superadmin/trial-settings', [TrialSettingController::class, 'update'])->name('superadmin.trial-settings.update')->middleware('permission:trial_settings.edit');

        // Announcements
        Route::get('superadmin/announcements', [AnnouncementController::class, 'index'])->name('superadmin.announcements')->middleware('permission:announcements.view');
        Route::get('superadmin/announcements/add', [AnnouncementController::class, 'create'])->name('superadmin.announcements.add')->middleware('permission:announcements.create');
        Route::post('superadmin/announcements', [AnnouncementController::class, 'store'])->name('superadmin.announcements.store')->middleware('permission:announcements.create');
        Route::get('superadmin/announcements/{announcement}/edit', [AnnouncementController::class, 'edit'])->name('superadmin.announcements.edit')->middleware('permission:announcements.edit');
        Route::put('superadmin/announcements/{announcement}', [AnnouncementController::class, 'update'])->name('superadmin.announcements.update')->middleware('permission:announcements.edit');
        Route::delete('superadmin/announcements/{announcement}', [AnnouncementController::class, 'destroy'])->name('superadmin.announcements.destroy')->middleware('permission:announcements.delete');

        // â”€â”€â”€ Superadmin Users â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        Route::get('superadmin/users', [SuperadminUserController::class, 'index'])->name('superadmin.users')->middleware('permission:users.view');
        Route::get('superadmin/users/add', [SuperadminUserController::class, 'create'])->name('superadmin.users.add')->middleware('permission:users.create');
        Route::post('superadmin/users', [SuperadminUserController::class, 'store'])->name('superadmin.users.store')->middleware('permission:users.create');
        Route::post('superadmin/users/{user}/login', [SuperadminUserController::class, 'loginAsUser'])->name('superadmin.users.login')->middleware('permission:users.view');
        Route::get('superadmin/users/{user}/permissions', [UserPermissionController::class, 'edit'])->name('superadmin.users.permissions')->middleware('permission:users.manage_permissions');
        Route::put('superadmin/users/{user}/permissions', [UserPermissionController::class, 'update'])->name('superadmin.users.permissions.update')->middleware('permission:users.manage_permissions');
        Route::get('superadmin/users/{user}/edit', [SuperadminUserController::class, 'edit'])->name('superadmin.users.edit')->middleware('permission:users.edit');
        Route::put('superadmin/users/{user}', [SuperadminUserController::class, 'update'])->name('superadmin.users.update')->middleware('permission:users.edit');
        Route::delete('superadmin/users/{user}', [SuperadminUserController::class, 'destroy'])->name('superadmin.users.destroy')->middleware('permission:users.delete');

        // Temporary maintenance page. Remove these two routes, the Blade view,
        // and CleanupTopicWiseChapterGroups after all hosted databases are updated.
        Route::get('superadmin/maintenance/topic-wise-chapter-groups', function () {
            $exitCode = Artisan::call('cleanup:topic-wise-chapter-groups');

            return view('superadmin.maintenance.topic-wise-chapter-groups', [
                'applied' => false,
                'exitCode' => $exitCode,
                'output' => Artisan::output(),
            ]);
        })->name('superadmin.maintenance.topic-wise-chapter-groups')
            ->middleware('permission:subjects.edit');

        Route::post('superadmin/maintenance/topic-wise-chapter-groups', function () {
            $exitCode = Artisan::call('cleanup:topic-wise-chapter-groups', [
                '--apply' => true,
            ]);

            return view('superadmin.maintenance.topic-wise-chapter-groups', [
                'applied' => true,
                'exitCode' => $exitCode,
                'output' => Artisan::output(),
            ]);
        })->name('superadmin.maintenance.topic-wise-chapter-groups.apply')
            ->middleware('permission:subjects.edit');

    }); // end superadmin group
});

// Hosting maintenance helpers are restricted to the master account.
Route::middleware(['auth', 'verified', 'master.superadmin'])->group(function () {
    Route::get('/run-migrate', function () {
        Artisan::call('migrate');

        return Artisan::output();
    });

    Route::get('/run-optimize-clear', function () {
        Artisan::call('optimize:clear');

        return Artisan::output();
    });

    Route::get('/run-optimize', function () {
        Artisan::call('optimize');

        return Artisan::output();
    });

    Route::get('/run-seed', function () {
        // Only seeds safe, idempotent seeders â€” never recreates users
        Artisan::call('db:seed', ['--class' => 'PermissionSeeder', '--force' => true]);
        $out = trim(Artisan::output()) ?: '(no output)';

        Artisan::call('db:seed', ['--class' => 'MediumSeeder', '--force' => true]);
        $out .= "\n".(trim(Artisan::output()) ?: '(no output)');

        return response($out, 200)->header('Content-Type', 'text/plain');
    });

    Route::get('/run-wayfinder', function () {
        Artisan::call('wayfinder:generate');

        return Artisan::output();
    });

    Route::get('/run-all', function () {
        $output = '';

        // Step 1-5: artisan commands
        $commands = [
            ['optimize:clear', []],
            ['migrate', ['--force' => true]],
            ['db:seed', ['--class' => 'MediumSeeder', '--force' => true]],
            ['db:seed', ['--class' => 'PermissionSeeder', '--force' => true]],
            ['optimize', []],
        ];

        foreach ($commands as [$command, $args]) {
            Artisan::call($command, $args);
            $result = trim(Artisan::output());
            $label = $command.(isset($args['--class']) ? " ({$args['--class']})" : '');
            $output .= "â–¶ {$label}\n".($result ?: '(no output)')."\n\n";
        }

        return response($output, 200)->header('Content-Type', 'text/plain');
    });
});

Route::get('take-test/{token}', [PublicOnlineTestController::class, 'show'])->name('online-tests.public.show');
Route::post('take-test/{token}/start', [PublicOnlineTestController::class, 'start'])->name('online-tests.public.start');
Route::get('take-test/attempt/{attemptToken}', [PublicOnlineTestController::class, 'attempt'])->name('online-tests.public.attempt');
Route::post('take-test/attempt/{attemptToken}/answer', [PublicOnlineTestController::class, 'answer'])->name('online-tests.public.answer');
Route::post('take-test/attempt/{attemptToken}/navigate', [PublicOnlineTestController::class, 'navigate'])->name('online-tests.public.navigate');
Route::post('take-test/attempt/{attemptToken}/timeout', [PublicOnlineTestController::class, 'timeout'])->name('online-tests.public.timeout');
Route::post('take-test/attempt/{attemptToken}/focus-loss', [PublicOnlineTestController::class, 'focusLoss'])->name('online-tests.public.focus-loss');
Route::post('take-test/attempt/{attemptToken}/submit', [PublicOnlineTestController::class, 'submit'])->name('online-tests.public.submit');
Route::get('take-test/attempt/{attemptToken}/complete', [PublicOnlineTestController::class, 'complete'])->name('online-tests.public.complete');

require __DIR__.'/settings.php';

Route::get('/{slug}', [PublicSitePageController::class, 'show'])
    ->where('slug', '[a-z0-9]+(?:-[a-z0-9]+)*')
    ->name('site.public.page');
