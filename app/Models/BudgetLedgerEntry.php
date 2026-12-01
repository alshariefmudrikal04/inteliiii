<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use LogicException;

class BudgetLedgerEntry extends Model
{
    protected $table = 'budget_ledger';

    public $timestamps = false;

    protected $fillable = ['app_line_id', 'department_id', 'pr_id', 'type', 'amount', 'balance_after', 'ref', 'at'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'balance_after' => 'decimal:2', 'at' => 'datetime'];
    }

    protected static function booted(): void
    {
        $refuse = fn () => throw new LogicException('The budget ledger is append-only.');

        static::updating($refuse);
        static::deleting($refuse);
    }
}
