<?php

namespace App\Domain;

use RuntimeException;
use ZipArchive;

/**
 * Writes a plain .xlsx workbook (text and numbers only, no formulas) with the zip
 * extension alone. Text goes in as typed strings, so a cell that starts with "="
 * is shown as text and never evaluated.
 */
final class XlsxWriter
{
    /**
     * @param  array<string, list<list<mixed>>>  $sheets  sheet name => rows. The first row is the header.
     *                                                    Cells: string = text, int|float = number, ['money', '1234.50'] = money.
     */
    public static function write(string $path, array $sheets): void
    {
        if ($sheets === []) {
            throw new RuntimeException('A workbook needs at least one sheet.');
        }

        $zip = new ZipArchive;

        if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('The workbook could not be created.');
        }

        $names = array_keys($sheets);
        $overrides = '';
        $sheetTags = '';
        $relationships = '';

        foreach ($names as $i => $name) {
            $n = $i + 1;
            $overrides .= "<Override PartName=\"/xl/worksheets/sheet{$n}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
            $sheetTags .= '<sheet name="'.self::escape(self::sheetName($name, $i)).'" sheetId="'.$n.'" r:id="rId'.$n.'"/>';
            $relationships .= "<Relationship Id=\"rId{$n}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet{$n}.xml\"/>";
            $zip->addFromString("xl/worksheets/sheet{$n}.xml", self::sheet($sheets[$name]));
        }

        $styleId = count($names) + 1;
        $relationships .= "<Relationship Id=\"rId{$styleId}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>";

        $head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
        $zip->addFromString('[Content_Types].xml', $head.'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'.$overrides.'</Types>');
        $zip->addFromString('_rels/.rels', $head.'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
        $zip->addFromString('xl/workbook.xml', $head.'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'.$sheetTags.'</sheets></workbook>');
        $zip->addFromString('xl/_rels/workbook.xml.rels', $head.'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'.$relationships.'</Relationships>');
        // Style 0 = default, 1 = bold header, 2 = money with two decimals.
        $zip->addFromString('xl/styles.xml', $head.'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');

        if (! $zip->close()) {
            throw new RuntimeException('The workbook could not be saved.');
        }
    }

    private static function sheet(array $rows): string
    {
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';

        foreach (array_values($rows) as $r => $row) {
            $xml .= '<row r="'.($r + 1).'">';

            foreach (array_values($row) as $c => $value) {
                $ref = self::columnName($c).($r + 1);

                if ($value === null || $value === '') {
                    continue;
                }

                if (is_array($value) && ($value[0] ?? null) === 'money') {
                    $xml .= "<c r=\"{$ref}\" s=\"2\"><v>".self::number((string) $value[1]).'</v></c>';
                } elseif (is_int($value) || is_float($value)) {
                    $xml .= "<c r=\"{$ref}\"><v>".self::number((string) $value).'</v></c>';
                } else {
                    $style = $r === 0 ? ' s="1"' : '';
                    $xml .= "<c r=\"{$ref}\" t=\"inlineStr\"{$style}><is><t xml:space=\"preserve\">".self::escape((string) $value).'</t></is></c>';
                }
            }

            $xml .= '</row>';
        }

        return $xml.'</sheetData></worksheet>';
    }

    private static function number(string $value): string
    {
        if (! preg_match('/^-?\d+(\.\d+)?$/', $value)) {
            throw new RuntimeException("Not a number: {$value}");
        }

        return $value;
    }

    private static function columnName(int $index): string
    {
        $name = '';

        for ($n = $index + 1; $n > 0; $n = intdiv($n - 1, 26)) {
            $name = chr(65 + ($n - 1) % 26).$name;
        }

        return $name;
    }

    /** Excel allows 31 characters and none of : \ / ? * [ ]. */
    private static function sheetName(string $name, int $index): string
    {
        $clean = trim(substr(preg_replace('/[:\\\\\/?*\[\]]/', ' ', $name) ?? '', 0, 31));

        return $clean === '' ? 'Sheet'.($index + 1) : $clean;
    }

    private static function escape(string $text): string
    {
        // Characters XML 1.0 cannot carry are dropped.
        $text = preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', $text) ?? '';

        return htmlspecialchars($text, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }
}
