<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\AppLine */
class AppLineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'department' => $this->department->only(['id', 'name', 'slug']),
            'mode' => $this->mode,
            'projectTitle' => $this->project_title,
            'description' => $this->description,
            'fundSource' => $this->fund_source,
            'amount' => $this->amount,
            'ceiling' => $this->ceiling,
            'remaining' => $this->remaining,
        ];
    }
}
