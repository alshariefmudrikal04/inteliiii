<?php

namespace App\Services;

use App\Domain\AppSheetParser;
use App\Domain\Money;
use App\Domain\XlsxReader;
use App\Exceptions\RuleViolation;
use App\Models\AppImport;
use App\Models\AppLine;
use App\Models\AuditLog;
use App\Models\Department;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class AppImportService
{
    /** Parses and validates without writing anything. */
    public function preview(UploadedFile $file, ?int $fiscalYear = null): array
    {
        try {
            $rows = XlsxReader::firstSheet($file->getRealPath());
        } catch (RuntimeException $e) {
            throw new RuleViolation($e->getMessage());
        }

        $report = AppSheetParser::parse(
            $rows,
            config('procurement.unit_aliases'),
            Department::pluck('name')->all(),
        );

        if ($report['fiscal_year'] !== null && $fiscalYear !== null && $report['fiscal_year'] !== $fiscalYear) {
            $report['errors'][] = ['row' => 0, 'message' => "The workbook is for FY {$report['fiscal_year']}, not FY {$fiscalYear}."];
        }

        $report['fiscal_year'] ??= $fiscalYear;

        if ($report['fiscal_year'] === null) {
            $report['errors'][] = ['row' => 0, 'message' => 'The fiscal year was not found in the workbook. Enter it.'];
        }

        $report['file_hash'] = hash_file('sha256', $file->getRealPath());
        $existing = AppImport::where('fiscal_year', $report['fiscal_year'])->first();
        $report['already_imported'] = $existing?->file_hash === $report['file_hash'];

        if ($existing && ! $report['already_imported']) {
            $report['errors'][] = ['row' => 0, 'message' => "An APP for FY {$report['fiscal_year']} is already loaded. A different file cannot replace it."];
        }

        return $report;
    }

    /** @return array{import: AppImport, created: bool, report: array} */
    public function import(UploadedFile $file, ?int $fiscalYear, User $user): array
    {
        $report = $this->preview($file, $fiscalYear);

        if ($report['already_imported']) {
            // Same file again: nothing changes.
            return ['import' => AppImport::where('fiscal_year', $report['fiscal_year'])->firstOrFail(), 'created' => false, 'report' => $report];
        }

        if ($report['errors'] !== []) {
            return ['import' => null, 'created' => false, 'report' => $report];
        }

        try {
            $import = DB::transaction(fn () => $this->store($report, $file->getClientOriginalName(), $user));
        } catch (UniqueConstraintViolationException) {
            throw new RuleViolation('This fiscal year was imported by someone else just now. Reload the registry.', 409);
        }

        return ['import' => $import, 'created' => true, 'report' => $report];
    }

    private function store(array $report, string $name, User $user): AppImport
    {
        $import = AppImport::create([
            'fiscal_year' => $report['fiscal_year'],
            'file_hash' => $report['file_hash'],
            'uploaded_by' => $user->id,
            'status' => 'IMPORTED',
            'error_report' => ['warnings' => $report['warnings']],
            'original_name' => mb_substr($name, 0, 255),
            'line_count' => count($report['lines']),
            'total_amount' => $report['total'],
        ]);

        $departments = Department::pluck('id', 'name');

        foreach ($report['lines'] as $line) {
            AppLine::create([
                'import_id' => $import->id,
                'department_id' => $departments[$line['department']],
                'mode' => $line['mode'],
                'project_title' => $line['project_title'],
                'description' => $line['description'],
                'fund_source' => $line['fund_source'],
                'procurement_start' => $line['procurement_start'],
                'procurement_end' => $line['procurement_end'],
                'amount' => $line['amount'],
                'ceiling' => $line['amount'],
                'remaining' => Money::decimal(Money::centavos($line['amount'])),
                'source_row_key' => $line['source_row_key'],
            ]);
        }

        AuditLog::create([
            'actor_id' => $user->id,
            'entity_type' => 'app_import',
            'entity_id' => $import->id,
            'to_status' => 'IMPORTED',
            'payload' => ['file' => $import->original_name, 'lines' => $import->line_count, 'total' => $report['total']],
            'at' => now(),
        ]);

        return $import;
    }
}
