<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Phase 2C: estimate against actual spend, with the proof files. */
class Reconciliation extends Model
{
    protected $fillable = ['pr_id', 'estimated', 'actual', 'savings', 'items', 'proof_paths', 'by_user'];

    protected function casts(): array
    {
        return [
            'estimated' => 'decimal:2',
            'actual' => 'decimal:2',
            'savings' => 'decimal:2',
            'items' => 'array',
            'proof_paths' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'by_user');
    }
}
