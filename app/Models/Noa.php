<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Noa extends Model
{
    protected $table = 'noas';

    protected $fillable = [
        'pr_id', 'supplier_id', 'noa_no', 'amount', 'items', 'details', 'generated_by',
        'rvp_wet_ink_at', 'delivered_at', 'supplier_confirmed_at', 'receiving_copy',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'items' => 'array',
            'details' => 'array',
            'receiving_copy' => 'array',
            'rvp_wet_ink_at' => 'datetime',
            'delivered_at' => 'datetime',
            'supplier_confirmed_at' => 'datetime',
        ];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}
