<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Aoq extends Model
{
    protected $table = 'aoqs';

    protected $fillable = ['rfq_id', 'kind', 'generated_by', 'details', 'endorsed_at', 'endorsed_by', 'apr_file'];

    protected function casts(): array
    {
        return ['details' => 'array', 'endorsed_at' => 'datetime', 'apr_file' => 'array'];
    }

    public function evaluations(): HasMany
    {
        return $this->hasMany(BidEvaluation::class)->orderBy('id');
    }

    public function generator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by');
    }
}
