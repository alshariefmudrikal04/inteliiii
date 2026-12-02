<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // GSU's endorsement of the award to the BAC Head Secretariat.
        Schema::table('aoqs', function (Blueprint $table) {
            $table->dateTime('endorsed_at')->nullable();
            $table->foreignId('endorsed_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->json('apr_file')->nullable();
        });

        Schema::table('noas', function (Blueprint $table) {
            $table->string('noa_no', 60)->nullable()->unique();
            $table->json('items')->nullable(); // awarded unit price per PR line
            $table->json('details')->nullable(); // the letter's fields
            $table->json('receiving_copy')->nullable();
            $table->foreignId('generated_by')->nullable()->constrained('users')->restrictOnDelete();
        });

        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->json('items')->nullable();
            $table->json('details')->nullable();
            $table->foreignId('generated_by')->nullable()->constrained('users')->restrictOnDelete();
        });

        Schema::table('ntps', function (Blueprint $table) {
            $table->string('ntp_no', 60)->nullable()->unique();
            $table->json('details')->nullable();
            $table->foreignId('generated_by')->nullable()->constrained('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('aoqs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('endorsed_by');
            $table->dropColumn(['endorsed_at', 'apr_file']);
        });

        Schema::table('noas', function (Blueprint $table) {
            $table->dropConstrainedForeignId('generated_by');
            $table->dropUnique(['noa_no']);
            $table->dropColumn(['noa_no', 'items', 'details', 'receiving_copy']);
        });

        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('generated_by');
            $table->dropColumn(['items', 'details']);
        });

        Schema::table('ntps', function (Blueprint $table) {
            $table->dropConstrainedForeignId('generated_by');
            $table->dropUnique(['ntp_no']);
            $table->dropColumn(['ntp_no', 'details']);
        });
    }
};
