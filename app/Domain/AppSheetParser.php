<?php

namespace App\Domain;

use DateTimeImmutable;
use DateTimeZone;

/** Turns the rows of the official APP workbook into budget lines plus a report. */
final class AppSheetParser
{
    /** field => how its header starts */
    private const HEADERS = [
        'title' => 'project title',
        'unit' => 'end-user or implementing unit',
        'description' => 'general description of the project',
        'long_description' => 'general description of the procurement project',
        'mode' => 'mode of procurement',
        'start' => 'start of procurement',
        'end' => 'end of procurement',
        'fund' => 'source of fund',
        'amount' => 'estimated budget',
    ];

    private const REQUIRED = ['unit', 'description', 'mode', 'fund', 'amount'];

    /**
     * @param  array<int, array<int, string>>  $rows
     * @param  array<string, string>  $aliases
     * @param  list<string>  $departments
     * @return array{fiscal_year: ?int, lines: list<array>, errors: list<array>, warnings: list<array>, total: string}
     */
    public static function parse(array $rows, array $aliases, array $departments): array
    {
        $result = ['fiscal_year' => null, 'lines' => [], 'errors' => [], 'warnings' => [], 'total' => '0.00'];
        $columns = [];
        $headerRow = null;

        foreach ($rows as $number => $cells) {
            foreach ($cells as $value) {
                if ($result['fiscal_year'] === null && preg_match('/ANNUAL PROCUREMENT PLAN FOR FY\s*(\d{4})/i', $value, $m)) {
                    $result['fiscal_year'] = (int) $m[1];
                }
            }

            $found = self::headers($cells);

            if (isset($found['unit'], $found['mode'])) {
                $headerRow = $number;
                $columns = $found;
                break;
            }
        }

        if ($headerRow === null) {
            $result['errors'][] = self::issue(0, 'The APP column headings were not found. Use the official APP workbook.');

            return $result;
        }

        foreach (self::REQUIRED as $field) {
            if (! isset($columns[$field])) {
                $result['errors'][] = self::issue($headerRow, 'Missing column: "'.self::HEADERS[$field].'".');
            }
        }

        if ($result['errors'] !== []) {
            return $result;
        }

        $total = 0;
        $printedTotals = [];
        $inFooter = false;
        $seen = [];

        foreach ($rows as $number => $cells) {
            if ($number <= $headerRow) {
                continue;
            }

            $get = fn (string $field) => isset($columns[$field]) ? self::clean($cells[$columns[$field]] ?? '') : '';

            if (preg_grep('/^\s*total amount/i', $cells)) {
                $inFooter = true;
                $printedTotals[] = $get('amount');
            }

            $unit = $get('unit');
            $mode = $get('mode');
            $amount = $get('amount');
            $description = $get('description') ?: $get('long_description');

            if ($inFooter || preg_match('/^column \d+$/i', $get('title'))) {
                continue;
            }

            // Section headings and notes carry no unit, mode or amount.
            if ($unit === '' && $mode === '' && $amount === '') {
                continue;
            }

            $problems = [];
            $department = $unit === '' ? null : Units::resolve($unit, $aliases, $departments);
            $canonicalMode = $mode === '' ? null : Modes::normalize($mode);
            $centavos = self::amount($amount);

            if ($department === null) {
                $problems[] = $unit === '' ? 'End-User unit is blank.' : "Unknown End-User unit \"{$unit}\".";
            }
            if ($canonicalMode === null) {
                $problems[] = $mode === '' ? 'Mode of Procurement is blank.' : "Unknown Mode of Procurement \"{$mode}\".";
            }
            if ($centavos === null) {
                $problems[] = "Estimated budget must be a positive peso amount (found \"{$amount}\").";
            }
            if ($description === '') {
                $problems[] = 'Description is blank.';
            }

            if ($problems !== []) {
                foreach ($problems as $problem) {
                    $result['errors'][] = self::issue($number, $problem);
                }

                continue;
            }

            $dates = [];

            foreach (['start', 'end'] as $field) {
                $raw = $get($field);
                $dates[$field] = self::date($raw);

                if ($raw !== '' && $dates[$field] === null) {
                    $result['warnings'][] = self::issue($number, "Date \"{$raw}\" was not understood and was left blank.");
                }
            }

            $identity = implode('|', [$department, $canonicalMode, $get('title'), $description, $get('fund')]);
            $seen[$identity] = ($seen[$identity] ?? 0) + 1;
            $total += $centavos;

            $result['lines'][] = [
                'row' => $number,
                'department' => $department,
                'mode' => $canonicalMode,
                'project_title' => mb_substr($get('title'), 0, 255) ?: null,
                'description' => $description,
                'fund_source' => mb_substr($get('fund'), 0, 20) ?: null,
                'procurement_start' => $dates['start'],
                'procurement_end' => $dates['end'],
                'amount' => Money::decimal($centavos),
                'source_row_key' => hash('sha256', $identity.'|'.$seen[$identity]),
            ];
        }

        $result['total'] = Money::decimal($total);

        if ($result['lines'] === [] && $result['errors'] === []) {
            $result['errors'][] = self::issue($headerRow, 'No APP line items were found.');
        }

        $printed = array_filter(array_map(self::amount(...), $printedTotals), fn ($v) => $v !== null);

        if ($result['errors'] === [] && $printed !== [] && ! in_array($total, $printed, true)) {
            $result['warnings'][] = self::issue(0, 'The sum of the lines ('.$result['total'].') differs from the total printed in the workbook.');
        }

        return $result;
    }

    private static function headers(array $cells): array
    {
        $found = [];

        foreach ($cells as $index => $value) {
            $text = strtolower(self::clean($value));

            foreach (self::HEADERS as $field => $start) {
                if (! isset($found[$field]) && str_starts_with($text, $start)) {
                    $found[$field] = $index;
                }
            }
        }

        return $found;
    }

    private static function clean(string $value): string
    {
        return trim(preg_replace('/\s+/u', ' ', $value));
    }

    /** Positive centavos, or null. Absorbs the binary noise Excel stores (…04000000001). */
    private static function amount(string $raw): ?int
    {
        $text = str_replace([',', '₱', ' '], '', $raw);

        if (! is_numeric($text) || (float) $text <= 0 || (float) $text >= 1e13) {
            return null;
        }

        $rounded = number_format((float) $text, 2, '.', '');

        if (abs((float) $text - (float) $rounded) > 0.00001) {
            return null; // more than two real decimals
        }

        $centavos = Money::centavos($rounded);

        return $centavos > 0 ? $centavos : null;
    }

    private static function date(string $raw): ?string
    {
        $utc = new DateTimeZone('UTC');

        if (is_numeric($raw) && $raw > 20000 && $raw < 80000) { // Excel serial date
            return (new DateTimeImmutable('1899-12-30', $utc))->modify('+'.(int) $raw.' days')->format('Y-m-d');
        }

        if (preg_match('#^(0?[1-9]|1[0-2])/(\d{4})$#', $raw, $m)) {
            return sprintf('%04d-%02d-01', $m[2], $m[1]);
        }

        return null;
    }

    private static function issue(int $row, string $message): array
    {
        return ['row' => $row, 'message' => $message];
    }
}
