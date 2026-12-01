<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkflowTransition extends Model
{
    protected $fillable = ['mode_group', 'from_status', 'role_id', 'action', 'to_status', 'budget_effect', 'route'];
}
