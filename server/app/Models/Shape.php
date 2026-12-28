<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Shape extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['size' => 'array'];
    }

    public function credit(): array
    {
        return ['title' => $this->title, 'author' => $this->author, 'licence' => $this->licence, 'url' => $this->url];
    }
}
