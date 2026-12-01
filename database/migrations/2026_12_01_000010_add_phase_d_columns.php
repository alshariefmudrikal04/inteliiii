<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rfq_quotations', function (Blueprint $table) {
            $table->string('scan_name')->nullable();
            $table->string('scan_mime', 150)->nullable();
            $table->json('items')->nullable(); // unit price per PR line
            $table->json('details')->nullable(); // what GSU read off the filled-out RFQ
        });

        // Fields the printed RFQ and AOQ forms carry.
        Schema::table('rfqs', fn (Blueprint $table) => $table->json('details')->nullable());
        Schema::table('aoqs', fn (Blueprint $table) => $table->json('details')->nullable());
    }

    public function down(): void
    {
        Schema::table('rfq_quotations', fn (Blueprint $table) => $table->dropColumn(['scan_name', 'scan_mime', 'items', 'details']));
        Schema::table('rfqs', fn (Blueprint $table) => $table->dropColumn('details'));
        Schema::table('aoqs', fn (Blueprint $table) => $table->dropColumn('details'));
    }
};
