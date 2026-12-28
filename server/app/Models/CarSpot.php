<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CarSpot extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['facts' => 'array', 'place' => 'array', 'warn' => 'boolean'];
    }
}
