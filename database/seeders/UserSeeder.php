<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo accounts. They share a password that is shown on the login page,
 * so change or remove them before any real deployment.
 */
class UserSeeder extends Seeder
{
    public const DEMO_PASSWORD = 'IntelliProc2026!';

    /** email => [name, role] */
    public const ROLE_ACCOUNTS = [
        'maria.santos@procurement.gov.ph' => ['Engr. Maria Santos', Role::EndUser],
        'budget@intelliproc.gov.ph' => ['Elena Bautista', Role::BudgetOfficer],
        'adminofficer@intelliproc.gov.ph' => ['Pilar T. Aizon', Role::AdminOfficer],
        'divisionchief@intelliproc.gov.ph' => ['Florencio Luyao Jr.', Role::DivisionChief],
        'gsu@intelliproc.gov.ph' => ['Jose Gabriel Salvacion', Role::Gsu],
        'orvp@intelliproc.gov.ph' => ['Paolo Johann Perez', Role::Rvp],
        'bac@intelliproc.gov.ph' => ['Dr. Rossana Paraguya', Role::BacChair],
        'bacsec@intelliproc.gov.ph' => ['Clarissa Mendoza', Role::BacSecretariat],
    ];

    /**
     * Test End-Users, one per department, signing in as enduser.<slug>@intelliproc.gov.ph.
     * "Service Office - Zamboanga del Norte" in the APP is the LHIO - Zamboanga del Norte department.
     */
    public const TEST_END_USER_DEPARTMENTS = [
        'administrative-services-section',
        'public-affairs-unit',
        'lhio-zamboanga-del-norte',
        'collection-section',
    ];

    private const MARIA_DEPARTMENT = 'information-technology-and-management-section';

    public function run(): void
    {
        $maria = Department::where('slug', self::MARIA_DEPARTMENT)->firstOrFail();

        foreach (self::ROLE_ACCOUNTS as $email => [$name, $role]) {
            $this->account($email, $name, $role, $role === Role::EndUser ? $maria->id : null);
        }

        foreach (self::TEST_END_USER_DEPARTMENTS as $slug) {
            $department = Department::where('slug', $slug)->firstOrFail();
            $this->account("enduser.{$department->slug}@intelliproc.gov.ph", "End-User, {$department->name}", Role::EndUser, $department->id);
        }
    }

    protected function account(string $email, string $name, Role $role, ?int $departmentId): void
    {
        $user = User::firstOrNew(['email' => $email]);
        $user->name = $name;
        $user->forceFill(['role_id' => $role, 'department_id' => $departmentId]);

        // Re-seeding never resets a password that was changed.
        if (! $user->exists) {
            $user->password = self::DEMO_PASSWORD; // bcrypt through the "hashed" cast
        }

        $user->save();
    }
}
