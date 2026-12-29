<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class CarPhoto extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['hot' => 'array', 'pin' => 'array', 'place' => 'array', 'hidden' => 'array', 'warn' => 'boolean', 'cover' => 'boolean', 'checked' => 'boolean'];
    }
}
