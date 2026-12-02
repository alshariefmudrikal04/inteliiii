<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class NoaRequest extends FormRequest
{
    public const SIGNATORIES = [
        'PAOLO JOHANN C. PEREZ' => 'Regional Vice President',
        'DR. ROSSANA P. PARAGUYA' => 'Acting Regional Vice President',
        'MARIA JOY A. FABELLA' => 'Officer-In-Charge, Concurrent MSD Chief',
    ];

    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        $text = ['required', 'string', 'max:255'];
        $optional = ['nullable', 'string', 'max:255'];

        return [
            'noa_no' => ['required', 'string', 'max:60'],
            'details' => ['required', 'array:date,rep_name,rep_position,salutation,address,project_description,bid_date,rfq_no,signatory,annex_h,conforme_name,conforme_date,endorse_to,endorse_remarks,sheet_ref'],
            'details.date' => $text,
            'details.rep_name' => $text,
            'details.rep_position' => $text,
            'details.salutation' => $text,
            'details.address' => $text,
            'details.project_description' => ['required', 'string', 'max:1000'],
            'details.bid_date' => $text,
            'details.rfq_no' => $optional,
            'details.signatory' => ['required', Rule::in(array_keys(self::SIGNATORIES))],
            'details.annex_h' => ['nullable', 'boolean'],
            'details.conforme_name' => $optional,
            'details.conforme_date' => $optional,
            'details.endorse_to' => $optional,
            'details.endorse_remarks' => $optional,
            'details.sheet_ref' => $optional,
            // Direct Contracting only.
            'supplier' => ['nullable', 'array:name'],
            'supplier.name' => ['nullable', 'string', 'max:200'],
            'items' => ['nullable', 'array', 'max:4'],
            'items.*.pr_line_id' => ['required', 'integer'],
            'items.*.unit_price' => ['required', 'regex:/^\d{1,13}(\.\d{1,2})?$/'],
        ];
    }

    public function payload(): array
    {
        $data = $this->validated();
        $data['details']['annex_h'] = filter_var($data['details']['annex_h'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $data['details']['signatory_title'] = self::SIGNATORIES[$data['details']['signatory']];
        $data['items'] = array_values($data['items'] ?? []);

        return $data;
    }
}
