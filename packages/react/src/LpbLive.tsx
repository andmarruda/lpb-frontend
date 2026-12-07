import { useEffect, useRef, useState } from 'react';
import { LivePlayer, playLive, type Block, type LiveFinale, type LiveFrame, type LiveLabels, type LiveMarker, type PagePayload } from '@andmarruda/lpb-core';
import { LpbPage, type LpbPageProps } from './LpbPage.js';

export interface LpbLiveProps extends Omit<LpbPageProps, 'payload' | 'fallback' | 'static'> {
  /** Signed viewer URL of a live session (from POST editor/pages/{page}/live). */
  url?: string | null;
  /** Or a finished page to build again. */
  tree?: PagePayload | null;
  /** Narration per root block when replaying a tree. */
  narrate?: (block: Block, index: number) => string | undefined;
  /** Fixed frames are laid out at video size and scaled to fit (default responsive). */
  frame?: LiveFrame;
  /** Narration panel (default right). */
  narration?: 'left' | 'right' | 'none';
  /** 0.5 to 4 (default 1). */
  speed?: number;
  loop?: boolean;
  paused?: boolean;
  /** Polling interval when streaming is not possible, in ms. */
  pollMs?: number;
  onEnd?: () => void;
  onTitle?: (title: string) => void;
  /** Address shown in a browser bar above the page; no bar when empty. */
  address?: string;
  /** Who builds the page, shown on the focus box (default "AI"). */
  agent?: string;
  /** Box that follows the node being changed (default true). */
  focus?: boolean;
  /** Once the session has played: 'auto' (default), 'overview', 'tour', back to the top (true) or nothing (false). */
  finale?: LiveFinale;
  /** Texts of the player's interface, for translation. Read once, when the player starts. */
  labels?: LiveLabels;
  /** How long a changed scene plays, in ms at speed 1 (default 3000). */
  sceneMs?: number;
  /** Tour finale speed in pixels per second (default 700). */
  tourSpeed?: number;
  /** Longest tour finale in ms (default 60000). */
  tourMaxMs?: number;
  /** Recording mode; default: `?record=1` in the page URL. */
  record?: boolean;
  /** Each operation's marker as it ends playing, for video editing. */
  onMarker?: (marker: LiveMarker) => void;
}

/**
 * A page built in front of the viewer (ADR 16): follows a live session, or
 * replays a finished tree, animating every change on the real page.
 */
export function LpbLive({ url, tree, narrate, frame = 'responsive', narration = 'right', speed = 1, loop = false, paused = false, pollMs, onEnd, onTitle, address, agent, focus, finale, labels, sceneMs, tourSpeed, tourMaxMs, record, onMarker, className, ...page }: LpbLiveProps) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<LivePlayer | null>(null);
  const [payload, setPayload] = useState<PagePayload | null>(null);
  const latest = useRef({ onEnd, onTitle, narrate, onMarker });
  latest.current = { onEnd, onTitle, narrate, onMarker };

  useEffect(() => {
    const live = new LivePlayer(host.current!, {
      onTree: setPayload,
      onEnd: () => latest.current.onEnd?.(),
      onTitle: (title) => latest.current.onTitle?.(title),
      speed,
      loop,
      address,
      agent,
      focus,
      finale,
      labels,
      sceneMs,
      tourSpeed,
      tourMaxMs,
      record,
      onMarker: (marker) => latest.current.onMarker?.(marker),
    });
    player.current = live;
    const disconnect = playLive(live, { url, tree, narrate: latest.current.narrate, pollMs });
    return () => {
      disconnect();
      live.destroy();
    };
  }, [url, tree, pollMs]);

  useEffect(() => player.current?.setSpeed(speed), [speed]);
  useEffect(() => player.current?.setLoop(loop), [loop]);
  useEffect(() => (paused ? player.current?.pause() : player.current?.play()), [paused]);
  useEffect(() => player.current?.fit(), [frame]);

  return (
    <div ref={host} className={className ? `lpb-live-fit ${className}` : 'lpb-live-fit'}>
      <div className="lpb-live" data-frame={frame} data-narration={narration === 'none' ? undefined : narration}>
        <div className="lpb-live-viewport">
          <LpbPage {...page} payload={payload} />
        </div>
        {narration === 'none' ? null : (
          <aside className="lpb-live-narration" aria-live="polite">
            <span className="lpb-live-say" />
          </aside>
        )}
      </div>
    </div>
  );
}
