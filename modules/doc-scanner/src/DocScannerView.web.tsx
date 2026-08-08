import * as React from 'react';

import { DocScannerViewProps } from './DocScanner.types';

export default function DocScannerView(props: DocScannerViewProps) {
  return (
    <div
      style={{
        backgroundColor: '#aabbcc',
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={() => props.onTap({ nativeEvent: {} })}>
      <span>DocScanner - native view</span>
      <span>Tap the view to emit a view event</span>
    </div>
  );
}
