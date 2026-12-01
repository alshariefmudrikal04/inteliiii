<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\BudgetLedgerEntry;
use App\Models\PurchaseRequest;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class CanvassingTest extends TestCase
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

    private function canvassing(): PurchaseRequest
    {
        $pr = $this->approved();
        $this->act($this->endUser, $pr, 'rfq')->assertOk()->assertJsonPath('data.status', 'RFQ_PENDING_GSU');
        $this->act($this->officer(Role::Gsu), $pr, 'rfq/approve')->assertOk()->assertJsonPath('data.status', 'CANVASSING');

        return $this->current = $pr->fresh();
    }

    private function encode(PurchaseRequest $pr, array $quotations)
    {
        $data = $quotations === []
            ? ['no_quotations' => '1']
            : ['no_quotations' => '0', 'quotations' => $quotations];

        return $this->actingAs($this->officer(Role::Gsu))
            ->post("/api/purchase-requests/{$pr->id}/rfq/quotations", $data, ['Accept' => 'application/json']);
    }

    private ?PurchaseRequest $current = null;

    private function quotation(string $supplier, string $unitPrice = '4500.00'): array
    {
        return [
            'supplier_name' => $supplier,
            'items' => [['pr_line_id' => $this->current->lines()->value('id'), 'unit_price' => $unitPrice]],
            'compliant' => '1',
            'scan' => $this->pdf('rfq-p3-4.pdf'),
        ];
    }

    public function test_deadline_is_three_calendar_days_after_approval(): void
    {
        $this->travelTo('2026-12-01 09:00:00');
        $pr = $this->canvassing();

        $this->assertSame('2026-12-04 23:59:59', $pr->rfq->canvass_deadline->format('Y-m-d H:i:s'));
    }

    public function test_quotations_to_aoq(): void
    {
        $pr = $this->canvassing();
        $this->encode($pr, [$this->quotation('Alpha'), $this->quotation('Beta', '4800.00')])
            ->assertOk()->assertJsonPath('data.status', 'THREE_DAY_CHECK');

        // Prices are hidden from everyone but GSU until the AOQ exists.
        $this->actingAs($this->endUser)->getJson("/api/purchase-requests/{$pr->id}")
            ->assertJsonPath('data.rfq.quotations', null)
            ->assertJsonPath('data.rfq.quotationCount', 2);
        $quotation = $pr->rfq->quotations()->first();
        $this->actingAs($this->endUser)->get("/api/purchase-requests/{$pr->id}/rfq/quotations/{$quotation->id}/scan")->assertNotFound();

        $this->act($this->officer(Role::Gsu), $pr, 'rfq/declare-failed')->assertUnprocessable();
        $this->act($this->officer(Role::Gsu), $pr, 'rfq/open-bids')->assertOk()->assertJsonPath('data.status', 'BID_OPENING');
        $this->act($this->officer(Role::Gsu), $pr, 'aoq')
            ->assertOk()
            ->assertJsonPath('data.status', 'AOQ_PENDING_BAC')
            ->assertJsonPath('data.rfq.aoq.kind', 'STANDARD')
            ->assertJsonPath('data.currentStepRole', 'PRO_IX_BAC')
            ->assertJsonPath('data.rfq.quotations.0.price', '4500.00');

        $this->actingAs($this->officer(Role::BacChair))->getJson("/api/purchase-requests/{$pr->id}")
            ->assertJsonCount(2, 'data.rfq.quotations');
        $this->assertSame(0, BudgetLedgerEntry::count());
    }

    public function test_zero_quotations_ends_in_failed_bidding(): void
    {
        $pr = $this->canvassing();
        $this->encode($pr, [])->assertOk();
        $this->act($this->officer(Role::Gsu), $pr, 'rfq/open-bids')->assertUnprocessable();
        $this->act($this->officer(Role::Gsu), $pr, 'rfq/declare-failed')
            ->assertOk()
            ->assertJsonPath('data.status', 'FAILED_BIDDING')
            ->assertJsonPath('data.rfq.aoq.kind', 'NO_PRICE')
            ->assertJsonPath('data.currentStepRole', null);
        $this->act($this->officer(Role::Gsu), $pr, 'aoq')->assertStatus(409);
    }

    public function test_quotation_rules(): void
    {
        $pr = $this->canvassing();
        $this->encode($pr, array_map(fn ($n) => $this->quotation($n), ['A', 'B', 'C', 'D']))->assertUnprocessable();
        $this->encode($pr, [$this->quotation('Same'), $this->quotation('same ')])->assertUnprocessable();
        $this->encode($pr, [$this->quotation('Zero', '0.00')])->assertUnprocessable();
        $noScan = $this->quotation('NoScan');
        unset($noScan['scan']);
        $this->encode($pr, [$noScan])->assertUnprocessable();
        $wrongLine = $this->quotation('Wrong');
        $wrongLine['items'][0]['pr_line_id'] = 999999;
        $this->encode($pr, [$wrongLine])->assertUnprocessable();

        $this->assertSame('CANVASSING', $pr->fresh()->status);
        $this->assertSame(0, $pr->rfq->quotations()->count());
    }

    public function test_only_2a_gets_an_rfq_and_only_gsu_handles_it(): void
    {
        $contract = $this->approved('Direct Contracting');
        $this->act($this->endUser, $contract, 'rfq')->assertStatus(409);

        $pr = $this->approved();
        $this->act($this->officer(Role::Gsu), $pr, 'rfq')->assertForbidden();
        $this->act($this->officer(Role::Gsu), $pr, 'rfq/approve')->assertStatus(409);
        $this->act($this->endUser, $pr, 'rfq')->assertOk();
        $this->act($this->endUser, $pr, 'rfq/approve')->assertForbidden();
        $this->act($this->endUser, $pr, 'rfq')->assertStatus(409);
    }
}
