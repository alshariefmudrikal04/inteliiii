<?php

namespace App\Domain;

use InvalidArgumentException;

/** Exact peso arithmetic in integer centavos. No floating point. */
final class Money
{
    /** Largest value of a decimal(15,2) column, in centavos. */
    public const MAX = 999999999999999;

    public static function centavos(string|int $amount): int
    {
        $text = is_int($amount) ? (string) $amount : trim($amount);

        if (! preg_match('/^(-)?(\d{1,13})(?:\.(\d{1,2}))?$/', $text, $m)) {
            throw new InvalidArgumentException("Not a peso amount: {$text}");
        }

        $value = (int) $m[2] * 100 + (int) str_pad($m[3] ?? '', 2, '0');

        return $m[1] === '-' ? -$value : $value;
    }

    public static function decimal(int $centavos): string
    {
        $abs = abs($centavos);

        return ($centavos < 0 ? '-' : '').intdiv($abs, 100).'.'.str_pad((string) ($abs % 100), 2, '0', STR_PAD_LEFT);
    }

    /** quantity (2 decimals) x unit cost, rounded half up to the centavo. */
    public static function multiply(string|int $quantity, string|int $unitCost): int
    {
        $q = self::centavos($quantity);
        $c = self::centavos($unitCost);

        if ($q < 0 || $c < 0 || ($q > 0 && $c > intdiv(PHP_INT_MAX - 50, $q))) {
            throw new InvalidArgumentException('Quantity or unit cost is out of range.');
        }

        $total = intdiv($q * $c + 50, 100);

        if ($total > self::MAX) {
            throw new InvalidArgumentException('The total is too large.');
        }

        return $total;
    }
}
