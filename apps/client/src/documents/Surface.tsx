import React, { forwardRef, useImperativeHandle, useRef } from "react";
import { WebView } from "react-native-webview";
import { readerHTML } from "./html";
export interface SurfaceHandle {
  send(value: object): void;
}
export interface SurfaceProps {
  onMessage(value: any): void;
}
export const Surface = forwardRef<SurfaceHandle, SurfaceProps>(
  ({ onMessage }, ref) => {
    const web = useRef<WebView<{}>>(null);
    useImperativeHandle(
      ref,
      () => ({
        send(value) {
          web.current?.injectJavaScript(
            `window.mypadCommand(${JSON.stringify(value)});true;`,
          );
        },
      }),
      [],
    );
    return (
      <WebView<{}>
        ref={web}
        source={{ html: readerHTML }}
        style={{ flex: 1 }}
        originWhitelist={["about:*"]}
        javaScriptEnabled
        allowFileAccess={false}
        onShouldStartLoadWithRequest={(request) =>
          request.url === "about:blank" ||
          request.url.startsWith("about:srcdoc")
        }
        onMessage={(event) => {
          try {
            onMessage(JSON.parse(event.nativeEvent.data));
          } catch {}
        }}
      />
    );
  },
);
