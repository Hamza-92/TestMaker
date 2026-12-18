<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('mock_test_students', function (Blueprint $table): void {
            $table->text('encrypted_password')->nullable();
            $table->string('parent_whatsapp', 32)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('mock_test_students', function (Blueprint $table): void {
            $table->dropColumn(['encrypted_password', 'parent_whatsapp']);
        });
    }
};
