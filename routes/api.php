<?php

use App\Http\Controllers\Api\AppExportController;
use App\Http\Controllers\Api\AppImportController;
use App\Http\Controllers\Api\AppLineController;
use App\Http\Controllers\Api\AuditController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AwardController;
use App\Http\Controllers\Api\CloseoutController;
use App\Http\Controllers\Api\BootstrapController;
use App\Http\Controllers\Api\BudgetController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PrAttachmentController;
use App\Http\Controllers\Api\PrWorkflowController;
use App\Http\Controllers\Api\PurchaseRequestController;
use App\Http\Controllers\Api\RfqController;
use App\Http\Controllers\Api\SupplierController;
use App\Models\PrAttachment;
use Illuminate\Support\Facades\Route;

Route::post('auth/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::get('auth/me', [AuthController::class, 'me']);
    Route::get('bootstrap', BootstrapController::class);
    Route::get('budget-summary', BudgetController::class);
    Route::get('audit-logs', [AuditController::class, 'index']);
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::post('notifications/read', [NotificationController::class, 'markAllRead']);

    // APP registry
    Route::get('app-lines', [AppLineController::class, 'index']);
    Route::get('app-lines/{appLine}', [AppLineController::class, 'show']);
    Route::middleware('role:BAC_SEC')->group(function () {
        Route::get('app-export', AppExportController::class);
        Route::get('app-imports', [AppImportController::class, 'index']);
        Route::post('app-imports/preview', [AppImportController::class, 'preview']);
        Route::post('app-imports', [AppImportController::class, 'store']);
    });

    Route::get('suppliers', [SupplierController::class, 'index'])->middleware('role:GSU');

    // Purchase requests. Reading is department scoped; every action is also
    // checked against workflow_transitions.
    Route::get('purchase-requests', [PurchaseRequestController::class, 'index']);

    // The department check runs first (404 for another department's record),
    // before any validation can reveal that the record exists.
    Route::prefix('purchase-requests/{purchaseRequest}')->middleware('can:view,purchaseRequest')->group(function () {
        Route::get('/', [PurchaseRequestController::class, 'show']);
        Route::get('attachments/{type}', [PrAttachmentController::class, 'show'])->whereIn('type', PrAttachment::TYPES);
        Route::get('rfq/files/{index}', [RfqController::class, 'extraFile'])->whereNumber('index');
        Route::get('rfq/quotations/{quotation}/scan', [RfqController::class, 'scan'])->whereNumber('quotation');
        Route::get('award/apr', [AwardController::class, 'apr']);
        Route::get('noa/receiving-copy', [AwardController::class, 'receivingCopy']);
        Route::get('audit', [AuditController::class, 'forPurchaseRequest']);
        Route::get('reconciliation/proofs/{index}', [CloseoutController::class, 'proof'])->whereNumber('index');

        Route::middleware('role:END_USER')->group(function () {
            Route::put('/', [PurchaseRequestController::class, 'update']);
            Route::post('attachments/{type}', [PrAttachmentController::class, 'store'])->whereIn('type', PrAttachment::TYPES);
            Route::post('submit', [PrWorkflowController::class, 'submit']);
            Route::post('rfq', [RfqController::class, 'store']);
        });

        Route::post('endorse', [PrWorkflowController::class, 'endorse'])->middleware('role:ADMIN_OFFICER_III,DIVISION_CHIEF');
        Route::post('encode-budget', [PrWorkflowController::class, 'encodeBudget'])->middleware('role:BUDGET_OFFICER');
        Route::post('approve', [PrWorkflowController::class, 'approve'])->middleware('role:DIVISION_CHIEF,ORVP');
        Route::post('return', [PrWorkflowController::class, 'sendBack'])
            ->middleware('role:ADMIN_OFFICER_III,BUDGET_OFFICER,DIVISION_CHIEF,ORVP');

        Route::middleware('role:GSU')->group(function () {
            Route::post('rfq/approve', [RfqController::class, 'approve']);
            Route::post('rfq/quotations', [RfqController::class, 'quotations']);
            Route::post('rfq/declare-failed', [RfqController::class, 'declareFailed']);
            Route::post('rfq/open-bids', [RfqController::class, 'openBids']);
            Route::post('aoq', [RfqController::class, 'aoq']);
            Route::post('award/endorse', [AwardController::class, 'endorse']);
        });

        // Bid award to Notice to Proceed.
        Route::post('award', [AwardController::class, 'award'])->middleware('role:PRO_IX_BAC');
        Route::post('po/verify-funds', [AwardController::class, 'verifyFunds'])->middleware('role:BUDGET_OFFICER');

        // Phase 2C and 2D.
        Route::post('reconcile', [CloseoutController::class, 'reconcile'])->middleware('role:BUDGET_OFFICER');

        Route::middleware('role:BAC_SEC')->group(function () {
            Route::post('external/award', [CloseoutController::class, 'setAwarded']);
            Route::post('external/complete', [CloseoutController::class, 'complete']);
            Route::post('noa', [AwardController::class, 'noa']);
            Route::post('noa/confirm-supplier', [AwardController::class, 'confirmSupplier']);
            Route::post('po', [AwardController::class, 'po']);
            Route::post('po/log-fms', [AwardController::class, 'logFms']);
            Route::post('ntp', [AwardController::class, 'ntp']);
        });

        Route::middleware('role:ORVP')->group(function () {
            Route::post('noa/confirm-signature', [AwardController::class, 'confirmNoa']);
            Route::post('po/confirm-signature', [AwardController::class, 'confirmPo']);
            Route::post('ntp/confirm-signature', [AwardController::class, 'confirmNtp']);
        });
    });

    Route::post('purchase-requests', [PurchaseRequestController::class, 'store'])->middleware('role:END_USER');
});
