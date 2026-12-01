<?php

namespace App\Services;

use App\Domain\FileSniffer;
use App\Exceptions\RuleViolation;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Uploads live on the private disk and leave it only through authorized routes. */
class FileStore
{
    /** @return array{path: string, original_name: string, mime: string, size: int} */
    public function put(UploadedFile $file, string $folder): array
    {
        $extension = strtolower($file->getClientOriginalExtension());
        $mime = FileSniffer::detect($file->getRealPath(), $extension);

        if ($mime === null) {
            throw new RuleViolation('Only real PDF, PNG, JPG, DOCX and XLSX files are accepted.');
        }

        $path = $file->storeAs($folder, Str::random(40).'.'.$extension, 'local');

        if ($path === false) {
            throw new RuleViolation('The file could not be saved.', 500);
        }

        return [
            'path' => $path,
            'original_name' => mb_substr($file->getClientOriginalName(), 0, 200),
            'mime' => $mime,
            'size' => $file->getSize(),
        ];
    }

    public function delete(?string ...$paths): void
    {
        Storage::disk('local')->delete(array_values(array_filter($paths)));
    }

    public function response(string $path, string $name, string $mime): StreamedResponse
    {
        abort_unless(Storage::disk('local')->exists($path), 404);

        $inline = in_array($mime, ['application/pdf', 'image/png', 'image/jpeg'], true);

        return Storage::disk('local')->response(
            $path,
            Str::ascii(str_replace(['/', '\\', '%'], '-', $name)),
            ['Content-Type' => $mime, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store'],
            $inline ? 'inline' : 'attachment',
        );
    }
}
