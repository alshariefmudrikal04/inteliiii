<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DepartmentFilterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // record visibility is enforced by policies and query scopes
    }

    public function rules(): array
    {
        return [
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
        ];
    }

    public function departmentId(): ?int
    {
        $id = $this->validated('department_id');

        return $id === null ? null : (int) $id;
    }
}
