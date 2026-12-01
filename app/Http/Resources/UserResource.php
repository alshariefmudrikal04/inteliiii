<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\User */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'roleId' => $this->role_id?->value,
            'roleLabel' => $this->role_id?->label(),
            'avatar' => $this->initials(),
            'department' => $this->department?->only(['id', 'name', 'slug']),
            'home' => 'dashboard.html',
        ];
    }
}
