<?php

namespace Database\Factories;

use App\Models\AppImport;
use App\Models\Department;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class AppLineFactory extends Factory
{
    public function definition(): array
    {
        return [
            'import_id' => AppImport::factory(),
            'department_id' => Department::factory(),
            'mode' => 'Small Value Procurement',
            'description' => fake()->sentence(),
            'fund_source' => 'COB',
            'amount' => '1000.00',
            'ceiling' => '1000.00',
            'remaining' => '1000.00',
            'source_row_key' => Str::random(20),
        ];
    }
}
