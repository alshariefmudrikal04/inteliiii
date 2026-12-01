<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\Department;

/**
 * Optional: one End-User per department. Not part of the default seed, because
 * who the End-Users are is still undecided. Run it to test other units:
 * php artisan db:seed --class=DepartmentEndUserSeeder
 */
class DepartmentEndUserSeeder extends UserSeeder
{
    public function run(): void
    {
        foreach (Department::orderBy('id')->get() as $department) {
            $this->account(
                "enduser.{$department->slug}@intelliproc.gov.ph",
                "End-User, {$department->name}",
                Role::EndUser,
                $department->id,
            );
        }
    }
}
