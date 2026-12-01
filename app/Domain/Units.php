<?php

namespace App\Domain;

final class Units
{
    /**
     * @param  array<string, string>  $aliases  APP spelling => department name
     * @param  list<string>  $departments
     */
    public static function resolve(string $raw, array $aliases, array $departments): ?string
    {
        $key = fn (string $v) => strtolower(trim(preg_replace('/\s+/u', ' ', $v)));
        $wanted = $key($raw);

        foreach ($aliases as $from => $to) {
            if ($key($from) === $wanted) {
                $wanted = $key($to);
                break;
            }
        }

        foreach ($departments as $name) {
            if ($key($name) === $wanted) {
                return $name;
            }
        }

        return null;
    }
}
