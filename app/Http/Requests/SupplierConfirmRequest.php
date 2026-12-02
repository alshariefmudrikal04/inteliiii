<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SupplierConfirmRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'delivered_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'conforme' => ['accepted'],
            'receiving_copy' => ['nullable', 'file', 'max:'.config('procurement.upload_max_kb')],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
