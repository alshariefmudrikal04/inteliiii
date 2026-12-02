<?php

namespace App\Domain\Workflow;

/** Every status a PR can hold up to the end of this build: its label and who acts on it. */
final class Statuses
{
    public const DRAFT = 'DRAFT';

    public const RETURNED = 'RETURNED';

    /** code => [label, role id whose queue it is in, or null when nobody acts] */
    public const ALL = [
        'DRAFT' => ['Draft', 'END_USER'],
        'RETURNED' => ['Returned to End-User', 'END_USER'],
        'PENDING_ADMIN_REC' => ['Pending Admin Officer III Review', 'ADMIN_OFFICER_III'],
        'PENDING_DIVCHIEF_REC' => ['Pending Division Chief Recommendation', 'DIVISION_CHIEF'],
        'PENDING_BUDGET' => ['Pending Budget Coding', 'BUDGET_OFFICER'],
        'PENDING_FINAL_DIVCHIEF' => ['Pending Final Approval (Division Chief)', 'DIVISION_CHIEF'],
        'PENDING_FINAL_RVP' => ['Pending Final Approval (RVP)', 'ORVP'],
        'APPROVED_FOR_RFQ' => ['Approved for RFQ', 'END_USER'],
        'NOA_PENDING_GENERATE' => ['Approved, Pending Notice of Award', 'BAC_SEC'],
        'APPROVED_PENDING_RECON' => ['Approved — Pending Post-Purchase Reconciliation', 'BUDGET_OFFICER'],
        'ONGOING_PUBLIC_BIDDING' => ['Ongoing Public Bidding (External)', 'BAC_SEC'],
        'AWARDED_EXTERNAL' => ['Awarded (External Public Bidding)', 'BAC_SEC'],
        'RFQ_PENDING_GSU' => ['RFQ Pending GSU Approval', 'GSU'],
        'CANVASSING' => ['Canvassing', 'GSU'],
        'THREE_DAY_CHECK' => ['3-Day Check', 'GSU'],
        'FAILED_BIDDING' => ['Failed Bidding', null],
        'BID_OPENING' => ['Bid Opening', 'GSU'],
        'AOQ_PENDING_BAC' => ['AOQ with BAC Chairperson', 'PRO_IX_BAC'],
        'AWARDED_PENDING_ENDORSE' => ['Awarded, Pending GSU Endorsement', 'GSU'],
        'NOA_AWAITING_RVP_SIGN' => ['NOA Awaiting RVP Wet-Ink Signature', 'ORVP'],
        'NOA_SIGNED' => ['NOA Signed, For Delivery to Supplier', 'BAC_SEC'],
        'NOA_CONFIRMED' => ['NOA Confirmed by Supplier', 'BAC_SEC'],
        'PO_PENDING_FUND_VERIFY' => ['PO Pending Fund Verification', 'BUDGET_OFFICER'],
        'PO_PENDING_FMS_LOG' => ['PO Pending FMS Head Sign-off Log', 'BAC_SEC'],
        'PO_PENDING_RVP' => ['PO Awaiting RVP Final Signature', 'ORVP'],
        'PO_ISSUED' => ['PO Issued', 'BAC_SEC'],
        'NTP_PENDING_RVP' => ['NTP Awaiting RVP Signature', 'ORVP'],
        'COMPLETED' => ['Completed', null],
    ];

    public static function label(string $status): string
    {
        return self::ALL[$status][0] ?? $status;
    }

    public static function stepRole(string $status): ?string
    {
        return self::ALL[$status][1] ?? null;
    }

    public static function isEditable(string $status): bool
    {
        return $status === self::DRAFT || $status === self::RETURNED;
    }
}
