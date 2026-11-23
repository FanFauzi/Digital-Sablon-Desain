<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('shirts')
            ->where('type', 'hoodie')
            ->update(['model_3d_path' => '/models/hoodie.glb']);

        DB::table('shirts')
            ->where('type', '!=', 'hoodie')
            ->update(['model_3d_path' => '/models/Tshirt.glb']);
    }

    public function down(): void
    {
        // Do not restore references to removed model assets.
    }
};
