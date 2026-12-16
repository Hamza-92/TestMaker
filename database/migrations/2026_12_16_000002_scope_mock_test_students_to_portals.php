<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('mock_test_students', function (Blueprint $table) {
            $table->string('portal', 12)->default('school');
            $table->boolean('is_active')->default(true);
            $table->index(['owner_id', 'portal']);
        });

        // The previous parent form excluded both fields, while schools required both.
        DB::table('mock_test_students')->whereNull('section')->whereNull('roll_number')
            ->update(['portal' => 'parent']);
    }

    public function down(): void
    {
        Schema::table('mock_test_students', function (Blueprint $table) {
            $table->dropIndex(['owner_id', 'portal']);
            $table->dropColumn(['portal', 'is_active']);
        });
    }
};
