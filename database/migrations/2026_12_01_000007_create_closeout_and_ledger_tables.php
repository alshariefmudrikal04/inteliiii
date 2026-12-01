<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reconciliations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->unique()->constrained('purchase_requests')->restrictOnDelete();
            $table->decimal('estimated', 15, 2);
            $table->decimal('actual', 15, 2);
            $table->decimal('savings', 15, 2);
            $table->json('proof_paths')->nullable();
            $table->foreignId('by_user')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });

        Schema::create('public_bidding_updates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->constrained('purchase_requests')->restrictOnDelete();
            $table->string('status', 80);
            $table->decimal('actual_budget_used', 15, 2)->nullable();
            $table->foreignId('by_user')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });

        // Append-only: one row per RESERVE / RESTORE / DEDUCT / ADJUST.
        Schema::create('budget_ledger', function (Blueprint $table) {
            $table->id();
            $table->foreignId('app_line_id')->constrained('app_lines')->restrictOnDelete();
            $table->foreignId('department_id')->constrained('departments')->restrictOnDelete();
            $table->foreignId('pr_id')->nullable()->constrained('purchase_requests')->restrictOnDelete();
            $table->string('type', 10);
            $table->decimal('amount', 15, 2);
            $table->decimal('balance_after', 15, 2);
            $table->string('ref', 100)->nullable();
            $table->dateTime('at');

            $table->index(['app_line_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('budget_ledger');
        Schema::dropIfExists('public_bidding_updates');
        Schema::dropIfExists('reconciliations');
    }
};
