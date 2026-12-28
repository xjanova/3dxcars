<?php

namespace App\Services;

use App\Models\Car;
use App\Models\CarPhoto;
use App\Models\CarSpin;
use Illuminate\Support\Facades\Log;

/** What visitors get: only cars for sale, only what is meant to be seen. */
class LotFeed
{
    public function build(): array
    {
        return ['v' => 1, 'cars' => Car::public()->full()->orderByRaw('slot is null, slot')->orderByDesc('published_at')->orderBy('id')->get()->map(fn (Car $c) => $this->car($c, true))->values()->all()];
    }

    /** The last good copy, read by the lot when PHP or MySQL is down. */
    public function publish(): void
    {
        try {
            $dir = config('lot.media_dir');
            is_dir($dir) || mkdir($dir, 0755, true);
            $part = $dir.'/lot.'.getmypid().'.part';
            file_put_contents($part, json_encode($this->build(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
            rename($part, $dir.'/lot.json');
        } catch (\Throwable $e) {
            Log::error('lot.json was not written', ['error' => $e->getMessage()]); // the car itself is saved
        }
    }

    /** @param  bool  $public  leave out pictures nobody has checked for number plates and faces */
    public function car(Car $c, bool $public = false): array
    {
        $photos = $public ? $c->photos->where('checked', true) : $c->photos;
        $scan = $c->scans->when($public, fn ($l) => $l->where('checked', true))->first();
        $closed = $this->spin($c->spin('closed', $public));

        return [
            'id' => $c->slug, 'brand' => $c->brand, 'model' => $c->model, 'year' => $c->year, 'isNew' => $c->is_new, 'kind' => $c->kind, 'km' => $c->km, 'price' => $c->price, 'was' => $c->was_price,
            'color' => $c->color, 'fuel' => $c->fuel, 'gear' => $c->gear, 'drive' => $c->drive, 'seats' => $c->seats, 'engine' => $c->engine,
            'specs' => $c->specs ?? [], 'tags' => $c->tags ?? [], 'pitch' => $c->pitch ?? '', 'shape' => $c->shape, 'paint' => $c->paint, 'colors' => $c->colors ?? [],
            'interactive' => $c->interactive, 'slot' => $public && ! $c->shape && ! $scan && ! $closed ? null : $c->slot, 'status' => $c->status, 'sample' => $c->sample,
            'checks' => $c->checks->map(fn ($k) => [$k->title, $k->detail, $k->level])->all(),
            'spots' => $c->interactive ? $c->spots->map(fn ($s) => ['id' => $s->key, 'tab' => $s->tab, 't' => $s->title, 's' => $s->short, 'say' => $s->say, 'rows' => $s->facts, 'warn' => $s->warn] + $s->place)->all() : [],
            'spin' => ['closed' => $closed, 'open' => $this->spin($c->spin('open', $public))],
            'scan' => $scan ? ['mesh' => 'media/cars/'.$c->id.'/'.$scan->mesh, 'skin' => 'media/cars/'.$c->id.'/'.$scan->skin, 'size' => $scan->size, 'quality' => $scan->quality, 'kind' => $scan->kind, 'paint' => $scan->paint, 'credit' => $scan->shape?->credit(), 'borrowed' => $scan->borrowed ?? []] : null,
            'inside' => $c->panos->map(fn ($p) => ['seat' => $p->seat, 'file' => $p->base.$p->file, 'small' => $p->base.$p->small, 'yaw' => $p->yaw, 'hot' => $p->hot ?? []])->all(),
            'photos' => $photos->sortByDesc('cover')->values()->map(fn (CarPhoto $p) => $this->photo($p, $photos->firstWhere('id', $p->parent_id)?->path) + ($public ? [] : ['checked' => $p->checked]))->all(),
        ];
    }

    private function spin(?CarSpin $s): ?array
    {
        return $s ? ['n' => $s->n, 'w' => $s->w, 'h' => $s->h, 'cols' => $s->cols, 'rows' => $s->rows, 'base' => $s->base, 'atlas' => $s->atlas, 'files' => $s->files, 'hot' => $s->hot ?? []] : null;
    }

    /** @param  string|null  $in  the wider picture this one sits in, if visitors get that one too */
    private function photo(CarPhoto $p, ?string $in): array
    {
        return ['section' => $p->section, 'role' => $p->role, 'file' => $p->path, 'w' => $p->w, 'h' => $p->h, 'title' => $p->title, 'note' => $p->note, 'warn' => $p->warn, 'cover' => $p->cover, 'hot' => $p->hot ?? [], 'pin' => $p->pin, 'in' => $in, 'at' => $in || $p->place === [] ? $p->place : null];
    }
}
