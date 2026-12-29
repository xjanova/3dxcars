<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Car extends Model
{
    use SoftDeletes;

    /** What a visitor may see. A slot on the lot exists only while a car is one of these. */
    public const PUBLIC = ['available', 'reserved'];

    /** Everything the form can change. */
    public const FACTS = [
        'brand', 'model', 'year', 'is_new', 'kind', 'km', 'price', 'was_price', 'color', 'fuel', 'gear', 'drive', 'seats', 'engine',
        'specs', 'tags', 'pitch', 'shape', 'paint', 'colors', 'slot', 'status', 'plate',
    ];

    public const PARTS = ['spots', 'checks', 'photos', 'spins', 'scans.shape', 'panos'];

    /** What visitors see where the number plate was. */
    public const PLATE = ['blur' => 'เบลอ', 'logo' => 'ปิดด้วยโลโก้', 'show' => 'ไม่ปิด'];

    protected $guarded = [];

    protected $attributes = ['status' => 'draft', 'version' => 1, 'is_new' => false, 'interactive' => false, 'sample' => false, 'faces_checked' => false, 'plate' => 'blur'];

    protected function casts(): array
    {
        return [
            'is_new' => 'boolean', 'interactive' => 'boolean', 'sample' => 'boolean', 'faces_checked' => 'boolean',
            'specs' => 'array', 'tags' => 'array', 'colors' => 'array', 'published_at' => 'datetime',
        ];
    }

    public function spots(): HasMany
    {
        return $this->hasMany(CarSpot::class)->orderBy('sort')->orderBy('id');
    }

    public function checks(): HasMany
    {
        return $this->hasMany(CarCheck::class)->orderBy('sort')->orderBy('id');
    }

    public function files(): HasMany
    {
        return $this->hasMany(CarFile::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(CarPhoto::class)->orderBy('sort')->orderBy('id');
    }

    public function spins(): HasMany
    {
        return $this->hasMany(CarSpin::class)->orderByDesc('id');
    }

    public function scans(): HasMany
    {
        return $this->hasMany(CarScan::class)->orderByDesc('id');
    }

    public function panos(): HasMany
    {
        return $this->hasMany(CarPano::class)->orderBy('id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(CarRevision::class);
    }

    public function scopePublic(Builder $q): void
    {
        $q->whereIn('status', self::PUBLIC);
    }

    public function scopeFull(Builder $q): void
    {
        $q->with(self::PARTS);
    }

    public function isPublic(): bool
    {
        return in_array($this->status, self::PUBLIC, true);
    }

    public function label(): string
    {
        return trim($this->brand.' '.$this->model) ?: 'รถยังไม่ตั้งชื่อ';
    }

    /** The walkaround to show: a filmed lap beats eight separate photos. */
    public function spin(string $kind = 'closed', bool $public = false): ?CarSpin
    {
        return $this->spins->where('kind', $kind)->when($public, fn ($l) => $l->where('checked', true))->sortBy(fn (CarSpin $s) => [$s->source === 'photos' ? 1 : 0, -$s->id])->first();
    }
}
