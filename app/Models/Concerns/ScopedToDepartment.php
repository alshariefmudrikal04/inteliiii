<?php

namespace App\Models\Concerns;

use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait ScopedToDepartment
{
    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    /** Apply to every list query that returns department-owned records. */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $role = $user->role_id;

        if ($role === null || ($role->isDepartmentScoped() && $user->department_id === null)) {
            $query->whereRaw('1 = 0');

            return;
        }

        if ($role->isDepartmentScoped()) {
            $query->where($this->qualifyColumn('department_id'), $user->department_id);
        }
    }

    /** Optional dropdown filter. It only narrows; it never widens visibleTo(). */
    public function scopeForDepartment(Builder $query, ?int $departmentId): void
    {
        if ($departmentId !== null) {
            $query->where($this->qualifyColumn('department_id'), $departmentId);
        }
    }
}
