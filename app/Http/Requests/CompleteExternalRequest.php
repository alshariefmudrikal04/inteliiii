<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Phase 2D: the actual budget used for each PR item. */
class CompleteExternalRequest extends FormRequest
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
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return ['actuals.*.amount.regex' => 'Enter the actual budget used in pesos, for example 1250.50.'];
    }
}
