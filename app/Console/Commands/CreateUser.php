<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Models\Department;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/** Creates a real account without running the demo seeder. */
class CreateUser extends Command
{
    protected $signature = 'intelliproc:create-user
        {email : Sign-in email}
        {name : Full name, in quotes}
        {role : One of: END_USER, ADMIN_OFFICER_III, DIVISION_CHIEF, BUDGET_OFFICER, GSU, PRO_IX_BAC, BAC_SEC, ORVP}
        {--department= : Department slug, required for END_USER and not allowed for other roles}';

    protected $description = 'Create an IntelliProc user. The password is asked for, never typed on the command line.';

    public function handle(): int
    {
        $role = Role::tryFrom((string) $this->argument('role'));

        if ($role === null) {
            $this->error('Unknown role. Use one of: '.implode(', ', array_map(fn (Role $r) => $r->value, Role::cases())));

            return self::FAILURE;
        }

        $department = null;
        $slug = $this->option('department');

        if ($role->isDepartmentScoped()) {
            $department = $slug ? Department::where('slug', $slug)->first() : null;

            if ($department === null) {
                $this->error('An End-User needs --department=<slug> of an existing department.');

                return self::FAILURE;
            }
        } elseif ($slug) {
            $this->error('Only End-Users belong to a department.');

            return self::FAILURE;
        }

        $password = (string) $this->secret('Password (at least 12 characters)');

        if ($password !== (string) $this->secret('Repeat the password')) {
            $this->error('The passwords do not match.');

            return self::FAILURE;
        }

        $validator = Validator::make(
            ['email' => $this->argument('email'), 'name' => $this->argument('name'), 'password' => $password],
            ['email' => ['required', 'email', 'max:255', 'unique:users,email'], 'name' => ['required', 'string', 'max:255'], 'password' => ['required', 'string', 'min:12', 'max:200']],
        );

        if ($validator->fails()) {
            $this->error($validator->errors()->first());

            return self::FAILURE;
        }

        $user = new User(['name' => $this->argument('name'), 'email' => $this->argument('email')]);
        $user->password = $password; // hashed by the model cast
        $user->forceFill(['role_id' => $role, 'department_id' => $department?->id])->save();

        $this->info("Created {$user->email} as {$role->label()}".($department ? " ({$department->name})." : '.'));

        return self::SUCCESS;
    }
}
