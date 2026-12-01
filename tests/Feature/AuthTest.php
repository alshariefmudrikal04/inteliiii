<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        // Marks requests as first-party so Sanctum starts a session, whatever .env says.
        config(['sanctum.stateful' => ['localhost']]);
        $this->withHeader('Referer', 'http://localhost');
    }

    private function signIn(string $email, string $password = UserSeeder::DEMO_PASSWORD)
    {
        return $this->postJson('/api/auth/login', compact('email', 'password'));
    }

    public function test_every_role_account_can_sign_in(): void
    {
        foreach (UserSeeder::ROLE_ACCOUNTS as $email => [$name, $role]) {
            $this->signIn($email)
                ->assertOk()
                ->assertJsonPath('user.roleId', $role->value)
                ->assertJsonPath('user.roleLabel', $role->label())
                ->assertJsonPath('user.name', $name);

            $this->assertAuthenticatedAs(User::where('email', $email)->first(), 'web');
            $this->app['auth']->guard('web')->logout();
        }
    }

    public function test_response_never_contains_the_password_hash(): void
    {
        $response = $this->signIn('budget@intelliproc.gov.ph')->assertOk();

        $this->assertStringNotContainsString('$2y$', $response->getContent());
        $response->assertJsonMissingPath('user.password');
    }

    public function test_wrong_password_is_rejected(): void
    {
        $this->signIn('budget@intelliproc.gov.ph', 'wrong')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        $this->assertGuest('web');
    }

    public function test_sign_in_is_throttled_after_five_failures(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->signIn('budget@intelliproc.gov.ph', 'wrong')->assertUnprocessable();
        }

        $this->signIn('budget@intelliproc.gov.ph')->assertStatus(429);
        $this->assertGuest('web');
    }

    public function test_guests_get_a_json_401(): void
    {
        foreach (['/api/auth/me', '/api/bootstrap', '/api/app-lines', '/api/purchase-requests'] as $url) {
            $this->getJson($url)->assertUnauthorized();
        }

        $this->get('/api/bootstrap')->assertUnauthorized(); // even without an Accept header
    }

    public function test_logout_ends_the_session(): void
    {
        $this->signIn('orvp@intelliproc.gov.ph')->assertOk();
        $this->postJson('/api/auth/logout')->assertNoContent();

        $this->assertGuest('web');
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_project_timezone_is_manila(): void
    {
        $this->assertSame('Asia/Manila', config('app.timezone'));
        $this->assertSame('Asia/Manila', now()->timezoneName);
    }
}
