<?php

namespace App\Http\Controllers\Api;

use App\Domain\Money;
use App\Domain\XlsxWriter;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Backup of the APP registry and its budget ledger as an .xlsx workbook. */
class AppExportController extends Controller
{
    public function __invoke(Request $request): BinaryFileResponse
    {
        $lines = DB::table('app_lines')
            ->join('departments', 'departments.id', '=', 'app_lines.department_id')
            ->join('app_imports', 'app_imports.id', '=', 'app_lines.import_id')
            ->orderBy('app_lines.id')
            ->get(['app_lines.*', 'departments.name as unit', 'app_imports.fiscal_year']);

        $ledger = DB::table('budget_ledger')
            ->join('departments', 'departments.id', '=', 'budget_ledger.department_id')
            ->leftJoin('purchase_requests', 'purchase_requests.id', '=', 'budget_ledger.pr_id')
            ->orderBy('budget_ledger.id')
            ->get(['budget_ledger.*', 'departments.name as unit', 'purchase_requests.pr_no']);

        $appRows = [['ID', 'Fiscal Year', 'Unit', 'Mode of Procurement', 'Project Title', 'Description', 'Fund Source', 'Start', 'End', 'Approved Amount', 'Ceiling', 'Remaining', 'Used or Reserved']];

        foreach ($lines as $line) {
            $used = Money::decimal(Money::centavos((string) $line->amount) - Money::centavos((string) $line->remaining));
            $appRows[] = [
                $line->id, (int) $line->fiscal_year, $line->unit, $line->mode, $line->project_title, $line->description, $line->fund_source,
                $line->procurement_start, $line->procurement_end,
                ['money', $line->amount], ['money', $line->ceiling], ['money', $line->remaining], ['money', $used],
            ];
        }

        $ledgerRows = [['ID', 'When', 'Unit', 'APP Line ID', 'PR No.', 'Type', 'Amount', 'Balance After', 'Reference']];

        foreach ($ledger as $entry) {
            $ledgerRows[] = [
                $entry->id, $entry->at, $entry->unit, $entry->app_line_id, $entry->pr_no, $entry->type,
                ['money', $entry->amount], ['money', $entry->balance_after], $entry->ref,
            ];
        }

        $path = tempnam(sys_get_temp_dir(), 'app-backup-');
        XlsxWriter::write($path, ['APP Lines' => $appRows, 'Budget Ledger' => $ledgerRows]);

        AuditLog::create([
            'actor_id' => $request->user()->id,
            'entity_type' => 'app_export',
            'entity_id' => 0,
            'payload' => ['action' => 'export_app', 'lines' => count($appRows) - 1, 'ledger_entries' => count($ledgerRows) - 1],
            'at' => now(),
        ]);

        return response()
            ->download($path, 'IntelliProc-APP-backup-'.now()->format('Ymd-His').'.xlsx', [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Cache-Control' => 'no-store',
            ])
            ->deleteFileAfterSend();
    }
}
