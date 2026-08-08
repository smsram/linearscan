import { NativeModule, requireNativeModule } from 'expo';

declare class DocScannerModule extends NativeModule<{}> {
  setValueAsync(value: string): Promise<void>;
}

export default requireNativeModule<DocScannerModule>('DocScanner');
