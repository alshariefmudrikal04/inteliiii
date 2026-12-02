<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\BudgetLedgerEntry;
use App\Models\Department;
use App\Models\PublicBiddingUpdate;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class CloseoutTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    /** An approved PR of the given mode. The APP line holds 900,000.00. */
    private function approved(string $mode, string $cost = '5000.00'): PurchaseRequest
    {
        $pr = $this->toFinalApproval($cost, $mode);
        $this->act($this->finalApprover($pr), $pr, 'approve')->assertOk();

        return $pr->fresh();
    }

    private function remaining(PurchaseRequest $pr): string
    {
        return $pr->lines()->first()->appLine->fresh()->remaining;
    }

    private function reconcile(User $user, PurchaseRequest $pr, array $actuals, array $proofs = [], string $remarks = '')
    {
        return $this->actingAs($user)->post("/api/purchase-requests/{$pr->id}/reconcile", [
            'actuals' => $actuals,
            'proofs' => $proofs ?: [$this->pdf('receipt.pdf')],
            'remarks' => $remarks,
        ], ['Accept' => 'application/json']);
    }

    private function actual(PurchaseRequest $pr, string $amount): array
    {
        return [['pr_line_id' => $pr->lines()->value('id'), 'amount' => $amount]];
    }

    public function test_2c_approval_reserves_the_estimate_and_waits_for_reconciliation(): void
    {
        $pr = $this->approved('Agency-to-Agency');

        $this->assertSame('APPROVED_PENDING_RECON', $pr->status);
        $this->assertSame('895000.00', $this->remaining($pr));
        $this->assertSame(['reconcile'], $this->actingAs($this->officer(Role::BudgetOfficer))->getJson("/api/purchase-requests/{$pr->id}")->json('data.actions'));
        $this->assertSame([], $this->actingAs($this->endUser)->getJson("/api/purchase-requests/{$pr->id}")->json('data.actions'));
    }

    public function test_2c_reconciliation_restores_the_savings_once(): void
    {
        $pr = $this->approved('Direct Retail Purchase');
        $officer = $this->officer(Role::BudgetOfficer);

        $this->reconcile($officer, $pr, $this->actual($pr, '4200.55'), [$this->pdf('a.pdf'), $this->pdf('b.pdf')], 'Receipts checked.')
            ->assertOk()
            ->assertJsonPath('data.status', 'COMPLETED')
            ->assertJsonPath('data.currentStepRole', null)
            ->assertJsonPath('data.closeout.kind', 'RECONCILIATION')
            ->assertJsonPath('data.closeout.reconciliation.estimated', '5000.00')
            ->assertJsonPath('data.closeout.reconciliation.actual', '4200.55')
            ->assertJsonPath('data.closeout.reconciliation.savings', '799.45')
            ->assertJsonCount(2, 'data.closeout.reconciliation.proofs');

        $this->assertSame('895799.45', $this->remaining($pr));
        $this->assertSame(['RESERVE' => '-5000.00', 'RESTORE' => '799.45'], BudgetLedgerEntry::orderBy('id')->pluck('amount', 'type')->all());
        $this->assertSame('895799.45', BudgetLedgerEntry::orderByDesc('id')->value('balance_after'));

        // Idempotent: a second attempt changes nothing.
        $this->reconcile($officer, $pr, $this->actual($pr, '1.00'))->assertStatus(409);
        $this->assertSame('895799.45', $this->remaining($pr));
        $this->assertSame(2, BudgetLedgerEntry::count());
    }

    public function test_2c_spending_the_whole_estimate_restores_nothing(): void
    {
        $pr = $this->approved('Agency-to-Agency');

        $this->reconcile($this->officer(Role::BudgetOfficer), $pr, $this->actual($pr, '5000.00'))
            ->assertOk()
            ->assertJsonPath('data.closeout.reconciliation.savings', '0.00');
        $this->assertSame('895000.00', $this->remaining($pr));
        $this->assertSame(1, BudgetLedgerEntry::count());
    }

    public function test_2c_amount_and_proof_rules(): void
    {
        $pr = $this->approved('Agency-to-Agency');
        $officer = $this->officer(Role::BudgetOfficer);
        $lineId = $pr->lines()->value('id');

        $this->reconcile($officer, $pr, $this->actual($pr, '5000.01'))->assertUnprocessable();   // above the approved amount
        $this->reconcile($officer, $pr, $this->actual($pr, '0.00'))->assertUnprocessable();
        $this->reconcile($officer, $pr, $this->actual($pr, '12.345'))->assertUnprocessable();
        $this->reconcile($officer, $pr, [])->assertUnprocessable();
        $this->reconcile($officer, $pr, [['pr_line_id' => 999999, 'amount' => '10.00']])->assertUnprocessable();
        $this->reconcile($officer, $pr, [['pr_line_id' => $lineId, 'amount' => '10.00'], ['pr_line_id' => $lineId, 'amount' => '20.00']])->assertUnprocessable();
        $this->actingAs($officer)->postJson("/api/purchase-requests/{$pr->id}/reconcile", ['actuals' => $this->actual($pr, '100.00')])->assertUnprocessable(); // no proof
        $this->actingAs($officer)->post("/api/purchase-requests/{$pr->id}/reconcile", [
            'actuals' => $this->actual($pr, '100.00'), 'proofs' => [\Illuminate\Http\UploadedFile::fake()->createWithContent('x.pdf', 'not a real pdf')],
        ], ['Accept' => 'application/json'])->assertUnprocessable();

        $this->assertSame('APPROVED_PENDING_RECON', $pr->fresh()->status);
        $this->assertSame('895000.00', $this->remaining($pr));
        $this->assertNull($pr->fresh()->reconciliation);
        $this->assertSame([], \Illuminate\Support\Facades\Storage::disk('local')->allFiles("prs/{$pr->id}/reconciliation"));
    }

    public function test_2c_each_line_is_reconciled_against_its_own_app_line(): void
    {
        $first = $this->appLine('900000.00', 'Agency-to-Agency');
        $second = $this->appLine('900000.00', 'Agency-to-Agency');
        $id = $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $this->payload([$first, $second], '3000.00'))->assertCreated()->json('data.id');
        $pr = PurchaseRequest::findOrFail($id);
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'endorse')->assertOk();
        $this->act($this->officer(Role::BudgetOfficer), $pr, 'encode-budget', ['expense_code' => '50203010'])->assertOk();
        $this->act($this->officer(Role::DivisionChief), $pr, 'approve')->assertOk();

        [$a, $b] = $pr->lines()->orderBy('id')->pluck('id')->all();
        $this->reconcile($this->officer(Role::BudgetOfficer), $pr, [['pr_line_id' => $a, 'amount' => '2500.00'], ['pr_line_id' => $b, 'amount' => '3000.00']])
            ->assertOk()
            ->assertJsonPath('data.closeout.reconciliation.savings', '500.00');

        $this->assertSame('897500.00', $first->fresh()->remaining);
        $this->assertSame('897000.00', $second->fresh()->remaining);

        // Every line needs an amount.
        $other = $this->approved('Agency-to-Agency');
        $this->reconcile($this->officer(Role::BudgetOfficer), $other, [])->assertUnprocessable();
    }

    public function test_2c_only_the_budget_officer_at_the_step_can_reconcile(): void
    {
        $pr = $this->approved('Agency-to-Agency');

        $this->reconcile($this->endUser, $pr, $this->actual($pr, '100.00'))->assertForbidden();
        $this->reconcile($this->officer(Role::BacSecretariat), $pr, $this->actual($pr, '100.00'))->assertForbidden();
        $this->reconcile($this->officer(Role::Rvp), $pr, $this->actual($pr, '100.00'))->assertForbidden();

        // A PR of another mode, and one not yet approved, are not at this step.
        $draft = $this->draft('1000.00', 'Agency-to-Agency');
        $this->reconcile($this->officer(Role::BudgetOfficer), $draft, $this->actual($draft, '100.00'))->assertStatus(409);
        $rfq = $this->approved('Small Value Procurement');
        $this->reconcile($this->officer(Role::BudgetOfficer), $rfq, $this->actual($rfq, '100.00'))->assertStatus(409);

        $this->assertSame('APPROVED_PENDING_RECON', $pr->fresh()->status);
        $this->assertSame(1, BudgetLedgerEntry::where('type', 'RESERVE')->count());
    }

    public function test_2c_proofs_are_private_and_department_scoped(): void
    {
        $pr = $this->approved('Agency-to-Agency');
        $this->reconcile($this->officer(Role::BudgetOfficer), $pr, $this->actual($pr, '4000.00'))->assertOk();

        $this->actingAs($this->endUser)->get("/api/purchase-requests/{$pr->id}/reconciliation/proofs/0")->assertOk();
        $this->actingAs($this->officer(Role::BudgetOfficer))->get("/api/purchase-requests/{$pr->id}/reconciliation/proofs/0")->assertOk();
        $this->actingAs($this->endUser)->get("/api/purchase-requests/{$pr->id}/reconciliation/proofs/5")->assertNotFound();

        $other = User::factory()->endUserOf(Department::where('slug', 'legal-office')->firstOrFail())->create();
        $this->actingAs($other)->get("/api/purchase-requests/{$pr->id}/reconciliation/proofs/0")->assertNotFound();
        $this->actingAs($other)->getJson("/api/purchase-requests/{$pr->id}")->assertNotFound();
    }

    public function test_2d_approval_only_validates_and_waits_for_the_bac_secretariat(): void
    {
        $pr = $this->approved('Public Bidding');

        $this->assertSame('ONGOING_PUBLIC_BIDDING', $pr->status);
        $this->assertSame('900000.00', $this->remaining($pr));
        $this->assertSame(0, BudgetLedgerEntry::count());
        $this->assertSame(['set_awarded'], $this->actingAs($this->officer(Role::BacSecretariat))->getJson("/api/purchase-requests/{$pr->id}")->json('data.actions'));
    }

    public function test_2d_awarded_then_completed_deducts_the_actual_budget_once(): void
    {
        $pr = $this->approved('Public Bidding');
        $sec = $this->officer(Role::BacSecretariat);

        // The result cannot be entered before the award is recorded.
        $this->act($sec, $pr, 'external/complete', ['actuals' => $this->actual($pr, '4500.00')])->assertStatus(409);

        $this->act($sec, $pr, 'external/award', ['remarks' => 'Awarded to the lowest bidder.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'AWARDED_EXTERNAL')
            ->assertJsonPath('data.currentStepRole', 'BAC_SEC');
        $this->assertSame(0, BudgetLedgerEntry::count());
        $this->act($sec, $pr, 'external/award')->assertStatus(409);

        $this->act($sec, $pr, 'external/complete', ['actuals' => $this->actual($pr, '4500.25'), 'remarks' => 'Contract signed.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'COMPLETED')
            ->assertJsonPath('data.closeout.kind', 'PUBLIC_BIDDING')
            ->assertJsonPath('data.closeout.actualBudgetUsed', '4500.25')
            ->assertJsonCount(2, 'data.closeout.updates');

        $this->assertSame('895499.75', $this->remaining($pr));
        $this->assertSame(['DEDUCT' => '-4500.25'], BudgetLedgerEntry::pluck('amount', 'type')->all());
        $this->assertSame(['AWARDED_EXTERNAL', 'COMPLETED'], PublicBiddingUpdate::orderBy('id')->pluck('status')->all());

        $this->act($sec, $pr, 'external/complete', ['actuals' => $this->actual($pr, '1.00')])->assertStatus(409);
        $this->assertSame(1, BudgetLedgerEntry::count());
    }

    public function test_2d_amount_rules_and_the_budget_never_goes_negative(): void
    {
        $pr = $this->approved('Public Bidding');
        $sec = $this->officer(Role::BacSecretariat);
        $this->act($sec, $pr, 'external/award')->assertOk();

        $this->act($sec, $pr, 'external/complete', ['actuals' => $this->actual($pr, '5000.01')])->assertUnprocessable(); // above the ABC
        $this->act($sec, $pr, 'external/complete', ['actuals' => $this->actual($pr, '0')])->assertUnprocessable();
        $this->act($sec, $pr, 'external/complete', ['actuals' => []])->assertUnprocessable();
        $this->act($sec, $pr, 'external/complete')->assertUnprocessable();

        // Spent elsewhere in the meantime.
        $pr->lines()->first()->appLine->forceFill(['remaining' => '100.00'])->save();
        $this->act($sec, $pr, 'external/complete', ['actuals' => $this->actual($pr, '4500.00')])->assertUnprocessable();

        $this->assertSame('AWARDED_EXTERNAL', $pr->fresh()->status);
        $this->assertSame('100.00', $this->remaining($pr));
        $this->assertSame(0, BudgetLedgerEntry::count());
        $this->assertSame(1, PublicBiddingUpdate::count()); // the failed attempts left nothing behind
    }

    public function test_2d_only_the_bac_secretariat_can_record_results(): void
    {
        $pr = $this->approved('Public Bidding');

        foreach ([$this->endUser, $this->officer(Role::BudgetOfficer), $this->officer(Role::Rvp), $this->officer(Role::Gsu)] as $user) {
            $this->act($user, $pr, 'external/award')->assertForbidden();
            $this->act($user, $pr, 'external/complete', ['actuals' => $this->actual($pr, '100.00')])->assertForbidden();
        }

        $other = User::factory()->endUserOf(Department::where('slug', 'legal-office')->firstOrFail())->create();
        $this->actingAs($other)->getJson("/api/purchase-requests/{$pr->id}")->assertNotFound();
        $this->assertSame('ONGOING_PUBLIC_BIDDING', $pr->fresh()->status);
    }

    public function test_a_completed_pr_shows_every_step_as_done(): void
    {
        $pr = $this->approved('Agency-to-Agency');
        $this->reconcile($this->officer(Role::BudgetOfficer), $pr, $this->actual($pr, '4000.00'))->assertOk();
        $steps = collect($this->actingAs($this->endUser)->getJson("/api/purchase-requests/{$pr->id}")->json('data.timeline'));

        $this->assertSame(['done'], $steps->pluck('state')->unique()->values()->all());
    }

    public function test_the_timeline_of_2c_and_2d_reaches_completed(): void
    {
        foreach (['Agency-to-Agency' => 'APPROVED_PENDING_RECON', 'Public Bidding' => 'ONGOING_PUBLIC_BIDDING'] as $mode => $status) {
            $pr = $this->approved($mode);
            $steps = collect($this->actingAs($this->endUser)->getJson("/api/purchase-requests/{$pr->id}")->json('data.timeline'));

            $this->assertSame('COMPLETED', $steps->last()['status'], $mode);
            $this->assertSame($status, $steps->firstWhere('state', 'current')['status'], $mode);
        }
    }
}
