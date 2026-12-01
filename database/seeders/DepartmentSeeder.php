<?php

namespace Database\Seeders;

use App\Models\Department;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DepartmentSeeder extends Seeder
{
    /** Exactly the list in the process document (25 names). */
    public const NAMES = [
        'Accreditation and Quality Assurance Section',
        'Public Affairs Unit',
        'Field Operations Division',
        'Health Care Development and Management Division',
        'Reach Out',
        'Membership Section',
        'Collection Section',
        'Administrative Services Section',
        'Benefit Administration Section',
        'Fund Management Section',
        'General Services Unit',
        'Gender and Development',
        'Human Resource Unit',
        'Management Services Division',
        'Planning Unit',
        'Legal Office',
        'Information Technology and Management Section',
        'PFINMAREP',
        'Office of the Regional Vice President',
        'PCARES',
        'PhilHealth Express',
        'LHIO - Zamboanga City',
        'LHIO - Zamboanga del Sur',
        'LHIO - Zamboanga Sibugay',
        'LHIO - Zamboanga del Norte',
    ];

    public function run(): void
    {
        foreach (self::NAMES as $name) {
            Department::updateOrCreate(['slug' => Str::slug($name)], ['name' => $name]);
        }
    }
}
