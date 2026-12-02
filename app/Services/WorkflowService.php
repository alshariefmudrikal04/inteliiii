<?php

namespace App\Services;

use App\Domain\Modes;
use App\Domain\Workflow\Statuses;
use App\Domain\Workflow\Transitions;
use App\Exceptions\RuleViolation;
use App\Models\AuditLog;
use App\Models\PurchaseRequest;
use App\Models\User;
use App\Models\WorkflowTransition;
use Closure;
use Illuminate\Support\Facades\DB;

/**
 * The only code that changes a PR's status. Role, department, current status and
 * mode are checked against workflow_transitions; status, budget, approval record
 * and audit log are written in one transaction.
 */
class WorkflowService
{
    private const DECISIONS = [
        'endorse' => 'ENDORSED', 'encode_budget' => 'CODED', 'approve' => 'APPROVED',
        'award' => 'AWARDED', 'endorse_award' => 'ENDORSED', 'generate_noa' => 'PREPARED',
        'confirm_noa' => 'SIGNED', 'confirm_supplier' => 'CONFIRMED', 'generate_po' => 'PREPARED',
        'verify_funds' => 'VERIFIED', 'log_fms' => 'LOGGED', 'confirm_po' => 'SIGNED',
        'generate_ntp' => 'PREPARED', 'confirm_ntp' => 'SIGNED',
        'reconcile' => 'RECONCILED', 'set_awarded' => 'AWARDED', 'complete_external' => 'COMPLETED',
    ];

    public function __construct(
        private readonly BudgetService $budget,
        private readonly NotificationService $notifications,
    ) {}

    /**
     * @param  ?Closure(PurchaseRequest): void  $work  step-specific checks and writes, run before the status changes
     */
    public function apply(PurchaseRequest $pr, string $action, User $actor, array $payload = [], ?Closure $work = null): PurchaseRequest
    {
        return DB::transaction(function () use ($pr, $action, $actor, $payload, $work) {
            $pr = PurchaseRequest::lockForUpdate()->findOrFail($pr->id);

            abort_unless($actor->canSeeDepartment($pr->department_id), 404);

            $from = $pr->status;
            $found = Transitions::resolve(
                WorkflowTransition::where('action', $action)->get()->toArray(),
                $from,
                $actor->role_id->value,
                $action,
                Modes::group($pr->mode),
                $pr->route,
            );

            if ($found['error'] === 'role') {
                throw new RuleViolation('Your role is not allowed to do this.', 403);
            }

            if ($found['error'] === 'state') {
                throw new RuleViolation('This record is not at your step. Reload to see its current status.', 409);
            }

            $row = $found['row'];
            $remarks = trim((string) ($payload['remarks'] ?? ''));

            if ($action === 'return' && $remarks === '') {
                throw new RuleViolation('Remarks are required when returning or rejecting a PR.');
            }

            if ($work) {
                $work($pr);
            }

            match ($row['budget_effect']) {
                'VALIDATE' => $this->budget->assertWithinCeiling($pr),
                'RESERVE' => $this->budget->reserve($pr),
                'RESTORE' => $this->budget->restore($pr),
                'DEDUCT' => $this->budget->deduct($pr),
                'RECONCILE' => $this->budget->reconcile($pr, $payload['actuals'] ?? throw new \LogicException('Actual amounts are missing.')),
                'DEDUCT_ACTUAL' => $this->budget->deductActual($pr, $payload['actuals'] ?? throw new \LogicException('Actual amounts are missing.')),
                default => null,
            };

            $pr->status = $row['to_status'];
            $pr->current_step_role = Statuses::stepRole($row['to_status']);

            if ($action === 'approve') {
                $pr->approved_at = now();
            }

            $pr->save();

            $decision = $this->decision($action, $actor);

            if ($decision !== null) {
                $pr->approvals()->create([
                    'step' => $from,
                    'actor_id' => $actor->id,
                    'decision' => $decision,
                    'remarks' => $remarks === '' ? null : $remarks,
                    'at' => now(),
                ]);
            }

            AuditLog::create([
                'actor_id' => $actor->id,
                'entity_type' => 'purchase_request',
                'entity_id' => $pr->id,
                'from_status' => $from,
                'to_status' => $pr->status,
                'payload' => ['action' => $action] + ($remarks === '' ? [] : ['remarks' => $remarks]),
                'at' => now(),
            ]);

            $this->notifications->afterTransition($pr, $actor);

            return $pr;
        });
    }

    private function decision(string $action, User $actor): ?string
    {
        if ($action === 'return') {
            // The approvers reject; the Admin Officer III and Budget Officer return.
            return in_array($actor->role_id->value, ['DIVISION_CHIEF', 'ORVP'], true) ? 'REJECTED' : 'RETURNED';
        }

        return self::DECISIONS[$action] ?? null;
    }
}
