<?php

namespace App\Policies;

use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class PurchaseRequestPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role_id !== null;
    }

    /** 404 rather than 403, so another department's record ids are not confirmed. */
    public function view(User $user, PurchaseRequest $purchaseRequest): Response
    {
        return $user->canSeeDepartment($purchaseRequest->department_id)
            ? Response::allow()
            : Response::denyAsNotFound();
    }
}
