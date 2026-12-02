<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** A user only ever sees and changes their own notices. */
class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json(self::payload($request->user()->id));
    }

    public function markAllRead(Request $request): JsonResponse
    {
        Notification::where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);

        return response()->json(self::payload($request->user()->id));
    }

    public static function payload(int $userId): array
    {
        $recent = Notification::where('user_id', $userId)->latest('id')->limit(30)->get();

        return [
            'unread' => Notification::where('user_id', $userId)->whereNull('read_at')->count(),
            'data' => $recent->map(fn (Notification $n) => [
                'id' => $n->id,
                'title' => $n->title,
                'body' => $n->body,
                'prId' => $n->entity_type === 'purchase_request' ? $n->entity_id : null,
                'read' => $n->read_at !== null,
                'at' => $n->created_at?->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
