<?php

namespace App\Http\Controllers\Api;

use App\Domain\Workflow\Statuses;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\PurchaseRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Read-only. Nobody can write to or delete from the audit log through the API. */
class AuditController extends Controller
{
    /** The full trail of one PR, oldest first. */
    public function forPurchaseRequest(PurchaseRequest $purchaseRequest): JsonResponse
    {
        Gate::authorize('view', $purchaseRequest);

        $logs = AuditLog::with('actor')
            ->where('entity_type', 'purchase_request')
            ->where('entity_id', $purchaseRequest->id)
            ->orderBy('id')
            ->get();

        return response()->json(['data' => $logs->map(fn (AuditLog $log) => $this->row($log))->values()]);
    }

    /** Recent entries across the PRs the user may see, newest first. */
    public function index(Request $request): JsonResponse
    {
        $visible = PurchaseRequest::query()->visibleTo($request->user())->select('id');

        $page = AuditLog::with('actor')
            ->where('entity_type', 'purchase_request')
            ->whereIn('entity_id', $visible)
            ->orderByDesc('id')
            ->paginate(50);

        return response()->json([
            'data' => $page->getCollection()->map(fn (AuditLog $log) => $this->row($log) + ['prId' => $log->entity_id])->values(),
            'meta' => ['currentPage' => $page->currentPage(), 'lastPage' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    private function row(AuditLog $log): array
    {
        return [
            'id' => $log->id,
            'action' => $log->payload['action'] ?? null,
            'remarks' => $log->payload['remarks'] ?? null,
            'detail' => isset($log->payload['file']) ? trim(($log->payload['type'] ?? '').': '.$log->payload['file'], ': ') : null,
            'fromStatus' => $log->from_status,
            'fromLabel' => $log->from_status ? Statuses::label($log->from_status) : null,
            'toStatus' => $log->to_status,
            'toLabel' => $log->to_status ? Statuses::label($log->to_status) : null,
            'actor' => $log->actor?->name,
            'actorRole' => $log->actor?->role_id?->label(),
            'at' => $log->at?->toIso8601String(),
        ];
    }
}
