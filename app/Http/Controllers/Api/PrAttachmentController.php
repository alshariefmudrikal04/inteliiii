<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\UploadRequest;
use App\Http\Resources\PurchaseRequestResource;
use App\Models\PurchaseRequest;
use App\Services\FileStore;
use App\Services\PurchaseRequestService;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PrAttachmentController extends Controller
{
    public function store(UploadRequest $request, PurchaseRequest $purchaseRequest, string $type, PurchaseRequestService $service): PurchaseRequestResource
    {
        Gate::authorize('view', $purchaseRequest);

        $service->attach($purchaseRequest, $type, $request->file('file'), $request->user());

        return new PurchaseRequestResource($purchaseRequest->fresh(PurchaseRequestResource::RELATIONS));
    }

    public function show(PurchaseRequest $purchaseRequest, string $type, FileStore $files): StreamedResponse
    {
        Gate::authorize('view', $purchaseRequest);

        $attachment = $purchaseRequest->attachments()->where('type', $type)->firstOrFail();

        return $files->response($attachment->path, $attachment->original_name, $attachment->mime);
    }
}
