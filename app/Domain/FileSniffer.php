<?php

namespace App\Domain;

use ZipArchive;

/** Accepts only PDF, PNG, JPEG, DOCX and XLSX, judged by content as well as name. */
final class FileSniffer
{
    public const MIME = [
        'pdf' => 'application/pdf',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    /** The MIME type to store, or null when the content does not match the extension. */
    public static function detect(string $path, string $extension): ?string
    {
        $extension = strtolower($extension);
        $head = (string) file_get_contents($path, false, null, 0, 8);

        $matches = match ($extension) {
            'pdf' => str_starts_with($head, '%PDF-'),
            'png' => str_starts_with($head, "\x89PNG\r\n\x1a\n"),
            'jpg', 'jpeg' => str_starts_with($head, "\xFF\xD8\xFF"),
            'docx' => self::zipHas($path, $head, 'word/document.xml'),
            'xlsx' => self::zipHas($path, $head, 'xl/workbook.xml'),
            default => false,
        };

        return $matches ? self::MIME[$extension] : null;
    }

    private static function zipHas(string $path, string $head, string $entry): bool
    {
        if (! str_starts_with($head, 'PK')) {
            return false;
        }

        $zip = new ZipArchive;

        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            return false;
        }

        $found = $zip->locateName($entry) !== false;
        $zip->close();

        return $found;
    }
}
