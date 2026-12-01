<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SavePurchaseRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'lines' => ['required', 'array', 'min:1', 'max:4'],
            'lines.*.app_line_id' => ['required', 'integer', 'distinct'],
            'lines.*.unit' => ['nullable', 'string', 'max:40'],
            'lines.*.quantity' => ['required', 'regex:/^\d{1,9}(\.\d{1,2})?$/'],
            'lines.*.unit_cost' => ['required', 'regex:/^\d{1,13}(\.\d{1,2})?$/'],
            'division' => ['nullable', 'string', 'max:150'],
            'purpose' => ['nullable', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return [
            'lines.max' => 'A PR takes at most 4 APP line items.',
            'lines.*.quantity.regex' => 'Quantity must be a number with up to 2 decimals.',
            'lines.*.unit_cost.regex' => 'Unit cost must be a peso amount with up to 2 decimals.',
        ];
    }
}
