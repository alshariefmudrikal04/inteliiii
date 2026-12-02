<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class EndorseAwardRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            // The process document names the APR without defining it, so it is optional.
            'apr' => ['nullable', 'file', 'max:'.config('procurement.upload_max_kb')],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
