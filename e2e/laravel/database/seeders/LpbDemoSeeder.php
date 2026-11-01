<?php

namespace Database\Seeders;

use Andmarruda\Lpb\Contracts\MediaRepositoryInterface;
use Andmarruda\Lpb\Contracts\MenuRepositoryInterface;
use Andmarruda\Lpb\Contracts\PageRepositoryInterface;
use Andmarruda\Lpb\Contracts\PageTreeRepositoryInterface;
use Andmarruda\Lpb\Contracts\PublishingServiceInterface;
use Andmarruda\Lpb\Support\Ulid;
use Andmarruda\Lpb\Widgets\WidgetRegistry;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo content for the end-to-end suite: a landing page, a page with every
 * built-in widget, a draft page and the header menu.
 */
class LpbDemoSeeder extends Seeder
{
    public function run(): void
    {
        User::query()->firstOrCreate(['email' => 'editor@example.com'], ['name' => 'Editor', 'password' => bcrypt('secret')]);

        $media = app(MediaRepositoryInterface::class);
        $images = [];
        foreach (['mountain', 'lake', 'city'] as $name) {
            $images[] = $media->create(['disk' => 'demo', 'path' => "img/{$name}.svg", 'filename' => "{$name}.svg", 'mime_type' => 'image/svg+xml', 'size' => 1000, 'meta' => ['alt' => ucfirst($name)]])['id'];
        }

        $menus = app(MenuRepositoryInterface::class);
        $menu = $menus->create(['name' => 'Header', 'slug' => 'header', 'location' => 'header']);
        $menus->addItem($menu['id'], ['label' => 'Home', 'url' => '/react/home', 'order' => 0]);
        $widgets = $menus->addItem($menu['id'], ['label' => 'Widgets', 'url' => '/react/widgets', 'order' => 1]);
        $menus->addItem($menu['id'], ['label' => 'Vue', 'url' => '/vue/widgets', 'parent_id' => $widgets['id']]);

        $this->page('home', 'Home', $this->landing($images));
        $this->page('widgets', 'Every widget', $this->everyWidget($images));
        $this->page('draft-only', 'Draft only', [$this->block('flex', [$this->widget('heading', ['text' => 'Not published'])])], publish: false);
    }

    private function page(string $slug, string $title, array $blocks, bool $publish = true): void
    {
        $pages = app(PageRepositoryInterface::class);
        $page = $pages->create(['title' => $title, 'slug' => $slug]);
        $pages->setSeo($page['id'], \Andmarruda\Lpb\ValueObjects\SEO::fromArray(['title' => "{$title} | LPB demo", 'description' => "{$title} built with Laravel Page Builder"]));

        $trees = app(PageTreeRepositoryInterface::class);
        $tree = $trees->getWorkingTree($page['id']);
        $trees->saveTree($page['id'], ['blocks' => $blocks], $tree['tree_version']);
        if ($publish) {
            app(PublishingServiceInterface::class)->publish($page['id'], 'seeder');
        }
    }

    private function everyWidget(array $images): array
    {
        $blocks = [];
        foreach (app(WidgetRegistry::class)->all() as $name => $definition) {
            $config = $this->withImages($definition->example(), $images);
            if ($name === 'countdown') {
                $config['due'] = now()->addDays(3)->toIso8601ZuluString();
            }
            if ($name === 'form') {
                $config['action'] = '/demo/contact';
            }
            $blocks[] = $this->block('flex', [
                $this->widget('heading', ['text' => $definition->label ?? $name, 'tag' => 'h2']),
                $this->widget($name, $config),
            ], styles: [['breakpoint' => null, 'state' => null, 'props' => ['padding' => '24px 0', 'border-bottom' => '1px solid #e2e8f0']]]);
        }
        return $blocks;
    }

    private function landing(array $images): array
    {
        return [
            $this->block('flex', [
                $this->widget('nav-menu', ['location' => 'header', 'layout' => 'horizontal', 'align' => 'right']),
            ]),
            $this->block('flex', [
                $this->widget('slides', ['slides' => [
                    ['heading' => 'Build pages in Laravel', 'description' => 'Render them in React, Vue, Svelte or Angular', 'button_text' => 'See every widget', 'link' => ['url' => '/react/widgets'], 'background_color' => '#1e3a8a'],
                    ['heading' => 'Publish safely', 'description' => 'Revisions, rollback and cache that never goes stale', 'background' => ['$media' => $images[0]]],
                ], 'height' => 420, 'autoplay' => false]),
            ]),
            $this->block('grid', [
                $this->widget('icon-box', ['icon' => 'zap', 'title' => 'Fast', 'description' => '<p>Payloads cached per revision.</p>']),
                $this->widget('icon-box', ['icon' => 'shield', 'title' => 'Safe', 'description' => '<p>Validated widgets and sanitised rich text.</p>']),
                $this->widget('icon-box', ['icon' => 'globe', 'title' => 'Any frontend', 'description' => '<p>Inertia, Blade shell or headless.</p>']),
            ], styles: [['breakpoint' => null, 'state' => null, 'props' => ['padding' => '48px 0']]]),
            $this->block('flex', [
                $this->widget('counter', ['end' => 40, 'suffix' => ' widgets', 'title' => 'Built in', 'duration' => 800]),
                $this->widget('call-to-action', ['title' => 'Ready?', 'description' => '<p>Install the package and start building.</p>', 'button_text' => 'Get started', 'link' => ['url' => '/react/widgets'], 'image' => ['$media' => $images[1]]]),
            ]),
        ];
    }

    private function withImages(mixed $value, array $images): mixed
    {
        if (!is_array($value)) {
            return $value;
        }
        if (array_keys($value) === ['$media']) {
            return ['$media' => $images[((int) $value['$media'] - 1) % count($images)]];
        }
        return array_map(fn ($item) => $this->withImages($item, $images), $value);
    }

    private function block(string $type, array $widgets, array $children = [], array $styles = []): array
    {
        return ['id' => Ulid::generate(), 'type' => $type, 'styles' => $styles, 'widgets' => $widgets, 'children' => $children];
    }

    private function widget(string $name, array $config): array
    {
        $definition = app(WidgetRegistry::class)->get($name);
        return ['id' => Ulid::generate(), 'widget' => $name, 'schema_version' => $definition->version, 'config' => $config, 'styles' => []];
    }
}
