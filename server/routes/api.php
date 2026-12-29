<?php

use App\Http\Controllers\Admin\CarController;
use App\Http\Controllers\Admin\LogoController;
use App\Http\Controllers\Admin\PhotoController;
use App\Http\Controllers\Admin\ShapeController;
use App\Http\Controllers\LotController;
use Illuminate\Support\Facades\Route;

Route::get('lot', LotController::class)->middleware('throttle:lot');

Route::prefix('admin')->middleware(['admin', 'throttle:admin'])->group(function () {
    Route::get('cars', [CarController::class, 'index']);
    Route::post('cars', [CarController::class, 'store']);
    Route::get('cars/{id}', [CarController::class, 'one'])->whereNumber('id');
    Route::put('cars/{car}', [CarController::class, 'update'])->whereNumber('car');
    Route::delete('cars/{car}', [CarController::class, 'destroy'])->whereNumber('car');
    Route::post('cars/{id}/restore', [CarController::class, 'restore'])->whereNumber('id');
    Route::get('cars/{id}/history', [CarController::class, 'history'])->whereNumber('id');
    Route::post('revisions/{revision}/restore', [CarController::class, 'back'])->whereNumber('revision');

    Route::get('packs', [CarController::class, 'packs']);
    Route::post('packs/{id}', [CarController::class, 'import'])->where('id', '[a-z0-9][a-z0-9-]{0,39}');

    Route::post('cars/{car}/photos', [PhotoController::class, 'store'])->whereNumber('car');
    Route::post('photos/{photo}', [PhotoController::class, 'update'])->whereNumber('photo');
    Route::delete('photos/{photo}', [PhotoController::class, 'destroy'])->whereNumber('photo');
    Route::post('photos/{id}/restore', [PhotoController::class, 'restore'])->whereNumber('id');
    Route::post('cars/{car}/order', [PhotoController::class, 'order'])->whereNumber('car');
    Route::post('cars/{car}/places', [PhotoController::class, 'places'])->whereNumber('car');
    Route::post('cars/{car}/scan', [PhotoController::class, 'scan'])->whereNumber('car');
    Route::delete('scans/{scan}', [PhotoController::class, 'dropScan'])->whereNumber('scan');

    Route::post('logo', [LogoController::class, 'store']);
    Route::delete('logo', [LogoController::class, 'destroy']);

    Route::get('shapes', [ShapeController::class, 'index']);
    Route::post('shapes', [ShapeController::class, 'store']);
    Route::delete('shapes/{shape}', [ShapeController::class, 'destroy'])->whereNumber('shape');
    Route::post('shapes/{id}/restore', [ShapeController::class, 'restore'])->whereNumber('id');
});
