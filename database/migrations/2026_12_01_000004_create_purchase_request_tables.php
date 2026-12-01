<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_requests', function (Blueprint $table) {
            $table->id();
            $table->string('pr_no', 40)->nullable()->unique();
            $table->foreignId('department_id')->constrained('departments')->restrictOnDelete();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->string('mode', 60);
            $table->decimal('total', 15, 2)->default(0);
            $table->string('status', 80)->default('DRAFT');
            $table->string('route', 10)->nullable(); // LT200K | GTE200K
            $table->string('cob_trust', 20)->nullable();
            $table->string('current_step_role', 30)->nullable();
            $table->timestamps();

            $table->index(['department_id', 'status']);
            $table->index(['current_step_role', 'status']);
        });

        // "Max 4 lines, same mode" is enforced by the PR service (Phase C).
        Schema::create('purchase_request_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->constrained('purchase_requests')->cascadeOnDelete();
            $table->foreignId('app_line_id')->constrained('app_lines')->restrictOnDelete();
            $table->decimal('amount', 15, 2);
            $table->timestamps();

            $table->unique(['pr_id', 'app_line_id']);
        });

        Schema::create('pr_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->constrained('purchase_requests')->cascadeOnDelete();
            $table->string('type', 30); // PPMP, ABC, MATRIX_OF_CANVASS, TOR_TS, CAF, MARKET_SCOPING
            $table->string('path');
            $table->string('original_name');
            $table->string('mime', 150);
            $table->unsignedBigInteger('size');
            $table->foreignId('uploaded_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->unique(['pr_id', 'type']);
        });

        Schema::create('approvals', function (Blueprint $table) {
            $table->id();
            $table->string('subject_type', 100);
            $table->unsignedBigInteger('subject_id');
            $table->string('step', 80);
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->string('decision', 30);
            $table->text('remarks')->nullable(); // required on reject (service rule)
            $table->dateTime('at');

            $table->index(['subject_type', 'subject_id']);
        });

        Schema::create('expense_codings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->constrained('purchase_requests')->cascadeOnDelete();
            $table->string('expense_code', 60);
            $table->boolean('budget_available');
            $table->foreignId('by_user')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_codings');
        Schema::dropIfExists('approvals');
        Schema::dropIfExists('pr_attachments');
        Schema::dropIfExists('purchase_request_lines');
        Schema::dropIfExists('purchase_requests');
    }
};
