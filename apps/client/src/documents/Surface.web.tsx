import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { readerHTML } from "./html";
export interface SurfaceHandle {
  send(value: object): void;
}
export interface SurfaceProps {
  onMessage(value: any): void;
}
export const Surface = forwardRef<SurfaceHandle, SurfaceProps>(
  ({ onMessage }, ref) => {
    const iframe = useRef<HTMLIFrameElement>(null),
      handler = useRef(onMessage);
    handler.current = onMessage;
    useImperativeHandle(
      ref,
      () => ({
        send(value) {
          if ((value as { type?: string }).type === "fullscreen") {
            void iframe.current?.requestFullscreen();
            return;
          }
          iframe.current?.contentWindow?.postMessage(
            JSON.stringify(value),
            "*",
          );
        },
      }),
      [],
    );
    useEffect(() => {
      const receive = (event: MessageEvent) => {
        if (event.source !== iframe.current?.contentWindow) return;
        try {
          handler.current(JSON.parse(event.data));
        } catch {}
      };
      window.addEventListener("message", receive);
      return () => window.removeEventListener("message", receive);
    }, []);
    return (
      <iframe
        ref={iframe}
        title="Document pages"
        allowFullScreen
        sandbox="allow-scripts"
        srcDoc={readerHTML}
        style={{ border: 0, width: "100%", height: "100%", flex: 1 }}
      />
    );
  },
);
