<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_question_usage_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('usage_id')->index()->constrained('subscription_question_usages')->cascadeOnDelete();
            $table->timestamp('charged_at');
            $table->unsignedInteger('question_count');
            $table->json('paper_context');
            $table->json('subscription_allocations');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_question_usage_events');
    }
};
