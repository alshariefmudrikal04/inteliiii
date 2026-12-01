<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Supplier extends Model
{
    protected $fillable = [
        'code', 'name', 'tin', 'address', 'contact', 'email',
        'business_permit', 'philgeps_no', 'tax_return', 'status',
    ];
}
