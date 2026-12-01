<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DepartmentFilterRequest;
use App\Services\BudgetSummary;
use Illuminate\Http\JsonResponse;

class BudgetController extends Controller
{
    public function __invoke(DepartmentFilterRequest $request, BudgetSummary $summary): JsonResponse
    {
        abort_if($request->user()->role_id === null, 403);

        return response()->json($summary->for($request->user(), $request->departmentId()));
    }
}
