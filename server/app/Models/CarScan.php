<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class CarScan extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['size' => 'array', 'views' => 'array', 'borrowed' => 'array', 'checked' => 'boolean'];
    }

    /** The credit has to stay visible even after the shape leaves the library. */
    public function shape(): BelongsTo
    {
        return $this->belongsTo(Shape::class)->withTrashed();
    }
}
