<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DepartmentFilterRequest;
use App\Http\Resources\AppLineResource;
use App\Models\AppLine;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class AppLineController extends Controller
{
    public function index(DepartmentFilterRequest $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', AppLine::class);

        $records = AppLine::query()
            ->visibleTo($request->user())
            ->forDepartment($request->departmentId())
            ->when($request->query('mode'), fn ($query, $mode) => $query->where('mode', $mode))
            ->with('department')
            ->orderBy('id')
            ->get();

        return AppLineResource::collection($records);
    }

    public function show(AppLine $appLine): AppLineResource
    {
        Gate::authorize('view', $appLine);

        return new AppLineResource($appLine->load('department'));
    }
}
