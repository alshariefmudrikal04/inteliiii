<?php

namespace App\Http\Resources;

use App\Domain\AmountInWords;
use App\Domain\BidEvaluation;
use App\Domain\Modes;
use App\Domain\Workflow\Statuses;
use App\Domain\Workflow\Transitions;
use App\Models\PrAttachment;
use App\Models\WorkflowTransition;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\PurchaseRequest */
class PurchaseRequestResource extends JsonResource
{
    public const RELATIONS = [
        'department', 'creator', 'lines.appLine', 'attachments', 'approvals.actor',
        'expenseCoding', 'rfq.quotations.supplier', 'rfq.aoq.generator', 'rfq.aoq.evaluations',
        'noa.supplier', 'purchaseOrder.ntp', 'purchaseOrder.fmsLogger',
        'reconciliation.user', 'biddingUpdates.user',
    ];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'prNo' => $this->pr_no,
            'department' => $this->department->only(['id', 'name', 'slug']),
            'createdBy' => $this->creator?->name,
            'mode' => $this->mode,
            'modeGroup' => Modes::group($this->mode),
            'total' => $this->total,
            'status' => $this->status,
            'statusLabel' => Statuses::label($this->status),
            'route' => $this->route,
            'cobTrust' => $this->cob_trust,
            'currentStepRole' => $this->current_step_role,
            'division' => $this->division,
            'purpose' => $this->purpose,
            'notes' => $this->notes,
            'createdAt' => $this->created_at?->toIso8601String(),
            'submittedAt' => $this->submitted_at?->toIso8601String(),
            'approvedAt' => $this->approved_at?->toIso8601String(),
            'actions' => $this->actionsFor($request),
            'timeline' => $this->timeline($request),
            'lines' => $this->lines->map(fn ($line) => [
                'id' => $line->id,
                'appLineId' => $line->app_line_id,
                'unit' => $line->unit,
                'quantity' => $line->quantity,
                'unitCost' => $line->unit_cost,
                'description' => $line->description,
                'projectTitle' => $line->appLine?->project_title,
                'amount' => $line->amount,
                'appRemaining' => $line->appLine?->remaining,
            ])->values(),
            'attachments' => $this->attachments->sortBy(fn ($a) => array_search($a->type, PrAttachment::TYPES, true))->map(fn ($a) => [
                'type' => $a->type,
                'name' => $a->original_name,
                'mime' => $a->mime,
                'size' => $a->size,
                'url' => "api/purchase-requests/{$this->id}/attachments/{$a->type}?v={$a->updated_at?->timestamp}",
            ])->values(),
            'approvals' => $this->approvals->map(fn ($a) => [
                'step' => $a->step,
                'stepLabel' => Statuses::label($a->step),
                'decision' => $a->decision,
                'remarks' => $a->remarks,
                'actor' => $a->actor?->name,
                'actorRole' => $a->actor?->role_id?->label(),
                'at' => $a->at?->toIso8601String(),
            ])->values(),
            'expenseCoding' => $this->expenseCoding ? [
                'expenseCode' => $this->expenseCoding->expense_code,
                'chargeTo' => $this->expenseCoding->charge_to,
                'budgetLimit' => $this->expenseCoding->budget_limit,
            ] : null,
            'rfq' => $this->rfqData($request),
            'award' => $this->awardData(),
            'closeout' => $this->closeoutData(),
        ];
    }

    /** Phase 2C reconciliation or Phase 2D external bidding. Null for the other modes. */
    private function closeoutData(): ?array
    {
        $group = Modes::group($this->mode);
        $items = fn (?array $rows) => collect($rows ?? [])->map(function (array $row) {
            $line = $this->lines->firstWhere('id', $row['pr_line_id']);

            return [
                'prLineId' => $row['pr_line_id'],
                'description' => $line?->description,
                'estimated' => $row['estimated'],
                'actual' => $row['actual'],
                'savings' => $row['savings'] ?? null,
            ];
        })->values();

        if ($group === '2C') {
            $r = $this->reconciliation;

            return ['kind' => 'RECONCILIATION', 'reconciliation' => $r ? [
                'estimated' => $r->estimated,
                'actual' => $r->actual,
                'savings' => $r->savings,
                'items' => $items($r->items),
                'proofs' => collect($r->proof_paths ?? [])->map(fn ($p, $i) => [
                    'name' => $p['original_name'],
                    'mime' => $p['mime'],
                    'url' => "api/purchase-requests/{$this->id}/reconciliation/proofs/{$i}",
                ])->values(),
                'by' => $r->user?->name,
                'at' => $r->created_at?->toIso8601String(),
            ] : null];
        }

        if ($group === '2D') {
            $updates = $this->biddingUpdates->map(fn ($u) => [
                'status' => $u->status,
                'statusLabel' => Statuses::label($u->status),
                'actualBudgetUsed' => $u->actual_budget_used,
                'items' => $items($u->items),
                'by' => $u->user?->name,
                'at' => $u->created_at?->toIso8601String(),
            ])->values();

            return ['kind' => 'PUBLIC_BIDDING', 'updates' => $updates, 'actualBudgetUsed' => $updates->last(fn ($u) => $u['actualBudgetUsed'] !== null)['actualBudgetUsed'] ?? null];
        }

        return null;
    }

    /** Ranking, winner, NOA, PO and NTP. Null until there is something to show. */
    private function awardData(): ?array
    {
        $aoq = $this->rfq?->aoq;
        $noa = $this->noa;
        $order = $this->purchaseOrder;
        $standard = $aoq?->kind === 'STANDARD';

        if (! $standard && ! $noa) {
            return null;
        }

        $quotations = $standard ? $this->rfq->quotations : collect();
        $winner = $standard ? $aoq->evaluations->firstWhere('selected', true) : null;
        $file = fn (?array $f, string $path) => $f ? [
            'name' => $f['original_name'],
            'mime' => $f['mime'],
            'url' => "api/purchase-requests/{$this->id}/{$path}",
        ] : null;

        return [
            'evaluation' => $standard ? BidEvaluation::evaluate(
                $quotations->map(fn ($q) => $q->only(['id', 'price', 'compliant', 'items']))->values()->all(),
                $this->total,
                $this->lines->pluck('amount', 'id')->all(),
            ) : null,
            'selectedQuotationId' => $winner ? $quotations->firstWhere('supplier_id', $winner->supplier_id)?->id : null,
            'endorsedAt' => $aoq?->endorsed_at?->toIso8601String(),
            'apr' => $file($aoq?->apr_file, 'award/apr'),
            'noa' => $noa ? [
                'noaNo' => $noa->noa_no,
                'supplier' => $noa->supplier->only(['name', 'address', 'tin', 'contact']),
                'amount' => $noa->amount,
                'amountWords' => AmountInWords::pesos($noa->amount),
                'items' => $this->pricedItems($noa->items),
                'details' => (object) $noa->details,
                'preparedAt' => $noa->created_at?->toIso8601String(),
                'signedAt' => $noa->rvp_wet_ink_at?->toIso8601String(),
                'deliveredOn' => $noa->delivered_at?->format('Y-m-d'),
                'confirmedAt' => $noa->supplier_confirmed_at?->toIso8601String(),
                'receivingCopy' => $file($noa->receiving_copy, 'noa/receiving-copy'),
            ] : null,
            'po' => $order ? [
                'poNo' => $order->po_no,
                'amount' => $order->amount,
                'amountWords' => AmountInWords::pesos($order->amount),
                'items' => $this->pricedItems($order->items),
                'details' => (object) $order->details,
                'preparedAt' => $order->created_at?->toIso8601String(),
                'fundsVerifiedAt' => $order->budget_officer_confirmed_at?->toIso8601String(),
                'fmsLoggedAt' => $order->fms_head_logged_at?->toIso8601String(),
                'fmsLoggedBy' => $order->fmsLogger?->name,
                'issuedAt' => $order->issued_at?->toIso8601String(),
            ] : null,
            'ntp' => $order?->ntp ? [
                'ntpNo' => $order->ntp->ntp_no,
                'details' => (object) $order->ntp->details,
                'preparedAt' => $order->ntp->created_at?->toIso8601String(),
                'signedAt' => $order->ntp->rvp_confirmed_at?->toIso8601String(),
            ] : null,
        ];
    }

    /** NOA and PO items with the unit, quantity and description of their PR line. */
    private function pricedItems(array $items): array
    {
        $lines = $this->lines->keyBy('id');

        return array_map(function (array $item) use ($lines) {
            $line = $lines->get($item['pr_line_id']);

            return [
                'prLineId' => $item['pr_line_id'],
                'unit' => $line?->unit,
                'quantity' => $line?->quantity,
                'description' => $line?->description ?: $line?->appLine?->project_title,
                'unitPrice' => $item['unit_price'],
                'total' => $item['total'],
            ];
        }, $items);
    }

    /** What the signed-in user may do right now. The server checks again on each action. */
    private function actionsFor(Request $request): array
    {
        $user = $request->user();

        if (! $user?->role_id || ! $user->canSeeDepartment($this->department_id)) {
            return [];
        }

        $rows = $this->transitions($request);
        $group = Modes::group($this->mode);
        $route = $this->route ?? Transitions::route($this->total);
        $actions = [];

        foreach (array_unique(array_column($rows, 'action')) as $action) {
            if (Transitions::resolve($rows, $this->status, $user->role_id->value, $action, $group, $route)['row']) {
                $actions[] = $action;
            }
        }

        return $actions;
    }

    private function transitions(Request $request): array
    {
        if (! $request->attributes->has('transitions')) {
            $request->attributes->set('transitions', WorkflowTransition::orderBy('id')->get()->toArray());
        }

        return $request->attributes->get('transitions');
    }

    /** The expected steps for this PR's mode and amount, marked against its current status. */
    private function timeline(Request $request): array
    {
        $path = Transitions::path(
            $this->transitions($request),
            Modes::group($this->mode),
            $this->route ?? Transitions::route($this->total),
            $this->status === 'FAILED_BIDDING',
        );
        // A returned PR is back at the first step.
        $current = $this->status === 'RETURNED' ? 'DRAFT' : $this->status;
        $at = array_search($current, array_column($path, 'status'), true);
        // Completed is the end of the road: every step is done, none is current.
        $finished = $this->status === 'COMPLETED';

        return array_map(fn (array $step, int $i) => [
            'status' => $step['status'],
            'label' => Statuses::label($step['status']),
            'role' => Statuses::stepRole($step['status']),
            'state' => $finished ? 'done' : ($at === false || $i > $at ? 'pending' : ($i < $at ? 'done' : 'current')),
        ], $path, array_keys($path));
    }

    private function rfqData(Request $request): ?array
    {
        $rfq = $this->rfq;

        if (! $rfq) {
            return null;
        }

        // Prices stay with GSU until the Abstract of Quotation exists.
        $showQuotations = $rfq->aoq !== null || $request->user()?->role_id?->value === 'GSU';
        $open = in_array($this->status, ['CANVASSING', 'THREE_DAY_CHECK'], true);

        return [
            'endorsedAt' => $rfq->endorsed_at?->toIso8601String(),
            'approvedAt' => $rfq->approved_at?->toIso8601String(),
            'details' => (object) ($rfq->details ?? []),
            'canvassDeadline' => $rfq->canvass_deadline?->toIso8601String(),
            'deadlinePassed' => $open && $rfq->canvass_deadline !== null && now()->greaterThan($rfq->canvass_deadline),
            'extraFiles' => collect($rfq->extra_files ?? [])->values()->map(fn ($file, $i) => [
                'name' => $file['original_name'],
                'mime' => $file['mime'],
                'url' => "api/purchase-requests/{$this->id}/rfq/files/{$i}",
            ]),
            'quotationCount' => $rfq->quotations->count(),
            'quotations' => $showQuotations ? $rfq->quotations->map(fn ($q) => [
                'id' => $q->id,
                'supplier' => $q->supplier->name,
                'supplierAddress' => $q->supplier->address,
                'supplierContact' => $q->supplier->contact,
                'supplierTin' => $q->supplier->tin,
                'items' => $q->items,
                'details' => (object) ($q->details ?? []),
                'supplierEmail' => $q->supplier->email,
                'supplierPermit' => $q->supplier->business_permit,
                'supplierPhilgeps' => $q->supplier->philgeps_no,
                'price' => $q->price,
                'compliant' => $q->compliant,
                'scanName' => $q->scan_name,
                'scanMime' => $q->scan_mime,
                'scanUrl' => "api/purchase-requests/{$this->id}/rfq/quotations/{$q->id}/scan",
            ])->values() : null,
            'aoq' => $rfq->aoq ? [
                'kind' => $rfq->aoq->kind,
                'generatedAt' => $rfq->aoq->created_at?->toIso8601String(),
                'generatedBy' => $rfq->aoq->generator?->name,
                'details' => (object) ($rfq->aoq->details ?? []),
            ] : null,
        ];
    }
}
