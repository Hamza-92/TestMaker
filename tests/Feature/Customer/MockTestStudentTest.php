<?php

use App\Enums\AccountType;
use App\Enums\TeacherPermission;
use App\Enums\UserType;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;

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

it('allows a parent to create one child login and limits the parent portal to mock tests', function () {
    $parent = studentPortalOwner(parent: true);
    $this->actingAs($parent)->get('/dashboard')->assertRedirect('/mock-tests');
    $this->get('/mock-tests')->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/portal')->where('portal', 'parent')
        ->where('portal_url', '/mock-tests/portal/parent'));
    $this->get('/mock-tests/portal/school')->assertForbidden();
    $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page
        ->where('students_url', $this->roster)->where('tests_url', '/mock-tests/tests'));
    $this->get('/papers/generate')->assertForbidden();
    $this->post($this->roster, $this->profile)->assertRedirect($this->roster);
    $student = MockTestStudent::query()->sole();

    expect($student->username)->toMatch('/\Aahmadkhan\d{3}\z/')
        ->and(Hash::check($this->profile['password'], $student->password))->toBeTrue();

    $this->get($this->roster)->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/students')
        ->where('parent', true)->where('students.data.0.username', $student->username)
        ->where('portal_url', '/mock-tests/portal/parent')
        ->missing('students.data.0.password'));

    $this->post($this->roster, array_replace($this->profile, ['name' => 'Second Child']))
        ->assertSessionHasErrors('name');
    expect(MockTestStudent::count())->toBe(1);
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
    $this->actingAs($school)->post($this->roster, $studentData)->assertRedirect($this->roster);
    $this->post($this->roster, $studentData)->assertSessionHasErrors('roll_number');
    $this->post($this->roster, array_replace($studentData, ['roll_number' => '08']))->assertRedirect($this->roster);
    $this->actingAs($otherSchool)->post($this->roster, $studentData)->assertRedirect($this->roster);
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
    $this->get($this->roster)->assertInertia(fn (Assert $page) => $page->has('students.data', 0));
    $this->put($passwordUrl, $reset)->assertNotFound();
    $this->post($this->roster, array_replace($studentData, ['roll_number' => '09']))
        ->assertSessionHasErrors('class_id');

    $teacher->update(['access_scope' => null, 'teacher_permissions' => [TeacherPermission::UseMockTests->value]]);
    $this->get($this->roster)->assertForbidden();
    $teacher->update(['teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value]]);
    $this->put($passwordUrl, $reset)->assertRedirect($this->roster);
    expect(Hash::check($reset['password'], $student->fresh()->password))->toBeTrue();
});

it('signs students in with a separate guard and revokes the student session on password change', function () {
    $parent = studentPortalOwner(parent: true);
    $this->actingAs($parent)->post($this->roster, array_replace($this->profile, ['password' => '01234']))
        ->assertSessionHasErrors('password');
    $this->post($this->roster, $this->profile)->assertRedirect($this->roster);
    $student = MockTestStudent::query()->sole();
    $credentials = ['username' => strtoupper($student->username), 'password' => $this->profile['password']];

    $this->get('/student/tests')->assertRedirect('/student/login');
    $this->post('/student/login', $credentials)->assertRedirect('/student/tests');
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page
        ->component('student/tests')->where('student_name', 'Ahmad Khan')->missing('auth'));

    $this->put("$this->roster/{$student->id}/password", ['password' => '98765'])->assertSessionHasErrors('password');
    $password = '987654';
    $this->put("$this->roster/{$student->id}/password", ['password' => $password])->assertRedirect($this->roster);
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
