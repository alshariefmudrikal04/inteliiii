<?php

namespace App\Models;

use App\Enums\Role;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use LogicException;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    // role_id and department_id are deliberately not mass assignable.
    protected $fillable = ['name', 'email', 'password'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'role_id' => Role::class,
            'department_id' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (User $user) {
            if ($user->role_id === Role::EndUser && $user->department_id === null) {
                throw new LogicException('An End-User account must belong to a department.');
            }
        });
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function hasRole(Role ...$roles): bool
    {
        return in_array($this->role_id, $roles, true);
    }

    /** Single source of truth for department visibility. Fails closed. */
    public function canSeeDepartment(?int $departmentId): bool
    {
        if ($this->role_id === null) {
            return false;
        }

        if (! $this->role_id->isDepartmentScoped()) {
            return true;
        }

        return $this->department_id !== null && $this->department_id === $departmentId;
    }

    public function initials(): string
    {
        $words = array_values(array_filter(
            preg_split('/\s+/', $this->name),
            fn (string $word) => preg_match('/^\p{L}/u', $word)
                && ! preg_match('/^(Engr|Dr|Atty|Mr|Ms|Mrs|Jr|Sr)\.?$/i', $word),
        ));

        if ($words === []) {
            return '';
        }

        $first = mb_substr($words[0], 0, 1);
        $last = count($words) > 1 ? mb_substr($words[count($words) - 1], 0, 1) : '';

        return mb_strtoupper($first.$last);
    }
}
