<?php

namespace App\Services;

use App\Domain\Money;
use App\Exceptions\RuleViolation;
use App\Models\AppLine;
use App\Models\BudgetLedgerEntry;
use App\Models\Reconciliation;
use App\Models\PurchaseRequest;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Every balance change goes through here: the app line is locked, the new
 * balance is written and a ledger row records it.
 */
class BudgetService
{
    /** APP ceiling check. Changes nothing. */
    public function assertWithinCeiling(PurchaseRequest $pr): void
    {
        $this->check($pr, $this->lockedLines($pr));
    }

    /**
     * The same ceiling check for awarded prices, which differ from the PR estimates.
     *
     * @param  list<array{pr_line_id: int, total: string}>  $items
     */
    public function assertAwardWithinCeiling(PurchaseRequest $pr, array $items): void
    {
        $this->check($pr, $this->lockedLines($pr), $this->totals($items));
    }

    /** PO Issued: deduct the awarded PO amount from each APP line. Happens once per PR. */
    public function deduct(PurchaseRequest $pr): void
    {
        $this->requireTransaction();

        $order = $pr->purchaseOrder()->first() ?? throw new RuleViolation('This PR has no Purchase Order.', 409);

        if (BudgetLedgerEntry::where('pr_id', $pr->id)->where('type', 'DEDUCT')->exists()) {
            throw new RuleViolation('The budget for this PO was already deducted.', 409);
        }

        $totals = $this->totals($order->items);

        if (array_sum($totals) !== Money::centavos($order->amount)) {
            throw new RuleViolation('The PO items do not add up to the PO amount.');
        }

        $appLines = $this->lockedLines($pr);
        $this->check($pr, $appLines, $totals);

        foreach ($pr->lines()->get() as $line) {
            $this->move($appLines[$line->app_line_id], $pr, 'DEDUCT', -$totals[$line->id]);
        }
    }

    /**
     * Validates the actual amounts reported for each PR line and returns them in centavos.
     * Every line needs one amount above zero and no higher than its approved amount.
     *
     * @param  list<array{pr_line_id: int|string, amount: string}>  $actuals
     * @return array<int, int> centavos per PR line id
     */
    public function actualTotals(PurchaseRequest $pr, array $actuals): array
    {
        $totals = [];

        foreach ($actuals as $actual) {
            $id = (int) $actual['pr_line_id'];

            if (isset($totals[$id])) {
                throw new RuleViolation('Each item can have only one actual amount.');
            }

            try {
                $totals[$id] = Money::centavos((string) $actual['amount']);
            } catch (\InvalidArgumentException) {
                throw new RuleViolation('Enter the actual amounts in pesos, for example 1250.50.');
            }
        }

        $lines = $pr->lines()->get();

        if (array_diff_key($totals, $lines->keyBy('id')->all()) !== []) {
            throw new RuleViolation('An actual amount refers to an item that is not on this PR.');
        }

        foreach ($lines as $line) {
            if (! isset($totals[$line->id])) {
                throw new RuleViolation('Enter the actual amount for every item.');
            }

            $label = $line->description ?: $line->appLine?->project_title;

            if ($totals[$line->id] <= 0) {
                throw new RuleViolation("The actual amount for \"{$label}\" must be more than zero.");
            }

            if ($totals[$line->id] > Money::centavos($line->amount)) {
                throw new RuleViolation("The actual amount for \"{$label}\" is more than its approved amount of ₱{$line->amount}.");
            }
        }

        return $totals;
    }

    /**
     * Phase 2C: the estimate was reserved at approval. Give back what was not spent.
     *
     * @param  list<array{pr_line_id: int|string, amount: string}>  $actuals
     */
    public function reconcile(PurchaseRequest $pr, array $actuals): void
    {
        $this->requireTransaction();

        $totals = $this->actualTotals($pr, $actuals);
        $savings = [];

        foreach ($pr->lines()->get() as $line) {
            $savings[$line->app_line_id] = ($savings[$line->app_line_id] ?? 0) + Money::centavos($line->amount) - $totals[$line->id];
        }

        $held = $this->held($pr);
        ksort($savings);

        foreach ($savings as $appLineId => $centavos) {
            if ($centavos > ($held[$appLineId] ?? 0)) {
                throw new RuleViolation('The reservation for this PR was not found, so it cannot be reconciled.', 409);
            }
        }

        foreach ($savings as $appLineId => $centavos) {
            if ($centavos > 0) {
                $this->move(AppLine::lockForUpdate()->findOrFail($appLineId), $pr, 'RESTORE', $centavos);
            }
        }
    }

    /**
     * Phase 2D: deduct the actual budget used, entered by the BAC Head Secretariat. Once per PR.
     *
     * @param  list<array{pr_line_id: int|string, amount: string}>  $actuals
     */
    public function deductActual(PurchaseRequest $pr, array $actuals): void
    {
        $this->requireTransaction();

        $totals = $this->actualTotals($pr, $actuals);

        if (BudgetLedgerEntry::where('pr_id', $pr->id)->where('type', 'DEDUCT')->exists()) {
            throw new RuleViolation('The budget for this PR was already deducted.', 409);
        }

        $appLines = $this->lockedLines($pr);
        $this->check($pr, $appLines, $totals);

        foreach ($pr->lines()->get() as $line) {
            $this->move($appLines[$line->app_line_id], $pr, 'DEDUCT', -$totals[$line->id]);
        }
    }

    /** Phase 2C: temporarily deduct the estimate on final approval. */
    public function reserve(PurchaseRequest $pr): void
    {
        $this->requireTransaction();
        $appLines = $this->lockedLines($pr);
        $this->check($pr, $appLines);

        foreach ($pr->lines()->get() as $line) {
            $this->move($appLines[$line->app_line_id], $pr, 'RESERVE', -Money::centavos($line->amount));
        }
    }

    /** Give back whatever is still reserved for this PR. Safe to call when nothing is. */
    public function restore(PurchaseRequest $pr): void
    {
        $this->requireTransaction();

        // A reconciled PR has spent what it did not get back.
        if (Reconciliation::where('pr_id', $pr->id)->exists()) {
            return;
        }

        $held = $this->held($pr);
        ksort($held);

        foreach ($held as $appLineId => $centavos) {
            if ($centavos > 0) {
                $this->move(AppLine::lockForUpdate()->findOrFail($appLineId), $pr, 'RESTORE', $centavos);
            }
        }
    }

    /** @return array<int, int> centavos still reserved for the PR, per APP line */
    private function held(PurchaseRequest $pr): array
    {
        $held = [];

        foreach (BudgetLedgerEntry::where('pr_id', $pr->id)->whereIn('type', ['RESERVE', 'RESTORE'])->get() as $entry) {
            // RESERVE rows are negative, RESTORE rows positive.
            $held[$entry->app_line_id] = ($held[$entry->app_line_id] ?? 0) - Money::centavos($entry->amount);
        }

        return $held;
    }

    private function move(AppLine $appLine, PurchaseRequest $pr, string $type, int $delta): void
    {
        $balance = Money::centavos($appLine->remaining) + $delta;

        if ($balance < 0) {
            throw new RuleViolation("Not enough budget left on \"{$appLine->description}\".");
        }

        $appLine->remaining = Money::decimal($balance);
        $appLine->save();

        BudgetLedgerEntry::create([
            'app_line_id' => $appLine->id,
            'department_id' => $appLine->department_id,
            'pr_id' => $pr->id,
            'type' => $type,
            'amount' => Money::decimal($delta),
            'balance_after' => Money::decimal($balance),
            'ref' => $pr->pr_no,
            'at' => now(),
        ]);
    }

    /** Locked in id order so two approvals cannot deadlock each other. */
    private function lockedLines(PurchaseRequest $pr): Collection
    {
        return AppLine::whereIn('id', $pr->lines()->pluck('app_line_id'))
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');
    }

    /** @return array<int, int> centavos per PR line id */
    private function totals(array $items): array
    {
        $totals = [];

        foreach ($items as $item) {
            $totals[(int) $item['pr_line_id']] = Money::centavos($item['total']);
        }

        return $totals;
    }

    /** @param ?array<int, int> $totals centavos per PR line id; the PR estimates when null */
    private function check(PurchaseRequest $pr, Collection $appLines, ?array $totals = null): void
    {
        foreach ($pr->lines()->get() as $line) {
            $appLine = $appLines[$line->app_line_id];

            if ($totals !== null && ! isset($totals[$line->id])) {
                throw new RuleViolation('Every PR line needs an awarded price.');
            }

            $needed = $totals[$line->id] ?? Money::centavos($line->amount);

            if ($needed > Money::centavos($appLine->remaining)) {
                $asked = Money::decimal($needed);

                throw new RuleViolation(
                    "\"{$appLine->description}\" exceeds the APP budget: requested ₱{$asked}, remaining ₱{$appLine->remaining}.",
                );
            }
        }
    }

    private function requireTransaction(): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Budget changes must run inside a transaction.');
        }
    }
}
