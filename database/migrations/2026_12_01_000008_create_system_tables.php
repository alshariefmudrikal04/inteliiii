<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 150);
            $table->text('body')->nullable();
            $table->string('entity_type', 100)->nullable();
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->dateTime('read_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'read_at']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actor_id')->nullable()->constrained('users')->restrictOnDelete();
            $table->string('entity_type', 100);
            $table->unsignedBigInteger('entity_id');
            $table->string('from_status', 80)->nullable();
            $table->string('to_status', 80)->nullable();
            $table->json('payload')->nullable();
            $table->dateTime('at');

            $table->index(['entity_type', 'entity_id']);
        });

        // Seeded in Phase C. Column lengths keep the unique key within InnoDB limits.
        Schema::create('workflow_transitions', function (Blueprint $table) {
            $table->id();
            $table->string('mode_group', 10);
            $table->string('from_status', 80);
            $table->string('role_id', 30);
            $table->string('action', 60);
            $table->string('to_status', 80);
            $table->string('budget_effect', 20)->nullable();
            $table->timestamps();

            $table->unique(['mode_group', 'from_status', 'role_id', 'action', 'to_status'], 'workflow_transitions_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workflow_transitions');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('notifications');
    }
};
