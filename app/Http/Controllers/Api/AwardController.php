<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AwardRequest;
use App\Http\Requests\EndorseAwardRequest;
use App\Http\Requests\NoaRequest;
use App\Http\Requests\NtpRequest;
use App\Http\Requests\PoRequest;
use App\Http\Requests\RemarksRequest;
use App\Http\Requests\SupplierConfirmRequest;
use App\Http\Resources\PurchaseRequestResource;
use App\Models\PurchaseRequest;
use App\Services\AwardService;
use App\Services\FileStore;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AwardController extends Controller
{
    public function __construct(private readonly AwardService $awards) {}

    public function award(AwardRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->award($purchaseRequest, $request->user(), (int) $request->validated('quotation_id'), $request->validated('remarks')));
    }

    public function endorse(EndorseAwardRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->endorseAward($purchaseRequest, $request->user(), $request->file('apr'), (string) $request->validated('remarks')));
    }

    public function noa(NoaRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->generateNoa($purchaseRequest, $request->user(), $request->payload()));
    }

    public function confirmNoa(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->confirmNoaSignature($purchaseRequest, $request->user(), (string) $request->validated('remarks')));
    }

    public function confirmSupplier(SupplierConfirmRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->confirmSupplier($purchaseRequest, $request->user(), $request->validated('delivered_on'), $request->file('receiving_copy'), (string) $request->validated('remarks')));
    }

    public function po(PoRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->generatePo($purchaseRequest, $request->user(), $request->validated('po_no'), $request->details()));
    }

    public function verifyFunds(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->verifyFunds($purchaseRequest, $request->user(), (string) $request->validated('remarks')));
    }

    public function logFms(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->logFmsSignoff($purchaseRequest, $request->user(), (string) $request->validated('remarks')));
    }

    public function confirmPo(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->confirmPoSignature($purchaseRequest, $request->user(), (string) $request->validated('remarks')));
    }

    public function ntp(NtpRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->generateNtp($purchaseRequest, $request->user(), $request->validated('ntp_no'), $request->details()));
    }

    public function confirmNtp(RemarksRequest $request, PurchaseRequest $purchaseRequest): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->resource($this->awards->confirmNtpSignature($purchaseRequest, $request->user(), (string) $request->validated('remarks')));
    }

    public function apr(PurchaseRequest $purchaseRequest, FileStore $files): StreamedResponse
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->file($purchaseRequest->rfq?->aoq?->apr_file, $files);
    }

    public function receivingCopy(PurchaseRequest $purchaseRequest, FileStore $files): StreamedResponse
    {
        Gate::authorize('view', $purchaseRequest);

        return $this->file($purchaseRequest->noa?->receiving_copy, $files);
    }

    private function file(?array $file, FileStore $files): StreamedResponse
    {
        abort_if($file === null, 404);

        return $files->response($file['path'], $file['original_name'], $file['mime']);
    }

    private function resource(PurchaseRequest $pr): PurchaseRequestResource
    {
        return new PurchaseRequestResource($pr->fresh(PurchaseRequestResource::RELATIONS));
    }
}
