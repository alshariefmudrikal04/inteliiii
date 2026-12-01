<?php

namespace App\Enums;

/** Role ids are the ones the frontend already uses; labels follow the process document. */
enum Role: string
{
    case EndUser = 'END_USER';
    case AdminOfficer = 'ADMIN_OFFICER_III';
    case BudgetOfficer = 'BUDGET_OFFICER';
    case DivisionChief = 'DIVISION_CHIEF';
    case Rvp = 'ORVP';
    case Gsu = 'GSU';
    case BacChair = 'PRO_IX_BAC';
    case BacSecretariat = 'BAC_SEC';

    public function label(): string
    {
        return match ($this) {
            self::EndUser => 'End-User',
            self::AdminOfficer => 'Admin Officer III',
            self::BudgetOfficer => 'Budget Officer',
            self::DivisionChief => 'Division Chief',
            self::Rvp => 'Approver (RVP)',
            self::Gsu => 'GSU',
            self::BacChair => 'BAC Chairperson',
            self::BacSecretariat => 'BAC Head Secretariat',
        };
    }

    /** True when the role may only ever see its own department. */
    public function isDepartmentScoped(): bool
    {
        return $this === self::EndUser;
    }
}
