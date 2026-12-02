<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BidEvaluation extends Model
{
    protected $fillable = ['aoq_id', 'supplier_id', 'rank', 'vs_abc_delta', 'is_lcrq', 'selected', 'selected_by'];

    protected function casts(): array
    {
        return ['rank' => 'integer', 'vs_abc_delta' => 'decimal:2', 'is_lcrq' => 'boolean', 'selected' => 'boolean'];
    }
}
