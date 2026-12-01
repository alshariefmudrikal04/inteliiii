<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

class PurchaseRequestFactory extends Factory
{
    public function definition(): array
    {
        return [
            'department_id' => Department::factory(),
            'created_by' => fn (array $attributes) => User::factory()
                ->endUserOf(Department::findOrFail($attributes['department_id']))
                ->create()
                ->id,
            'mode' => 'Small Value Procurement',
            'total' => '1000.00',
            'status' => 'DRAFT',
        ];
    }
}
