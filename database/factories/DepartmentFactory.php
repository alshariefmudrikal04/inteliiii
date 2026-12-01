<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class DepartmentFactory extends Factory
{
    public function definition(): array
    {
        $name = 'Test Unit '.Str::random(8);

        return ['name' => $name, 'slug' => Str::slug($name)];
    }
}
