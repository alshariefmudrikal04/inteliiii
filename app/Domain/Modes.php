<?php

namespace App\Domain;

/** The seven modes of procurement and the Phase 2 group each one follows. */
final class Modes
{
    public const GROUPS = [
        'Small Value Procurement' => '2A',
        'Lease of Real Property and Venue' => '2A',
        'Direct Contracting' => '2B',
        'Direct Acquisition (Reimbursement)' => '2C',
        'Direct Retail Purchase' => '2C',
        'Agency-to-Agency' => '2C',
        'Public Bidding' => '2D',
    ];

    /** Canonical name for a value typed in the APP, or null when unknown. */
    public static function normalize(string $raw): ?string
    {
        $text = self::key($raw);

        foreach (array_keys(self::GROUPS) as $mode) {
            if (self::key($mode) === $text) {
                return $mode;
            }
        }

        return match (true) {
            $text === 'competitive bidding' => 'Public Bidding',
            str_contains($text, 'direct retail purchase') => 'Direct Retail Purchase',
            $text === 'direct acquisition' => 'Direct Acquisition (Reimbursement)',
            default => null,
        };
    }

    public static function group(string $mode): string
    {
        return self::GROUPS[$mode] ?? throw new \InvalidArgumentException("Unknown mode: {$mode}");
    }

    private static function key(string $value): string
    {
        return strtolower(trim(preg_replace('/\s+/u', ' ', $value)));
    }
}
