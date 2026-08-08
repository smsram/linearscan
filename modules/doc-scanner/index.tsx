import { requireNativeModule, requireNativeViewManager } from 'expo-modules-core';
import React from 'react';
import { ViewProps } from 'react-native';

export type DocScannerProps = ViewProps & {
  flashMode?: string;
  isAutoMode?: boolean;
  onCornersDetected?: (event: { nativeEvent: { points: number[] } }) => void;
  onAutoCapture?: () => void;
};

const NativeDocScannerView = requireNativeViewManager<DocScannerProps>('DocScanner');
const DocScannerModule = requireNativeModule('DocScanner');

export const DocScannerView = React.forwardRef<any, DocScannerProps>((props, ref) => {
  return <NativeDocScannerView {...props} ref={ref} />;
});

// ✅ The Bridge function to call Kotlin processing
export async function applyDocumentFilter(uri: string, theme: 'ORIGINAL' | 'MAGIC_COLOR' | 'B_AND_W' | 'GRAYSCALE'): Promise<string> {
  return await DocScannerModule.applyFilterAsync(uri, theme);
}