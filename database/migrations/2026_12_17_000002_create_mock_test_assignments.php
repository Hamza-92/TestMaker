<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mock_test_assignments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('start_token');
            $table->json('questions');
            $table->timestamps();
            $table->unique(['user_id', 'start_token']);
        });

        Schema::table('mock_test_attempts', function (Blueprint $table) {
            $table->foreignUuid('assignment_id')->nullable()->constrained('mock_test_assignments')->cascadeOnDelete();
            $table->foreignId('student_id')->nullable()->constrained('mock_test_students')->nullOnDelete();
            $table->unsignedInteger('question_count')->nullable();
            $table->unique(['assignment_id', 'student_id']);
        });
    }

    public function down(): void
    {
        Schema::table('mock_test_attempts', function (Blueprint $table) {
            $table->dropForeign(['assignment_id']);
            $table->dropForeign(['student_id']);
            $table->dropUnique(['assignment_id', 'student_id']);
            $table->dropColumn(['assignment_id', 'student_id', 'question_count']);
        });
        Schema::dropIfExists('mock_test_assignments');
    }
};
