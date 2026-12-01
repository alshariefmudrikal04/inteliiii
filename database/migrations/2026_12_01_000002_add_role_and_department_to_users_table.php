<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Nullable on purpose: an account without a role sees and does nothing.
            $table->string('role_id', 30)->nullable()->index();
            $table->foreignId('department_id')->nullable()->constrained('departments')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropForeign(['department_id']);
            $table->dropIndex(['role_id']);
            $table->dropColumn(['department_id', 'role_id']);
        });
    }
};
