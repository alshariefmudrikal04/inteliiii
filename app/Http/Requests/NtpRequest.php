<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class NtpRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // role middleware, policies and the workflow service decide access
    }

    public function rules(): array
    {
        $text = ['required', 'string', 'max:255'];
        $optional = ['nullable', 'string', 'max:255'];

        return [
            'ntp_no' => ['required', 'string', 'max:60'],
            'details' => ['required', 'array:date,rep_name,salutation,address,scope,schedule,signatory,ack_date,ack_rep_name,endorse_to,endorse_date,endorse_remarks'],
            'details.date' => $text,
            'details.rep_name' => $text,
            'details.salutation' => $text,
            'details.address' => $text,
            'details.scope' => ['required', 'string', 'max:1000'],
            'details.schedule' => $text,
            'details.signatory' => ['required', Rule::in(array_keys(NoaRequest::SIGNATORIES))],
            'details.ack_date' => $optional,
            'details.ack_rep_name' => $optional,
            'details.endorse_to' => $optional,
            'details.endorse_date' => $optional,
            'details.endorse_remarks' => $optional,
        ];
    }

    public function details(): array
    {
        $details = $this->validated('details');
        $details['signatory_title'] = NoaRequest::SIGNATORIES[$details['signatory']];

        return $details;
    }
}
