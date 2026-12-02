<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PurchaseRequestResource;
use App\Http\Resources\UserResource;
use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Services\BudgetSummary;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BootstrapController extends Controller
{
    /** What the frontend needs on page load, already scoped to the signed-in user. */
    public function __invoke(Request $request, BudgetSummary $budget): JsonResponse
    {
        $user = $request->user();

        $departments = Department::query()
            ->orderBy('name')
            ->get(['id', 'name', 'slug'])
            ->filter(fn (Department $department) => $user->canSeeDepartment($department->id))
            ->values();

        $records = PurchaseRequest::query()
            ->visibleTo($user)
            ->with(PurchaseRequestResource::RELATIONS)
            ->latest('id')
            ->get();

        return response()->json([
            'user' => (new UserResource($user))->resolve($request),
            'departments' => $departments,
            'canFilterDepartments' => $user->role_id !== null && ! $user->role_id->isDepartmentScoped(),
            'purchaseRequests' => PurchaseRequestResource::collection($records)->resolve($request),
            'budget' => $budget->for($user),
            'notifications' => NotificationController::payload($user->id),
        ]);
    }
}
