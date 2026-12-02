<?php

namespace Tests\Feature;

use App\Domain\XlsxReader;
use App\Enums\Role;
use App\Models\AuditLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class AppExportTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    public function test_the_bac_secretariat_downloads_a_workbook_that_matches_the_registry(): void
    {
        $line = $this->appLine('900000.00', 'Agency-to-Agency');
        $pr = $this->toFinalApproval('5000.00', 'Agency-to-Agency', $line);
        $this->act($this->finalApprover($pr), $pr, 'approve')->assertOk();

        $response = $this->actingAs($this->officer(Role::BacSecretariat))->get('/api/app-export')->assertOk();
        $this->assertStringContainsString('IntelliProc-APP-backup-', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('no-store', $response->headers->get('cache-control'));

        $rows = XlsxReader::firstSheet($response->baseResponse->getFile()->getPathname());
        $this->assertSame('Approved Amount', $rows[1][9]);
        $this->assertSame($this->unit->name, $rows[2][2]);
        $this->assertSame('900000.00', $rows[2][9]);
        $this->assertSame('895000.00', $rows[2][11]);
        $this->assertSame('5000.00', $rows[2][12]);

        $this->assertSame(1, AuditLog::where('entity_type', 'app_export')->count());
    }

    public function test_nobody_else_can_download_it(): void
    {
        $this->appLine();

        $this->actingAs($this->endUser)->get('/api/app-export')->assertForbidden();
        foreach ([Role::BudgetOfficer, Role::Rvp, Role::Gsu, Role::AdminOfficer] as $role) {
            $this->actingAs($this->officer($role))->get('/api/app-export')->assertForbidden();
        }
        $this->assertSame(0, AuditLog::where('entity_type', 'app_export')->count());
    }

    public function test_a_guest_is_refused(): void
    {
        $this->getJson('/api/app-export')->assertUnauthorized();
    }
}
