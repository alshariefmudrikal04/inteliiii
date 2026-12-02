<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReconcileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'actuals' => ['required', 'array', 'min:1', 'max:4'],
            'actuals.*.pr_line_id' => ['required', 'integer'],
            'actuals.*.amount' => ['required', 'regex:/^\d{1,13}(\.\d{1,2})?$/'],
            'proofs' => ['required', 'array', 'min:1', 'max:5'],
            'proofs.*' => ['file', 'max:'.config('procurement.upload_max_kb')],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return [
            'actuals.*.amount.regex' => 'Enter the actual amounts in pesos, for example 1250.50.',
            'proofs.required' => 'Attach the receipts or other proof of the purchase.',
        ];
    }
}
