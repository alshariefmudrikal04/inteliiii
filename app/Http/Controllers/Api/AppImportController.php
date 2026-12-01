<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AppImportRequest;
use App\Models\AppImport;
use App\Services\AppImportService;
use Illuminate\Http\JsonResponse;

class AppImportController extends Controller
{
    public function index(): JsonResponse
    {
        $imports = AppImport::with('uploader')->orderByDesc('fiscal_year')->get()->map(fn (AppImport $i) => [
            'id' => $i->id,
            'fiscalYear' => $i->fiscal_year,
            'file' => $i->original_name,
            'lines' => $i->line_count,
            'total' => $i->total_amount,
            'uploadedBy' => $i->uploader?->name,
            'uploadedAt' => $i->created_at?->toIso8601String(),
        ]);

        return response()->json(['data' => $imports]);
    }

    public function preview(AppImportRequest $request, AppImportService $service): JsonResponse
    {
        return response()->json(['report' => $service->preview($request->file('file'), $request->fiscalYear())]);
    }

    public function store(AppImportRequest $request, AppImportService $service): JsonResponse
    {
        $result = $service->import($request->file('file'), $request->fiscalYear(), $request->user());

        if ($result['import'] === null) {
            return response()->json([
                'message' => 'The APP was not imported. Fix the listed rows and upload again.',
                'report' => $result['report'],
            ], 422);
        }

        return response()->json([
            'created' => $result['created'],
            'message' => $result['created']
                ? "Imported {$result['import']->line_count} APP line items."
                : 'This file was already imported. Nothing changed.',
            'report' => $result['report'],
        ], $result['created'] ? 201 : 200);
    }
}
