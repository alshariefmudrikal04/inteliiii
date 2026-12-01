<?php

namespace App\Services;

use App\Domain\QuotationPricing;
use App\Exceptions\RuleViolation;
use App\Models\Aoq;
use App\Models\PurchaseRequest;
use App\Models\Rfq;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use InvalidArgumentException;

/** Phase 2A from RFQ creation to the Abstract of Quotation. */
class RfqService
{
    public function __construct(
        private readonly WorkflowService $workflow,
        private readonly FileStore $files,
    ) {}

    /** @param list<UploadedFile> $extraFiles */
    public function createAndEndorse(PurchaseRequest $pr, User $user, array $extraFiles, array $details = []): PurchaseRequest
    {
        return $this->withFiles(function (array &$stored) use ($pr, $user, $extraFiles, $details) {
            return $this->workflow->apply($pr, 'endorse_rfq', $user, [], function (PurchaseRequest $pr) use ($extraFiles, $details, &$stored) {
                $extras = [];

                foreach ($extraFiles as $file) {
                    $extras[] = $stored[] = $this->files->put($file, "prs/{$pr->id}/rfq");
                }

                Rfq::create(['pr_id' => $pr->id, 'status' => 'ENDORSED', 'endorsed_at' => now(), 'extra_files' => $extras, 'details' => $details]);
            });
        });
    }

    public function approve(PurchaseRequest $pr, User $user, ?string $canvasser = null): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'approve_rfq', $user, [], function (PurchaseRequest $pr) use ($canvasser) {
            $rfq = $this->rfq($pr);
            $rfq->update([
                'status' => 'APPROVED',
                'approved_at' => now(),
                // End of the third calendar day after approval.
                'canvass_deadline' => now()->addDays(config('procurement.canvass_days'))->endOfDay(),
                'details' => array_merge($rfq->details ?? [], $canvasser ? ['canvasser' => $canvasser] : []),
            ]);
        });
    }

    /**
     * The quoted total is computed here from the unit price of every PR line.
     *
     * @param list<array{supplier_name: string, items: list<array{pr_line_id: mixed, unit_price: mixed}>, supplier?: array, compliant: bool, scan: UploadedFile}> $quotations
     */
    public function encodeQuotations(PurchaseRequest $pr, User $user, array $quotations): PurchaseRequest
    {
        $names = array_map(fn ($q) => mb_strtolower(trim($q['supplier_name'])), $quotations);

        if (count($quotations) > 3) {
            throw new RuleViolation('At most three quotations can be encoded.');
        }

        if (count(array_unique($names)) !== count($names)) {
            throw new RuleViolation('Each quotation must come from a different supplier.');
        }

        return $this->withFiles(function (array &$stored) use ($pr, $user, $quotations) {
            return $this->workflow->apply($pr, 'encode_quotations', $user, [], function (PurchaseRequest $pr) use ($quotations, &$stored) {
                $rfq = $this->rfq($pr);
                $lines = $pr->lines()->get();

                foreach ($quotations as $quotation) {
                    try {
                        [$items, $total] = QuotationPricing::price(
                            $lines->map(fn ($l) => ['id' => $l->id, 'quantity' => (string) $l->quantity])->all(),
                            $quotation['items'],
                        );
                    } catch (InvalidArgumentException $e) {
                        throw new RuleViolation($e->getMessage());
                    }

                    $scan = $stored[] = $this->files->put($quotation['scan'], "prs/{$pr->id}/quotations");
                    $name = trim($quotation['supplier_name']);
                    $supplier = Supplier::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->first()
                        ?? Supplier::create(['name' => $name]);

                    // Fill blank supplier details only; never overwrite what is on record.
                    $details = array_filter($quotation['supplier'] ?? [], fn ($v) => trim((string) $v) !== '');
                    $supplier->fill(array_filter($details, fn ($key) => blank($supplier->{$key}), ARRAY_FILTER_USE_KEY))->save();

                    $rfq->quotations()->create([
                        'supplier_id' => $supplier->id,
                        'price' => $total,
                        'items' => $items,
                        'details' => $quotation['details'] ?? [],
                        'compliant' => $quotation['compliant'],
                        'scan_path' => $scan['path'],
                        'scan_name' => $scan['original_name'],
                        'scan_mime' => $scan['mime'],
                    ]);
                }

                $rfq->update(['status' => 'ENCODED']);
            });
        });
    }

    /** No quotation came back: Failed Bidding and a No-Price AOQ. The workflow ends. */
    public function declareFailed(PurchaseRequest $pr, User $user): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'declare_failed', $user, [], function (PurchaseRequest $pr) use ($user) {
            $rfq = $this->rfq($pr);

            if ($rfq->quotations()->exists()) {
                throw new RuleViolation('Quotations were received, so this is not a failed bidding. Proceed to Bid Opening.');
            }

            Aoq::create(['rfq_id' => $rfq->id, 'kind' => 'NO_PRICE', 'generated_by' => $user->id]);
            $rfq->update(['status' => 'FAILED']);
        });
    }

    public function openBids(PurchaseRequest $pr, User $user): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'open_bids', $user, [], function (PurchaseRequest $pr) {
            $rfq = $this->rfq($pr);

            if (! $rfq->quotations()->exists()) {
                throw new RuleViolation('No quotation was received. Declare Failed Bidding instead.');
            }

            $rfq->update(['status' => 'BID_OPENING']);
        });
    }

    public function generateAoq(PurchaseRequest $pr, User $user, array $details = []): PurchaseRequest
    {
        return $this->workflow->apply($pr, 'generate_aoq', $user, [], function (PurchaseRequest $pr) use ($user, $details) {
            $rfq = $this->rfq($pr);
            Aoq::create(['rfq_id' => $rfq->id, 'kind' => 'STANDARD', 'generated_by' => $user->id, 'details' => $details]);
            $rfq->update(['status' => 'AOQ_GENERATED']);
        });
    }

    private function rfq(PurchaseRequest $pr): Rfq
    {
        return $pr->rfq()->first() ?? throw new RuleViolation('This PR has no RFQ.', 409);
    }

    /** Removes files already written when the transaction fails. */
    private function withFiles(callable $work): PurchaseRequest
    {
        $stored = [];

        try {
            return $work($stored);
        } catch (\Throwable $e) {
            $this->files->delete(...array_column($stored, 'path'));

            throw $e;
        }
    }
}
