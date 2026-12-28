<?php

namespace App\Services;

use App\Models\Car;
use App\Models\CarFile;
use App\Models\CarPhoto;
use App\Models\CarScan;
use App\Models\CarSpin;
use App\Models\Shape;
use Illuminate\Support\Facades\File;

/** Frees the disk: whatever was thrown away a month ago, and uploads that never became part of a car. */
class Broom
{
    public function __construct(private Pictures $pictures) {}

    /** @param  bool  $tight  the disk is full: pictures from before an edit go after a day instead of a month */
    public function sweep(bool $tight = false): int
    {
        $old = now()->subDays(30);
        $gone = 0;
        foreach (Car::onlyTrashed()->where('deleted_at', '<', $old)->limit(50)->get() as $car) {
            $gone += $car->files()->count();
            File::deleteDirectory($this->pictures->dir($car));
            File::deleteDirectory(config('lot.keep_dir').'/'.$car->id);
            $car->forceDelete(); // takes its rows along
        }
        foreach (Shape::onlyTrashed()->where('deleted_at', '<', $old)->where('bytes', '>', 0)->get() as $shape) {
            @unlink(config('lot.media_dir').'/shapes/'.$shape->file);
            // a car made from it still names who made the shape
            CarScan::withTrashed()->where('shape_id', $shape->id)->exists() ? $shape->update(['bytes' => 0]) : $shape->forceDelete();
        }
        foreach ([CarPhoto::class, CarSpin::class, CarScan::class] as $model) {
            $model::onlyTrashed()->where('deleted_at', '<', $old)->forceDelete();
        }
        CarFile::where('name', 'like', '~%')->where('updated_at', '<', $tight ? now()->subDay() : $old)->get()->each(function ($f) use (&$gone) {
            @unlink(config('lot.keep_dir')."/$f->car_id/".substr($f->name, 1));
            $f->delete();
            $gone++;
        });
        CarFile::where('name', 'not like', '~%')->where('created_at', '<', now()->subDay())->get()->groupBy('car_id')->each(function ($files, $id) use (&$gone) {
            $used = array_flip([
                ...CarPhoto::withTrashed()->where('car_id', $id)->pluck('path')->map(fn ($p) => basename($p)),
                ...CarSpin::withTrashed()->where('car_id', $id)->get()->flatMap(fn ($s) => [$s->atlas, ...$s->files]),
                ...CarScan::withTrashed()->where('car_id', $id)->get()->flatMap(fn ($s) => [$s->mesh, $s->skin]),
            ]);
            $dir = $this->pictures->dir((new Car)->forceFill(['id' => $id]));
            foreach ($files as $f) {
                if (! isset($used[$f->name]) && (! is_file("$dir/$f->name") || @unlink("$dir/$f->name"))) {
                    $f->delete();
                    $gone++;
                }
            }
        });

        return $gone;
    }
}
