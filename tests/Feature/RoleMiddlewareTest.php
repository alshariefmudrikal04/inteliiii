<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RoleMiddlewareTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Route::middleware(['api', 'auth:sanctum', 'role:BAC_SEC'])
            ->get('/api/_test/bac-sec-only', fn () => response()->noContent());
    }

    public function test_only_the_listed_role_passes(): void
    {
        foreach (Role::cases() as $role) {
            $this->actingAs(User::factory()->role($role)->create())
                ->getJson('/api/_test/bac-sec-only')
                ->assertStatus($role === Role::BacSecretariat ? 204 : 403);
        }
    }
}
