<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->boolean('mock_test_parent')->default(false);
        });

        Schema::create('mock_test_students', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('class_id')->nullable()->constrained('classes')->nullOnDelete();
            $table->string('name');
            $table->string('username', 40)->unique();
            $table->string('password');
            $table->string('section', 40)->nullable();
            $table->string('roll_number', 40)->nullable();
            $table->timestamps();
            $table->unique(['owner_id', 'class_id', 'section', 'roll_number'], 'mock_student_class_roll_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mock_test_students');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('mock_test_parent');
        });
    }
};
