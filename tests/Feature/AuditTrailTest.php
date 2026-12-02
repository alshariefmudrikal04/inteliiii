<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\AuditLog;
use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class AuditTrailTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    public function test_the_trail_lists_every_change_in_order_with_the_actor(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'return', ['remarks' => 'Add the specifications.'])->assertOk();

        $rows = $this->actingAs($this->endUser)->getJson("/api/purchase-requests/{$pr->id}/audit")->assertOk()->json('data');

        // Creating the draft and attaching the six files are recorded too.
        $actions = array_column($rows, 'action');
        $this->assertSame('create', $actions[0]);
        $this->assertSame(6, count(array_filter($actions, fn ($a) => $a === 'attach')));
        $this->assertSame(['submit', 'return'], array_slice($actions, -2));

        [$submit, $return] = array_slice($rows, -2);
        $this->assertSame('Add the specifications.', $return['remarks']);
        $this->assertSame('Pending Admin Officer III Review', $submit['toLabel']);
        $this->assertSame('Admin Officer III', $return['actorRole']);
        $this->assertSame($this->endUser->name, $submit['actor']);
        $this->assertNotNull(collect($rows)->firstWhere('action', 'attach')['detail']);
    }

    public function test_another_departments_trail_is_not_found(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $other = User::factory()->endUserOf(Department::where('slug', 'legal-office')->firstOrFail())->create();

        $this->actingAs($other)->getJson("/api/purchase-requests/{$pr->id}/audit")->assertNotFound();
        $this->actingAs($other)->getJson('/api/audit-logs')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($this->officer(Role::Rvp))->getJson("/api/purchase-requests/{$pr->id}/audit")->assertOk()->assertJsonPath('data.0.action', 'create');
    }

    public function test_the_trail_needs_a_signed_in_user(): void
    {
        $this->getJson('/api/purchase-requests/1/audit')->assertUnauthorized();
        $this->getJson('/api/audit-logs')->assertUnauthorized();
    }

    public function test_the_overview_is_scoped_newest_first_and_read_only(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'endorse')->assertOk();

        $rows = $this->actingAs($this->endUser)->getJson('/api/audit-logs')->assertOk()->json('data');
        $this->assertSame(['endorse', 'submit'], array_slice(array_column($rows, 'action'), 0, 2));
        $this->assertSame($pr->id, $rows[0]['prId']);

        // The audit log has no write routes.
        $id = AuditLog::value('id');
        $this->actingAs($this->officer(Role::Rvp))->deleteJson("/api/audit-logs/{$id}")->assertStatus(404);
        $this->actingAs($this->officer(Role::Rvp))->postJson('/api/audit-logs', [])->assertStatus(405);
    }
}
