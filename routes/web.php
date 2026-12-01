<?php

use Illuminate\Support\Facades\Route;

// Send the root URL to the untouched static frontend in /public
Route::get('/', function () {
    return redirect('/index.html');
});
