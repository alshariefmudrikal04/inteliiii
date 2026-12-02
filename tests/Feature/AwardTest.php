<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\BudgetLedgerEntry;
use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class AwardTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    private function approved(string $mode = 'Small Value Procurement'): PurchaseRequest
    {
        $pr = $this->toFinalApproval('5000.00', $mode);
        $this->act($this->finalApprover($pr), $pr, 'approve')->assertOk();

        return $pr->fresh();
    }

    /** A PR with an AOQ waiting for the BAC Chairperson: Alpha 4,500, Beta 4,800, Cheap 4,000 (not compliant). */
    private function withAoq(): PurchaseRequest
    {
        $pr = $this->approved();
        $this->act($this->endUser, $pr, 'rfq')->assertOk();
        $gsu = $this->officer(Role::Gsu);
        $this->act($gsu, $pr, 'rfq/approve')->assertOk();
        $line = $pr->lines()->value('id');
        $quote = fn (string $name, string $price, string $compliant) => [
            'supplier_name' => $name,
            'items' => [['pr_line_id' => $line, 'unit_price' => $price]],
            'compliant' => $compliant,
            'scan' => $this->pdf('rfq-p3-4.pdf'),
        ];
        $this->actingAs($gsu)->post("/api/purchase-requests/{$pr->id}/rfq/quotations", [
            'no_quotations' => '0',
            'quotations' => [$quote('Alpha', '4500.00', '1'), $quote('Beta', '4800.00', '1'), $quote('Cheap', '4000.00', '0')],
        ], ['Accept' => 'application/json'])->assertOk();
        $this->act($gsu, $pr, 'rfq/open-bids')->assertOk();
        $this->act($gsu, $pr, 'aoq')->assertOk();

        return $pr->fresh();
    }

    private function quotationId(PurchaseRequest $pr, string $supplier): int
    {
        return $pr->rfq->quotations()->whereHas('supplier', fn ($q) => $q->where('name', $supplier))->value('id');
    }

    private function toNoa(string $winner = 'Alpha'): PurchaseRequest
    {
        $pr = $this->withAoq();
        $this->act($this->officer(Role::BacChair), $pr, 'award', ['quotation_id' => $this->quotationId($pr, $winner), 'remarks' => 'Resolved.'])->assertOk();
        $this->act($this->officer(Role::Gsu), $pr, 'award/endorse')->assertOk();

        return $pr->fresh();
    }

    private function noaData(string $number = 'NOA-2026-001'): array
    {
        return ['noa_no' => $number, 'details' => [
            'date' => 'December 2, 2026', 'rep_name' => 'Juan Cruz', 'rep_position' => 'Owner', 'salutation' => 'Mr. Cruz',
            'address' => 'Zamboanga City', 'project_description' => 'Supply of goods', 'bid_date' => 'December 1, 2026',
            'rfq_no' => 'PRO IX BAC-2026-001', 'signatory' => 'PAOLO JOHANN C. PEREZ',
        ]];
    }

    private function poData(string $number = 'PRO IX 2026-12-001'): array
    {
        return ['po_no' => $number, 'details' => [
            'date' => 'December 2, 2026', 'address' => 'Zamboanga City', 'tin' => '001-000-000-000', 'tel_no' => '09170000000',
            'place_of_delivery' => 'PRO IX', 'delivery_term' => '10:00 AM', 'date_of_delivery' => 'December 10, 2026',
            'signatory' => 'PAOLO JOHANN C. PEREZ',
        ]];
    }

    private function ntpData(): array
    {
        return ['ntp_no' => 'NTP-2026-001', 'details' => [
            'date' => 'December 2, 2026', 'rep_name' => 'Juan Cruz', 'salutation' => 'Mr. Cruz', 'address' => 'Zamboanga City',
            'scope' => 'Supply of goods', 'schedule' => 'Within 7 days', 'signatory' => 'PAOLO JOHANN C. PEREZ',
        ]];
    }

    private function remaining(PurchaseRequest $pr): string
    {
        return $pr->lines()->first()->appLine->fresh()->remaining;
    }

    /** From NOA_PENDING_GENERATE to the RVP's PO signature desk. */
    private function toPoSignature(PurchaseRequest $pr, array $noa): PurchaseRequest
    {
        $sec = $this->officer(Role::BacSecretariat);
        $this->act($sec, $pr, 'noa', $noa)->assertOk()->assertJsonPath('data.status', 'NOA_AWAITING_RVP_SIGN');
        $this->act($this->officer(Role::Rvp), $pr, 'noa/confirm-signature')->assertOk()->assertJsonPath('data.status', 'NOA_SIGNED');
        $this->act($sec, $pr, 'po', $this->poData())->assertStatus(409); // supplier has not confirmed
        $this->act($sec, $pr, 'noa/confirm-supplier', ['delivered_on' => now()->format('Y-m-d'), 'conforme' => true])
            ->assertOk()->assertJsonPath('data.status', 'NOA_CONFIRMED');
        $this->act($sec, $pr, 'po', $this->poData())->assertOk()->assertJsonPath('data.status', 'PO_PENDING_FUND_VERIFY');
        $this->act($sec, $pr, 'po/log-fms')->assertStatus(409); // funds not verified yet
        $this->act($this->officer(Role::BudgetOfficer), $pr, 'po/verify-funds')->assertOk()->assertJsonPath('data.status', 'PO_PENDING_FMS_LOG');
        $this->act($this->officer(Role::Rvp), $pr, 'po/confirm-signature')->assertStatus(409); // FMS not logged
        $this->act($sec, $pr, 'po/log-fms')->assertOk()->assertJsonPath('data.status', 'PO_PENDING_RVP');
        $this->assertSame(0, BudgetLedgerEntry::count());

        return $pr->fresh();
    }

    public function test_ranking_highlights_the_lowest_responsive_quotation(): void
    {
        $pr = $this->withAoq();
        $data = $this->actingAs($this->officer(Role::BacChair))->getJson("/api/purchase-requests/{$pr->id}")->json('data');
        $byId = collect($data['award']['evaluation'])->keyBy('id');

        $this->assertTrue($byId[$this->quotationId($pr, 'Alpha')]['isLcrq']);
        $this->assertFalse($byId[$this->quotationId($pr, 'Cheap')]['isLcrq']);
        $this->assertNull($byId[$this->quotationId($pr, 'Cheap')]['rank']);
        $this->assertSame(['award'], $data['actions']);
    }

    public function test_award_needs_remarks_and_a_quotation_of_this_aoq(): void
    {
        $pr = $this->withAoq();
        $chair = $this->officer(Role::BacChair);

        $this->act($chair, $pr, 'award', ['quotation_id' => $this->quotationId($pr, 'Alpha')])->assertUnprocessable();
        $this->act($chair, $pr, 'award', ['quotation_id' => 999999, 'remarks' => 'x'])->assertUnprocessable();
        $this->act($this->officer(Role::Gsu), $pr, 'award', ['quotation_id' => 1, 'remarks' => 'x'])->assertForbidden();
        $this->assertSame('AOQ_PENDING_BAC', $pr->fresh()->status);

        // The ranking only advises: the Chairperson may select another supplier.
        $this->act($chair, $pr, 'award', ['quotation_id' => $this->quotationId($pr, 'Beta'), 'remarks' => 'Resolved.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'AWARDED_PENDING_ENDORSE')
            ->assertJsonPath('data.award.selectedQuotationId', $this->quotationId($pr, 'Beta'));
        $this->assertSame(3, $pr->rfq->aoq->evaluations()->count());
        $this->act($chair, $pr, 'award', ['quotation_id' => $this->quotationId($pr, 'Alpha'), 'remarks' => 'again'])->assertStatus(409);
    }

    public function test_standard_award_to_completed_deducts_the_po_amount_once(): void
    {
        $pr = $this->toNoa();
        $before = $this->remaining($pr);
        $pr = $this->toPoSignature($pr, $this->noaData());
        $rvp = $this->officer(Role::Rvp);

        $this->act($rvp, $pr, 'po/confirm-signature')
            ->assertOk()
            ->assertJsonPath('data.status', 'PO_ISSUED')
            ->assertJsonPath('data.award.po.amount', '4500.00')
            ->assertJsonPath('data.award.noa.supplier.name', 'Alpha')
            ->assertJsonPath('data.award.noa.amountWords', 'Four Thousand Five Hundred Pesos Only');
        $this->act($rvp, $pr, 'po/confirm-signature')->assertStatus(409);

        $this->assertSame(1, BudgetLedgerEntry::where('type', 'DEDUCT')->count());
        $this->assertSame('-4500.00', BudgetLedgerEntry::first()->amount);
        $this->assertSame(number_format((float) $before - 4500, 2, '.', ''), $this->remaining($pr));

        $this->act($this->officer(Role::BacSecretariat), $pr, 'ntp', $this->ntpData())->assertOk()->assertJsonPath('data.status', 'NTP_PENDING_RVP');
        $this->act($rvp, $pr, 'ntp/confirm-signature')
            ->assertOk()
            ->assertJsonPath('data.status', 'COMPLETED')
            ->assertJsonPath('data.currentStepRole', null)
            ->assertJsonPath('data.actions', []);
        $this->assertSame(1, BudgetLedgerEntry::count());
    }

    public function test_direct_contracting_goes_straight_to_noa(): void
    {
        $pr = $this->approved('Direct Contracting');
        $sec = $this->officer(Role::BacSecretariat);
        $this->assertSame('NOA_PENDING_GENERATE', $pr->status);

        $this->act($sec, $pr, 'noa', $this->noaData())->assertUnprocessable(); // no supplier, no price
        $noa = $this->noaData() + [
            'supplier' => ['name' => 'Sole Source Inc.'],
            'items' => [['pr_line_id' => $pr->lines()->value('id'), 'unit_price' => '4750.25']],
        ];
        $pr = $this->toPoSignature($pr, $noa);
        $this->act($this->officer(Role::Rvp), $pr, 'po/confirm-signature')->assertOk()->assertJsonPath('data.award.po.amount', '4750.25');
        $this->assertSame('-4750.25', BudgetLedgerEntry::first()->amount);
    }

    public function test_an_award_above_the_remaining_budget_is_refused(): void
    {
        $pr = $this->approved('Direct Contracting');
        $noa = $this->noaData() + [
            'supplier' => ['name' => 'Too Dear'],
            'items' => [['pr_line_id' => $pr->lines()->value('id'), 'unit_price' => '900000.01']],
        ];

        $this->act($this->officer(Role::BacSecretariat), $pr, 'noa', $noa)->assertUnprocessable();
        $this->assertNull($pr->fresh()->noa);
    }

    public function test_a_quotation_above_the_abc_cannot_be_awarded(): void
    {
        $pr = $this->withAoq();
        $quotation = $pr->rfq->quotations()->findOrFail($this->quotationId($pr, 'Beta'));
        $quotation->update(['price' => '5000.01', 'items' => [['pr_line_id' => $pr->lines()->value('id'), 'unit_price' => '5000.01', 'total' => '5000.01']]]);

        $this->act($this->officer(Role::BacChair), $pr, 'award', ['quotation_id' => $quotation->id, 'remarks' => 'x'])->assertUnprocessable();
        $this->assertSame('AOQ_PENDING_BAC', $pr->fresh()->status);
        $this->assertSame(0, $pr->rfq->aoq->evaluations()->count());
    }

    public function test_po_signature_never_makes_the_budget_negative(): void
    {
        $pr = $this->toPoSignature($this->toNoa(), $this->noaData());
        $appLine = $pr->lines()->first()->appLine;
        $appLine->forceFill(['remaining' => '100.00'])->save(); // spent elsewhere meanwhile

        $this->act($this->officer(Role::Rvp), $pr, 'po/confirm-signature')->assertUnprocessable();
        $this->assertSame('PO_PENDING_RVP', $pr->fresh()->status);
        $this->assertNull($pr->fresh()->purchaseOrder->issued_at);
        $this->assertSame('100.00', $appLine->fresh()->remaining);
        $this->assertSame(0, BudgetLedgerEntry::count());
    }

    public function test_amounts_and_signatory_cannot_be_forged(): void
    {
        $pr = $this->toNoa();
        $sec = $this->officer(Role::BacSecretariat);
        $forged = $this->noaData();
        $forged['details']['signatory'] = 'SOMEONE ELSE';
        $this->act($sec, $pr, 'noa', $forged)->assertUnprocessable();

        // A supplier or price sent for a canvassed PR is ignored.
        $this->act($sec, $pr, 'noa', $this->noaData() + [
            'supplier' => ['name' => 'Other'], 'items' => [['pr_line_id' => $pr->lines()->value('id'), 'unit_price' => '1.00']],
        ])->assertOk()->assertJsonPath('data.award.noa.amount', '4500.00')->assertJsonPath('data.award.noa.supplier.name', 'Alpha');
    }

    public function test_only_the_role_at_the_step_can_act(): void
    {
        $pr = $this->toNoa();
        $this->act($this->endUser, $pr, 'noa', $this->noaData())->assertForbidden();
        $this->act($this->officer(Role::Rvp), $pr, 'noa', $this->noaData())->assertForbidden();
        $this->act($this->officer(Role::Rvp), $pr, 'noa/confirm-signature')->assertStatus(409);
        $this->act($this->officer(Role::BudgetOfficer), $pr, 'po/verify-funds')->assertStatus(409);

        $other = User::factory()->endUserOf(Department::where('slug', 'legal-office')->firstOrFail())->create();
        $this->actingAs($other)->getJson("/api/purchase-requests/{$pr->id}")->assertNotFound();
        $this->actingAs($other)->get("/api/purchase-requests/{$pr->id}/award/apr")->assertNotFound();
        $this->actingAs($other)->get("/api/purchase-requests/{$pr->id}/noa/receiving-copy")->assertNotFound();
    }

    public function test_apr_and_receiving_copy_are_stored_privately(): void
    {
        $pr = $this->withAoq();
        $this->act($this->officer(Role::BacChair), $pr, 'award', ['quotation_id' => $this->quotationId($pr, 'Alpha'), 'remarks' => 'ok'])->assertOk();
        $this->actingAs($this->officer(Role::Gsu))
            ->post("/api/purchase-requests/{$pr->id}/award/endorse", ['apr' => $this->pdf('apr.pdf')], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.status', 'NOA_PENDING_GENERATE')
            ->assertJsonPath('data.award.apr.name', 'apr.pdf');
        $this->actingAs($this->officer(Role::BacSecretariat))->get("/api/purchase-requests/{$pr->id}/award/apr")->assertOk();
    }

    public function test_failed_bidding_cannot_be_awarded(): void
    {
        $pr = $this->approved();
        $this->act($this->endUser, $pr, 'rfq')->assertOk();
        $gsu = $this->officer(Role::Gsu);
        $this->act($gsu, $pr, 'rfq/approve')->assertOk();
        $this->actingAs($gsu)->post("/api/purchase-requests/{$pr->id}/rfq/quotations", ['no_quotations' => '1'], ['Accept' => 'application/json'])->assertOk();
        $this->act($gsu, $pr, 'rfq/declare-failed')->assertOk()->assertJsonPath('data.award', null);

        $this->act($this->officer(Role::BacChair), $pr, 'award', ['quotation_id' => 1, 'remarks' => 'x'])->assertStatus(409);
        $this->act($this->officer(Role::BacSecretariat), $pr, 'noa', $this->noaData())->assertStatus(409);
    }
}
