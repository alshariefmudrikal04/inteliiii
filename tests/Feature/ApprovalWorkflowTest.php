<?php

namespace Tests\Feature;

use App\Domain\Money;
use App\Enums\Role;
use App\Models\AuditLog;
use App\Models\BudgetLedgerEntry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class ApprovalWorkflowTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    public function test_threshold_routing(): void
    {
        $cases = [
            ['199999.99', 'PENDING_ADMIN_REC', Role::AdminOfficer, 'PENDING_FINAL_DIVCHIEF'],
            ['200000.00', 'PENDING_DIVCHIEF_REC', Role::DivisionChief, 'PENDING_FINAL_RVP'],
        ];

        foreach ($cases as [$cost, $first, $recommender, $final]) {
            $pr = $this->draft($cost);
            $this->attachAll($pr);
            $this->act($this->endUser, $pr, 'submit')->assertJsonPath('data.status', $first);
            $this->act($this->officer($recommender), $pr, 'endorse')->assertJsonPath('data.status', 'PENDING_BUDGET');
            $this->act($this->officer(Role::BudgetOfficer), $pr, 'encode-budget', ['expense_code' => 'X'])
                ->assertJsonPath('data.status', $final);
        }
    }

    public static function branches(): array
    {
        return [
            ['Small Value Procurement', 'APPROVED_FOR_RFQ', false],
            ['Lease of Real Property and Venue', 'APPROVED_FOR_RFQ', false],
            ['Direct Contracting', 'NOA_PENDING_GENERATE', false],
            ['Direct Acquisition (Reimbursement)', 'APPROVED_PENDING_RECON', true],
            ['Direct Retail Purchase', 'APPROVED_PENDING_RECON', true],
            ['Agency-to-Agency', 'APPROVED_PENDING_RECON', true],
            ['Public Bidding', 'ONGOING_PUBLIC_BIDDING', false],
        ];
    }

    #[DataProvider('branches')]
    public function test_final_approval_branches_by_mode(string $mode, string $status, bool $reserves): void
    {
        foreach (['1500.00', '250000.00'] as $cost) {
            $line = $this->appLine('900000.00', $mode);
            $pr = $this->toFinalApproval($cost, $mode, $line);

            $this->act($this->finalApprover($pr), $pr, 'approve')->assertOk()->assertJsonPath('data.status', $status);

            $expected = $reserves ? Money::decimal(Money::centavos('900000.00') - Money::centavos($cost)) : '900000.00';
            $this->assertSame($expected, $line->fresh()->remaining);
            $this->assertSame($reserves ? 1 : 0, BudgetLedgerEntry::where('pr_id', $pr->id)->where('type', 'RESERVE')->count());
        }
    }

    public function test_nobody_acts_out_of_role_or_out_of_turn(): void
    {
        $pr = $this->draft();
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk(); // waiting for Admin Officer III

        foreach (Role::cases() as $role) {
            $user = $role === Role::EndUser ? $this->endUser : $this->officer($role);

            foreach (['endorse', 'approve', 'encode-budget', 'return'] as $path) {
                if ($role === Role::AdminOfficer && in_array($path, ['endorse', 'return'], true)) {
                    continue;
                }

                $status = $this->act($user, $pr, $path, ['remarks' => 'x', 'expense_code' => 'x'])->status();
                $this->assertContains($status, [403, 409], "{$role->value} {$path}");
            }
        }

        $this->assertSame('PENDING_ADMIN_REC', $pr->fresh()->status);
    }

    public function test_return_needs_remarks_and_allows_resubmission(): void
    {
        $pr = $this->toFinalApproval();
        $chief = $this->finalApprover($pr);

        $this->act($chief, $pr, 'return', ['remarks' => '   '])->assertUnprocessable();
        $this->act($chief, $pr, 'return', ['remarks' => 'Wrong quantity'])
            ->assertOk()
            ->assertJsonPath('data.status', 'RETURNED')
            ->assertJsonPath('data.currentStepRole', 'END_USER');

        $this->assertSame('REJECTED', $pr->approvals()->get()->last()->decision);
        $number = $pr->fresh()->pr_no;
        $this->act($this->endUser, $pr, 'submit')->assertOk()->assertJsonPath('data.prNo', $number);
    }

    public function test_budget_officer_cannot_code_a_pr_above_the_remaining_budget(): void
    {
        $line = $this->appLine('1000.00');
        $pr = $this->draft('800.00', line: $line);
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'endorse')->assertOk();
        $line->update(['remaining' => '799.99']);

        $this->act($this->officer(Role::BudgetOfficer), $pr, 'encode-budget', ['expense_code' => 'X'])->assertUnprocessable();
        $this->assertSame('PENDING_BUDGET', $pr->fresh()->status);
        $this->assertSame(0, $pr->expenseCoding()->count());
    }

    public function test_second_reservation_cannot_overdraw_and_changes_nothing(): void
    {
        $line = $this->appLine('1000.00', 'Agency-to-Agency');
        $first = $this->toFinalApproval('700.00', 'Agency-to-Agency', $line);
        $second = $this->toFinalApproval('700.00', 'Agency-to-Agency', $line);

        $this->act($this->finalApprover($first), $first, 'approve')->assertOk();
        $this->act($this->finalApprover($second), $second, 'approve')->assertUnprocessable();

        $this->assertSame('300.00', $line->fresh()->remaining);
        $this->assertSame('PENDING_FINAL_DIVCHIEF', $second->fresh()->status);
        $this->assertSame(1, BudgetLedgerEntry::count());
    }

    public function test_every_step_is_audited_and_the_ledger_is_append_only(): void
    {
        $line = $this->appLine('1000.00', 'Agency-to-Agency');
        $pr = $this->toFinalApproval('100.00', 'Agency-to-Agency', $line);
        $this->act($this->finalApprover($pr), $pr, 'approve')->assertOk();

        $this->assertSame(
            ['DRAFT', 'PENDING_ADMIN_REC', 'PENDING_BUDGET', 'PENDING_FINAL_DIVCHIEF', 'APPROVED_PENDING_RECON'],
            AuditLog::where('entity_type', 'purchase_request')->where('entity_id', $pr->id)->orderBy('id')->get()
                ->pluck('to_status')->unique()->values()->all(),
        );

        $this->expectException(LogicException::class);
        BudgetLedgerEntry::first()->update(['amount' => '0.00']);
    }
}
