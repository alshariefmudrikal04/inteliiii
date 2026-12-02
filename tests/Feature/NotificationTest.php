<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Department;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    public function test_the_next_step_holder_is_told_and_the_actor_is_not(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $admin = $this->officer(Role::AdminOfficer);

        $this->act($this->endUser, $pr, 'submit')->assertOk();

        $this->assertSame(0, Notification::where('user_id', $this->endUser->id)->count());
        $note = Notification::where('user_id', $admin->id)->sole();
        $this->assertSame($pr->id, $note->entity_id);
        $this->assertStringContainsString('Pending Admin Officer III Review', $note->title);
        $this->assertSame('This request is waiting for your action.', $note->body);
    }

    public function test_the_creator_is_told_when_a_pr_is_returned_and_when_it_is_completed(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'return', ['remarks' => 'Fix the specifications.'])->assertOk();

        $note = Notification::where('user_id', $this->endUser->id)->latest('id')->firstOrFail();
        $this->assertStringContainsString('Returned', $note->title);
        $this->assertSame('This request is waiting for your action.', $note->body); // the End-User holds this step

        $other = $this->approvedTwoC();
        $this->actingAs($this->officer(Role::BudgetOfficer))->post("/api/purchase-requests/{$other->id}/reconcile", [
            'actuals' => [['pr_line_id' => $other->lines()->value('id'), 'amount' => '900.00']],
            'proofs' => [$this->pdf('receipt.pdf')],
        ], ['Accept' => 'application/json'])->assertOk();

        $done = Notification::where('user_id', $this->endUser->id)->latest('id')->firstOrFail();
        $this->assertStringContainsString('Completed', $done->title);
        $this->assertSame('The status of your request changed.', $done->body);
    }

    private function approvedTwoC()
    {
        $pr = $this->toFinalApproval('1000.00', 'Agency-to-Agency');
        $this->act($this->finalApprover($pr), $pr, 'approve')->assertOk();

        return $pr->fresh();
    }

    public function test_an_end_user_of_another_department_is_never_notified(): void
    {
        $other = User::factory()->endUserOf(Department::where('slug', 'legal-office')->firstOrFail())->create();
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'return', ['remarks' => 'No.'])->assertOk();

        $this->assertSame(0, Notification::where('user_id', $other->id)->count());
    }

    public function test_a_user_only_sees_and_clears_their_own_notices(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $admin = $this->officer(Role::AdminOfficer);

        $this->actingAs($admin)->getJson('/api/notifications')
            ->assertOk()->assertJsonPath('unread', 1)->assertJsonCount(1, 'data')->assertJsonPath('data.0.prId', $pr->id);
        $this->actingAs($this->endUser)->getJson('/api/notifications')->assertOk()->assertJsonPath('unread', 0)->assertJsonCount(0, 'data');
        $this->actingAs($this->endUser)->postJson('/api/notifications/read')->assertOk();
        $this->assertSame(1, Notification::where('user_id', $admin->id)->whereNull('read_at')->count());

        $this->actingAs($admin)->postJson('/api/notifications/read')->assertOk()->assertJsonPath('unread', 0)->assertJsonPath('data.0.read', true);
        $this->actingAs($admin)->getJson('/api/bootstrap')->assertOk()->assertJsonPath('notifications.unread', 0);
    }

    public function test_notifications_need_a_signed_in_user(): void
    {
        $this->getJson('/api/notifications')->assertUnauthorized();
        $this->postJson('/api/notifications/read')->assertUnauthorized();
    }
}
