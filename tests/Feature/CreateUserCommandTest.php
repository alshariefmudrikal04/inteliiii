<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Department;
use App\Models\User;
use Database\Seeders\DepartmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CreateUserCommandTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DepartmentSeeder::class);
    }

    public function test_it_creates_an_officer_with_a_hashed_password(): void
    {
        $this->artisan('intelliproc:create-user', ['email' => 'new.budget@example.gov.ph', 'name' => 'New Budget', 'role' => 'BUDGET_OFFICER'])
            ->expectsQuestion('Password (at least 12 characters)', 'a-long-password-1')
            ->expectsQuestion('Repeat the password', 'a-long-password-1')
            ->assertSuccessful();

        $user = User::where('email', 'new.budget@example.gov.ph')->firstOrFail();
        $this->assertSame(Role::BudgetOfficer, $user->role_id);
        $this->assertNull($user->department_id);
        $this->assertTrue(Hash::check('a-long-password-1', $user->password));
    }

    public function test_an_end_user_needs_an_existing_department(): void
    {
        $this->artisan('intelliproc:create-user', ['email' => 'eu@example.gov.ph', 'name' => 'EU', 'role' => 'END_USER'])->assertFailed();
        $this->artisan('intelliproc:create-user', ['email' => 'eu@example.gov.ph', 'name' => 'EU', 'role' => 'END_USER', '--department' => 'nowhere'])->assertFailed();

        $slug = Department::firstOrFail()->slug;
        $this->artisan('intelliproc:create-user', ['email' => 'eu@example.gov.ph', 'name' => 'EU', 'role' => 'END_USER', '--department' => $slug])
            ->expectsQuestion('Password (at least 12 characters)', 'a-long-password-1')
            ->expectsQuestion('Repeat the password', 'a-long-password-1')
            ->assertSuccessful();
        $this->assertNotNull(User::where('email', 'eu@example.gov.ph')->value('department_id'));
    }

    public function test_bad_input_creates_nothing(): void
    {
        $this->artisan('intelliproc:create-user', ['email' => 'x@example.gov.ph', 'name' => 'X', 'role' => 'KING'])->assertFailed();
        $this->artisan('intelliproc:create-user', ['email' => 'x@example.gov.ph', 'name' => 'X', 'role' => 'GSU', '--department' => 'any'])->assertFailed();
        $this->artisan('intelliproc:create-user', ['email' => 'x@example.gov.ph', 'name' => 'X', 'role' => 'GSU'])
            ->expectsQuestion('Password (at least 12 characters)', 'short')
            ->expectsQuestion('Repeat the password', 'short')
            ->assertFailed();
        $this->artisan('intelliproc:create-user', ['email' => 'x@example.gov.ph', 'name' => 'X', 'role' => 'GSU'])
            ->expectsQuestion('Password (at least 12 characters)', 'a-long-password-1')
            ->expectsQuestion('Repeat the password', 'a-different-one-2')
            ->assertFailed();

        $this->assertSame(0, User::count());
    }
}
