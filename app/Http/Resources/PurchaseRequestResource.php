<?php

namespace App\Http\Resources;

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
        'expenseCoding', 'rfq.quotations.supplier', 'rfq.aoq.generator',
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
        ];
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

        return array_map(fn (array $step, int $i) => [
            'status' => $step['status'],
            'label' => Statuses::label($step['status']),
            'role' => Statuses::stepRole($step['status']),
            'state' => $at === false || $i > $at ? 'pending' : ($i < $at ? 'done' : 'current'),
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
