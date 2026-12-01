<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Department;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DepartmentEndUserSeeder;
use Database\Seeders\DepartmentSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SeederTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_departments_match_the_process_document(): void
    {
        $this->assertCount(25, DepartmentSeeder::NAMES);
        $this->assertEqualsCanonicalizing(DepartmentSeeder::NAMES, Department::pluck('name')->all());
    }

    public function test_default_seed_has_the_eight_accounts_only(): void
    {
        $this->assertSame(8, User::count());
        $this->assertSame(1, User::where('role_id', Role::EndUser->value)->count());

        foreach (UserSeeder::ROLE_ACCOUNTS as $email => [$name, $role]) {
            $user = User::where('email', $email)->firstOrFail();
            $this->assertSame($name, $user->name);
            $this->assertSame($role, $user->role_id);
        }
    }

    public function test_optional_seeder_adds_one_end_user_per_department(): void
    {
        $this->seed(DepartmentEndUserSeeder::class);

        $this->assertSame(33, User::count());

        foreach (Department::all() as $department) {
            $user = User::where('email', "enduser.{$department->slug}@intelliproc.gov.ph")->firstOrFail();
            $this->assertSame(Role::EndUser, $user->role_id);
            $this->assertSame($department->id, $user->department_id);
        }
    }

    public function test_passwords_are_bcrypt_hashes(): void
    {
        $user = User::where('email', 'budget@intelliproc.gov.ph')->firstOrFail();

        $this->assertStringStartsWith('$2y$', $user->password);
        $this->assertTrue(Hash::check(UserSeeder::DEMO_PASSWORD, $user->password));
    }

    public function test_seeding_twice_duplicates_nothing_and_keeps_changed_passwords(): void
    {
        $user = User::where('email', 'gsu@intelliproc.gov.ph')->firstOrFail();
        $user->update(['password' => 'a-new-password']);

        $this->seed(DatabaseSeeder::class);

        $this->assertSame(25, Department::count());
        $this->assertSame(8, User::count());
        $this->assertSame(3, Supplier::count());
        $this->assertTrue(Hash::check('a-new-password', $user->fresh()->password));
    }
}
