<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CarPano extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['hot' => 'array', 'yaw' => 'float'];
    }
}
