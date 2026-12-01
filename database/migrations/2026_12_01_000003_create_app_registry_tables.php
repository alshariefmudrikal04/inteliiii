<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('app_imports', function (Blueprint $table) {
            $table->id();
            $table->unsignedSmallInteger('fiscal_year');
            $table->char('file_hash', 64);
            $table->foreignId('uploaded_by')->constrained('users')->restrictOnDelete();
            $table->string('status', 30);
            $table->json('error_report')->nullable();
            $table->timestamps();

            $table->unique(['fiscal_year', 'file_hash']);
        });

        // Columns follow docs-samples/APP-Sample-data.xlsx.
        Schema::create('app_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('import_id')->constrained('app_imports')->restrictOnDelete();
            $table->foreignId('department_id')->constrained('departments')->restrictOnDelete();
            $table->string('mode', 60);
            $table->string('project_title')->nullable();
            $table->text('description');
            $table->string('fund_source', 20)->nullable(); // "Source of Fund" (COB / Trust)
            $table->date('procurement_start')->nullable();
            $table->date('procurement_end')->nullable();
            $table->decimal('amount', 15, 2);
            $table->decimal('ceiling', 15, 2);
            $table->decimal('remaining', 15, 2);
            $table->string('source_row_key', 150);
            $table->timestamps();

            $table->unique(['import_id', 'source_row_key']);
            $table->index(['department_id', 'mode']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('app_lines');
        Schema::dropIfExists('app_imports');
    }
};
