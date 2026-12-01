<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('app_imports', function (Blueprint $table) {
            $table->string('original_name')->nullable();
            $table->unsignedInteger('line_count')->default(0);
            $table->decimal('total_amount', 15, 2)->default(0);
            // One approved APP per fiscal year, so budgets can never be loaded twice.
            $table->unique('fiscal_year');
        });

        Schema::table('purchase_requests', function (Blueprint $table) {
            $table->string('division', 150)->nullable();
            $table->text('purpose')->nullable();
            $table->text('notes')->nullable();
            $table->dateTime('submitted_at')->nullable();
            $table->dateTime('approved_at')->nullable();
        });

        Schema::table('purchase_request_lines', function (Blueprint $table) {
            $table->string('unit', 40)->nullable();
            $table->decimal('quantity', 15, 2)->default(1);
            $table->decimal('unit_cost', 15, 2)->default(0);
            $table->text('description')->nullable();
        });

        Schema::table('expense_codings', function (Blueprint $table) {
            $table->string('charge_to', 150)->nullable();
            $table->decimal('budget_limit', 15, 2)->nullable();
        });

        Schema::table('workflow_transitions', function (Blueprint $table) {
            $table->string('route', 10)->nullable();
        });

        Schema::create('document_sequences', function (Blueprint $table) {
            $table->id();
            $table->string('name', 20);
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_number')->default(0);

            $table->unique(['name', 'year']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_sequences');
        Schema::table('workflow_transitions', fn (Blueprint $table) => $table->dropColumn('route'));
        Schema::table('expense_codings', fn (Blueprint $table) => $table->dropColumn(['charge_to', 'budget_limit']));
        Schema::table('purchase_request_lines', fn (Blueprint $table) => $table->dropColumn(['unit', 'quantity', 'unit_cost', 'description']));
        Schema::table('purchase_requests', fn (Blueprint $table) => $table->dropColumn(['division', 'purpose', 'notes', 'submitted_at', 'approved_at']));
        Schema::table('app_imports', function (Blueprint $table) {
            $table->dropUnique(['fiscal_year']);
            $table->dropColumn(['original_name', 'line_count', 'total_amount']);
        });
    }
};
