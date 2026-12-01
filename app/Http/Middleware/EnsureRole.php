<?php

namespace App\Http\Middleware;

use App\Enums\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Usage: ->middleware('role:BAC_SEC,BUDGET_OFFICER') */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $allowed = array_map(fn (string $role) => Role::from($role), $roles);

        abort_unless(
            $request->user()?->hasRole(...$allowed) ?? false,
            403,
            'Your role is not allowed to do this.',
        );

        return $next($request);
    }
}
