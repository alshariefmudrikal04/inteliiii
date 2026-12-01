<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    public function login(LoginRequest $request): JsonResponse
    {
        abort_unless($request->hasSession(), 400, 'Sign in from the IntelliProc site (see SANCTUM_STATEFUL_DOMAINS).');

        $key = 'login|'.Str::lower($request->validated('email')).'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            $seconds = RateLimiter::availableIn($key);

            return response()->json(['message' => "Too many sign-in attempts. Try again in {$seconds} seconds."], 429);
        }

        if (! Auth::guard('web')->attempt($request->validated())) {
            RateLimiter::hit($key, 60);

            throw ValidationException::withMessages(['email' => 'Invalid credentials.']);
        }

        RateLimiter::clear($key);
        $request->session()->regenerate();

        return $this->userResponse($request, Auth::guard('web')->user());
    }

    public function me(Request $request): JsonResponse
    {
        return $this->userResponse($request, $request->user());
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->noContent();
    }

    private function userResponse(Request $request, $user): JsonResponse
    {
        return response()->json(['user' => (new UserResource($user))->resolve($request)]);
    }
}
