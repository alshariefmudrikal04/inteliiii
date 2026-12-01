<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('noas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->unique()->constrained('purchase_requests')->restrictOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
            $table->decimal('amount', 15, 2);
            $table->dateTime('rvp_wet_ink_at')->nullable();
            $table->dateTime('delivered_at')->nullable();
            $table->dateTime('supplier_confirmed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pr_id')->unique()->constrained('purchase_requests')->restrictOnDelete();
            $table->string('po_no', 40)->nullable()->unique();
            $table->decimal('amount', 15, 2);
            $table->dateTime('budget_officer_confirmed_at')->nullable();
            $table->dateTime('fms_head_logged_at')->nullable();
            $table->foreignId('fms_logged_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->dateTime('rvp_confirmed_at')->nullable();
            $table->dateTime('issued_at')->nullable();
            $table->timestamps();
        });

        Schema::create('ntps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('po_id')->unique()->constrained('purchase_orders')->restrictOnDelete();
            $table->dateTime('rvp_confirmed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ntps');
        Schema::dropIfExists('purchase_orders');
        Schema::dropIfExists('noas');
    }
};
