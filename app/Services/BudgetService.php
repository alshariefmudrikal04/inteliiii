<?php

namespace App\Services;

use App\Domain\Money;
use App\Exceptions\RuleViolation;
use App\Models\AppLine;
use App\Models\BudgetLedgerEntry;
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

        $held = [];

        foreach (BudgetLedgerEntry::where('pr_id', $pr->id)->whereIn('type', ['RESERVE', 'RESTORE'])->get() as $entry) {
            // RESERVE rows are negative, RESTORE rows positive.
            $held[$entry->app_line_id] = ($held[$entry->app_line_id] ?? 0) - Money::centavos($entry->amount);
        }

        ksort($held);

        foreach ($held as $appLineId => $centavos) {
            if ($centavos > 0) {
                $this->move(AppLine::lockForUpdate()->findOrFail($appLineId), $pr, 'RESTORE', $centavos);
            }
        }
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

    private function check(PurchaseRequest $pr, Collection $appLines): void
    {
        foreach ($pr->lines()->get() as $line) {
            $appLine = $appLines[$line->app_line_id];

            if (Money::centavos($line->amount) > Money::centavos($appLine->remaining)) {
                throw new RuleViolation(
                    "\"{$appLine->description}\" exceeds the APP budget: requested ₱{$line->amount}, remaining ₱{$appLine->remaining}.",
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
