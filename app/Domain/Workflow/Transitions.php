<?php

namespace App\Domain\Workflow;

use App\Domain\Money;

/**
 * The allowed transitions. definitions() is the seed data for the
 * workflow_transitions table; the application reads the table, not this list.
 */
final class Transitions
{
    public const LT = 'LT200K';

    public const GTE = 'GTE200K';

    public static function route(string $total): string
    {
        return Money::centavos($total) < Money::centavos('200000.00') ? self::LT : self::GTE;
    }

    /** @return list<array{mode_group:string,from_status:string,role_id:string,action:string,to_status:string,budget_effect:?string,route:?string}> */
    public static function definitions(): array
    {
        $rows = [];
        $add = function (string $group, string $from, string $role, string $action, string $to, ?string $effect = null, ?string $route = null) use (&$rows) {
            $rows[] = ['mode_group' => $group, 'from_status' => $from, 'role_id' => $role, 'action' => $action, 'to_status' => $to, 'budget_effect' => $effect, 'route' => $route];
        };

        foreach (['DRAFT', 'RETURNED'] as $from) {
            $add('ALL', $from, 'END_USER', 'submit', 'PENDING_ADMIN_REC', null, self::LT);
            $add('ALL', $from, 'END_USER', 'submit', 'PENDING_DIVCHIEF_REC', null, self::GTE);
        }

        $add('ALL', 'PENDING_ADMIN_REC', 'ADMIN_OFFICER_III', 'endorse', 'PENDING_BUDGET');
        $add('ALL', 'PENDING_DIVCHIEF_REC', 'DIVISION_CHIEF', 'endorse', 'PENDING_BUDGET');
        $add('ALL', 'PENDING_BUDGET', 'BUDGET_OFFICER', 'encode_budget', 'PENDING_FINAL_DIVCHIEF', 'VALIDATE', self::LT);
        $add('ALL', 'PENDING_BUDGET', 'BUDGET_OFFICER', 'encode_budget', 'PENDING_FINAL_RVP', 'VALIDATE', self::GTE);

        $branches = [
            '2A' => ['APPROVED_FOR_RFQ', 'VALIDATE'],
            '2B' => ['NOA_PENDING_GENERATE', 'VALIDATE'],
            '2C' => ['APPROVED_PENDING_RECON', 'RESERVE'],
            '2D' => ['ONGOING_PUBLIC_BIDDING', 'VALIDATE'],
        ];

        foreach ($branches as $group => [$to, $effect]) {
            $add($group, 'PENDING_FINAL_DIVCHIEF', 'DIVISION_CHIEF', 'approve', $to, $effect);
            $add($group, 'PENDING_FINAL_RVP', 'ORVP', 'approve', $to, $effect);
        }

        foreach (['PENDING_ADMIN_REC', 'PENDING_DIVCHIEF_REC', 'PENDING_BUDGET', 'PENDING_FINAL_DIVCHIEF', 'PENDING_FINAL_RVP'] as $from) {
            $add('ALL', $from, Statuses::stepRole($from), 'return', 'RETURNED', 'RESTORE');
        }

        $add('2A', 'APPROVED_FOR_RFQ', 'END_USER', 'endorse_rfq', 'RFQ_PENDING_GSU');
        $add('2A', 'RFQ_PENDING_GSU', 'GSU', 'approve_rfq', 'CANVASSING');
        $add('2A', 'CANVASSING', 'GSU', 'encode_quotations', 'THREE_DAY_CHECK');
        $add('2A', 'THREE_DAY_CHECK', 'GSU', 'declare_failed', 'FAILED_BIDDING');
        $add('2A', 'THREE_DAY_CHECK', 'GSU', 'open_bids', 'BID_OPENING');
        $add('2A', 'BID_OPENING', 'GSU', 'generate_aoq', 'AOQ_PENDING_BAC');
        $add('2A', 'AOQ_PENDING_BAC', 'PRO_IX_BAC', 'award', 'AWARDED_PENDING_ENDORSE');
        $add('2A', 'AWARDED_PENDING_ENDORSE', 'GSU', 'endorse_award', 'NOA_PENDING_GENERATE');

        // 2C: the Budget Officer enters the actual spend; the unused part of the reservation goes back.
        $add('2C', 'APPROVED_PENDING_RECON', 'BUDGET_OFFICER', 'reconcile', 'COMPLETED', 'RECONCILE');

        // 2D: bidding happens outside the system; the BAC Head Secretariat records the result.
        $add('2D', 'ONGOING_PUBLIC_BIDDING', 'BAC_SEC', 'set_awarded', 'AWARDED_EXTERNAL');
        $add('2D', 'AWARDED_EXTERNAL', 'BAC_SEC', 'complete_external', 'COMPLETED', 'DEDUCT_ACTUAL');

        // NOA, PO and NTP: shared by standard canvassing (2A) and Direct Contracting (2B).
        foreach (['2A', '2B'] as $group) {
            $add($group, 'NOA_PENDING_GENERATE', 'BAC_SEC', 'generate_noa', 'NOA_AWAITING_RVP_SIGN');
            $add($group, 'NOA_AWAITING_RVP_SIGN', 'ORVP', 'confirm_noa', 'NOA_SIGNED');
            $add($group, 'NOA_SIGNED', 'BAC_SEC', 'confirm_supplier', 'NOA_CONFIRMED');
            $add($group, 'NOA_CONFIRMED', 'BAC_SEC', 'generate_po', 'PO_PENDING_FUND_VERIFY');
            $add($group, 'PO_PENDING_FUND_VERIFY', 'BUDGET_OFFICER', 'verify_funds', 'PO_PENDING_FMS_LOG');
            $add($group, 'PO_PENDING_FMS_LOG', 'BAC_SEC', 'log_fms', 'PO_PENDING_RVP');
            $add($group, 'PO_PENDING_RVP', 'ORVP', 'confirm_po', 'PO_ISSUED', 'DEDUCT');
            $add($group, 'PO_ISSUED', 'BAC_SEC', 'generate_ntp', 'NTP_PENDING_RVP');
            $add($group, 'NTP_PENDING_RVP', 'ORVP', 'confirm_ntp', 'COMPLETED');
        }

        return $rows;
    }

    /**
     * The statuses a PR passes through when nothing is returned, in order.
     * A failed bidding replaces the steps after the 3-day check.
     *
     * @return list<array{status: string, action: ?string}> action = what moves the PR out of that status
     */
    public static function path(iterable $rows, string $group, string $route, bool $failed = false): array
    {
        $rows = array_map(fn ($row) => (array) $row, is_array($rows) ? $rows : iterator_to_array($rows));
        $status = Statuses::DRAFT;
        $path = [];
        $skip = $failed ? 'open_bids' : 'declare_failed';

        while ($status !== null && count($path) < 30) {
            $next = null;

            foreach ($rows as $row) {
                if ($row['from_status'] === $status
                    && ! in_array($row['action'], ['return', $skip], true)
                    && in_array($row['mode_group'], ['ALL', $group], true)
                    && ($row['route'] === null || $row['route'] === $route)) {
                    $next = $row;
                    break;
                }
            }

            $path[] = ['status' => $status, 'action' => $next['action'] ?? null];
            $status = $next['to_status'] ?? null;
        }

        return $path;
    }

    /**
     * The single row that applies, or the reason none does.
     *
     * @return array{row: ?array, error: null|'role'|'state'}
     */
    public static function resolve(iterable $rows, string $status, string $role, string $action, string $group, ?string $route): array
    {
        $roleMayEver = false;

        foreach ($rows as $row) {
            $row = (array) $row;

            if ($row['action'] !== $action || $row['role_id'] !== $role) {
                continue;
            }

            $roleMayEver = true;

            if ($row['from_status'] === $status
                && in_array($row['mode_group'], ['ALL', $group], true)
                && ($row['route'] === null || $row['route'] === $route)) {
                return ['row' => $row, 'error' => null];
            }
        }

        return ['row' => null, 'error' => $roleMayEver ? 'state' : 'role'];
    }
}
