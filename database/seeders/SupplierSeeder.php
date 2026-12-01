<?php

namespace Database\Seeders;

use App\Models\Supplier;
use Illuminate\Database\Seeder;

/** The three demo suppliers from the original frontend (SEED_SUPPLIERS). */
class SupplierSeeder extends Seeder
{
    public function run(): void
    {
        $suppliers = [
            ['SUP-001', 'Apex Infotech Solutions Inc.', 'Carlos Tan (0917-889-1234)', 'sales@apexinfotech.ph', 'Veterans Ave., Zamboanga City', 'BP-ZAM-2026-9921', 'PhilGEPS-PLAT-88421'],
            ['SUP-002', 'Zamboanga Office Essentials & Furniture Corp.', 'Luzviminda Cruz (0920-555-8765)', 'quotes@zoefurniture.com', 'Mayor Jaldon St., Zamboanga City', 'BP-ZAM-2026-4412', 'PhilGEPS-RED-10928'],
            ['SUP-003', 'Mindanao Premier System Solutions', 'Engr. Ronald Diaz (0918-223-9081)', 'info@mpssolutions.ph', 'Gov. Camins Rd., Zamboanga City', 'BP-ZAM-2026-7810', 'PhilGEPS-PLAT-33019'],
        ];

        foreach ($suppliers as [$code, $name, $contact, $email, $address, $permit, $philgeps]) {
            Supplier::updateOrCreate(['code' => $code], [
                'name' => $name,
                'contact' => $contact,
                'email' => $email,
                'address' => $address,
                'business_permit' => $permit,
                'philgeps_no' => $philgeps,
                'tax_return' => 'ITR-2025-Verified',
                'status' => 'Active',
            ]);
        }
    }
}
