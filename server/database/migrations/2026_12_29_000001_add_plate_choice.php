<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Only adds: the version before this one keeps running on the same tables while the new one goes up. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cars', fn (Blueprint $t) => $t->string('plate', 5)->default('blur')->after('faces_checked')); // what happens to its number plate: blur, logo or show
        Schema::table('car_photos', fn (Blueprint $t) => $t->json('hidden')->nullable()->after('checked')); // how the plate was covered in this picture, and where, so it can be covered another way later
        Schema::create('settings', function (Blueprint $t) {
            $t->string('key', 40)->primary();
            $t->json('value');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
        Schema::table('car_photos', fn (Blueprint $t) => $t->dropColumn('hidden'));
        Schema::table('cars', fn (Blueprint $t) => $t->dropColumn('plate'));
    }
};
