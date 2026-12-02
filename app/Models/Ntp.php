<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Ntp extends Model
{
    protected $table = 'ntps';

    protected $fillable = ['po_id', 'ntp_no', 'details', 'generated_by', 'rvp_confirmed_at'];

    protected function casts(): array
    {
        return ['details' => 'array', 'rvp_confirmed_at' => 'datetime'];
    }
}
