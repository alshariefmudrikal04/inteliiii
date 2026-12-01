<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\AppLine;
use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class DepartmentScopeTest extends TestCase
{
    use RefreshDatabase;

    private Department $own;

    private Department $other;

    protected function setUp(): void
    {
        parent::setUp();
        $this->own = Department::factory()->create();
        $this->other = Department::factory()->create();
    }

    public static function resources(): array
    {
        return [
            'purchase requests' => [PurchaseRequest::class, 'purchase-requests'],
            'APP lines' => [AppLine::class, 'app-lines'],
        ];
    }

    private function records(string $model): array
    {
        return [
            $model::factory()->create(['department_id' => $this->own->id]),
            $model::factory()->create(['department_id' => $this->other->id]),
        ];
    }

    #[DataProvider('resources')]
    public function test_end_user_lists_only_their_department(string $model, string $url): void
    {
        [$mine] = $this->records($model);
        $this->actingAs(User::factory()->endUserOf($this->own)->create());

        $this->getJson("/api/{$url}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $mine->id);
    }

    #[DataProvider('resources')]
    public function test_department_filter_cannot_widen_an_end_users_view(string $model, string $url): void
    {
        $this->records($model);
        $this->actingAs(User::factory()->endUserOf($this->own)->create());

        $this->getJson("/api/{$url}?department_id={$this->other->id}")
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    #[DataProvider('resources')]
    public function test_end_user_cannot_open_another_departments_record(string $model, string $url): void
    {
        [$mine, $theirs] = $this->records($model);
        $this->actingAs(User::factory()->endUserOf($this->own)->create());

        $this->getJson("/api/{$url}/{$mine->id}")->assertOk();
        $this->getJson("/api/{$url}/{$theirs->id}")->assertNotFound();
    }

    #[DataProvider('resources')]
    public function test_other_roles_see_all_departments_and_can_filter(string $model, string $url): void
    {
        [, $theirs] = $this->records($model);

        foreach (Role::cases() as $role) {
            if ($role === Role::EndUser) {
                continue;
            }

            $this->actingAs(User::factory()->role($role)->create());

            $this->getJson("/api/{$url}")->assertOk()->assertJsonCount(2, 'data');
            $this->getJson("/api/{$url}?department_id={$this->other->id}")
                ->assertOk()
                ->assertJsonCount(1, 'data')
                ->assertJsonPath('data.0.id', $theirs->id);
        }
    }

    #[DataProvider('resources')]
    public function test_account_without_a_role_sees_nothing(string $model, string $url): void
    {
        [$mine] = $this->records($model);
        $user = User::factory()->create(['role_id' => null, 'department_id' => null]);
        $this->actingAs($user);

        $this->getJson("/api/{$url}")->assertForbidden();
        $this->getJson("/api/{$url}/{$mine->id}")->assertNotFound();
        $this->assertSame(0, $model::query()->visibleTo($user)->count());
    }

    public function test_money_is_returned_with_two_decimals(): void
    {
        $this->records(AppLine::class);
        $this->actingAs(User::factory()->role(Role::BacSecretariat)->create());

        $this->getJson('/api/app-lines')->assertJsonPath('data.0.remaining', '1000.00');
    }

    public function test_bootstrap_lists_only_visible_departments(): void
    {
        $this->actingAs(User::factory()->endUserOf($this->own)->create());

        $this->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonCount(1, 'departments')
            ->assertJsonPath('departments.0.id', $this->own->id)
            ->assertJsonPath('canFilterDepartments', false);

        $this->actingAs(User::factory()->role(Role::BudgetOfficer)->create());

        $this->getJson('/api/bootstrap')
            ->assertJsonCount(2, 'departments')
            ->assertJsonPath('canFilterDepartments', true);
    }

    public function test_end_user_without_a_department_cannot_be_saved(): void
    {
        $this->expectException(LogicException::class);

        User::factory()->create(['department_id' => null]);
    }

    public function test_role_and_department_are_not_mass_assignable(): void
    {
        $user = User::factory()->endUserOf($this->own)->create();
        $user->fill(['role_id' => Role::Rvp->value, 'department_id' => $this->other->id]);

        $this->assertSame(Role::EndUser, $user->role_id);
        $this->assertSame($this->own->id, $user->department_id);
    }
}
