<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** An in-app notice for one user. Not Laravel's built-in notification system. */
class Notification extends Model
{
    protected $fillable = ['user_id', 'title', 'body', 'entity_type', 'entity_id', 'read_at'];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }
}
