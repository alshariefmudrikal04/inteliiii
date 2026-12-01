<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RemarksRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return ['remarks' => ['nullable', 'string', 'max:2000']];
    }
}
