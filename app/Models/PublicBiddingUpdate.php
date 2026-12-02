<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Phase 2D: one row each time the BAC Head Secretariat records the outcome of external bidding. */
class PublicBiddingUpdate extends Model
{
    protected $fillable = ['pr_id', 'status', 'actual_budget_used', 'items', 'by_user'];

    protected function casts(): array
    {
        return [
            'actual_budget_used' => 'decimal:2',
            'items' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'by_user');
    }
}
