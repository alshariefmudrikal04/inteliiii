<?php

namespace App\Services;

use App\Domain\BidEvaluation as Evaluation;
use App\Domain\Modes;
use App\Domain\Money;
use App\Domain\QuotationPricing;
use App\Exceptions\RuleViolation;
use App\Models\Noa;
use App\Models\Ntp;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequest;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use InvalidArgumentException;

/**
 * Bid award to Notice to Proceed. Every step goes through WorkflowService, which
 * checks who may act and deducts the budget when the PO is issued. The amounts on
 * the NOA and PO are taken from the awarded quotation, never from the request.
 */
class AwardService
{
    public function __construct(
        private readonly WorkflowService $workflow,
        private readonly BudgetService $budget,
        private readonly FileStore $files,
    ) {}

    /** The BAC Chairperson selects the winner. The ranking advises; it does not decide. */
    public function award(PurchaseRequest $pr, User $user, int $quotationId, string $remarks): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'award', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) use ($user, $quotationId) {
            $rfq = $pr->rfq()->first();
            $aoq = $rfq?->aoq()->first() ?? throw new RuleViolation('This PR has no Abstract of Quotation.', 409);
            $quotations = $rfq->quotations()->get();
            $winner = $quotations->firstWhere('id', $quotationId)
                ?? throw new RuleViolation('That quotation is not on this Abstract of Quotation.');

            $results = collect(Evaluation::evaluate(
                $quotations->map(fn ($q) => $q->only(['id', 'price', 'compliant', 'items']))->all(),
                $pr->total,
                $pr->lines()->pluck('amount', 'id')->all(),
            ))->keyBy('id');

            if (! $results[$winner->id]['withinAbc']) {
                throw new RuleViolation('This quotation exceeds the Approved Budget for the Contract and cannot be awarded (RFQ Annex B).');
            }

            // Fail now rather than at PO signing, where the case could not be moved.
            $this->budget->assertAwardWithinCeiling($pr, $winner->items);

            foreach ($quotations as $q) {
                $aoq->evaluations()->create([
                    'supplier_id' => $q->supplier_id,
                    'rank' => $results[$q->id]['rank'],
                    'vs_abc_delta' => $results[$q->id]['delta'],
                    'is_lcrq' => $results[$q->id]['isLcrq'],
                    'selected' => $q->id === $winner->id,
                    'selected_by' => $q->id === $winner->id ? $user->id : null,
                ]);
            }
        });
    }

    /** GSU sends the AOQ, RFQ pages 3-4, APR and PPMP to the BAC Head Secretariat. */
    public function endorseAward(PurchaseRequest $pr, User $user, ?UploadedFile $apr, string $remarks = ''): PurchaseRequest
    {
        return $this->withFile($apr, "prs/{$pr->id}/award", fn (?array $stored) => $this->workflow->apply(
            $pr, 'endorse_award', $user, ['remarks' => $remarks],
            function (PurchaseRequest $pr) use ($user, $stored) {
                $aoq = $pr->rfq()->first()?->aoq()->first() ?? throw new RuleViolation('This PR has no Abstract of Quotation.', 409);
                $aoq->update(['endorsed_at' => now(), 'endorsed_by' => $user->id, 'apr_file' => $stored]);
            },
        ));
    }

    /**
     * Prepare the NOA and send it to the RVP for wet-ink signature.
     *
     * @param  array  $data  letter fields; for Direct Contracting also `supplier` and `items`
     */
    public function generateNoa(PurchaseRequest $pr, User $user, array $data): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'generate_noa', $user, [], function (PurchaseRequest $pr) use ($user, $data) {
            $this->assertUnused(Noa::class, 'noa_no', $data['noa_no'], 'NOA reference number');

            [$supplier, $items, $amount] = Modes::group($pr->mode) === '2B'
                ? $this->directSupplier($pr, $data)
                : $this->awardedSupplier($pr, $data);

            $this->budget->assertAwardWithinCeiling($pr, $items);

            Noa::create([
                'pr_id' => $pr->id,
                'supplier_id' => $supplier->id,
                'noa_no' => $data['noa_no'],
                'amount' => $amount,
                'items' => $items,
                'details' => $data['details'],
                'generated_by' => $user->id,
            ]);
        });
    }

    public function confirmNoaSignature(PurchaseRequest $pr, User $user, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'confirm_noa', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) {
            $this->noa($pr)->update(['rvp_wet_ink_at' => now()]);
        });
    }

    /** The supplier signed the conforme offline: "NOA Confirmed by Supplier", which unlocks the PO. */
    public function confirmSupplier(PurchaseRequest $pr, User $user, string $deliveredOn, ?UploadedFile $copy, string $remarks = ''): PurchaseRequest
    {
        return $this->withFile($copy, "prs/{$pr->id}/award", fn (?array $stored) => $this->workflow->apply(
            $pr, 'confirm_supplier', $user, ['remarks' => $remarks],
            function (PurchaseRequest $pr) use ($deliveredOn, $stored) {
                $this->noa($pr)->update(['delivered_at' => $deliveredOn, 'supplier_confirmed_at' => now(), 'receiving_copy' => $stored]);
            },
        ));
    }

    public function generatePo(PurchaseRequest $pr, User $user, string $poNo, array $details): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'generate_po', $user, [], function (PurchaseRequest $pr) use ($user, $poNo, $details) {
            $noa = $this->noa($pr);
            $this->assertUnused(PurchaseOrder::class, 'po_no', $poNo, 'P.O. number');
            $this->budget->assertAwardWithinCeiling($pr, $noa->items);

            PurchaseOrder::create([
                'pr_id' => $pr->id,
                'po_no' => $poNo,
                'amount' => $noa->amount,
                'items' => $noa->items,
                'details' => $details,
                'generated_by' => $user->id,
            ]);

            // TIN and telephone are first known here; blanks on the supplier record are filled.
            $this->fillBlanks($noa->supplier, ['tin' => $details['tin'] ?? null, 'contact' => $details['tel_no'] ?? null]);
        });
    }

    public function verifyFunds(PurchaseRequest $pr, User $user, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'verify_funds', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) {
            $order = $this->order($pr);
            $this->budget->assertAwardWithinCeiling($pr, $order->items);
            $order->update(['budget_officer_confirmed_at' => now()]);
        });
    }

    public function logFmsSignoff(PurchaseRequest $pr, User $user, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'log_fms', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) use ($user) {
            $this->order($pr)->update(['fms_head_logged_at' => now(), 'fms_logged_by' => $user->id]);
        });
    }

    /** PO Issued. The workflow's DEDUCT effect takes the PO amount off the budget in the same transaction. */
    public function confirmPoSignature(PurchaseRequest $pr, User $user, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'confirm_po', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) {
            $order = $this->order($pr);

            if (! $order->budget_officer_confirmed_at || ! $order->fms_head_logged_at) {
                throw new RuleViolation('Fund verification and the FMS Head sign-off must be recorded first.', 409);
            }

            $order->update(['rvp_confirmed_at' => now(), 'issued_at' => now()]);
        });
    }

    public function generateNtp(PurchaseRequest $pr, User $user, string $ntpNo, array $details): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'generate_ntp', $user, [], function (PurchaseRequest $pr) use ($user, $ntpNo, $details) {
            $order = $this->order($pr);
            $this->assertUnused(Ntp::class, 'ntp_no', $ntpNo, 'NTP reference number');

            Ntp::create(['po_id' => $order->id, 'ntp_no' => $ntpNo, 'details' => $details, 'generated_by' => $user->id]);
        });
    }

    public function confirmNtpSignature(PurchaseRequest $pr, User $user, string $remarks = ''): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'confirm_ntp', $user, ['remarks' => $remarks], function (PurchaseRequest $pr) {
            $ntp = $this->order($pr)->ntp()->first() ?? throw new RuleViolation('This PR has no Notice to Proceed.', 409);
            $ntp->update(['rvp_confirmed_at' => now()]);
        });
    }

    /** @return array{0: Supplier, 1: array, 2: string} */
    private function awardedSupplier(PurchaseRequest $pr, array $data): array
    {
        $aoq = $pr->rfq()->first()?->aoq()->first();
        $selected = $aoq?->evaluations()->where('selected', true)->first()
            ?? throw new RuleViolation('No winning bidder has been selected for this PR.', 409);
        $quotation = $pr->rfq->quotations()->where('supplier_id', $selected->supplier_id)->firstOrFail();
        $supplier = $quotation->supplier;
        $this->fillBlanks($supplier, ['address' => $data['details']['address'] ?? null]);

        return [$supplier, $quotation->items, $quotation->price];
    }

    /**
     * Direct Contracting has no canvass, so the BAC Head Secretariat names the single
     * supplier and its unit prices. The total is computed here.
     *
     * @return array{0: Supplier, 1: array, 2: string}
     */
    private function directSupplier(PurchaseRequest $pr, array $data): array
    {
        $name = trim((string) ($data['supplier']['name'] ?? ''));

        if ($name === '' || empty($data['items'])) {
            throw new RuleViolation('Direct Contracting needs the supplier name and a unit price for every item.');
        }

        try {
            [$items, $total] = QuotationPricing::price(
                $pr->lines()->get()->map(fn ($l) => ['id' => $l->id, 'quantity' => (string) $l->quantity])->all(),
                $data['items'],
            );
        } catch (InvalidArgumentException $e) {
            throw new RuleViolation($e->getMessage());
        }

        $supplier = Supplier::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->first()
            ?? Supplier::create(['name' => $name]);
        $this->fillBlanks($supplier, ['address' => $data['details']['address'] ?? null]);

        return [$supplier, $items, Money::decimal(Money::centavos($total))];
    }

    /** Fill blank supplier details only; never overwrite what is on record. */
    private function fillBlanks(Supplier $supplier, array $details): void
    {
        foreach ($details as $key => $value) {
            if (blank($supplier->{$key}) && trim((string) $value) !== '') {
                $supplier->{$key} = trim((string) $value);
            }
        }

        $supplier->save();
    }

    private function assertUnused(string $model, string $column, string $value, string $label): void
    {
        if ($model::where($column, $value)->exists()) {
            throw new RuleViolation("The {$label} \"{$value}\" is already used.");
        }
    }

    private function noa(PurchaseRequest $pr): Noa
    {
        return $pr->noa()->first() ?? throw new RuleViolation('This PR has no Notice of Award.', 409);
    }

    private function order(PurchaseRequest $pr): PurchaseOrder
    {
        return $pr->purchaseOrder()->first() ?? throw new RuleViolation('This PR has no Purchase Order.', 409);
    }

    /** Stores an optional upload and removes it again when the step fails. */
    private function withFile(?UploadedFile $file, string $folder, callable $work): PurchaseRequest
    {
        $stored = $file ? $this->files->put($file, $folder) : null;

        try {
            return $work($stored);
        } catch (\Throwable $e) {
            $this->files->delete($stored['path'] ?? null);

            throw $e;
        }
    }
}
