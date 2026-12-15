import React from 'react';

/**
 * Around every module card: when a module crashes while drawing (a picture it couldn't make sense of,
 * a bad value from a room), only that card shows the error and a RESET button. Without it, React
 * takes the whole page down: a wrong picture in Rubik's Cube once blanked the whole site.
 * RESET draws the module again from scratch (its own state is lost; the room's and the game's are kept).
 */
export class ModuleErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, round: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`Module ${this.props.name || ''} crashed`, error, info && info.componentStack);
  }

  render() {
    const { error, round } = this.state;
    if (error) {
      return (
        <div className="module-crash" role="alert">
          <div className="module-crash-title">⚠ {String(this.props.name || 'This module').toUpperCase()} HIT AN ERROR</div>
          <div className="module-crash-text">The rest of the site is fine. Reset this module, then paste its picture again.</div>
          <div className="module-crash-detail">{String((error && error.message) || error).slice(0, 200)}</div>
          <button type="button" className="about-btn" onClick={() => this.setState((s) => ({ error: null, round: s.round + 1 }))}>↻ RESET MODULE</button>
        </div>
      );
    }
    return <React.Fragment key={round}>{this.props.children}</React.Fragment>;
  }
}
