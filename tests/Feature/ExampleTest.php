<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_root_redirects_to_the_static_login_page(): void
    {
        $this->get('/')->assertRedirect('/index.html');
    }
}
