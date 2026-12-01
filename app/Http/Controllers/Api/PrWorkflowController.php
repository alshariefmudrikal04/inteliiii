<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\EncodeBudgetRequest;
use App\Http\Requests\RemarksRequest;
use App\Http\Resources\PurchaseRequestResource;
use App\Models\ExpenseCoding;
use App\Models\PurchaseRequest;
use App\Services\PurchaseRequestService;
use App\Services\WorkflowService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class PrWorkflowController extends Controller
{
    public function __construct(private readonly WorkflowService $workflow) {}

    public function submit(Request $request, PurchaseRequest $purchaseRequest, PurchaseRequestService $service): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($service->submit($purchaseRequest, $request->user()));
    }

    public function endorse(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        return $this->act($request, $purchaseRequest, 'endorse');
    }

    public function approve(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        return $this->act($request, $purchaseRequest, 'approve');
    }

    public function sendBack(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        return $this->act($request, $purchaseRequest, 'return');
    }

    public function encodeBudget(EncodeBudgetRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);
        $data = $request->validated();

        $pr = $this->workflow->apply($purchaseRequest, 'encode_budget', $request->user(), $data, function (PurchaseRequest $pr) use ($data, $request) {
            ExpenseCoding::create([
                'pr_id' => $pr->id,
                'expense_code' => $data['expense_code'],
                'charge_to' => $data['charge_to'] ?? null,
                'budget_limit' => $data['budget_limit'] ?? null,
                'budget_available' => true, // the VALIDATE effect rolls everything back otherwise
                'by_user' => $request->user()->id,
            ]);
        });

        return $this->resource($pr);
    }

    private function act(RemarksRequest $request, PurchaseRequest $pr, string $action): PurchaseRequestResource
    {
        Gate::authorize('view', $pr);

        return $this->resource($this->workflow->apply($pr, $action, $request->user(), $request->validated()));
    }

    private function resource(PurchaseRequest $pr): PurchaseRequestResource
    {
        return new PurchaseRequestResource($pr->fresh(PurchaseRequestResource::RELATIONS));
    }
}
