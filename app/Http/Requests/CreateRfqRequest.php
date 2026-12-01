<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateRfqRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'extra_files' => ['nullable', 'array', 'max:5'],
            'extra_files.*' => ['file', 'max:'.config('procurement.upload_max_kb')],
            'details' => ['nullable', 'array:rfq_no,rfq_date,delivery_period,canvasser'],
            'details.rfq_no' => ['nullable', 'string', 'max:60'],
            'details.rfq_date' => ['nullable', 'date'],
            'details.delivery_period' => ['nullable', 'string', 'max:150'],
            'details.canvasser' => ['nullable', 'string', 'max:150'],
        ];
    }
}
