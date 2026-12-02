<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Department;
use App\Models\PrAttachment;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Route as LaravelRoute;
use Illuminate\Support\Facades\Route;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class SecurityTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    /** The only API routes that may be called without a role. */
    private const OPEN_TO_ANY_SIGNED_IN_USER = [
        'POST api/auth/logout', 'POST api/notifications/read',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    /** @return list<LaravelRoute> */
    private function apiRoutes(): array
    {
        return array_values(array_filter(
            Route::getRoutes()->getRoutes(),
            fn (LaravelRoute $route) => str_starts_with($route->uri(), 'api/'),
        ));
    }

    private function methodOf(LaravelRoute $route): string
    {
        return collect($route->methods())->first(fn ($m) => ! in_array($m, ['HEAD', 'OPTIONS'], true));
    }

    public function test_every_api_route_requires_sign_in_except_login(): void
    {
        foreach ($this->apiRoutes() as $route) {
            if ($route->uri() === 'api/auth/login') {
                continue;
            }

            $this->assertContains('auth:sanctum', $route->gatherMiddleware(), "{$route->uri()} is open to guests.");
        }
    }

    public function test_every_write_route_names_the_roles_that_may_use_it(): void
    {
        foreach ($this->apiRoutes() as $route) {
            $method = $this->methodOf($route);
            $label = "{$method} {$route->uri()}";

            if ($method === 'GET' || $route->uri() === 'api/auth/login' || in_array($label, self::OPEN_TO_ANY_SIGNED_IN_USER, true)) {
                continue;
            }

            $roles = collect($route->gatherMiddleware())->filter(fn ($m) => is_string($m) && str_starts_with($m, 'role:'));
            $this->assertNotEmpty($roles, "{$label} has no role middleware.");
        }
    }

    public function test_every_purchase_request_route_checks_the_department_first(): void
    {
        $found = 0;

        foreach ($this->apiRoutes() as $route) {
            if (! str_contains($route->uri(), '{purchaseRequest}')) {
                continue;
            }

            $found++;
            $middleware = array_values(array_filter($route->gatherMiddleware(), 'is_string'));
            $can = array_search('can:view,purchaseRequest', $middleware, true);
            $role = collect($middleware)->search(fn ($m) => str_starts_with($m, 'role:'));

            $this->assertNotFalse($can, "{$route->uri()} skips the department check.");
            if ($role !== false) {
                $this->assertLessThan($role, $can, "{$route->uri()} runs the role check before the department check.");
            }
        }

        $this->assertGreaterThan(30, $found);
    }

    public function test_another_departments_end_user_gets_404_from_every_request_route(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $outsider = User::factory()->endUserOf(Department::where('slug', 'legal-office')->firstOrFail())->create();
        $this->actingAs($outsider);

        foreach ($this->apiRoutes() as $route) {
            if (! str_contains($route->uri(), '{purchaseRequest}')) {
                continue;
            }

            $uri = strtr($route->uri(), [
                '{purchaseRequest}' => $pr->id, '{type}' => PrAttachment::TYPES[0], '{index}' => '0', '{quotation}' => '1',
            ]);

            $response = $this->json($this->methodOf($route), '/'.$uri, []);
            $this->assertSame(404, $response->getStatusCode(), "{$this->methodOf($route)} /{$uri} answered {$response->getStatusCode()}.");
        }
    }

    public function test_client_supplied_ownership_and_status_fields_are_ignored(): void
    {
        $line = $this->appLine('900000.00');
        $legal = Department::where('slug', 'legal-office')->firstOrFail();

        $id = $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $this->payload([$line]) + [
            'status' => 'COMPLETED', 'department_id' => $legal->id, 'created_by' => 999, 'pr_no' => 'PR-HACKED',
            'current_step_role' => 'ORVP', 'route' => 'GTE200K', 'total' => '1.00',
        ])->assertCreated()->json('data.id');

        $pr = PurchaseRequest::findOrFail($id);
        $this->assertSame('DRAFT', $pr->status);
        $this->assertSame($this->unit->id, $pr->department_id);
        $this->assertSame($this->endUser->id, $pr->created_by);
        $this->assertNotSame('PR-HACKED', $pr->pr_no);
        $this->assertSame('END_USER', $pr->current_step_role);
        $this->assertSame('1000.00', $pr->total);
    }

    public function test_api_responses_carry_security_headers_and_are_not_cached(): void
    {
        $response = $this->actingAs($this->endUser)->getJson('/api/bootstrap')->assertOk();

        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $this->assertSame('SAMEORIGIN', $response->headers->get('X-Frame-Options'));
        $this->assertSame('same-origin', $response->headers->get('Referrer-Policy'));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    public function test_downloads_are_private_and_never_sniffed(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);

        $pdf = $this->actingAs($this->endUser)->get("/api/purchase-requests/{$pr->id}/attachments/CAF")->assertOk();
        $this->assertSame('nosniff', $pdf->headers->get('X-Content-Type-Options'));
        $this->assertStringContainsString('no-store', $pdf->headers->get('Cache-Control'));
        $this->assertStringNotContainsString('storage/', $pdf->headers->get('Content-Disposition') ?? '');
    }

    public function test_oversized_uploads_are_refused(): void
    {
        $pr = $this->draft('1000.00');
        $big = UploadedFile::fake()->createWithContent('big.pdf', "%PDF-1.4\n".str_repeat('x', (config('procurement.upload_max_kb') + 1) * 1024));

        $this->actingAs($this->endUser)->post("/api/purchase-requests/{$pr->id}/attachments/CAF", ['file' => $big], ['Accept' => 'application/json'])->assertUnprocessable();
        $this->assertSame(0, $pr->attachments()->count());
    }

    public function test_the_audit_log_and_ledger_cannot_be_changed_through_the_api(): void
    {
        foreach (['audit-logs', 'budget-summary', 'app-lines'] as $path) {
            $this->actingAs($this->officer(Role::Rvp));
            $this->postJson("/api/{$path}", [])->assertStatus(405);
            $this->assertContains($this->putJson("/api/{$path}/1", [])->getStatusCode(), [404, 405]);
            $this->assertContains($this->deleteJson("/api/{$path}/1")->getStatusCode(), [404, 405]);
        }
    }
}
