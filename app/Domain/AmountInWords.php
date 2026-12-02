<?php

namespace App\Domain;

use InvalidArgumentException;

/** "One Thousand Nine Hundred Eighty Pesos Only", as written on the NOA and PO. */
final class AmountInWords
{
    private const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
        'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];

    private const TENS = [2 => 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    private const SCALES = [1000000000000 => 'Trillion', 1000000000 => 'Billion', 1000000 => 'Million', 1000 => 'Thousand'];

    public static function pesos(string $amount): string
    {
        $centavos = Money::centavos($amount);

        if ($centavos < 0) {
            throw new InvalidArgumentException('A negative amount cannot be written out.');
        }

        $pesos = intdiv($centavos, 100);
        $cents = $centavos % 100;
        $words = $pesos === 0 ? 'Zero' : self::number($pesos);
        $words .= $pesos === 1 ? ' Peso' : ' Pesos';

        if ($cents > 0) {
            $words .= ' and '.str_pad((string) $cents, 2, '0', STR_PAD_LEFT).'/100';
        }

        return $words.' Only';
    }

    private static function number(int $n): string
    {
        $parts = [];

        foreach (self::SCALES as $size => $name) {
            if ($n >= $size) {
                $parts[] = self::number(intdiv($n, $size)).' '.$name;
                $n %= $size;
            }
        }

        if ($n >= 100) {
            $parts[] = self::ONES[intdiv($n, 100)].' Hundred';
            $n %= 100;
        }

        if ($n >= 20) {
            $parts[] = self::TENS[intdiv($n, 10)].($n % 10 ? '-'.self::ONES[$n % 10] : '');
        } elseif ($n > 0) {
            $parts[] = self::ONES[$n];
        }

        return implode(' ', $parts);
    }
}
