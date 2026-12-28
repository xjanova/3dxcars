<?php

namespace App\Http\Controllers\Admin;

use App\Http\Requests\CarRequest;
use App\Models\Shape;
use App\Services\Pictures;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The library of exact-model shapes. */
class ShapeController
{
    public function __construct(private Pictures $pictures) {}

    public function index(): JsonResponse
    {
        return response()->json(['shapes' => Shape::orderBy('brand')->orderBy('model')->limit(500)->get()->map($this->show(...))]);
    }

    public function store(Request $request): JsonResponse
    {
        $in = $request->validate([
            'file' => ['required', 'file', 'max:1024'], 'brand' => ['required', 'string', 'max:40'], 'model' => ['required', 'string', 'max:60'], 'years' => ['nullable', 'string', 'max:20'],
            'title' => ['nullable', 'string', 'max:160'], 'licence' => ['required', Rule::in(['cc-by', 'cc0', 'own'])],
            'author' => ['nullable', 'required_if:licence,cc-by', 'string', 'max:80'], 'url' => ['nullable', 'required_if:licence,cc-by', 'string', 'max:200', 'regex:#^https://[a-z0-9.-]+/[^\s<>"\']*$#i'],
            'size' => ['required', 'array', 'size:3'], 'size.*' => ['numeric', 'between:0.5,20'],
        ], ['required_if' => 'ใบอนุญาตแบบนี้ต้องใส่:attribute', 'regex' => ':attributeต้องขึ้นต้นด้วย https://'] + CarRequest::plain(), ['author' => 'ชื่อผู้ทำโมเดล', 'url' => 'ลิงก์ที่มา', 'licence' => 'ใบอนุญาต', 'file' => 'ไฟล์โมเดล', 'title' => 'ชื่อโมเดล'] + CarRequest::LABELS);
        if (Shape::count() >= 500) {
            return response()->json(['message' => 'คลังทรงรถเต็มแล้ว ลบตัวที่ไม่ใช้ก่อน'], 422);
        }
        $this->pictures->needRoom();
        $dir = config('lot.media_dir').'/shapes';
        $name = Pictures::pack($request->file('file'), '3DXS', $dir);
        $shape = Shape::create(array_map(fn ($v) => $v ?? '', collect($in)->except(['file', 'size'])->all()) + ['file' => $name, 'bytes' => filesize("$dir/$name"), 'size' => array_map('floatval', $in['size'])]);

        return response()->json(['shape' => $this->show($shape)], 201);
    }

    public function destroy(Shape $shape): JsonResponse
    {
        $shape->delete(); // cars already made from it keep their own copy, and the credit stays with them. The file goes a month later.

        return $this->index();
    }

    public function restore(int $id): JsonResponse
    {
        Shape::onlyTrashed()->where('bytes', '>', 0)->findOrFail($id)->restore();

        return $this->index();
    }

    private function show(Shape $s): array
    {
        return ['id' => $s->id, 'brand' => $s->brand, 'model' => $s->model, 'years' => $s->years, 'size' => $s->size, 'file' => 'media/shapes/'.$s->file] + $s->credit();
    }
}
