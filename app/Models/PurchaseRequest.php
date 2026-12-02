<?php

namespace App\Models;

use App\Models\Concerns\ScopedToDepartment;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;

class PurchaseRequest extends Model
{
    use HasFactory, ScopedToDepartment;

    // status, total, route and department are set by server code only.
    protected $fillable = ['mode', 'cob_trust', 'division', 'purpose', 'notes'];

    protected function casts(): array
    {
        return [
            'department_id' => 'integer',
            'created_by' => 'integer',
            'total' => 'decimal:2',
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseRequestLine::class, 'pr_id')->orderBy('id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(PrAttachment::class, 'pr_id');
    }

    public function approvals(): MorphMany
    {
        return $this->morphMany(Approval::class, 'subject')->orderBy('id');
    }

    public function expenseCoding(): HasOne
    {
        return $this->hasOne(ExpenseCoding::class, 'pr_id')->latestOfMany();
    }

    public function rfq(): HasOne
    {
        return $this->hasOne(Rfq::class, 'pr_id');
    }

    public function noa(): HasOne
    {
        return $this->hasOne(Noa::class, 'pr_id');
    }

    public function purchaseOrder(): HasOne
    {
        return $this->hasOne(PurchaseOrder::class, 'pr_id');
    }

    public function reconciliation(): HasOne
    {
        return $this->hasOne(Reconciliation::class, 'pr_id');
    }

    public function biddingUpdates(): HasMany
    {
        return $this->hasMany(PublicBiddingUpdate::class, 'pr_id')->orderBy('id');
    }
}
