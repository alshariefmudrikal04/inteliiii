<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class PurchaseOrder extends Model
{
    protected $fillable = [
        'pr_id', 'po_no', 'amount', 'items', 'details', 'generated_by', 'budget_officer_confirmed_at',
        'fms_head_logged_at', 'fms_logged_by', 'rvp_confirmed_at', 'issued_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'items' => 'array',
            'details' => 'array',
            'budget_officer_confirmed_at' => 'datetime',
            'fms_head_logged_at' => 'datetime',
            'rvp_confirmed_at' => 'datetime',
            'issued_at' => 'datetime',
        ];
    }

    public function ntp(): HasOne
    {
        return $this->hasOne(Ntp::class, 'po_id');
    }

    public function fmsLogger(): BelongsTo
    {
        return $this->belongsTo(User::class, 'fms_logged_by');
    }
}
