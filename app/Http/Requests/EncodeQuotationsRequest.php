<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class EncodeQuotationsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'no_quotations' => ['required', 'boolean'],
            'quotations' => [Rule::requiredIf(! $this->boolean('no_quotations')), Rule::prohibitedIf($this->boolean('no_quotations')), 'array', 'min:1', 'max:3'],
            'quotations.*.supplier_name' => ['required', 'string', 'max:200'],
            'quotations.*.items' => ['required', 'array', 'min:1', 'max:4'],
            'quotations.*.items.*.pr_line_id' => ['required', 'integer'],
            'quotations.*.items.*.unit_price' => ['required', 'regex:/^\d{1,13}(\.\d{1,2})?$/'],
            'quotations.*.supplier' => ['nullable', 'array:address,contact,email,tin,business_permit,philgeps_no'],
            'quotations.*.supplier.*' => ['nullable', 'string', 'max:255'],
            'quotations.*.details' => ['nullable', 'array:contact_person,date_endorsed,delivery_compliance,item_compliance,documents'],
            'quotations.*.details.contact_person' => ['nullable', 'string', 'max:150'],
            'quotations.*.details.date_endorsed' => ['nullable', 'date'],
            'quotations.*.details.delivery_compliance' => ['nullable', 'in:Comply,Not Comply'],
            'quotations.*.details.item_compliance' => ['nullable', 'array', 'max:4'],
            'quotations.*.details.item_compliance.*' => ['in:Comply,Not Comply'],
            'quotations.*.details.documents' => ['nullable', 'array', 'max:4'],
            'quotations.*.details.documents.*' => ['string', 'max:100'],
            'quotations.*.compliant' => ['required', 'boolean'],
            'quotations.*.scan' => ['required', 'file', 'max:'.config('procurement.upload_max_kb')],
        ];
    }

    public function quotations(): array
    {
        if ($this->boolean('no_quotations')) {
            return [];
        }

        return array_map(fn (array $q) => [
            'supplier_name' => $q['supplier_name'],
            'items' => array_values($q['items']),
        'supplier' => $q['supplier'] ?? [],
        'details' => $q['details'] ?? [],
            'compliant' => filter_var($q['compliant'], FILTER_VALIDATE_BOOLEAN),
            'scan' => $q['scan'],
        ], array_values($this->validated('quotations')));
    }
}
