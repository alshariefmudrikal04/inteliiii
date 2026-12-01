<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class GenerateAoqRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'details' => ['nullable', 'array:aoq_no,prepared_by,noted_by,notes'],
            'details.aoq_no' => ['nullable', 'string', 'max:60'],
            'details.prepared_by' => ['nullable', 'string', 'max:150'],
            'details.noted_by' => ['nullable', 'string', 'max:150'],
            'details.notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
