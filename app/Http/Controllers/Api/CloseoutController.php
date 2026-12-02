<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CompleteExternalRequest;
use App\Http\Requests\ReconcileRequest;
use App\Http\Requests\RemarksRequest;
use App\Http\Resources\PurchaseRequestResource;
use App\Models\PurchaseRequest;
use App\Services\CloseoutService;
use App\Services\FileStore;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CloseoutController extends Controller
{
    public function __construct(private readonly CloseoutService $closeout) {}

    public function reconcile(ReconcileRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->closeout->reconcile(
            $purchaseRequest,
            $request->user(),
            $request->validated('actuals'),
            $request->file('proofs', []),
            (string) $request->validated('remarks'),
        ));
    }

    public function setAwarded(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->closeout->setAwarded($purchaseRequest, $request->user(), (string) $request->validated('remarks')));
    }

    public function complete(CompleteExternalRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->closeout->completeExternal(
            $purchaseRequest,
            $request->user(),
            $request->validated('actuals'),
            (string) $request->validated('remarks'),
        ));
    }

    public function proof(PurchaseRequest $purchaseRequest, int $index, FileStore $files): StreamedResponse
    {
        Gate::authorize('view', $purchaseRequest);

        $proof = $purchaseRequest->reconciliation?->proof_paths[$index] ?? null;
        abort_if($proof === null, 404);

        return $files->response($proof['path'], $proof['original_name'], $proof['mime']);
    }

    private function resource(PurchaseRequest $pr): PurchaseRequestResource
    {
        return new PurchaseRequestResource($pr->fresh(PurchaseRequestResource::RELATIONS));
    }
}
