import { registerWebModule, NativeModule } from 'expo';

class DocScannerModule extends NativeModule<{}> {
  async setValueAsync(value: string): Promise<void> {}
}

export default registerWebModule(DocScannerModule, 'DocScannerModule');
