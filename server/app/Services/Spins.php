<?php

namespace App\Services;

use App\Models\Car;
use App\Models\CarSpin;

/** Pictures all around a car, from a phone. */
class Spins
{
    public function __construct(private Pictures $pictures) {}

    /** Rebuilds the turnable car whenever one of the guided photos changes. Four sides are enough, more are better. */
    public function fromPhotos(Car $car): ?CarSpin
    {
        // role a90 = taken 90 degrees clockwise from the front, seen from above
        $have = $car->photos()->where('section', 'around')->where('role', 'like', 'a%')->get()->keyBy('role');
        $order = null;
        foreach ([24, 12, 8, 4] as $n) {
            $ring = array_map(fn ($i) => 'a'.($i * 360 / $n), range(0, $n - 1));
            if ($have->has($ring)) {
                $order = $ring;
                break;
            }
        }
        $old = $car->spins()->where('source', 'photos')->get();
        $names = $order ? array_map(fn ($r) => basename($have[$r]->path), $order) : [];
        $checked = $order && $have->only($order)->every(fn ($p) => $p->checked);
        if ($order && $old->count() === 1 && $old[0]->files === $names) {
            return $old[0];
        }
        // The old sheet may show a number plate that has just been blurred, so it goes at once. It can always be made again.
        foreach ($old as $spin) {
            $this->pictures->erase($car, $spin->atlas);
            $spin->forceDelete();
        }
        if (! $order) {
            return null;
        }
        $first = $have[$order[0]];
        $cell = 480;
        $rows = count($order) > 12 ? 4 : 2;
        $cols = count($order) / $rows;
        $sheet = $this->pictures->sheet($car, $names, $cols, $cell, (int) round($cell * $first->h / $first->w));

        return $car->spins()->create(['base' => $this->pictures->base($car), 'kind' => 'closed', 'source' => 'photos', 'n' => count($order), 'w' => $first->w, 'h' => $first->h, 'cols' => $cols, 'rows' => $rows, 'checked' => $checked, 'atlas' => $sheet->name, 'files' => $names, 'hot' => []]);
    }
}
