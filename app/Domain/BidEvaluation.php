<?php

namespace App\Domain;

/**
 * The rule behind the AI-Assisted Bid Evaluation panel: no external service.
 * A quotation is within the ABC when neither its total nor any item exceeds the
 * budget (RFQ Annex B: "Quotation exceeding the Approved Budget for the Contract
 * of the item shall be rejected"). It is responsive when it is also compliant.
 * Responsive quotations are ranked by price; rank 1 is the Lowest Calculated and
 * Responsive Quotation. Equal prices share a rank. The panel only advises.
 */
final class BidEvaluation
{
    /**
     * @param  list<array{id: int, price: string, compliant: bool, items?: ?array}>  $quotations
     * @param  array<int, string>  $itemBudgets  the ABC of each PR line, by line id
     * @return list<array{id: int, delta: string, withinAbc: bool, responsive: bool, rank: ?int, isLcrq: bool}>
     */
    public static function evaluate(array $quotations, string $abc, array $itemBudgets = []): array
    {
        $ceiling = Money::centavos($abc);
        $withinAbc = function (array $q) use ($ceiling, $itemBudgets) {
            foreach ($q['items'] ?? [] as $item) {
                $budget = $itemBudgets[$item['pr_line_id']] ?? null;

                if ($budget !== null && Money::centavos($item['total']) > Money::centavos($budget)) {
                    return false;
                }
            }

            return Money::centavos($q['price']) <= $ceiling;
        };
        $eligible = [];

        foreach ($quotations as $q) {
            if ($q['compliant'] && $withinAbc($q)) {
                $eligible[] = Money::centavos($q['price']);
            }
        }

        return array_map(function (array $q) use ($ceiling, $eligible, $withinAbc) {
            $price = Money::centavos($q['price']);
            $within = $withinAbc($q);
            $responsive = $within && $q['compliant'];
            $rank = $responsive ? 1 + count(array_filter($eligible, fn (int $other) => $other < $price)) : null;

            return [
                'id' => $q['id'],
                'delta' => Money::decimal($price - $ceiling), // positive = above the ABC
                'withinAbc' => $within,
                'responsive' => $responsive,
                'rank' => $rank,
                'isLcrq' => $rank === 1,
            ];
        }, array_values($quotations));
    }
}
