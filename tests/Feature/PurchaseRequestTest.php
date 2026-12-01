<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Department;
use App\Models\PrAttachment;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class PurchaseRequestTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    private function create(array $payload)
    {
        return $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $payload);
    }

    public function test_server_computes_amounts_total_mode_and_route(): void
    {
        $lines = [$this->appLine(), $this->appLine()];
        $payload = $this->payload($lines);
        $payload['lines'][0] = ['app_line_id' => $lines[0]->id, 'quantity' => '3', 'unit_cost' => '19.99'];
        $payload['total'] = '1.00'; // ignored
        $payload['department_id'] = 1; // ignored

        $this->create($payload)
            ->assertCreated()
            ->assertJsonPath('data.total', '1059.97')
            ->assertJsonPath('data.lines.0.amount', '59.97')
            ->assertJsonPath('data.mode', 'Small Value Procurement')
            ->assertJsonPath('data.department.id', $this->unit->id)
            ->assertJsonPath('data.status', 'DRAFT')
            ->assertJsonPath('data.cobTrust', 'COB');
    }

    public function test_one_to_four_lines(): void
    {
        $this->create(['lines' => []])->assertUnprocessable();
        $four = [$this->appLine(), $this->appLine(), $this->appLine(), $this->appLine()];
        $this->create($this->payload($four))->assertCreated();
        $this->create($this->payload([...$four, $this->appLine()]))->assertUnprocessable();
    }

    public function test_lines_must_share_a_mode_be_distinct_and_belong_to_the_unit(): void
    {
        $a = $this->appLine();
        $this->create($this->payload([$a, $this->appLine('5000.00', 'Public Bidding')]))->assertUnprocessable();
        $this->create($this->payload([$a, $a]))->assertUnprocessable();
        $foreign = $this->appLine(unit: Department::where('slug', 'legal-office')->first());
        $this->create($this->payload([$foreign]))->assertUnprocessable();
        $this->assertSame(0, PurchaseRequest::count());
    }

    public function test_a_line_cannot_exceed_its_remaining_budget(): void
    {
        $this->create($this->payload([$this->appLine('500.00')], '500.01'))->assertUnprocessable();
        $this->create($this->payload([$this->appLine('500.00')], '500.00'))->assertCreated();
    }

    public function test_submission_is_blocked_until_all_six_files_exist(): void
    {
        $pr = $this->draft();

        foreach (PrAttachment::TYPES as $missing) {
            $this->attachAll($pr, [$missing]);
            PrAttachment::where('pr_id', $pr->id)->where('type', $missing)->delete();
            $this->act($this->endUser, $pr, 'submit')->assertUnprocessable();
            $this->assertSame('DRAFT', $pr->fresh()->status);
            $this->assertNull($pr->fresh()->pr_no);
        }

        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk()->assertJsonPath('data.status', 'PENDING_ADMIN_REC');
        $this->assertStringStartsWith('PRO IX-', $pr->fresh()->pr_no);
    }

    public function test_replacing_an_attachment_removes_the_old_file(): void
    {
        $pr = $this->draft();
        $this->attachAll($pr);
        $old = PrAttachment::where('pr_id', $pr->id)->where('type', 'CAF')->value('path');
        $this->attachAll($pr);

        Storage::disk('local')->assertMissing($old);
        $this->assertSame(6, $pr->attachments()->count());
    }

    public function test_disguised_files_are_refused(): void
    {
        $pr = $this->draft();

        foreach (['evil.php' => '<?php', 'fake.pdf' => '<?php echo 1;', 'page.html' => '<script></script>'] as $name => $body) {
            $this->actingAs($this->endUser)->post(
                "/api/purchase-requests/{$pr->id}/attachments/CAF",
                ['file' => UploadedFile::fake()->createWithContent($name, $body)],
                ['Accept' => 'application/json'],
            )->assertUnprocessable();
        }

        $this->assertSame(0, $pr->attachments()->count());
    }

    public function test_other_departments_cannot_read_edit_or_download(): void
    {
        $pr = $this->draft();
        $this->attachAll($pr);
        $outsider = User::factory()->endUserOf(Department::where('slug', 'legal-office')->first())->create();
        $ownLine = $this->appLine(unit: $outsider->department);

        $this->actingAs($outsider);
        $this->getJson("/api/purchase-requests/{$pr->id}")->assertNotFound();
        $this->getJson("/api/purchase-requests/{$pr->id}/attachments/CAF")->assertNotFound();
        $this->putJson("/api/purchase-requests/{$pr->id}", $this->payload([$ownLine]))->assertNotFound();
        $this->postJson("/api/purchase-requests/{$pr->id}/submit")->assertNotFound();
        $this->post("/api/purchase-requests/{$pr->id}/attachments/CAF", ['file' => $this->pdf()], ['Accept' => 'application/json'])->assertNotFound();

        $this->actingAs($this->officer(Role::BudgetOfficer))->get("/api/purchase-requests/{$pr->id}/attachments/CAF")->assertOk();
    }

    public function test_a_submitted_pr_is_frozen(): void
    {
        $pr = $this->draft();
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();

        $this->actingAs($this->endUser)->putJson("/api/purchase-requests/{$pr->id}", $this->payload([$this->appLine()]))->assertStatus(409);
        $this->actingAs($this->endUser)->post("/api/purchase-requests/{$pr->id}/attachments/CAF", ['file' => $this->pdf()], ['Accept' => 'application/json'])->assertStatus(409);
        $this->act($this->endUser, $pr, 'submit')->assertStatus(409);
    }

    public function test_only_end_users_create(): void
    {
        $line = $this->appLine();

        foreach (Role::cases() as $role) {
            if ($role !== Role::EndUser) {
                $this->actingAs($this->officer($role))->postJson('/api/purchase-requests', $this->payload([$line]))->assertForbidden();
            }
        }
    }
}
