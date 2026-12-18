<?php

use App\Enums\AccountType;
use App\Enums\TeacherPermission;
use App\Enums\UserType;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use PhpOffice\PhpSpreadsheet\Reader\Xlsx as ExcelReader;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx as ExcelWriter;

uses(RefreshDatabase::class);

function studentPortalOwner(bool $parent = false): User
{
    $owner = User::factory()->create([
        'user_type' => UserType::Customer,
        'account_type' => AccountType::Paid,
        'school_name' => $parent ? null : 'Iqra School',
        'mock_test_parent' => $parent,
    ]);
    $owner->subscriptions()->create([
        'name' => 'Mock Tests', 'amount' => 100, 'duration' => 30,
        'allow_mock_tests' => true, 'allow_teachers' => ! $parent,
        'started_at' => now()->subDay(), 'expired_at' => now()->addWeeks(4),
        'status' => 'active', 'created_by' => $owner->id,
    ]);

    return $owner;
}

beforeEach(function () {
    $this->grade = SchoolClass::create(['name' => 'Class 9', 'status' => 1]);
    $this->roster = '/mock-tests/students';
    $this->profile = [
        'name' => 'Ahmad Khan', 'class_id' => $this->grade->id,
        'password' => '012345',
    ];
});

function schoolRosterFile(array $rows, ?Spreadsheet $template = null): UploadedFile
{
    $book = $template ?? new Spreadsheet;
    $sheet = $book->getActiveSheet();
    if (! $template) {
        $sheet->fromArray(['Student name', 'Roll number', 'Password']);
    }
    $sheet->fromArray($rows, null, 'A2', true);
    $file = UploadedFile::fake()->create('students.xlsx');
    (new ExcelWriter($book))->save($file->getRealPath());

    return $file;
}

it('imports the school template with generated logins and preserves leading zeros', function () {
    $school = studentPortalOwner();
    $response = $this->actingAs($school)->get($this->roster.'/template?portal=school')
        ->assertOk()->assertDownload('student-template.xlsx');
    $template = UploadedFile::fake()->createWithContent('template.xlsx', $response->streamedContent());
    $book = (new ExcelReader)->load($template->getRealPath());
    expect($book->getActiveSheet()->getStyle('C2')->getNumberFormat()->getFormatCode())->toBe('@');

    $this->post($this->roster.'/import?portal=school', [
        'file' => schoolRosterFile([['Sara Ali', '007', '012345', '03001234567'], [], ['Sara Ali', '008', 987654]], $book),
        'class_id' => $this->grade->id, 'section' => 'a', 'owner_id' => studentPortalOwner()->id,
    ])->assertSessionHasNoErrors()->assertRedirect('/mock-tests/portal/school?class_id='.$this->grade->id.'&section=A');

    $students = MockTestStudent::where('owner_id', $school->id)->where('portal', 'school')
        ->where('class_id', $this->grade->id)->where('section', 'A')->orderBy('roll_number')->get();
    expect($students->pluck('roll_number')->all())->toBe(['007', '008'])
        ->and($students->pluck('username')->unique())->toHaveCount(2)
        ->and($students[0]->username)->toMatch('/^saraali\d{3}$/')
        ->and(Hash::check('012345', $students[0]->password))->toBeTrue()
        ->and(Hash::check('987654', $students[1]->password))->toBeTrue();
    $this->postJson($this->roster.'/'.$students[0]->id.'/share-login')
        ->assertOk()->assertJsonPath('phone', '923001234567')->assertJsonPath('password', '012345');
    $this->postJson($this->roster.'/'.$students[1]->id.'/share-login')
        ->assertOk()->assertJsonPath('phone', null)->assertJsonPath('password', '987654');
});

it('reports spreadsheet row errors without saving partial batches or exposing passwords', function () {
    $this->actingAs(studentPortalOwner())->post($this->roster, $this->profile + ['section' => 'A', 'roll_number' => '03']);
    $placement = ['class_id' => $this->grade->id, 'section' => 'a'];
    $this->post($this->roster.'/import', $placement + ['file' => schoolRosterFile([
        ['Valid', '01', '123456'], ['Repeated', '01', '234567'], ['Existing', '03', '456789'], ['Short', '02', '04123'],
    ])])->assertSessionHasErrors('file');
    expect(session('errors')->first('file'))->toContain('Row 3', 'Row 4', 'Row 5')->not->toContain('04123');
    expect(MockTestStudent::count())->toBe(1);
});

it('rejects malformed, empty, oversized and formula workbooks', function () {
    $this->actingAs(studentPortalOwner());
    foreach ([
        UploadedFile::fake()->createWithContent('bad.xlsx', 'invalid workbook'),
        schoolRosterFile([]),
        schoolRosterFile(array_fill(0, 51, ['Student', '05', '123456'])),
        schoolRosterFile([['Student', '09', '=123456']]),
    ] as $file) {
        $this->post($this->roster.'/import', ['file' => $file, 'class_id' => $this->grade->id, 'section' => 'A'])
            ->assertSessionHasErrors('file');
    }
    expect(MockTestStudent::count())->toBe(0);
});

it('restricts the template and import to school roster managers and their permitted classes', function () {
    $this->actingAs(studentPortalOwner(true))->get($this->roster.'/template')->assertForbidden();
    $this->post($this->roster.'/import?portal=school')->assertForbidden();
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher, 'school_id' => studentPortalOwner()->id,
        'access_scope' => [], 'teacher_permissions' => [TeacherPermission::UseMockTests->value],
    ]);
    $this->actingAs($teacher)->get($this->roster.'/template')->assertForbidden();
    $this->post($this->roster.'/import')->assertForbidden();
    $teacher->update(['teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value]]);
    $this->post($this->roster.'/import', [
        'file' => schoolRosterFile([['Ahmad', '07', '123456']]), 'class_id' => $this->grade->id, 'section' => 'A',
    ])->assertSessionHasErrors('class_id');
    expect(MockTestStudent::count())->toBe(0);
});

it('allows a parent to create multiple child logins and limits the parent portal to mock tests', function () {
    $parent = studentPortalOwner(parent: true);
    $this->actingAs($parent)->get('/dashboard')->assertRedirect('/mock-tests');
    $this->get('/mock-tests')->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/portal')->missing('portal_urls.school')
        ->where('portal_urls.parent', '/mock-tests/portal/parent'));
    $this->get('/mock-tests/portal/school')->assertForbidden();
    $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page
        ->where('students_url', $this->roster)->where('tests_url', '/mock-tests/tests/create'));
    $this->get('/papers/generate')->assertForbidden();
    $this->post($this->roster, $this->profile)->assertRedirect('/mock-tests/portal/parent');
    $student = MockTestStudent::query()->sole();

    expect($student->username)->toMatch('/\Aahmadkhan\d{3}\z/')
        ->and(Hash::check($this->profile['password'], $student->password))->toBeTrue();

    $this->get($this->roster)->assertRedirect('/mock-tests/portal/parent');
    $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/portal')
        ->where('portal', 'parent')->where('students.data.0.username', $student->username)
        ->where('portal_url', '/mock-tests/portal/parent')
        ->missing('students.data.0.password'));

    $this->post($this->roster, array_replace($this->profile, ['name' => 'Second Child']))
        ->assertRedirect('/mock-tests/portal/parent');
    expect(MockTestStudent::count())->toBe(2);
    $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page->has('students.data', 2));
    $this->post($this->roster.'?portal=school', $this->profile)->assertForbidden();
});

it('lets a superadmin provision a paid parent account', function () {
    $master = User::factory()->create(['user_type' => UserType::SuperAdmin]);
    $this->actingAs($master)->post('/superadmin/customers', [
        'name' => 'Parent Account', 'email' => 'parent@example.test', 'phone' => '03001234567',
        'password' => 'Parent password 29', 'password_confirmation' => 'Parent password 29',
        'status' => 'active', 'account_type' => 'paid', 'mock_test_parent' => true,
    ])->assertRedirect(route('superadmin.customers.paid'));

    expect(User::where('email', 'parent@example.test')->sole()->isMockTestParent())->toBeTrue();
});

it('limits password changes to the owning portal and teacher class access', function () {
    $school = studentPortalOwner();
    $otherSchool = studentPortalOwner();
    $studentData = $this->profile + ['section' => 'a', 'roll_number' => '07'];
    $this->actingAs($school)->post($this->roster, $studentData)->assertRedirect('/mock-tests/portal/school');
    $this->post($this->roster, $studentData)->assertSessionHasErrors('roll_number');
    $this->post($this->roster, array_replace($studentData, ['roll_number' => '08']))->assertRedirect('/mock-tests/portal/school');
    $this->actingAs($otherSchool)->post($this->roster, $studentData)->assertRedirect('/mock-tests/portal/school');
    $usernames = MockTestStudent::query()->pluck('username');
    expect($usernames->unique())->toHaveCount(3)
        ->and($usernames->every(fn (string $username) => preg_match('/\Aahmadkhan\d{3}\z/', $username) === 1))->toBeTrue();

    $student = MockTestStudent::query()->where('owner_id', $school->id)->orderBy('id')->firstOrFail();
    $passwordUrl = "$this->roster/{$student->id}/password";
    $reset = ['password' => 'Another passphrase 52'];
    $this->actingAs($otherSchool)->put($passwordUrl, $reset)->assertNotFound();

    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher,
        'school_id' => $school->id,
        'access_scope' => [],
        'teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value],
    ]);
    $this->actingAs($teacher)->get('/mock-tests')->assertOk();
    $this->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page
        ->where('students_url', $this->roster)->where('tests_url', null));
    $this->get('/mock-tests/tests')->assertForbidden();
    $this->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page->has('students.data', 0));
    $this->put($passwordUrl, $reset)->assertNotFound();
    $this->post($this->roster, array_replace($studentData, ['roll_number' => '09']))
        ->assertSessionHasErrors('class_id');

    $teacher->update(['access_scope' => null, 'teacher_permissions' => [TeacherPermission::UseMockTests->value]]);
    $this->get($this->roster)->assertForbidden();
    $teacher->update(['teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value]]);
    $this->put($passwordUrl, $reset)->assertRedirect('/mock-tests/portal/school');
    expect(Hash::check($reset['password'], $student->fresh()->password))->toBeTrue();
});

it('shares current credentials without changing them and keeps both password fields out of the roster', function () {
    $data = $this->profile + ['section' => 'A', 'roll_number' => '07'];
    $this->actingAs(studentPortalOwner())->post($this->roster, $data + ['parent_whatsapp' => 'invalid'])
        ->assertSessionHasErrors('parent_whatsapp');
    $this->post($this->roster, $data + ['parent_whatsapp' => '0300 1234567'])->assertSessionHasNoErrors();
    $student = MockTestStudent::sole();
    $url = "$this->roster/{$student->id}/share-login?portal=school";
    expect($student->encrypted_password)->not->toBe('012345')
        ->and(Crypt::decryptString($student->encrypted_password))->toBe('012345')
        ->and($student->toArray())->not->toHaveKeys(['password', 'encrypted_password']);
    $this->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page
        ->where('students.data.0.parent_whatsapp', '0300 1234567')
        ->missing('students.data.0.password')->missing('students.data.0.encrypted_password'));
    $this->postJson($url, ['password' => '987654', 'parent_whatsapp' => '03008887777'])
        ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
        ->assertExactJson(['username' => $student->username, 'password' => '012345', 'phone' => '923001234567']);
    expect($student->fresh()->getAttributes())->toBe($student->getAttributes());

    $this->put("$this->roster/{$student->id}", array_replace($data, ['password' => 'ignorethis', 'parent_whatsapp' => '+44 7123 456789']))
        ->assertSessionHasNoErrors();
    $this->postJson($url)->assertJsonPath('phone', '447123456789')->assertJsonPath('password', '012345');
    expect($student->fresh()->password)->toBe($student->password)
        ->and($student->fresh()->encrypted_password)->toBe($student->encrypted_password);
    $this->put("$this->roster/{$student->id}/password", ['password' => 'new&+123'])->assertSessionHasNoErrors();
    $this->postJson($url)->assertJsonPath('password', 'new&+123');
    expect(Hash::check('new&+123', $student->fresh()->password))->toBeTrue();
    $student->update(['is_active' => false]);
    $this->postJson($url)->assertNotFound();
    $this->delete("$this->roster/{$student->id}?portal=school")->assertRedirect('/mock-tests/portal/school');
    $this->assertModelMissing($student);
});

it('keeps legacy and unreadable logins unchanged and never shares a stale password', function () {
    $this->actingAs(studentPortalOwner(true))->post($this->roster, $this->profile);
    $student = MockTestStudent::sole();
    $url = "$this->roster/{$student->id}/share-login";
    foreach ([null, 'broken', Crypt::encryptString('stale-password')] as $saved) {
        $student->update(['encrypted_password' => $saved]);
        $this->postJson($url)->assertStatus(409)->assertJsonMissingPath('password')->assertDontSee('stale-password');
        expect($student->fresh()->password)->toBe($student->password);
    }
    $this->put("$this->roster/{$student->id}/password", ['password' => '012345'])->assertSessionHasNoErrors();
    $this->postJson($url)->assertOk()->assertJsonPath('password', '012345');
});

it('scopes login sharing and deletion to authorized roster managers, portals and classes', function () {
    $owner = studentPortalOwner();
    $this->actingAs($owner)->post($this->roster, $this->profile + ['section' => 'A', 'roll_number' => '07']);
    $student = MockTestStudent::sole();
    $url = "$this->roster/{$student->id}";
    $this->postJson($url.'/share-login?portal=parent')->assertForbidden();
    $this->delete($url.'?portal=parent')->assertForbidden();
    $this->actingAs(studentPortalOwner())->postJson($url.'/share-login')->assertNotFound();
    $this->delete($url)->assertNotFound();
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher, 'school_id' => $owner->id, 'access_scope' => [],
        'teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value],
    ]);
    $this->actingAs($teacher)->postJson($url.'/share-login')->assertNotFound();
    $this->delete($url)->assertNotFound();
    $teacher->update(['access_scope' => null, 'teacher_permissions' => [TeacherPermission::UseMockTests->value]]);
    $this->postJson($url.'/share-login')->assertForbidden();
    $this->delete($url)->assertForbidden();
    $this->assertModelExists($student);
    $teacher->update(['teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value]]);
    $this->postJson($url.'/share-login')->assertOk()->assertJsonPath('password', '012345');
    $this->delete($url)->assertRedirect('/mock-tests/portal/school');
    $this->assertModelMissing($student);
});

it('revokes student access after the parent deletes the login', function () {
    $this->actingAs(studentPortalOwner(true))->post($this->roster, $this->profile);
    $student = MockTestStudent::sole();
    $credentials = ['username' => $student->username, 'password' => '012345'];
    $this->postJson("$this->roster/{$student->id}/share-login?portal=parent")->assertExactJson($credentials + ['phone' => null]);
    $this->post('/student/login', $credentials)->assertRedirect('/student/tests');
    $this->delete("$this->roster/{$student->id}?portal=parent")->assertRedirect('/mock-tests/portal/parent');
    Auth::forgetGuards();
    $this->get('/student/tests')->assertRedirect('/student/login');
    $this->post('/student/login', $credentials)->assertSessionHasErrors('username');
});

it('signs students in with a separate guard and revokes the student session on password change', function () {
    $parent = studentPortalOwner(parent: true);
    $this->actingAs($parent)->post($this->roster, array_replace($this->profile, ['password' => '01234']))
        ->assertSessionHasErrors('password');
    $this->post($this->roster, $this->profile)->assertRedirect('/mock-tests/portal/parent');
    $student = MockTestStudent::query()->sole();
    $credentials = ['username' => strtoupper($student->username), 'password' => $this->profile['password']];

    $this->get('/student/tests')->assertRedirect('/student/login');
    $this->post('/student/login', $credentials)->assertRedirect('/student/tests');
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page
        ->component('student/tests')->where('student_name', 'Ahmad Khan')->missing('auth'));

    $this->put("$this->roster/{$student->id}/password", ['password' => '98765'])->assertSessionHasErrors('password');
    $password = '987654';
    $this->put("$this->roster/{$student->id}/password", ['password' => $password])->assertRedirect('/mock-tests/portal/parent');
    Auth::forgetGuards();
    $this->get('/student/tests')->assertRedirect('/student/login');
    $this->from('/student/login')->post('/student/login', $credentials)->assertSessionHasErrors('username');
    $this->post('/student/login', array_replace($credentials, ['password' => $password]))->assertRedirect('/student/tests');

    Auth::guard('web')->logout();
    $this->get($this->roster)->assertRedirect('/login');
    $this->get('/student/tests')->assertOk();
    $this->post('/student/logout')->assertRedirect('/student/login');
    $this->get('/student/tests')->assertRedirect('/student/login');
});

it('keeps both subscribed rosters isolated and never bypasses subscriptions during impersonation', function () {
    $owner = studentPortalOwner();
    $admin = User::factory()->create(['user_type' => UserType::SuperAdmin, 'status' => 'active']);
    $this->actingAs($owner)->withSession(['impersonator_id' => $admin->id]);
    $this->get('/mock-tests/portal/parent')->assertForbidden();
    $this->withHeader('X-CSRF-TOKEN', csrf_token());
    app()->instance('env', 'local');
    try {
        $this->get('/mock-tests/portal/parent')->assertForbidden();
        $config = ['inherit' => true, 'limit' => null, 'chapters' => []];
        $owner->activeSchoolSubscription()->update(['mock_portals' => ['school' => $config, 'parent' => $config]]);
        $this->get('/mock-tests')->assertInertia(fn (Assert $page) => $page->has('portal_urls', 2));
        $this->post($this->roster.'?portal=parent', $this->profile)->assertRedirect('/mock-tests/portal/parent');
        $child = MockTestStudent::sole();
        $this->post($this->roster, $this->profile + ['section' => 'A', 'roll_number' => '12'])->assertRedirect();
        $this->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page
            ->where('student_count', 1)->where('students.data.0.roll_number', '12'));
        $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page
            ->where('student_count', 1)->where('students.data.0.id', $child->id));
        $this->put("$this->roster/{$child->id}/password", ['password' => '654321'])->assertNotFound();
        $this->put("$this->roster/{$child->id}/status", ['is_active' => false])->assertNotFound();
        $this->put("$this->roster/{$child->id}", $this->profile)->assertNotFound();
        $this->get('/mock-tests/tests?portal=parent')->assertInertia(fn (Assert $page) => $page
            ->where('portal_url', '/mock-tests/portal/parent')->where('picker_url', '/mock-tests/tests?portal=parent'));
        $this->withSession(['impersonator_id' => $owner->id])->get('/mock-tests/portal/parent')->assertOk();
    } finally {
        app()->instance('env', 'testing');
    }
});

it('filters the roster, keeps a stable username on edits and blocks inactive logins', function () {
    $this->actingAs(studentPortalOwner());
    $data = $this->profile + ['section' => 'a', 'roll_number' => '7'];
    $this->post($this->roster, $data)->assertRedirect();
    $student = MockTestStudent::sole();
    $url = "$this->roster/{$student->id}";
    $this->put($url, array_replace($data, ['name' => 'New Name', 'password' => 'ignored']))->assertRedirect();
    $this->get('/mock-tests/portal/school?q=New&section=A')->assertInertia(fn (Assert $page) => $page
        ->where('students.data.0.username', $student->username)->where('students.data.0.name', 'New Name'));
    $this->get('/mock-tests/portal/school?section=B')->assertInertia(fn (Assert $page) => $page
        ->where('student_count', 1)->where('students.total', 0));
    $credentials = ['username' => $student->username, 'password' => '012345'];
    $this->post('/student/login', $credentials)->assertRedirect('/student/tests');
    $this->put("$url/status", ['is_active' => false])->assertRedirect();
    Auth::forgetGuards();
    $this->get('/student/tests')->assertRedirect('/student/login');
    $this->post('/student/login', $credentials)->assertSessionHasErrors('username');
    $this->put("$url/status", ['is_active' => true])->assertRedirect();
    $this->post('/student/login', $credentials)->assertRedirect('/student/tests');
});

it('rejects an entire spreadsheet that would exceed the purchased school seats', function () {
    $school = studentPortalOwner();
    $school->activeSchoolSubscription()->update(['mock_portals' => [
        'school' => ['inherit' => true, 'limit' => 1],
    ]]);
    $this->actingAs($school)->post($this->roster.'/import', [
        'file' => schoolRosterFile([['Sara Ali', '01', '012345'], ['Alex', '02', '987654']]),
        'class_id' => $this->grade->id, 'section' => 'A',
    ])->assertSessionHasErrors('file');
    expect(MockTestStudent::count())->toBe(0);
});
