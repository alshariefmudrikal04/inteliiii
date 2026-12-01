<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AppImport extends Model
{
    use HasFactory;

    protected $fillable = [
        'fiscal_year', 'file_hash', 'uploaded_by', 'status', 'error_report',
        'original_name', 'line_count', 'total_amount',
    ];

    protected function casts(): array
    {
        return ['error_report' => 'array', 'total_amount' => 'decimal:2'];
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
