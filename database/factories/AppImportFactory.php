<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class AppImportFactory extends Factory
{
    private static int $year = 2100;

    public function definition(): array
    {
        return [
            // One import per fiscal year is allowed, so every factory import takes its own year.
            'fiscal_year' => self::$year++,
            'file_hash' => hash('sha256', Str::random(40)),
            'uploaded_by' => User::factory()->role(Role::BacSecretariat),
            'status' => 'IMPORTED',
        ];
    }
}
