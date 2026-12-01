<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PrAttachment extends Model
{
    public const TYPES = ['PPMP', 'ABC', 'MATRIX_OF_CANVASS', 'TOR_TS', 'CAF', 'MARKET_SCOPING'];

    protected $fillable = ['pr_id', 'type', 'path', 'original_name', 'mime', 'size', 'uploaded_by'];

    protected $hidden = ['path'];
}
