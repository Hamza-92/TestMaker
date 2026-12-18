<?php

use App\Enums\AccountType;
use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Models\Paper;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

test('a teacher who can generate papers can save and update their paper', function () {
    $school = User::factory()->create([
        'user_type' => UserType::Customer->value,
        'status' => UserStatus::Active->value,
        'account_type' => AccountType::Trial->value,
    ]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher->value,
        'status' => UserStatus::Active->value,
        'school_id' => $school->id,
        'teacher_permissions' => ['generate_papers'],
    ]);

    $payload = [
        'name' => 'Generated Physics Paper',
        'subject' => 'Physics',
        'class_name' => '10th',
        'total_marks' => 20.5,
        'is_draft' => false,
        'paper_data' => ['paper' => ['sections' => [], 'versionCodes' => ['4827', '6153', '9038']]],
    ];

    $response = $this
        ->actingAs($teacher)
        ->postJson(route('customer.papers.store'), $payload);

    $response
        ->assertCreated()
        ->assertJsonPath('name', 'Generated Physics Paper');

    $paper = Paper::findOrFail($response->json('id'));
    expect($paper->user_id)->toBe($teacher->id);
    expect($paper->total_marks)->toBe(20.5);

    expect(DB::table('papers')->where('id', $paper->id)->value('paper_data'))
        ->toContain('__tm_compressed');
    expect($paper->paper_data)->toBe($payload['paper_data']);
    $this
        ->actingAs($teacher)
        ->putJson(route('customer.papers.update', $paper), [
            ...$payload,
            'name' => 'Updated Physics Paper',
            'total_marks' => 21.25,
        ])
        ->assertOk();

    expect($paper->fresh()->name)->toBe('Updated Physics Paper');
    expect($paper->fresh()->total_marks)->toBe(21.25);
    expect($paper->fresh()->paper_data['paper']['versionCodes'])->toBe(['4827', '6153', '9038']);

    $this->putJson(route('customer.papers.update', $paper), [
        ...$payload,
        'paper_data' => ['paper' => ['sections' => [], 'versionCodes' => ['4827', '4827', '123']]],
    ])->assertUnprocessable()->assertJsonValidationErrors([
        'paper_data.paper.versionCodes.0',
        'paper_data.paper.versionCodes.2',
    ]);
});

test('a teacher who manages own papers can update an existing paper without generation access', function () {
    $school = User::factory()->create([
        'user_type' => UserType::Customer->value,
        'status' => UserStatus::Active->value,
    ]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher->value,
        'status' => UserStatus::Active->value,
        'school_id' => $school->id,
        'teacher_permissions' => ['manage_own_papers'],
    ]);
    $paper = Paper::create([
        'user_id' => $teacher->id,
        'name' => 'My Paper',
        'total_marks' => 10,
        'paper_data' => ['paper' => ['sections' => []]],
        'is_draft' => false,
    ]);

    $this->actingAs($teacher)->putJson(route('customer.papers.update', $paper), [
        'name' => 'Edited Paper',
        'total_marks' => 15,
        'paper_data' => ['paper' => ['sections' => []]],
        'is_draft' => false,
    ])->assertOk();

    expect($paper->fresh()->name)->toBe('Edited Paper');
    $this->actingAs($teacher)->postJson(route('customer.papers.store'), [
        'name' => 'New Paper',
        'total_marks' => 10,
        'paper_data' => ['paper' => ['sections' => []]],
    ])->assertForbidden();
});

test('a teacher with view-only school paper access cannot edit a colleague paper', function () {
    $school = User::factory()->create([
        'user_type' => UserType::Customer->value,
        'status' => UserStatus::Active->value,
    ]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher->value,
        'status' => UserStatus::Active->value,
        'school_id' => $school->id,
        'teacher_permissions' => ['view_school_papers'],
    ]);
    $paper = Paper::create([
        'user_id' => $school->id,
        'name' => 'School Paper',
        'total_marks' => 10,
        'paper_data' => ['paper' => ['sections' => []]],
        'is_draft' => false,
    ]);

    $this->actingAs($teacher)->get(route('customer.papers.index'))->assertOk();
    $this->actingAs($teacher)->get(route('customer.papers.pdf.saved', $paper))->assertOk();
    $this->actingAs($teacher)->get(route('customer.papers.edit', $paper))->assertForbidden();
});
