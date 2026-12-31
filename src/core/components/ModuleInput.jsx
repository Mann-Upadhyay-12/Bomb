import React from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../AppStateContext.jsx';
import { useInstance } from '../InstanceContext.jsx';
import { useControlsSlot } from './ModuleLayout.jsx';

export function ModuleInput({
  dropzone = null,
  preview = null,
  controls = null,
  children = null
}) {
  const { copyOnDecode, setCopyOnDecode } = useAppState();
  // in a group of several cards these app-wide toggles are shown once, at the top of the group
  const inst = useInstance();
  const inGroup = Boolean(inst && inst.multi);
  // one of several stacked copies: the buttons sit on the answer side (see ModuleLayout)
  const slot = useControlsSlot();
  // the picture last read sits next to the drop box, not in a row of its own
  const drop = (dropzone || preview) && <div className={`dz-row ${preview ? 'has-preview' : ''}`}>{dropzone}{preview}</div>;
  if (inGroup) {
    return (
      <div className="module-input-wrap">
        {controls && slot && createPortal(<div className="controls">{controls}</div>, slot)}
        {drop}
        {children}
      </div>
    );
  }

  return (
    <div className="module-input-wrap">
      <div className="controls">
        {!inGroup && (
        <button
          className={`copy-btn ${copyOnDecode ? 'on' : ''}`}
          type="button"
          aria-pressed={copyOnDecode}
          onClick={() => setCopyOnDecode(!copyOnDecode)}
        >
          <span className="swatch"></span> COPY ON DECODE
        </button>
        )}
        {controls}
      </div>

      {drop}

      {children}
    </div>
  );
}
