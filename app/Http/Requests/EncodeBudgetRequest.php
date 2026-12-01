<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class EncodeBudgetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'expense_code' => ['required', 'string', 'max:60'],
            'charge_to' => ['nullable', 'string', 'max:150'],
            'budget_limit' => ['nullable', 'regex:/^\d{1,13}(\.\d{1,2})?$/'],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
