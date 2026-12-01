<?php

namespace App\Domain;

use InvalidArgumentException;

/** A supplier's quoted total, computed from one unit price per PR line. */
final class QuotationPricing
{
    /**
     * @param list<array{id: int, quantity: string}> $lines the PR lines
     * @param list<array{pr_line_id: mixed, unit_price: mixed}> $items
     * @return array{0: list<array{pr_line_id: int, unit_price: string, total: string}>, 1: string}
     */
    public static function price(array $lines, array $items): array
    {
        $prices = [];

        foreach ($items as $item) {
            $id = (int) $item['pr_line_id'];

            if (isset($prices[$id])) {
                throw new InvalidArgumentException('A PR line was priced twice in one quotation.');
            }

            $prices[$id] = (string) $item['unit_price'];
        }

        if (count($prices) !== count($lines) || array_diff(array_column($lines, 'id'), array_keys($prices))) {
            throw new InvalidArgumentException('Each quotation needs a unit price for every PR line, and no other lines.');
        }

        $priced = [];
        $sum = 0;

        foreach ($lines as $line) {
            $unit = Money::decimal(Money::centavos($prices[$line['id']]));
            $total = Money::multiply($line['quantity'], $unit);
            $sum += $total;
            $priced[] = ['pr_line_id' => $line['id'], 'unit_price' => $unit, 'total' => Money::decimal($total)];
        }

        if ($sum > Money::MAX) {
            throw new InvalidArgumentException('The total is too large.');
        }

        if ($sum <= 0) {
            throw new InvalidArgumentException('The quoted total must be greater than zero.');
        }

        return [$priced, Money::decimal($sum)];
    }
}
