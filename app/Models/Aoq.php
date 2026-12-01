<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Aoq extends Model
{
    protected $table = 'aoqs';

    protected $fillable = ['rfq_id', 'kind', 'generated_by', 'details'];

    protected function casts(): array
    {
        return ['details' => 'array'];
    }

    public function generator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by');
    }
}
