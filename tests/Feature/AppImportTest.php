<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\AppImport;
use App\Models\AppLine;
use App\Models\Department;
use App\Models\User;
use Database\Seeders\DepartmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class AppImportTest extends TestCase
{
    use RefreshDatabase;

    private User $secretariat;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DepartmentSeeder::class);
        $this->secretariat = User::factory()->role(Role::BacSecretariat)->create();
    }

    private function sample(): UploadedFile
    {
        return new UploadedFile(base_path('docs-samples/APP-Sample-data.xlsx'), 'APP-Sample-data.xlsx', null, null, true);
    }

    private function send(string $url, UploadedFile $file)
    {
        return $this->actingAs($this->secretariat)->post($url, ['file' => $file], ['Accept' => 'application/json']);
    }

    private function allDepartments(): UploadedFile
    {
        return new UploadedFile(base_path('docs-samples/APP-FY2026-all-departments-7-modes.xlsx'), 'APP-FY2026-all-departments-7-modes.xlsx', null, null, true);
    }

    public function test_the_all_departments_workbook_gives_every_unit_all_seven_modes(): void
    {
        $this->send('/api/app-imports', $this->allDepartments())->assertCreated();

        $this->assertSame(27 + 25 * 7, AppLine::count());
        $this->assertSame('149692824.04', (string) AppImport::sole()->total_amount);

        $modes = array_keys(\App\Domain\Modes::GROUPS);
        $this->assertCount(7, $modes);

        foreach (Department::all() as $department) {
            $demo = AppLine::where('department_id', $department->id)->where('description', 'like', 'DEMO (%')->pluck('mode')->all();
            $this->assertEqualsCanonicalizing($modes, $demo, $department->name);
        }

        // Same file again changes nothing; the sample cannot replace it for the same year.
        $this->send('/api/app-imports', $this->allDepartments())->assertOk();
        $this->assertSame(27 + 25 * 7, AppLine::count());
        $this->send('/api/app-imports', $this->sample())->assertUnprocessable();
    }

    public function test_preview_reports_without_writing(): void
    {
        $this->send('/api/app-imports/preview', $this->sample())
            ->assertOk()
            ->assertJsonPath('report.fiscal_year', 2026)
            ->assertJsonPath('report.errors', [])
            ->assertJsonPath('report.total', '12192824.04')
            ->assertJsonCount(27, 'report.lines');

        $this->assertSame(0, AppLine::count());
    }

    public function test_import_distributes_lines_to_units(): void
    {
        $this->send('/api/app-imports', $this->sample())->assertCreated();

        $this->assertSame(27, AppLine::count());
        $itms = Department::where('slug', 'information-technology-and-management-section')->first();
        $this->assertSame(3, AppLine::where('department_id', $itms->id)->count());
        $line = AppLine::where('amount', '910800.00')->firstOrFail();
        $this->assertSame('Direct Retail Purchase', $line->mode);
        $this->assertSame('910800.00', $line->remaining);
    }

    public function test_uploading_the_same_file_twice_does_not_double_budgets(): void
    {
        $this->send('/api/app-imports', $this->sample())->assertCreated();
        $this->send('/api/app-imports', $this->sample())->assertOk()->assertJsonPath('created', false);

        $this->assertSame(27, AppLine::count());
        $this->assertSame(1, AppImport::count());
    }

    public function test_a_different_file_for_the_same_year_is_refused(): void
    {
        $this->send('/api/app-imports', $this->sample())->assertCreated();
        AppImport::query()->update(['file_hash' => str_repeat('0', 64)]);

        $this->send('/api/app-imports', $this->sample())->assertUnprocessable();
        $this->assertSame(27, AppLine::count());
    }

    public function test_non_workbooks_are_refused(): void
    {
        $this->send('/api/app-imports', UploadedFile::fake()->createWithContent('app.xlsx', 'not a workbook'))
            ->assertUnprocessable();

        $this->assertSame(0, AppLine::count());
    }

    public function test_only_the_bac_secretariat_may_upload(): void
    {
        foreach (Role::cases() as $role) {
            if ($role === Role::BacSecretariat) {
                continue;
            }

            $this->actingAs(User::factory()->role($role)->create())
                ->post('/api/app-imports', ['file' => $this->sample()], ['Accept' => 'application/json'])
                ->assertForbidden();
        }

        $this->assertSame(0, AppLine::count());
    }
}
