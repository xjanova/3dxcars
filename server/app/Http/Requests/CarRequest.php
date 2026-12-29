<?php

namespace App\Http\Requests;

use App\Models\Car;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CarRequest extends FormRequest
{
    public const LABELS = [
        'brand' => 'ยี่ห้อ', 'model' => 'รุ่น', 'year' => 'ปีรถ', 'is_new' => 'สภาพ', 'kind' => 'ประเภทรถ', 'km' => 'เลขไมล์', 'price' => 'ราคาขาย', 'was_price' => 'ราคาก่อนลด',
        'color' => 'สีรถ', 'fuel' => 'เชื้อเพลิง', 'gear' => 'เกียร์', 'drive' => 'ระบบขับเคลื่อน', 'seats' => 'จำนวนที่นั่ง', 'engine' => 'เครื่องยนต์', 'specs' => 'จุดเด่น', 'tags' => 'คำค้น',
        'pitch' => 'คำแนะนำรถ', 'shape' => 'ทรง 3 มิติ', 'paint' => 'สีของโมเดล', 'colors' => 'สีที่เลือกได้', 'slot' => 'แท่นในลาน', 'status' => 'สถานะ', 'checks' => 'ผลตรวจ', 'spots' => 'จุดข้อมูลบนรถ',
        'faces_checked' => 'การตรวจป้ายทะเบียน', 'plate' => 'ป้ายทะเบียน',
    ];

    public function rules(): array
    {
        return [
            'version' => [$this->isMethod('PUT') ? 'required' : 'nullable', 'integer'],
            'take_slot' => ['boolean'],
            'brand' => ['nullable', 'string', 'max:40'],
            'model' => ['nullable', 'string', 'max:60'],
            'year' => ['nullable', 'integer', 'between:1950,'.(now()->year + 1)],
            'is_new' => ['boolean'],
            'kind' => ['nullable', 'string', 'max:40'],
            'km' => ['nullable', 'integer', 'between:0,2000000'],
            'price' => ['nullable', 'integer', 'between:1000,200000000'],
            'was_price' => ['nullable', 'integer', 'between:1000,200000000'],
            'color' => ['nullable', 'string', 'max:40'],
            'fuel' => ['nullable', 'string', 'max:20'],
            'gear' => ['nullable', 'string', 'max:20'],
            'drive' => ['nullable', 'string', 'max:20'],
            'seats' => ['nullable', 'integer', 'between:1,60'],
            'engine' => ['nullable', 'string', 'max:60'],
            'specs' => ['nullable', 'array', 'max:6'],
            'specs.*' => ['string', 'max:40'],
            'tags' => ['nullable', 'array', 'max:12'],
            'tags.*' => ['string', 'max:30'],
            'pitch' => ['nullable', 'string', 'max:300'],
            'shape' => ['nullable', Rule::in(config('lot.shapes'))],
            'paint' => ['nullable', Rule::in(config('lot.paints'))],
            'colors' => ['nullable', 'array', 'max:8'],
            'colors.*' => [Rule::in(config('lot.paints'))],
            'slot' => ['nullable', 'integer', 'between:1,'.config('lot.slots')],
            'plate' => [Rule::in(array_keys(Car::PLATE))],
            'status' => [Rule::in(['draft', 'available', 'reserved', 'sold'])],
            // which pictures a person has just looked at, by file: one that arrived meanwhile, or changed, still waits
            'faces_checked' => ['boolean'],
            'seen' => ['array', 'max:200'],
            'seen.*' => ['string', 'max:160'],
            'checks' => ['array', 'max:30'],
            'checks.*.title' => ['required', 'string', 'max:60'],
            'checks.*.detail' => ['nullable', 'string', 'max:160'],
            'checks.*.level' => [Rule::in(['ok', 'warn'])],
            'spots' => ['array', 'max:40'],
            'spots.*.key' => ['required', 'string', 'max:20'],
            'spots.*.title' => ['required', 'string', 'max:60'],
            'spots.*.short' => ['nullable', 'string', 'max:80'],
            'spots.*.say' => ['nullable', 'string', 'max:300'],
            'spots.*.warn' => ['boolean'],
            'spots.*.facts' => ['array', 'max:8'],
            'spots.*.facts.*' => ['array', 'size:2'],
            'spots.*.facts.*.*' => ['nullable', 'string', 'max:80'],
        ];
    }

    public function attributes(): array
    {
        return self::LABELS + ['checks.*.title' => 'หัวข้อผลตรวจ', 'spots.*.title' => 'ชื่อจุดข้อมูล', 'specs.*' => 'จุดเด่น', 'tags.*' => 'คำค้น'];
    }

    public function messages(): array
    {
        return self::plain();
    }

    public static function plain(): array
    {
        return [
            'required' => 'ยังไม่ได้กรอก:attribute',
            'max' => ['string' => ':attributeยาวเกินไป ใส่ได้ :max ตัวอักษร', 'array' => ':attributeใส่ได้ไม่เกิน :max รายการ', 'file' => 'ไฟล์ใหญ่เกินไป'],
            'between' => ':attributeต้องอยู่ระหว่าง :min ถึง :max',
            'integer' => ':attributeต้องเป็นตัวเลข',
            'string' => ':attributeต้องเป็นข้อความ',
            'array' => ':attributeไม่ถูกต้อง',
            'boolean' => ':attributeไม่ถูกต้อง',
            'size' => ':attributeไม่ถูกต้อง',
            'in' => ':attributeที่เลือกใช้ไม่ได้',
            'file' => 'ไม่ได้รับไฟล์รูป ลองเลือกใหม่',
            'uploaded' => 'ส่งรูปไม่สำเร็จ ลองใหม่อีกครั้ง',
        ];
    }
}
