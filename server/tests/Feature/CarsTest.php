<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\CarRevision;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CarsTest extends TestCase
{
    public function test_a_car_added_in_the_back_office_shows_on_the_lot(): void
    {
        $car = $this->car(['slot' => 7, 'was_price' => 489000, 'specs' => ['มือเดียว', 'เข้าศูนย์ตลอด'], 'checks' => [['title' => 'ยางหน้า', 'detail' => 'เหลือ 6 มม.', 'level' => 'ok']]]);

        $this->getJson('/api/lot')->assertOk()->assertJsonCount(1, 'cars')->assertJsonPath('cars.0.brand', 'TOYOTA')->assertJsonPath('cars.0.slot', 7)->assertJsonPath('cars.0.was', 489000)
            ->assertJsonPath('cars.0.specs', ['มือเดียว', 'เข้าศูนย์ตลอด'])->assertJsonPath('cars.0.checks.0', ['ยางหน้า', 'เหลือ 6 มม.', 'ok']);
        $this->assertMatchesRegularExpression('/^toyota-yaris-[a-z0-9]{6}$/', $car->slug);
        $this->assertSame(1, count(json_decode(file_get_contents($this->media.'/lot.json'), true)['cars']), 'the copy visitors fall back on');
    }

    public function test_a_draft_can_be_empty_and_stays_hidden(): void
    {
        $this->postJson('/api/admin/cars', [])->assertCreated()->assertJsonPath('car.status', 'draft');
        $this->getJson('/api/lot')->assertJsonCount(0, 'cars');
    }

    public function test_publishing_says_what_is_missing(): void
    {
        $id = $this->postJson('/api/admin/cars', ['brand' => 'HONDA'])->json('car.key');
        $this->putJson("/api/admin/cars/$id", ['version' => 1, 'status' => 'available'])->assertUnprocessable()->assertJsonValidationErrors(['model' => 'ยังไม่ได้กรอกรุ่น', 'price' => 'ยังไม่ได้กรอกราคาขาย', 'year']);
        $this->putJson("/api/admin/cars/$id", ['version' => 1, 'model' => 'CITY', 'price' => 400000, 'was_price' => 390000, 'year' => 2020, 'status' => 'available'])->assertUnprocessable()->assertJsonValidationErrors('was_price');
        $this->assertSame('draft', Car::find($id)->status);
    }

    public function test_bad_values_are_refused_in_thai(): void
    {
        $r = $this->postJson('/api/admin/cars', ['price' => 'แพง', 'year' => 1200, 'shape' => '../x', 'brand' => str_repeat('ก', 41), 'slot' => 10, 'status' => 'gone', 'specs' => array_fill(0, 7, 'x')])
            ->assertUnprocessable()->assertJsonValidationErrors(['price', 'year', 'shape', 'brand', 'slot', 'status', 'specs']);
        $this->assertSame('ราคาขายต้องเป็นตัวเลข', $r->json('errors.price.0'));
        $this->assertSame('ยี่ห้อยาวเกินไป ใส่ได้ 40 ตัวอักษร', $r->json('errors.brand.0'));
    }

    public function test_fields_the_form_does_not_own_cannot_be_set(): void
    {
        $car = $this->car(['shape' => 'trek', 'interactive' => true, 'sample' => true, 'slug' => 'evil', 'id' => 99]);
        $this->assertFalse($car->interactive);
        $this->assertFalse($car->sample);
        $this->assertNotSame('evil', $car->slug);
    }

    public function test_two_people_editing_the_same_car(): void
    {
        $car = $this->car();
        $this->putJson("/api/admin/cars/$car->id", ['version' => 1, 'price' => 450000])->assertOk()->assertJsonPath('car.version', 2);
        $this->putJson("/api/admin/cars/$car->id", ['version' => 1, 'price' => 430000])->assertConflict()->assertJsonPath('code', 'stale');
        $this->assertSame(450000, $car->refresh()->price);
    }

    public function test_one_platform_holds_one_car(): void
    {
        $a = $this->car(['slot' => 3]);
        $this->postJson('/api/admin/cars', $this->facts(['model' => 'VIOS', 'slot' => 3]))->assertUnprocessable()->assertJsonPath('errors.slot.0', 'แท่นนี้มี TOYOTA YARIS จอดอยู่');
        $b = $this->car(['model' => 'VIOS', 'slot' => 3, 'take_slot' => true]);
        $this->assertNull($a->refresh()->slot);
        $this->assertSame(3, $b->slot);
        $this->assertStringContainsString('VIOS', $a->revisions()->latest('id')->first()->summary);
    }

    public function test_sold_cars_leave_the_lot_and_free_their_platform(): void
    {
        $car = $this->car(['slot' => 3]);
        $this->putJson("/api/admin/cars/$car->id", ['version' => 1, 'status' => 'sold'])->assertOk()->assertJsonPath('car.slot', null);
        $this->getJson('/api/lot')->assertJsonCount(0, 'cars');
        $this->car(['model' => 'VIOS', 'slot' => 3]);
    }

    public function test_a_platform_needs_something_to_show(): void
    {
        $this->postJson('/api/admin/cars', $this->facts(['shape' => null, 'slot' => 2]))->assertUnprocessable()->assertJsonValidationErrors('slot');
        $this->car(['shape' => null]); // the catalogue alone is fine
    }

    public function test_history_goes_back(): void
    {
        $car = $this->car(['slot' => 4, 'checks' => [['title' => 'ยาง', 'level' => 'warn']]]);
        $this->putJson("/api/admin/cars/$car->id", ['version' => 1, 'price' => 1000, 'checks' => []])->assertOk();
        $rows = $this->getJson("/api/admin/cars/$car->id/history")->assertOk()->json('history');
        $this->assertSame('ราคาขาย 459,000 → 1,000 · แก้ผลตรวจ', $rows[0]['summary']);
        $this->assertSame('iPhone', $rows[0]['device']);
        $this->postJson("/api/admin/revisions/{$rows[0]['id']}/restore")->assertOk()->assertJsonPath('car.price', 459000)->assertJsonPath('car.slot', 4)->assertJsonPath('car.checks.0.0', 'ยาง');
    }

    public function test_deleting_goes_to_the_bin_and_comes_back_as_a_draft(): void
    {
        $car = $this->car(['slot' => 5]);
        $this->deleteJson("/api/admin/cars/$car->id")->assertOk()->assertJsonPath('car.deleted', true);
        $this->getJson('/api/lot')->assertJsonCount(0, 'cars');
        $this->deleteJson("/api/admin/cars/$car->id")->assertNotFound()->assertJsonPath('message', 'ไม่พบข้อมูลนี้ อาจถูกลบไปแล้ว');
        $this->car(['model' => 'VIOS', 'slot' => 5]);
        $this->postJson("/api/admin/cars/$car->id/restore")->assertOk()->assertJsonPath('car.status', 'draft')->assertJsonPath('car.slot', null);
        $this->assertSame(459000, $car->refresh()->price);
    }

    public function test_only_this_site_can_write(): void
    {
        $this->withHeaders(['X-3DX' => ''])->postJson('/api/admin/cars', [])->assertForbidden();
        $this->withHeaders(['X-3DX' => '1', 'Origin' => 'https://evil.example'])->postJson('/api/admin/cars', [])->assertForbidden();
        $this->withHeaders(['X-3DX' => '1', 'Origin' => 'http://localhost'])->postJson('/api/admin/cars', [])->assertCreated();
        config(['lot.admin_open' => false]);
        $this->getJson('/api/admin/cars')->assertForbidden();
        $this->getJson('/api/lot')->assertOk();
    }

    public function test_too_many_requests_and_too_many_cars(): void
    {
        config(['lot.max_cars' => 1]);
        $this->car();
        $this->postJson('/api/admin/cars', $this->facts())->assertUnprocessable();
        for ($i = 0; $i < 238; $i++) {
            $this->getJson('/api/admin/cars/999999');
        }
        $this->getJson('/api/admin/cars/999999')->assertTooManyRequests()->assertJsonPath('message', 'ส่งข้อมูลถี่เกินไป รอสักครู่แล้วลองใหม่');
    }

    public function test_text_is_stored_as_text(): void
    {
        $evil = "'; DROP TABLE cars; -- <img src=x onerror=alert(1)>";
        $car = $this->car(['model' => mb_substr($evil, 0, 60)]);
        $this->assertSame(mb_substr($evil, 0, 60), $car->model);
        $this->assertSame(1, Car::count());
    }

    public function test_sample_cars_load_once_and_open_like_before(): void
    {
        $this->seed();
        $this->seed();
        $cars = collect($this->getJson('/api/lot')->json('cars'))->keyBy('id');
        $this->assertCount(6, $cars);
        $this->assertCount(16, $cars['s7']['spots']);
        $this->assertSame([2.12, .62, -.66], $cars['s7']['spots'][1]['p']);
        $this->assertSame('lights', $cars['s7']['spots'][1]['act']);
        $car = Car::where('slug', 's7')->first();
        $this->putJson("/api/admin/cars/$car->id", ['version' => 1, 'spots' => [['key' => 'lamp', 'title' => 'ไฟหน้าใหม่', 'facts' => [['ชนิด', 'LED']]]]])->assertOk()->assertJsonPath('car.spots.1.t', 'ไฟหน้าใหม่')->assertJsonPath('car.spots.1.act', 'lights');
        // another shape has other places on it, so the car no longer opens; going back opens it again
        $this->putJson("/api/admin/cars/$car->id", ['version' => 2, 'shape' => 'van'])->assertJsonPath('car.interactive', false);
        $this->postJson('/api/admin/revisions/'.CarRevision::latest('id')->first()->id.'/restore')->assertOk()->assertJsonPath('car.interactive', true);
    }

    public function test_no_column_updates_itself(): void
    {
        $this->assertSame([], DB::select("select table_name, column_name from information_schema.columns where table_schema = database() and extra like '%on update%'"));
    }
}
