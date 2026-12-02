<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AwardRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'quotation_id' => ['required', 'integer'],
            'remarks' => ['required', 'string', 'max:2000'],
        ];
    }
}
