<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mock_test_attempts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('chapter_id')->nullable()->constrained()->nullOnDelete();
            $table->uuid('start_token');
            $table->string('student_name');
            $table->string('school_name')->nullable();
            $table->text('parent_whatsapp')->nullable();
            $table->string('mode', 16);
            $table->string('question_source')->nullable();
            $table->json('context');
            $table->json('questions');
            $table->json('answers');
            $table->unsignedInteger('score')->nullable();
            $table->dateTime('expires_at')->nullable();
            $table->dateTime('submitted_at')->nullable();
            $table->boolean('timed_out')->default(false);
            $table->timestamps();
            $table->unique(['user_id', 'start_token']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mock_test_attempts');
    }
};
