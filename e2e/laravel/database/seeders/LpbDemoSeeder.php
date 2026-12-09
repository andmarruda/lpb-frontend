<?php

namespace Database\Seeders;

use Andmarruda\Lpb\Contracts\MediaRepositoryInterface;
use Andmarruda\Lpb\Contracts\MenuRepositoryInterface;
use Andmarruda\Lpb\Contracts\PageRepositoryInterface;
use Andmarruda\Lpb\Contracts\PageTreeRepositoryInterface;
use Andmarruda\Lpb\Contracts\PublishingServiceInterface;
use Andmarruda\Lpb\Locales\PageLocales;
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
    /** @var array{lottie?: string|int, model?: string|int} Media ids of the scene runtime files */
    private array $runtimeFiles = [];

    public function run(): void
    {
        User::query()->firstOrCreate(['email' => 'editor@example.com'], ['name' => 'Editor', 'password' => bcrypt('secret')]);

        $media = app(MediaRepositoryInterface::class);
        $images = [];
        foreach (['mountain', 'lake', 'city'] as $name) {
            $images[] = $media->create(['disk' => 'demo', 'path' => "img/{$name}.svg", 'filename' => "{$name}.svg", 'mime_type' => 'image/svg+xml', 'size' => 1000, 'meta' => ['alt' => ucfirst($name)]])['id'];
        }

        // Minimal animated files for the scene runtimes (ADR 15): a square moving right, and a quad whose "Move" clip slides it away
        $this->runtimeFiles['lottie'] = $media->create(['disk' => 'demo', 'path' => 'scene/square.json', 'filename' => 'square.json', 'mime_type' => 'application/json', 'size' => 1000, 'meta' => []])['id'];
        $this->runtimeFiles['model'] = $media->create(['disk' => 'demo', 'path' => 'scene/quad.glb', 'filename' => 'quad.glb', 'mime_type' => 'model/gltf-binary', 'size' => 1000, 'meta' => []])['id'];

        $menus = app(MenuRepositoryInterface::class);
        $menu = $menus->create(['name' => 'Header', 'slug' => 'header', 'location' => 'header']);
        $menus->addItem($menu['id'], ['label' => 'Home', 'url' => '/react/home', 'order' => 0]);
        $widgets = $menus->addItem($menu['id'], ['label' => 'Widgets', 'url' => '/react/widgets', 'order' => 1]);
        $menus->addItem($menu['id'], ['label' => 'Vue', 'url' => '/vue/widgets', 'parent_id' => $widgets['id']]);

        $this->page('home', 'Home', $this->landing($images));
        $this->page('widgets', 'Every widget', $this->everyWidget($images));
        $this->page('story', 'Story', $this->story($images));
        $this->page('draft-only', 'Draft only', [$this->block('flex', [$this->widget('heading', ['text' => 'Not published'])])], publish: false);
        $this->languages();
    }

    /**
     * A page in Brazilian Portuguese with an English version (ADR 22).
     */
    private function languages(): void
    {
        $heading = $this->widget('heading', ['text' => 'Atendimento rápido', 'tag' => 'h1']);
        $counter = $this->widget('counter', ['end' => 12500, 'title' => 'Clientes atendidos', 'duration' => 300]);
        $id = $this->page('servicos', 'Serviços', [$this->block('flex', [$heading, $counter])], locale: 'pt-BR');

        $locales = app(PageLocales::class);
        $locales->save($id, 'en', ['slug' => 'services', 'title' => 'Services']);
        $locales->patchTranslations($id, 'en', 0, ["{$heading['id']}:/text" => 'Fast service', "{$counter['id']}:/title" => 'Customers served']);
        $locales->publish($id, 'en', 'seeder');
    }

    private function page(string $slug, string $title, array $blocks, bool $publish = true, ?string $locale = null): string
    {
        $pages = app(PageRepositoryInterface::class);
        $page = $pages->create(array_filter(['title' => $title, 'slug' => $slug, 'locale' => $locale]));
        $pages->setSeo($page['id'], \Andmarruda\Lpb\ValueObjects\SEO::fromArray(['title' => "{$title} | LPB demo", 'description' => "{$title} built with Laravel Page Builder"]));

        $trees = app(PageTreeRepositoryInterface::class);
        $tree = $trees->getWorkingTree($page['id']);
        $trees->saveTree($page['id'], ['blocks' => $blocks], $tree['tree_version']);
        if ($publish) {
            app(PublishingServiceInterface::class)->publish($page['id'], 'seeder');
        }
        return (string) $page['id'];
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

    /** Vertical and horizontal scrollytelling between tall spacers (ADR 14). */
    private function story(array $images): array
    {
        $steps = fn (array $colors) => array_map(fn (int $i) => [
            'image' => ['$media' => $images[$i]],
            'text' => '<h3>Chapter ' . ($i + 1) . '</h3><p>The image changes at each step.</p>',
            'background_color' => $colors[$i],
            'placements' => [['anchor' => $i === 1 ? 'bottom-right' : 'center', 'width' => '40%'], ['breakpoint' => 'mobile', 'anchor' => 'bottom', 'width' => '90%']],
        ], [0, 1, 2]);

        return [
            $this->block('flex', [$this->widget('heading', ['text' => 'Vertical story', 'tag' => 'h1']), $this->widget('spacer', ['height' => 400])]),
            $this->block('flex', [$this->widget('scrollytelling', ['steps' => $steps(['#e0f2fe', '#fef3c7', '#dcfce7']), 'background_color' => '#f8fafc', 'progress' => true])]),
            $this->block('flex', [$this->widget('heading', ['text' => 'Horizontal story', 'tag' => 'h2']), $this->widget('spacer', ['height' => 400])]),
            $this->block('flex', [$this->widget('scrollytelling', ['direction' => 'horizontal', 'layout' => 'overlay', 'steps' => $steps(['#1e293b', '#334155', '#0f172a']), 'progress' => true])]),
            $this->block('flex', [$this->widget('heading', ['text' => 'Scenes', 'tag' => 'h2']), $this->widget('spacer', ['height' => 400])]),
            $this->block('flex', [$this->widget('scene', $this->scene($images))]),
            $this->block('flex', [$this->widget('spacer', ['height' => 400])]),
            $this->block('flex', [$this->widget('scene', ['trigger' => 'enter', 'duration' => 600] + $this->scene($images), [['breakpoint' => null, 'state' => null, 'props' => ['--lpb-scene-height' => '60vh']]])]),
            $this->block('flex', [$this->widget('spacer', ['height' => 400])]),
            // Runtime layers: played on request by the tests (a long duration keeps it still meanwhile)
            $this->block('flex', [$this->widget('scene', [
                'label' => 'Runtime layers', 'trigger' => 'enter', 'duration' => 30000, 'background_color' => '#0f172a',
                'layers' => [
                    ['type' => 'lottie', 'media' => ['$media' => $this->runtimeFiles['lottie']], 'poster' => ['$media' => $images[0]], 'placements' => [['anchor' => 'left', 'offset_x' => '5%', 'width' => '40%']]],
                    ['type' => 'model', 'media' => ['$media' => $this->runtimeFiles['model']], 'poster' => ['$media' => $images[1]], 'clip' => 'Move', 'placements' => [['anchor' => 'right', 'offset_x' => '-5%', 'width' => '40%']]],
                ],
            ], [['breakpoint' => null, 'state' => null, 'props' => ['--lpb-scene-height' => '60vh']]])]),
            $this->block('flex', [$this->widget('spacer', ['height' => 400])]),
            // Motion v2 (ADR 17): a fixed 16:10 stage, a camera, an origin, a loop and frames at their own speed; seeked by the tests
            $this->block('flex', [$this->widget('scene', [
                'label' => 'Motion', 'trigger' => 'enter', 'duration' => 30000, 'static_at' => 0,
                'background_color' => '#e0f2fe', 'aspect' => '16:10', 'aspect_fill' => '#111827',
                'camera' => [['at' => 0, 'zoom' => 1], ['at' => 1, 'zoom' => 2, 'easing' => 'linear']],
                'layers' => [
                    ['media' => ['$media' => $images[0]], 'depth' => 1, 'placements' => [['anchor' => 'top-left', 'width' => '100%']]],
                    [
                        'media' => ['$media' => $images[1]], 'alt' => 'Arm', 'z' => 1, 'origin' => ['x' => 0, 'y' => 100],
                        'keyframes' => [['at' => 0, 'rotate' => 0], ['at' => 1, 'rotate' => 90, 'scale_y' => 0.5, 'easing' => 'back-out']],
                        'loops' => [['duration' => 1000, 'mode' => 'pingpong', 'keyframes' => [['at' => 0, 'y' => 0], ['at' => 1, 'y' => 10, 'easing' => 'linear']]]],
                        'placements' => [['anchor' => 'center', 'width' => '20%']],
                    ],
                    [
                        'type' => 'frames', 'alt' => 'Walker', 'z' => 2, 'playback' => 'loop', 'fps' => 4,
                        'frames' => [['image' => ['$media' => $images[1]]], ['image' => ['$media' => $images[2]]]],
                        'placements' => [['anchor' => 'bottom-right', 'width' => '15%']],
                    ],
                ],
            ], [['breakpoint' => null, 'state' => null, 'props' => ['--lpb-scene-height' => '60vh']]])]),
            $this->block('flex', [$this->widget('spacer', ['height' => 600])]),
        ];
    }

    /** An animated scene (ADR 15): a background, a pose sequence and a layer crossing the stage. */
    private function scene(array $images): array
    {
        return [
            'label' => 'A vehicle crosses the street',
            'background_color' => '#e0f2fe',
            'scroll_length' => '200vh',
            'captions' => [
                ['text' => '<p>First caption</p>', 'from' => 0, 'to' => 0.4, 'position' => 'top'],
                ['text' => '<p>Second caption</p>', 'from' => 0.6, 'to' => 1, 'position' => 'top'],
            ],
            'layers' => [
                ['media' => ['$media' => $images[0]], 'placements' => [['anchor' => 'bottom', 'width' => '100%', 'fit' => 'cover']]],
                [
                    'type' => 'frames', 'alt' => 'Person', 'z' => 1,
                    'frames' => [['image' => ['$media' => $images[1]]], ['image' => ['$media' => $images[2]]]],
                    'keyframes' => [['at' => 0, 'progress' => 0], ['at' => 0.5, 'progress' => 1, 'easing' => 'step']],
                    'placements' => [['anchor' => 'bottom-left', 'offset_x' => '10%', 'width' => '20%']],
                ],
                [
                    'media' => ['$media' => $images[1]], 'alt' => 'Vehicle', 'z' => 2,
                    'keyframes' => [['at' => 0, 'x' => -50], ['at' => 1, 'x' => 50, 'easing' => 'linear']],
                    'placements' => [['anchor' => 'center', 'width' => '30%']],
                ],
            ],
        ];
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

    private function widget(string $name, array $config, array $styles = []): array
    {
        $definition = app(WidgetRegistry::class)->get($name);
        return ['id' => Ulid::generate(), 'widget' => $name, 'schema_version' => $definition->version, 'config' => $config, 'styles' => $styles];
    }
}
