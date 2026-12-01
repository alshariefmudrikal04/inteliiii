<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Rfq extends Model
{
    protected $fillable = ['pr_id', 'status', 'endorsed_at', 'approved_at', 'canvass_deadline', 'extra_files', 'details'];

    protected function casts(): array
    {
        return [
            'endorsed_at' => 'datetime',
            'approved_at' => 'datetime',
            'canvass_deadline' => 'datetime',
            'extra_files' => 'array',
            'details' => 'array',
        ];
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(RfqQuotation::class)->orderBy('id');
    }

    public function aoq(): HasOne
    {
        return $this->hasOne(Aoq::class);
    }
}
