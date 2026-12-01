<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->nullable()->unique();
            $table->string('name', 200);
            $table->string('tin', 30)->nullable();
            $table->string('address')->nullable();
            $table->string('contact', 150)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('business_permit', 80)->nullable();
            $table->string('philgeps_no', 80)->nullable();
            $table->string('tax_return', 80)->nullable();
            $table->string('status', 20)->default('Active');
            $table->timestamps();
        });

        Schema::create('rfqs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->unique()->constrained('purchase_requests')->restrictOnDelete();
            $table->string('status', 80);
            $table->dateTime('endorsed_at')->nullable();
            $table->dateTime('approved_at')->nullable();
            $table->dateTime('canvass_deadline')->nullable(); // 3 calendar days
            $table->json('extra_files')->nullable();
            $table->timestamps();
        });

        Schema::create('rfq_quotations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rfq_id')->constrained('rfqs')->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
            $table->decimal('price', 15, 2);
            $table->boolean('compliant');
            $table->string('scan_path')->nullable();
            $table->timestamps();

            $table->unique(['rfq_id', 'supplier_id']);
        });

        Schema::create('aoqs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rfq_id')->unique()->constrained('rfqs')->restrictOnDelete();
            $table->string('kind', 20); // STANDARD | NO_PRICE
            $table->foreignId('generated_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });

        Schema::create('bid_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('aoq_id')->constrained('aoqs')->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
            $table->unsignedTinyInteger('rank')->nullable();
            $table->decimal('vs_abc_delta', 15, 2);
            $table->boolean('is_lcrq')->default(false);
            $table->boolean('selected')->default(false);
            $table->foreignId('selected_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->unique(['aoq_id', 'supplier_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bid_evaluations');
        Schema::dropIfExists('aoqs');
        Schema::dropIfExists('rfq_quotations');
        Schema::dropIfExists('rfqs');
        Schema::dropIfExists('suppliers');
    }
};
