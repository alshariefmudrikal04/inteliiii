<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AppImportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'extensions:xlsx', 'max:'.config('procurement.upload_max_kb')],
            'fiscal_year' => ['nullable', 'integer', 'between:2020,2100'],
        ];
    }

    public function fiscalYear(): ?int
    {
        $year = $this->validated('fiscal_year');

        return $year === null ? null : (int) $year;
    }
}
