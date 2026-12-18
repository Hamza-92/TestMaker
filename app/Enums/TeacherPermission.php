<?php

namespace App\Enums;

enum TeacherPermission: string
{
    case GeneratePapers = 'generate_papers';
    case ViewQuestionBank = 'view_question_bank';
    case ManageOwnPapers = 'manage_own_papers';
    case ViewSchoolPapers = 'view_school_papers';
    case ManageOnlineTests = 'manage_online_tests';
    case UseMockTests = 'use_mock_tests';
    case ManageMockTestStudents = 'manage_mock_test_students';

    public function label(): string
    {
        return match ($this) {
            self::GeneratePapers => 'Generate Papers',
            self::ViewQuestionBank => 'View Question Bank',
            self::ManageOwnPapers => 'Manage Own Papers',
            self::ViewSchoolPapers => 'View School Papers',
            self::ManageOnlineTests => 'Manage Online Tests',
            self::UseMockTests => 'Use Mock Tests',
            self::ManageMockTestStudents => 'Manage Mock Test Students',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::GeneratePapers => 'Create new papers from the question bank.',
            self::ViewQuestionBank => 'Browse questions across allowed subjects and chapters.',
            self::ManageOwnPapers => 'Save, edit, and delete papers they created.',
            self::ViewSchoolPapers => 'See papers created by other teachers of the school.',
            self::ManageOnlineTests => 'Create, publish, and review online MCQ tests.',
            self::UseMockTests => 'Run mock tests for assigned subjects and review their results.',
            self::ManageMockTestStudents => 'Add student logins and change passwords within assigned classes.',
        };
    }

    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }
}
