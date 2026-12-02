<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\BudgetLedgerEntry;
use App\Models\PurchaseRequest;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsProcurement;
use Tests\TestCase;

class ValidationEdgeCaseTest extends TestCase
{
    use BuildsProcurement, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpProcurement();
    }

    private function create(array $line)
    {
        $app = $this->appLine('900000.00');

        return $this->actingAs($this->endUser)->postJson('/api/purchase-requests', ['lines' => [['app_line_id' => $app->id, 'unit' => 'lot'] + $line]]);
    }

    /** @return array<string, array{0: array<string, mixed>}> */
    public static function badLines(): array
    {
        return [
            'zero cost' => [['quantity' => '1', 'unit_cost' => '0.00']],
            'zero quantity' => [['quantity' => '0', 'unit_cost' => '10.00']],
            'negative cost' => [['quantity' => '1', 'unit_cost' => '-5.00']],
            'three decimals' => [['quantity' => '1', 'unit_cost' => '10.005']],
            'thousands separator' => [['quantity' => '1', 'unit_cost' => '1,000.00']],
            'scientific notation' => [['quantity' => '1', 'unit_cost' => '1e3']],
            'letters' => [['quantity' => '1', 'unit_cost' => 'abc']],
            'array value' => [['quantity' => '1', 'unit_cost' => ['10.00']]],
            'fourteen digits' => [['quantity' => '1', 'unit_cost' => '12345678901234.00']],
            'quantity too long' => [['quantity' => '1234567890', 'unit_cost' => '1.00']],
            'missing quantity' => [['unit_cost' => '10.00']],
            'empty cost' => [['quantity' => '1', 'unit_cost' => '']],
            'long unit' => [['quantity' => '1', 'unit_cost' => '10.00', 'unit' => str_repeat('x', 41)]],
        ];
    }

    /** @dataProvider badLines */
    public function test_bad_amounts_are_refused_and_nothing_is_saved(array $line): void
    {
        $this->create($line)->assertUnprocessable();
        $this->assertSame(0, PurchaseRequest::count());
    }

    public function test_the_money_is_computed_exactly_on_the_server(): void
    {
        $this->create(['quantity' => '0.5', 'unit_cost' => '0.05'])->assertCreated()->assertJsonPath('data.total', '0.03'); // 0.025 rounds half up
        $this->create(['quantity' => '3', 'unit_cost' => 19.99])->assertCreated()->assertJsonPath('data.total', '59.97');   // a JSON number, not a string
        $this->create(['quantity' => '1', 'unit_cost' => '900000.00'])->assertCreated()->assertJsonPath('data.total', '900000.00');
    }

    public function test_text_fields_have_length_limits(): void
    {
        $app = $this->appLine('900000.00');
        $base = ['lines' => [['app_line_id' => $app->id, 'quantity' => '1', 'unit_cost' => '10.00']]];

        $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $base + ['purpose' => str_repeat('a', 2001)])->assertUnprocessable();
        $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $base + ['notes' => str_repeat('a', 2001)])->assertUnprocessable();
        $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $base + ['division' => str_repeat('a', 151)])->assertUnprocessable();
        $this->actingAs($this->endUser)->postJson('/api/purchase-requests', $base + ['purpose' => ['x']])->assertUnprocessable();
    }

    public function test_html_in_text_is_stored_as_text_and_returned_unchanged(): void
    {
        $app = $this->appLine('900000.00');
        $text = '<script>alert(1)</script>';
        $id = $this->actingAs($this->endUser)->postJson('/api/purchase-requests', ['lines' => [['app_line_id' => $app->id, 'quantity' => '1', 'unit_cost' => '10.00']], 'purpose' => $text])
            ->assertCreated()->json('data.id');

        // The page escapes it when drawing; the API must not rewrite or reject it.
        $this->actingAs($this->endUser)->getJson("/api/purchase-requests/{$id}")->assertJsonPath('data.purpose', $text);
    }

    public function test_remarks_are_required_to_return_and_have_a_limit(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $admin = $this->officer(Role::AdminOfficer);

        $this->act($admin, $pr, 'return')->assertUnprocessable();
        $this->act($admin, $pr, 'return', ['remarks' => '   '])->assertUnprocessable();
        $this->act($admin, $pr, 'return', ['remarks' => str_repeat('a', 2001)])->assertUnprocessable();
        $this->assertSame('PENDING_ADMIN_REC', $pr->fresh()->status);
    }

    public function test_budget_encoding_rejects_bad_codes_and_limits(): void
    {
        $pr = $this->draft('1000.00');
        $this->attachAll($pr);
        $this->act($this->endUser, $pr, 'submit')->assertOk();
        $this->act($this->officer(Role::AdminOfficer), $pr, 'endorse')->assertOk();
        $budget = $this->officer(Role::BudgetOfficer);

        $this->act($budget, $pr, 'encode-budget', [])->assertUnprocessable();
        $this->act($budget, $pr, 'encode-budget', ['expense_code' => ''])->assertUnprocessable();
        $this->act($budget, $pr, 'encode-budget', ['expense_code' => str_repeat('9', 61)])->assertUnprocessable();
        $this->act($budget, $pr, 'encode-budget', ['expense_code' => '50203010', 'budget_limit' => '-1'])->assertUnprocessable();
        $this->act($budget, $pr, 'encode-budget', ['expense_code' => '50203010', 'budget_limit' => '1.234'])->assertUnprocessable();
        $this->assertSame('PENDING_BUDGET', $pr->fresh()->status);
        $this->assertSame(0, BudgetLedgerEntry::count());
    }

    public function test_ids_in_the_url_must_be_numbers(): void
    {
        $this->actingAs($this->endUser);
        $this->getJson('/api/purchase-requests/abc')->assertNotFound();
        $this->getJson('/api/purchase-requests/999999')->assertNotFound();
        $this->getJson('/api/purchase-requests/1%20OR%201=1')->assertNotFound();
        $this->getJson('/api/purchase-requests/1/reconciliation/proofs/-1')->assertNotFound();
    }
}
