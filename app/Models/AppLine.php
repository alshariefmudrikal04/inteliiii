<?php

namespace App\Models;

use App\Models\Concerns\ScopedToDepartment;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AppLine extends Model
{
    use HasFactory, ScopedToDepartment;

    // Written only by server code; never fill this from raw request input.
    protected $fillable = [
        'import_id', 'department_id', 'mode', 'project_title', 'description', 'fund_source',
        'procurement_start', 'procurement_end', 'amount', 'ceiling', 'remaining', 'source_row_key',
    ];

    protected function casts(): array
    {
        return [
            'department_id' => 'integer',
            'procurement_start' => 'date:Y-m-d',
            'procurement_end' => 'date:Y-m-d',
            'amount' => 'decimal:2',
            'ceiling' => 'decimal:2',
            'remaining' => 'decimal:2',
        ];
    }
}
