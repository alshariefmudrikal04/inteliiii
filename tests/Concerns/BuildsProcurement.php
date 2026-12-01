<?php

namespace Tests\Concerns;

use App\Enums\Role;
use App\Models\AppLine;
use App\Models\Department;
use App\Models\PrAttachment;
use App\Models\PurchaseRequest;
use App\Models\User;
use Database\Seeders\DepartmentSeeder;
use Database\Seeders\WorkflowTransitionSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

trait BuildsProcurement
{
    protected Department $unit;

    protected User $endUser;

    protected function setUpProcurement(): void
    {
        Storage::fake('local');
        $this->seed([DepartmentSeeder::class, WorkflowTransitionSeeder::class]);
        $this->unit = Department::where('slug', 'planning-unit')->firstOrFail();
        $this->endUser = User::factory()->endUserOf($this->unit)->create();
    }

    protected function officer(Role $role): User
    {
        return User::where('role_id', $role->value)->first() ?? User::factory()->role($role)->create();
    }

    protected function appLine(string $amount = '50000.00', string $mode = 'Small Value Procurement', ?Department $unit = null): AppLine
    {
        return AppLine::factory()->create([
            'department_id' => ($unit ?? $this->unit)->id,
            'mode' => $mode,
            'amount' => $amount,
            'ceiling' => $amount,
            'remaining' => $amount,
        ]);
    }

    protected function pdf(string $name = 'doc.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, "%PDF-1.4\n%test\n");
    }

    protected function payload(array $lines, string $cost = '1000.00'): array
    {
        return ['lines' => array_map(fn (AppLine $line) => [
            'app_line_id' => $line->id, 'unit' => 'lot', 'quantity' => '1', 'unit_cost' => $cost,
        ], $lines)];
    }

    protected function draft(string $cost = '1000.00', string $mode = 'Small Value Procurement', ?AppLine $line = null): PurchaseRequest
    {
        $line ??= $this->appLine('900000.00', $mode);
        $id = $this->actingAs($this->endUser)
            ->postJson('/api/purchase-requests', $this->payload([$line], $cost))
            ->assertCreated()
            ->json('data.id');

        return PurchaseRequest::findOrFail($id);
    }

    protected function attachAll(PurchaseRequest $pr, array $except = []): void
    {
        foreach (array_diff(PrAttachment::TYPES, $except) as $type) {
            $this->actingAs($this->endUser)
                ->post("/api/purchase-requests/{$pr->id}/attachments/{$type}", ['file' => $this->pdf()], ['Accept' => 'application/json'])
                ->assertOk();
        }
    }

    protected function act(User $user, PurchaseRequest $pr, string $path, array $data = []): TestResponse
    {
        return $this->actingAs($user)->postJson("/api/purchase-requests/{$pr->id}/{$path}", $data);
    }

    /** A submitted PR moved to the final approver's desk. */
    protected function toFinalApproval(string $cost = '1000.00', string $mode = 'Small Value Procurement', ?AppLine $line = null): PurchaseRequest
    {
        $pr = $this->draft($cost, $mode, $line);
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $first = $pr->fresh()->route === 'LT200K' ? Role::AdminOfficer : Role::DivisionChief;
        $this->act($this->officer($first), $pr, 'endorse')->assertOk();
        $this->act($this->officer(Role::BudgetOfficer), $pr, 'encode-budget', ['expense_code' => '50203010'])->assertOk();

        return $pr->fresh();
    }

    protected function finalApprover(PurchaseRequest $pr): User
    {
        return $this->officer($pr->route === 'LT200K' ? Role::DivisionChief : Role::Rvp);
    }
}
