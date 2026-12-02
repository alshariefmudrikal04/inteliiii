<?php

namespace App\Services;

use App\Domain\Money;
use App\Exceptions\RuleViolation;
use App\Models\PublicBiddingUpdate;
use App\Models\PurchaseRequest;
use App\Models\Reconciliation;
use App\Models\User;
use Illuminate\Http\UploadedFile;

/**
 * Phase 2C (post-purchase reconciliation) and Phase 2D (external public bidding).
 * Both end at Completed. Every step goes through WorkflowService, which checks who
 * may act and moves the budget; the amounts are validated in BudgetService.
 */
class CloseoutService
{
    public function __construct(
        private readonly WorkflowService $workflow,
        private readonly BudgetService $budget,
        private readonly FileStore $files,
    ) {}

    /**
     * The Budget Officer enters what was actually spent. The unused part of the
     * reservation goes back to the APP line.
     *
     * @param  list<array{pr_line_id: int|string, amount: string}>  $actuals
     * @param  list<UploadedFile>  $proofs  receipts or other proof, at least one
     */
    public function reconcile(PurchaseRequest $pr, User $user, array $actuals, array $proofs, string $remarks = ''): PurchaseRequest
    {
        if ($proofs === []) {
            throw new RuleViolation('Attach the receipts or other proof of the purchase.');
        }

        $stored = [];

        try {
            foreach ($proofs as $proof) {
                $stored[] = $this->files->put($proof, "prs/{$pr->id}/reconciliation");
            }

            return $this->workflow->apply(
                $pr, 'reconcile', $user, ['remarks' => $remarks, 'actuals' => $actuals],
                function (PurchaseRequest $pr) use ($user, $actuals, $stored) {
                    if (Reconciliation::where('pr_id', $pr->id)->exists()) {
                        throw new RuleViolation('This PR was already reconciled.', 409);
                    }

                    $totals = $this->budget->actualTotals($pr, $actuals);
                    $items = $this->items($pr, $totals);
                    $estimated = array_sum(array_column($items, 'estimatedCentavos'));
                    $actual = array_sum($totals);

                    Reconciliation::create([
                        'pr_id' => $pr->id,
                        'estimated' => Money::decimal($estimated),
                        'actual' => Money::decimal($actual),
                        'savings' => Money::decimal($estimated - $actual),
                        'items' => $this->plain($items),
                        'proof_paths' => $stored,
                        'by_user' => $user->id,
                    ]);
                },
            );
        } catch (\Throwable $e) {
            $this->files->delete(...array_column($stored, 'path'));

            throw $e;
        }
    }

    /** External bidding has produced a winner. Nothing is deducted yet. */
    public function setAwarded(PurchaseRequest $pr, User $user, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'set_awarded', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) use ($user) {
            PublicBiddingUpdate::create([
                'pr_id' => $pr->id,
                'status' => 'AWARDED_EXTERNAL',
                'by_user' => $user->id,
            ]);
        });
    }

    /**
     * The BAC Head Secretariat enters the actual budget used, which is deducted from
     * the APP lines.
     *
     * @param  list<array{pr_line_id: int|string, amount: string}>  $actuals
     */
    public function completeExternal(PurchaseRequest $pr, User $user, array $actuals, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply(
            $pr, 'complete_external', $user, ['remarks' => $remarks, 'actuals' => $actuals],
            function (PurchaseRequest $pr) use ($user, $actuals) {
                $totals = $this->budget->actualTotals($pr, $actuals);

                PublicBiddingUpdate::create([
                    'pr_id' => $pr->id,
                    'status' => 'COMPLETED',
                    'actual_budget_used' => Money::decimal(array_sum($totals)),
                    'items' => $this->plain($this->items($pr, $totals)),
                    'by_user' => $user->id,
                ]);
            },
        );
    }

    /**
     * Estimate and actual for every PR line.
     *
     * @param  array<int, int>  $totals  actual centavos per PR line id
     */
    private function items(PurchaseRequest $pr, array $totals): array
    {
        return $pr->lines()->get()->map(fn ($line) => [
            'pr_line_id' => $line->id,
            'estimated' => $line->amount,
            'estimatedCentavos' => Money::centavos($line->amount),
            'actual' => Money::decimal($totals[$line->id]),
            'savings' => Money::decimal(Money::centavos($line->amount) - $totals[$line->id]),
        ])->all();
    }

    private function plain(array $items): array
    {
        return array_map(fn (array $item) => array_diff_key($item, ['estimatedCentavos' => true]), $items);
    }
}
