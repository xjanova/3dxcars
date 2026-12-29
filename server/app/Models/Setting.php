<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One value for the whole shop, by name. */
class Setting extends Model
{
    public $incrementing = false;

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    public static function read(string $key): ?array
    {
        return self::find($key)?->value;
    }
}
