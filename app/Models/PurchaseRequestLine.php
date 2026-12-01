<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseRequestLine extends Model
{
    protected $fillable = ['pr_id', 'app_line_id', 'unit', 'quantity', 'unit_cost', 'description', 'amount'];

    protected function casts(): array
    {
        return ['app_line_id' => 'integer', 'quantity' => 'decimal:2', 'unit_cost' => 'decimal:2', 'amount' => 'decimal:2'];
    }

    public function appLine(): BelongsTo
    {
        return $this->belongsTo(AppLine::class);
    }
}
