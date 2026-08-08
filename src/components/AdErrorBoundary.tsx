import React from 'react';

/**
 * Isolates ad rendering from the rest of the screen.
 *
 * Ads are third-party native views: they can throw during render or layout
 * for reasons entirely outside this app — SDK initialisation racing, a
 * malformed creative, no network mid-scroll. Without a boundary, one of
 * those failures unmounts everything above it and the user sees the home
 * screen disappear.
 *
 * On failure this renders nothing at all. An advert is the least important
 * thing on the screen; silently dropping it is always better than taking
 * the listings with it.
 */
interface Props {
  children: React.ReactNode;
}

interface State {
  failed: boolean;
}

export class AdErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[Ads] Ad view crashed and was removed:', error);
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
