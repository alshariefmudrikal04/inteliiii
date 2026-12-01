<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ExpenseCoding extends Model
{
    protected $fillable = ['pr_id', 'expense_code', 'charge_to', 'budget_limit', 'budget_available', 'by_user'];

    protected function casts(): array
    {
        return ['budget_available' => 'boolean', 'budget_limit' => 'decimal:2'];
    }
}
