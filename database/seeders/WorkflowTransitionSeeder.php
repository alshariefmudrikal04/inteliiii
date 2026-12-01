<?php

namespace Database\Seeders;

use App\Domain\Workflow\Transitions;
use App\Models\WorkflowTransition;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class WorkflowTransitionSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            WorkflowTransition::query()->delete();

            foreach (Transitions::definitions() as $row) {
                WorkflowTransition::create($row);
            }
        });
    }
}
