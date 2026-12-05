import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { parseYouTubeVideoId } from "@/lib/surveyVideo";

interface YouTubePlayer {
  destroy(): void;
  getVideoUrl(): string;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
}

interface YouTubeApi {
  Player: new (element: HTMLIFrameElement, config: {
    events: {
      onReady: () => void;
      onStateChange: (event: { data: number; target: YouTubePlayer }) => void;
      onError: () => void;
    };
  }) => YouTubePlayer;
  PlayerState: { ENDED: number };
}

const youtube = window as Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};
let apiRequest: Promise<YouTubeApi> | undefined;

function loadYouTubeApi(): Promise<YouTubeApi> {
  if (youtube.YT?.Player) return Promise.resolve(youtube.YT);
  if (!apiRequest) {
    apiRequest = new Promise<YouTubeApi>((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        window.clearTimeout(timeout);
        youtube.onYouTubeIframeAPIReady = undefined;
        script.remove();
        reject(new Error("YouTube did not load."));
      };
      const timeout = window.setTimeout(fail, 15000);
      youtube.onYouTubeIframeAPIReady = () => {
        if (!youtube.YT?.Player) return fail();
        window.clearTimeout(timeout);
        youtube.onYouTubeIframeAPIReady = undefined;
        resolve(youtube.YT);
      };
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = fail;
      document.head.append(script);
    }).catch((error: unknown) => {
      apiRequest = undefined;
      throw error;
    });
  }
  return apiRequest;
}

function EmbeddedVideo({ videoId, onEnded, playerRef }: {
  videoId: string;
  onEnded: () => void;
  playerRef: RefObject<YouTubePlayer | undefined>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const handleEnded = useRef(onEnded);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => { handleEnded.current = onEnded; }, [onEnded]);

  useEffect(() => {
    const host = container.current!;
    let disposed = false;
    let player: YouTubePlayer | undefined;
    let timeout: number | undefined;
    const fail = () => {
      window.clearTimeout(timeout);
      if (!disposed) setStatus("error");
    };

    void loadYouTubeApi().then((api) => {
      if (disposed) return;
      const iframe = document.createElement("iframe");
      const src = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
      src.search = new URLSearchParams({
        enablejsapi: "1", origin: window.location.origin, playsinline: "1", rel: "0",
      }).toString();
      iframe.title = "Study video";
      iframe.src = src.toString();
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.allow = "encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      iframe.className = "w-full aspect-video min-h-[200px] rounded-md";
      host.append(iframe);

      timeout = window.setTimeout(fail, 15000);
      player = new api.Player(iframe, {
        events: {
          onReady: () => {
            window.clearTimeout(timeout);
            if (!disposed) setStatus("ready");
          },
          onStateChange: ({ data, target }) => {
            if (!disposed && data === api.PlayerState.ENDED && parseYouTubeVideoId(target.getVideoUrl()) === videoId) {
              handleEnded.current();
            }
          },
          onError: fail,
        },
      });
      playerRef.current = player;
    }).catch(fail);

    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      playerRef.current = undefined;
      player?.destroy();
      host.replaceChildren();
    };
  }, [attempt, videoId, playerRef]);

  return (
    <>
      <div ref={container} hidden={status === "error"} />
      {status === "loading" && <p role="status">Loading video…</p>}
      {status === "error" && (
        <div className="space-y-3">
          <p role="alert">The video could not play here. Try again or contact the study organizer.</p>
          <Button onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }}>Retry video</Button>
        </div>
      )}
    </>
  );
}

export default function VideoSurveyPage({
  videoId, title, description, onComplete,
}: {
  videoId: string;
  title: string;
  description: string | null;
  onComplete: () => Promise<void>;
}) {
  const playerRef = useRef<YouTubePlayer>(undefined);
  const continuing = useRef(false);
  const [finished, setFinished] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");

  const save = async () => {
    if (!finished || continuing.current) return;
    continuing.current = true;
    setStatus("saving");
    try {
      await onComplete();
    } catch {
      continuing.current = false;
      setStatus("error");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle><h1 className="text-2xl">{title}</h1></CardTitle>
        {description && <p className="whitespace-pre-wrap text-muted-foreground">{description}</p>}
      </CardHeader>
      <CardContent className="space-y-4">
        <p role="status">{finished
          ? "Video complete. Rewatch it or go to the next page when you’re ready."
          : "Play the video to the end to unlock the next page."}</p>
        <EmbeddedVideo videoId={videoId} playerRef={playerRef} onEnded={() => setFinished(true)} />
        {status === "saving" && <p role="status">Saving playback completion…</p>}
        {status === "error" && (
          <p role="alert">Could not save your playback completion. You do not need to replay the video.</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {finished && (
            <Button variant="outline" disabled={status === "saving"} onClick={() => {
              playerRef.current?.seekTo(0, true);
              playerRef.current?.playVideo();
            }}>Rewatch video</Button>
          )}
          <Button disabled={!finished || status === "saving"} onClick={() => void save()}>
            {status === "error" ? "Retry saving" : "Next page"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
