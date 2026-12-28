<?php

namespace App\Http\Controllers;

use App\Services\LotFeed;
use Illuminate\Http\JsonResponse;

class LotController
{
    public function __invoke(LotFeed $feed): JsonResponse
    {
        return response()->json($feed->build())->setEncodingOptions(JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)->withHeaders(['Cache-Control' => 'no-cache']);
    }
}
