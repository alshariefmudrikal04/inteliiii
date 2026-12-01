<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RfqQuotation extends Model
{
    protected $fillable = ['rfq_id', 'supplier_id', 'price', 'compliant', 'scan_path', 'scan_name', 'scan_mime', 'items', 'details'];

    protected $hidden = ['scan_path'];

    protected function casts(): array
    {
        return ['price' => 'decimal:2', 'compliant' => 'boolean', 'items' => 'array', 'details' => 'array'];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}
