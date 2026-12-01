<?php

namespace App\Services;

use App\Domain\Money;
use App\Models\AppLine;
use App\Models\Department;
use App\Models\User;

class BudgetSummary
{
    /** Allocation and remaining balance per unit and in total, within what the user may see. */
    public function for(User $user, ?int $departmentId = null): array
    {
        $sums = [];

        AppLine::query()
            ->visibleTo($user)
            ->forDepartment($departmentId)
            ->get(['department_id', 'ceiling', 'remaining'])
            ->each(function (AppLine $line) use (&$sums) {
                $sums[$line->department_id] ??= [0, 0, 0];
                $sums[$line->department_id][0] += Money::centavos($line->ceiling);
                $sums[$line->department_id][1] += Money::centavos($line->remaining);
                $sums[$line->department_id][2]++;
            });

        $departments = Department::whereIn('id', array_keys($sums))->orderBy('name')->get()->map(fn (Department $d) => [
            'id' => $d->id,
            'name' => $d->name,
            'allocated' => Money::decimal($sums[$d->id][0]),
            'remaining' => Money::decimal($sums[$d->id][1]),
            'lines' => $sums[$d->id][2],
        ]);

        return [
            'allocated' => Money::decimal(array_sum(array_column($sums, 0))),
            'remaining' => Money::decimal(array_sum(array_column($sums, 1))),
            'lines' => array_sum(array_column($sums, 2)),
            'departments' => $departments,
        ];
    }
}
