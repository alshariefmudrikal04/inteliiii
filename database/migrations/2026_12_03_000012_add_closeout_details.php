<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The amount of each PR item, so the screens can show where the money went.
        Schema::table('reconciliations', function (Blueprint $table) {
            $table->json('items')->nullable()->after('savings');
        });

        Schema::table('public_bidding_updates', function (Blueprint $table) {
            $table->json('items')->nullable()->after('actual_budget_used');
            $table->index('pr_id');
        });
    }

    public function down(): void
    {
        Schema::table('public_bidding_updates', function (Blueprint $table) {
            $table->dropIndex(['pr_id']);
            $table->dropColumn('items');
        });

        Schema::table('reconciliations', function (Blueprint $table) {
            $table->dropColumn('items');
        });
    }
};
