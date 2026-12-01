<?php

namespace App\Services;

use App\Domain\Money;
use App\Domain\Workflow\Statuses;
use App\Domain\Workflow\Transitions;
use App\Exceptions\RuleViolation;
use App\Models\AppLine;
use App\Models\AuditLog;
use App\Models\PrAttachment;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class PurchaseRequestService
{
    public const MAX_LINES = 4;

    public function __construct(
        private readonly WorkflowService $workflow,
        private readonly BudgetService $budget,
        private readonly FileStore $files,
    ) {}

    public function create(array $data, User $user): PurchaseRequest
    {
        return DB::transaction(function () use ($data, $user) {
            $pr = new PurchaseRequest;
            $pr->forceFill([
                'department_id' => $user->department_id,
                'created_by' => $user->id,
                'status' => Statuses::DRAFT,
                'current_step_role' => Statuses::stepRole(Statuses::DRAFT),
            ]);

            $this->fill($pr, $data);

            AuditLog::create([
                'actor_id' => $user->id,
                'entity_type' => 'purchase_request',
                'entity_id' => $pr->id,
                'to_status' => Statuses::DRAFT,
                'payload' => ['action' => 'create'],
                'at' => now(),
            ]);

            return $pr;
        });
    }

    public function update(PurchaseRequest $pr, array $data, User $user): PurchaseRequest
    {
        return DB::transaction(function () use ($pr, $data, $user) {
            $pr = $this->lockEditable($pr, $user);
            $this->fill($pr, $data);

            AuditLog::create([
                'actor_id' => $user->id,
                'entity_type' => 'purchase_request',
                'entity_id' => $pr->id,
                'from_status' => $pr->status,
                'to_status' => $pr->status,
                'payload' => ['action' => 'update', 'total' => $pr->total],
                'at' => now(),
            ]);

            return $pr;
        });
    }

    public function attach(PurchaseRequest $pr, string $type, UploadedFile $file, User $user): PrAttachment
    {
        $stored = null;
        $replaced = null;

        try {
            $attachment = DB::transaction(function () use ($pr, $type, $file, $user, &$stored, &$replaced) {
                $pr = $this->lockEditable($pr, $user);
                $existing = $pr->attachments()->where('type', $type)->first();
                $replaced = $existing?->path;
                $stored = $this->files->put($file, "prs/{$pr->id}");

                $attachment = PrAttachment::updateOrCreate(
                    ['pr_id' => $pr->id, 'type' => $type],
                    $stored + ['uploaded_by' => $user->id],
                );

                AuditLog::create([
                    'actor_id' => $user->id,
                    'entity_type' => 'purchase_request',
                    'entity_id' => $pr->id,
                    'from_status' => $pr->status,
                    'to_status' => $pr->status,
                    'payload' => ['action' => 'attach', 'type' => $type, 'file' => $stored['original_name']],
                    'at' => now(),
                ]);

                return $attachment;
            });
        } catch (\Throwable $e) {
            $this->files->delete($stored['path'] ?? null);

            throw $e;
        }

        $this->files->delete($replaced);

        return $attachment;
    }

    /** Draft or returned PR to the first reviewer. Blocked until all six files exist. */
    public function submit(PurchaseRequest $pr, User $user): PurchaseRequest
    {
        return $this->workflow->apply($this->prepareRoute($pr), 'submit', $user, [], function (PurchaseRequest $pr) {
            $missing = array_diff(PrAttachment::TYPES, $pr->attachments()->pluck('type')->all());

            if ($missing !== []) {
                throw new RuleViolation('Attach all six supporting documents first. Missing: '.implode(', ', $missing).'.');
            }

            if ($pr->lines()->count() === 0) {
                throw new RuleViolation('The PR has no APP line items.');
            }

            $this->budget->assertWithinCeiling($pr);

            $pr->pr_no ??= $this->nextNumber();
            $pr->submitted_at = now();
        });
    }

    /** The threshold route is derived from the stored total, never from the request. */
    private function prepareRoute(PurchaseRequest $pr): PurchaseRequest
    {
        $pr = $pr->fresh();

        if (Statuses::isEditable($pr->status)) {
            $pr->route = Transitions::route($pr->total);
            $pr->save();
        }

        return $pr;
    }

    private function lockEditable(PurchaseRequest $pr, User $user): PurchaseRequest
    {
        $pr = PurchaseRequest::lockForUpdate()->findOrFail($pr->id);

        abort_unless($user->canSeeDepartment($pr->department_id), 404);

        if (! Statuses::isEditable($pr->status)) {
            throw new RuleViolation('Only a draft or returned PR can be changed.', 409);
        }

        return $pr;
    }

    /** Validates the chosen APP lines and writes header and lines. */
    private function fill(PurchaseRequest $pr, array $data): void
    {
        $items = array_values($data['lines']);
        $ids = array_map(fn ($item) => (int) $item['app_line_id'], $items);

        if (count($items) < 1 || count($items) > self::MAX_LINES) {
            throw new RuleViolation('A PR takes 1 to '.self::MAX_LINES.' APP line items.');
        }

        if (count(array_unique($ids)) !== count($ids)) {
            throw new RuleViolation('The same APP line was chosen twice.');
        }

        // Only this department's lines can be found at all.
        $appLines = AppLine::where('department_id', $pr->department_id)->whereIn('id', $ids)->get()->keyBy('id');

        if ($appLines->count() !== count($ids)) {
            throw new RuleViolation('Choose APP line items that belong to your department.');
        }

        if ($appLines->pluck('mode')->unique()->count() !== 1) {
            throw new RuleViolation('All lines of a PR must share the same Mode of Procurement.');
        }

        $total = 0;
        $rows = [];

        foreach ($items as $item) {
            $appLine = $appLines[(int) $item['app_line_id']];

            try {
                $amount = Money::multiply((string) $item['quantity'], (string) $item['unit_cost']);
            } catch (InvalidArgumentException $e) {
                throw new RuleViolation($e->getMessage());
            }

            if ($amount <= 0) {
                throw new RuleViolation('Each line needs a quantity and unit cost above zero.');
            }

            if ($amount > Money::centavos($appLine->remaining)) {
                throw new RuleViolation("\"{$appLine->description}\" exceeds its remaining APP budget of ₱{$appLine->remaining}.");
            }

            $total += $amount;
            $rows[] = [
                'app_line_id' => $appLine->id,
                'unit' => $item['unit'] ?? null,
                'quantity' => (string) $item['quantity'],
                'unit_cost' => (string) $item['unit_cost'],
                'description' => $appLine->description,
                'amount' => Money::decimal($amount),
            ];
        }

        if ($total > Money::MAX) {
            throw new RuleViolation('The total is too large.');
        }

        $pr->fill([
            'mode' => $appLines->first()->mode,
            'cob_trust' => mb_substr($appLines->pluck('fund_source')->filter()->unique()->implode(' / '), 0, 20) ?: null,
            'division' => $data['division'] ?? null,
            'purpose' => $data['purpose'] ?? null,
            'notes' => $data['notes'] ?? null,
        ]);
        $pr->total = Money::decimal($total);
        $pr->route = Transitions::route($pr->total);
        $pr->save();

        $pr->lines()->delete();
        $pr->lines()->createMany($rows);
    }

    /** "PRO IX-2026-001", the format the frontend already shows. */
    private function nextNumber(): string
    {
        $year = (int) now()->format('Y');
        DB::table('document_sequences')->insertOrIgnore(['name' => 'PR', 'year' => $year, 'last_number' => 0]);
        $sequence = DB::table('document_sequences')->where(['name' => 'PR', 'year' => $year])->lockForUpdate()->first();
        $number = $sequence->last_number + 1;
        DB::table('document_sequences')->where('id', $sequence->id)->update(['last_number' => $number]);

        return sprintf('PRO IX-%d-%03d', $year, $number);
    }
}
