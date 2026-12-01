<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/** @extends Factory<User> */
class UserFactory extends Factory
{
    protected static ?string $password = null;

    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'role_id' => Role::EndUser,
            'department_id' => Department::factory(),
        ];
    }

    public function endUserOf(Department $department): static
    {
        return $this->state(['role_id' => Role::EndUser, 'department_id' => $department->id]);
    }

    public function role(Role $role): static
    {
        return $this->state(fn () => [
            'role_id' => $role,
            'department_id' => $role === Role::EndUser ? Department::factory() : null,
        ]);
    }
}
