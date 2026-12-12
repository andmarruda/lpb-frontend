import { accordion, alert, anchor, audio, blockquote, button, codeHighlight, counter, divider, heading, html, iconBox, iconList, iconWidget, image, imageBox, map, progressBar, socialIcons, spacer, starRating, tabs, testimonial, text, video } from './basic.js';
import type { WidgetRenderer } from './context.js';
import { form } from './forms.js';
import { animatedHeadline, callToAction, countdown, flipBox, priceList, priceTable, shareButtons } from './marketing.js';
import { gallery, hotspot, imageCarousel, slides, testimonialCarousel } from './media.js';
import { navMenu, tableOfContents } from './navigation.js';
import { scrollytelling } from './scrollytelling.js';
import { scene } from './scene.js';
import { authorBox, mediaCarousel, offCanvas, progressTracker, searchForm, textPath, toggle, videoPlaylist } from './extra.js';

/** Renderers of the built-in widget library, by widget name. */
export const builtInWidgets: Record<string, WidgetRenderer> = {
  heading, text, image, button, divider, spacer, icon: iconWidget, video, audio, html, map, alert,
  'star-rating': starRating, counter, 'progress-bar': progressBar, 'icon-box': iconBox, 'image-box': imageBox,
  'icon-list': iconList, testimonial, tabs, accordion, 'social-icons': socialIcons, gallery,
  'image-carousel': imageCarousel, anchor, 'call-to-action': callToAction, 'price-table': priceTable,
  'price-list': priceList, 'flip-box': flipBox, countdown, 'animated-headline': animatedHeadline, blockquote,
  'share-buttons': shareButtons, 'nav-menu': navMenu, slides, 'testimonial-carousel': testimonialCarousel,
  'table-of-contents': tableOfContents, form, 'code-highlight': codeHighlight, hotspot,
  toggle, 'text-path': textPath, 'video-playlist': videoPlaylist, 'media-carousel': mediaCarousel,
  'progress-tracker': progressTracker, 'search-form': searchForm, 'author-box': authorBox, 'off-canvas': offCanvas,
  scrollytelling, scene,
};

export { createContext, mediaSrcset, type ImageOptions, type RenderOptions, type WidgetContext, type WidgetPlace, type WidgetRenderer } from './context.js';
export { videoEmbedUrl, formatNumber } from './basic.js';
export { scrollytellingCss } from './scrollytelling.js';
export { colorValue } from './shared.js';
export {
  sceneCss, sceneLayerState, sceneFrame, sceneEase, isSceneEasing, sceneLoops, sceneLoopState, sceneCycle, scenePlaybackFrame,
  sceneCameraState, sceneCameraBounds, sceneCameraTransform, sceneAspect, type SceneKeyframe, type SceneLayerState, type SceneEasing, type SceneLoop, type SceneCameraState,
} from './scene.js';
