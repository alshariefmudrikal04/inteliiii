<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PoRequest extends FormRequest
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
            'po_no' => ['required', 'string', 'max:40'],
            'details' => ['required', 'array:date,address,tin,tel_no,place_of_delivery,delivery_term,date_of_delivery,payment_term,conforme_name,conforme_date,signatory,sheet_ref,fund_cluster,funds_available,ors_no,ors_date,ors_amount,endorse_to,endorse_remarks'],
            'details.date' => $text,
            'details.address' => $text,
            'details.tin' => $text,
            'details.tel_no' => $text,
            'details.place_of_delivery' => $text,
            'details.delivery_term' => $text,
            'details.date_of_delivery' => $text,
            'details.payment_term' => $optional,
            'details.conforme_name' => $optional,
            'details.conforme_date' => $optional,
            'details.signatory' => ['required', Rule::in(array_keys(NoaRequest::SIGNATORIES))],
            'details.sheet_ref' => $optional,
            'details.fund_cluster' => $optional,
            'details.funds_available' => $optional,
            'details.ors_no' => $optional,
            'details.ors_date' => $optional,
            'details.ors_amount' => $optional,
            'details.endorse_to' => $optional,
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
