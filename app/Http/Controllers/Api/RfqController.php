<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ApproveRfqRequest;
use App\Http\Requests\CreateRfqRequest;
use App\Http\Requests\EncodeQuotationsRequest;
use App\Http\Requests\GenerateAoqRequest;
use App\Http\Resources\PurchaseRequestResource;
use App\Models\PurchaseRequest;
use App\Services\FileStore;
use App\Services\RfqService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RfqController extends Controller
{
    public function __construct(private readonly RfqService $rfqs) {}

    public function store(CreateRfqRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->rfqs->createAndEndorse($purchaseRequest, $request->user(), array_values($request->file('extra_files', [])), $request->validated('details') ?? []));
    }

    public function approve(ApproveRfqRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->rfqs->approve($purchaseRequest, $request->user(), $request->validated('canvasser')));
    }

    public function quotations(EncodeQuotationsRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->rfqs->encodeQuotations($purchaseRequest, $request->user(), $request->quotations()));
    }

    public function declareFailed(Request $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->rfqs->declareFailed($purchaseRequest, $request->user()));
    }

    public function openBids(Request $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->rfqs->openBids($purchaseRequest, $request->user()));
    }

    public function aoq(GenerateAoqRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->rfqs->generateAoq($purchaseRequest, $request->user(), $request->validated('details') ?? []));
    }

    public function extraFile(PurchaseRequest $purchaseRequest, int $index, FileStore $files): StreamedResponse
    {
        Gate::authorize('view', $purchaseRequest);

        $file = $purchaseRequest->rfq?->extra_files[$index] ?? abort(404);

        return $files->response($file['path'], $file['original_name'], $file['mime']);
    }

    public function scan(Request $request, PurchaseRequest $purchaseRequest, int $quotation, FileStore $files): StreamedResponse
    {
        Gate::authorize('view', $purchaseRequest);

        $rfq = $purchaseRequest->rfq ?? abort(404);

        // Same rule as the prices: GSU only until the AOQ exists.
        abort_unless($rfq->aoq !== null || $request->user()->role_id->value === 'GSU', 404);

        $row = $rfq->quotations()->findOrFail($quotation);

        return $files->response($row->scan_path, $row->scan_name, $row->scan_mime);
    }

    private function resource(PurchaseRequest $pr): PurchaseRequestResource
    {
        return new PurchaseRequestResource($pr->fresh(PurchaseRequestResource::RELATIONS));
    }
}
