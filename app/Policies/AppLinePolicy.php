<?php

namespace App\Policies;

use App\Models\AppLine;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class AppLinePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->role_id !== null;
    }

    /** 404 rather than 403, so another department's record ids are not confirmed. */
    public function view(User $user, AppLine $appLine): Response
    {
        return $user->canSeeDepartment($appLine->department_id)
            ? Response::allow()
            : Response::denyAsNotFound();
    }
}
