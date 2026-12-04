<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const EXISTING_METHODS = ['cash', 'bank_transfer', 'online', 'cheque'];

    private const WALLET_METHODS = ['jazzcash', 'easypaisa'];

    public function up(): void
    {
        $this->changeMethods([...self::EXISTING_METHODS, ...self::WALLET_METHODS]);
    }

    public function down(): void
    {
        if (DB::table('payment_logs')->whereIn('payment_method', self::WALLET_METHODS)->exists()) {
            throw new RuntimeException('Cannot remove payment methods recorded in existing payment logs.');
        }

        $this->changeMethods(self::EXISTING_METHODS);
    }

    private function changeMethods(array $methods): void
    {
        Schema::table('payment_logs', function (Blueprint $table) use ($methods): void {
            $table->enum('payment_method', $methods)->change();
        });
    }
};
