/**
 * `react-native-webview` re-typed for JSX.
 *
 * Its declaration is `class WebView<P = undefined> extends Component<WebViewProps & P>`, so plain
 * `<WebView />` resolves to `WebViewProps & undefined` — `never` — and every prop fails to type
 * check. One cast here keeps the prop types (and the ref methods) while making JSX usable.
 */
import type { ComponentType, Ref } from 'react';
import { WebView as RawWebView, type WebViewProps } from 'react-native-webview';

export type { WebViewProps };
export type WebViewHandle = RawWebView;

export const WebView = RawWebView as unknown as ComponentType<
  WebViewProps & { ref?: Ref<RawWebView> }
>;