<?php

namespace App\Http\Controllers\Admin;

use App\Http\Requests\CarRequest;
use App\Models\Setting;
use App\Services\Pictures;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The picture that covers number plates when somebody chose a logo. Without one the page draws the 3DxCars sign itself. */
class LogoController
{
    public const KEY = 'plate_logo';

    public function store(Request $request, Pictures $pictures): JsonResponse
    {
        $request->validate(['file' => ['required', 'file', 'max:15360']], CarRequest::plain(), ['file' => 'รูปโลโก้']);
        $old = Setting::read(self::KEY);
        $new = $pictures->logo($request->file('file'));
        Setting::updateOrCreate(['key' => self::KEY], ['value' => $new]);
        $pictures->dropLogo($old['file'] ?? null); // pictures that already wear it keep it

        return response()->json(['logo' => $new], 201);
    }

    public function destroy(Pictures $pictures): JsonResponse
    {
        $old = Setting::read(self::KEY);
        Setting::where('key', self::KEY)->delete();
        $pictures->dropLogo($old['file'] ?? null);

        return response()->json(['logo' => null]);
    }
}
