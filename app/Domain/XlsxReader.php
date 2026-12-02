<?php

namespace App\Domain;

use RuntimeException;
use SimpleXMLElement;
use ZipArchive;

/** Minimal reader for the cell values of the first worksheet of an .xlsx file. */
final class XlsxReader
{
    private const MAX_PART_BYTES = 20 * 1024 * 1024;

    private const MAX_ROWS = 20000;

    /** @return array<int, array<int, string>> row number => [zero-based column => value] */
    public static function firstSheet(string $path): array
    {
        $zip = new ZipArchive;

        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            throw new RuntimeException('The file is not a readable .xlsx workbook.');
        }

        try {
            $strings = [];

            if ($zip->locateName('xl/sharedStrings.xml') !== false) {
                foreach (self::xml($zip, 'xl/sharedStrings.xml')->si as $si) {
                    $strings[] = self::text($si);
                }
            }

            $sheet = self::xml($zip, self::firstSheetPath($zip));
            $rows = [];

            foreach ($sheet->sheetData->row as $row) {
                $number = (int) $row['r'];

                if (count($rows) >= self::MAX_ROWS) {
                    throw new RuntimeException('The worksheet has too many rows.');
                }

                $cells = [];

                foreach ($row->c as $cell) {
                    $type = (string) $cell['t'];
                    $value = match ($type) {
                        's' => $strings[(int) $cell->v] ?? '',
                        'inlineStr' => isset($cell->is) ? self::text($cell->is) : '',
                        'e' => '',
                        default => (string) $cell->v,
                    };

                    if ($value !== '') {
                        $cells[self::column((string) $cell['r'])] = $value;
                    }
                }

                if ($cells !== []) {
                    $rows[$number] = $cells;
                }
            }

            return $rows;
        } finally {
            $zip->close();
        }
    }

    private static function firstSheetPath(ZipArchive $zip): string
    {
        $workbook = self::xml($zip, 'xl/workbook.xml');
        $first = $workbook->sheets->sheet[0] ?? throw new RuntimeException('The workbook has no sheet.');
        $id = (string) $first->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'];

        foreach (self::xml($zip, 'xl/_rels/workbook.xml.rels')->Relationship as $rel) {
            if ((string) $rel['Id'] === $id) {
                $target = (string) $rel['Target'];

                return str_starts_with($target, '/') ? ltrim($target, '/') : 'xl/'.$target;
            }
        }

        throw new RuntimeException('The first sheet could not be found.');
    }

    private static function xml(ZipArchive $zip, string $name): SimpleXMLElement
    {
        $stat = $zip->statName($name);

        if ($stat === false || $stat['size'] > self::MAX_PART_BYTES) {
            throw new RuntimeException('The workbook is missing a part or is too large.');
        }

        $content = $zip->getFromName($name);

        // A DTD has no place in a workbook; refusing it blocks entity tricks.
        if ($content === false || stripos($content, '<!DOCTYPE') !== false) {
            throw new RuntimeException('The workbook is damaged.');
        }

        $previous = libxml_use_internal_errors(true);
        $xml = simplexml_load_string($content, SimpleXMLElement::class, LIBXML_NONET);
        libxml_use_internal_errors($previous);

        return $xml ?: throw new RuntimeException('The workbook is damaged.');
    }

    /** Plain or rich text. */
    private static function text(SimpleXMLElement $node): string
    {
        $text = (string) $node->t;

        // An empty cell can be written without any text node at all.
        foreach ($node->r ?? [] as $run) {
            $text .= (string) $run->t;
        }

        return $text;
    }

    private static function column(string $reference): int
    {
        $index = 0;

        foreach (str_split(preg_replace('/[^A-Z]/', '', $reference)) as $letter) {
            $index = $index * 26 + ord($letter) - 64;
        }

        return $index - 1;
    }
}
