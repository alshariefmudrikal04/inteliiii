<?php

namespace App\Services;

use App\Domain\Workflow\Statuses;
use App\Models\Notification;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * In-app notices, written in the same transaction as the status change.
 * Who is told: whoever holds the next step (End-Users only within the PR's own
 * department; the creator for steps owned by the End-User), and the creator when
 * the PR is returned, rejected or completed. The person who acted is never told.
 */
class NotificationService
{
    private const TO_CREATOR = ['RETURNED', 'COMPLETED', 'FAILED_BIDDING'];

    public function afterTransition(PurchaseRequest $pr, User $actor): void
    {
        $recipients = $this->recipients($pr)->reject(fn (User $user) => $user->id === $actor->id);
        $label = $pr->pr_no ?: "Draft #{$pr->id}";
        $title = "{$label}: ".Statuses::label($pr->status);

        foreach ($recipients as $user) {
            Notification::create([
                'user_id' => $user->id,
                'title' => $title,
                'body' => $this->body($pr, $user),
                'entity_type' => 'purchase_request',
                'entity_id' => $pr->id,
            ]);
        }
    }

    /** @return Collection<int, User> */
    private function recipients(PurchaseRequest $pr): Collection
    {
        $users = collect();
        $role = $pr->current_step_role;

        if ($role === 'END_USER') {
            $users->push(...User::whereKey($pr->created_by)->get());
        } elseif ($role !== null) {
            $users->push(...User::where('role_id', $role)->get());
        }

        if (in_array($pr->status, self::TO_CREATOR, true)) {
            $users->push(...User::whereKey($pr->created_by)->get());
        }

        // A rejected PR is returned to the End-User; keep the creator in either case.
        return $users->filter(fn (User $user) => $user->canSeeDepartment($pr->department_id))->unique('id')->values();
    }

    private function body(PurchaseRequest $pr, User $user): string
    {
        $mine = $user->role_id?->value === $pr->current_step_role;

        return $mine ? 'This request is waiting for your action.' : 'The status of your request changed.';
    }
}
