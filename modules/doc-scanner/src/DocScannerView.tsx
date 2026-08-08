import { requireNativeView } from 'expo';
import * as React from 'react';

import { DocScannerViewProps } from './DocScanner.types';

const NativeView: React.ComponentType<DocScannerViewProps> = requireNativeView('DocScanner');

export default function DocScannerView(props: DocScannerViewProps) {
  return <NativeView {...props} />;
}
