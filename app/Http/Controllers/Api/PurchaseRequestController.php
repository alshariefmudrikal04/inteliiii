<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DepartmentFilterRequest;
use App\Http\Requests\SavePurchaseRequestRequest;
use App\Http\Resources\PurchaseRequestResource;
use App\Models\PurchaseRequest;
use App\Services\PurchaseRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class PurchaseRequestController extends Controller
{
    public function index(DepartmentFilterRequest $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', PurchaseRequest::class);

        $records = PurchaseRequest::query()
            ->visibleTo($request->user())
            ->forDepartment($request->departmentId())
            ->with(PurchaseRequestResource::RELATIONS)
            ->latest('id')
            ->get();

        return PurchaseRequestResource::collection($records);
    }

    public function show(PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return new PurchaseRequestResource($purchaseRequest->load(PurchaseRequestResource::RELATIONS));
    }

    public function store(SavePurchaseRequestRequest $request, PurchaseRequestService $service): JsonResponse
    {
        $pr = $service->create($request->validated(), $request->user());

        return $this->show($pr->fresh())->response()->setStatusCode(201);
    }

    public function update(SavePurchaseRequestRequest $request, PurchaseRequest $purchaseRequest, PurchaseRequestService $service): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->show($service->update($purchaseRequest, $request->validated(), $request->user())->fresh());
    }
}
