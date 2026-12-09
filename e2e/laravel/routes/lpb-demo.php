<?php

use Andmarruda\Lpb\Delivery\PageDeliveryService;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;

Route::middleware('web')->group(function () {

// One shell per framework, each loading that framework's bundle
// ?locale= serves a language version of the page (ADR 22)
Route::get('/{framework}/{slug}', function (Request $request, string $framework, string $slug, PageDeliveryService $delivery) {
    $locale = $request->query('locale');
    $payload = (is_string($locale) ? $delivery->published($slug, $locale) : $delivery->published($slug)) ?? abort(404);
    return response()->view("shells.{$framework}", ['lpb' => $payload]);
})->whereIn('framework', ['react', 'vue', 'svelte', 'angular'])->where('slug', '[a-z0-9-]+');

// Receives the demo form
Route::post('/demo/contact', function (Request $request) {
    $data = $request->validate(['name' => 'required|string', 'email' => 'required|email', 'message' => 'nullable|string']);
    return response()->json(['received' => $data]);
});

// End-to-end login of the demo editor; only registered in the demo app
Route::get('/demo/login', function () {
    Auth::login(User::query()->where('email', 'editor@example.com')->firstOrFail());
    return response()->json(['ok' => true, 'csrf' => csrf_token()]);
});

});
